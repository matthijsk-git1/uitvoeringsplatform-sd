import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { AFWIJZINGSGRONDEN, GEVRAAGD_MAX, GEVRAAGD_OP_MAX } from '../../../afwijzen/domain/gronden.js';
import { STUK_MAX, STUKKEN_MAX } from '../../../afwijzen/domain/aanvulling.js';
import { AFWIJKING_MAX, REACTIE_MAX } from '../../../afwijzen/domain/reactieverzoek.js';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  type Jeugdaanvulbrief,
  type JeugdaanvullingGevraagd,
  JeugdaanvraagAanvullen,
  type JeugdstukVastgelegd,
} from '../../application/aanvullen.js';
import { type Besluitbrief, BesluitPerPost, type JeugdbesluitVerzonden } from '../../application/besluit-per-post.js';
import { type BesluitVoorDeConsulent, BesluitVoorbereiden } from '../../application/besluit-voorbereiden.js';
import {
  type JeugdbesluitVastgesteld,
  Jeugdbesluiten,
  type JeugdbesluitInDeLijst,
  type JeugdbesluitTerVaststelling,
} from '../../application/jeugdbesluiten.js';
import {
  type Jeugdreactiebrief,
  ReactieEnUitstel,
  type ReactieGevraagd,
  type ReactieVastgelegd,
  type UitstelVastgelegd,
} from '../../application/reactie-en-uitstel.js';
import type { Toewijzingsstand } from '../../domain/aanbiedertoewijzing.js';
import { ToewijzingOpnieuwVersturen, ToewijzingZelfAfronden } from '../../application/toewijzing-volgen.js';
import { lees, leesId, metHttpFout } from './werkplek-verzoek.js';
import type { MetJeugdzaakkop } from '../../application/zaakkop.js';

const versie = z.number().int().min(0);
const keuze = z.string().trim().max(100).default('');
const conceptSchema = z.strictObject({
  versie,
  // Zonder uitkomst een toekenning (R-093).
  uitkomst: keuze,
  afwijzing: z
    .strictObject({
      gronden: z
        .array(keuze)
        .max(AFWIJZINGSGRONDEN.length * 2)
        .default([]),
      gevraagd: z
        .string()
        .max(GEVRAAGD_MAX * 2)
        .default(''),
      gevraagdOp: z
        .array(keuze)
        .max(GEVRAAGD_OP_MAX * 2)
        .default([]),
      steuntOpAfwijkendeGegevens: z.boolean().nullable().default(null),
    })
    .nullable()
    .default(null),
  aanbieder: keuze,
  // Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
  motivering: z.string().max(20_000).default(''),
  ingangsdatum: keuze,
  einddatum: keuze,
  omvang: z
    .strictObject({ volume: z.number().nullable().optional(), eenheid: keuze, frequentie: keuze })
    .default({ eenheid: '', frequentie: '' }),
  nietViaBerichtenverkeer: z.boolean().default(false),
  redenNietViaBerichtenverkeer: z.string().max(2_000).default(''),
  telefoonOuder: keuze,
  // Alleen na een verwijzing (R-114): de ouder die met de toewijzing meegaat, als er iets te kiezen is.
  gezagsdrager: keuze,
});
// Wat er niet klopt, zegt het domein (R-094): 422 met de reden.
const reactieverzoekSchema = z.strictObject({
  afwijking: z
    .string()
    .max(AFWIJKING_MAX * 2)
    .default(''),
  uiterlijk: keuze,
});
const reactieSchema = z.strictObject({
  /** De hoeveelste vraag, zoals het scherm haar toonde. */
  vraag: z.int().positive(),
  dag: keuze,
  weg: keuze,
  inhoud: z
    .string()
    .max(REACTIE_MAX * 2)
    .default(''),
});
const aanvulverzoekSchema = z.strictObject({
  stukken: z
    .array(z.string().max(STUK_MAX * 2))
    .max(STUKKEN_MAX * 2)
    .default([]),
  uiterlijk: keuze,
});
/** `stuk` is het hoeveelste uit de vraag. */
const ontvangstSchema = z.strictObject({ stuk: z.int().positive(), dag: keuze, weg: keuze });
const uitstelSchema = z.strictObject({ ingestemdOp: keuze, weg: keuze, eersteDag: keuze, laatsteDag: keuze });
const versieSchema = z.strictObject({ versie });
const gezienSchema = z.strictObject({ versie, beoordelingsversie: versie });
// Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
const terugSchema = z.strictObject({ versie, beoordelingsversie: versie, reden: z.string().max(4_000).default('') });
const opnieuwSchema = z.strictObject({ telefoon: keuze });
// De inhoud toetst de use case (422 met de reden).
const verzendingSchema = z.strictObject({ dag: keuze });
// Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
const afronding = { uitkomst: keuze, toelichting: z.string().max(2_000).default('') };
const afrondenSchema = z.strictObject(afronding);
const taakSchema = z.strictObject({ taak: keuze, ...afronding });

/**
 * Het besluit bij een aanvraag jeugdhulp (R-043 in docs/context/jeugd/regels.md): de jeugdconsulent bereidt het voor en biedt het
 * aan, de jeugdbesluitvormer stelt het vast. Gaat het per post, dan verstuurt de consulent het daarna. De lijst eist de rol (403); op één aanvraag beslist de use
 * case, zodat elke weigering een 404 met een auditregel is.
 */
@Controller('jeugd')
export class JeugdbesluitController {
  constructor(
    @Inject(BesluitVoorbereiden) private readonly voorbereiden: BesluitVoorbereiden,
    @Inject(Jeugdbesluiten) private readonly besluiten: Jeugdbesluiten,
    @Inject(BesluitPerPost) private readonly perPost: BesluitPerPost,
    @Inject(ToewijzingOpnieuwVersturen) private readonly opnieuw: ToewijzingOpnieuwVersturen,
    @Inject(ToewijzingZelfAfronden) private readonly zelfAfronden: ToewijzingZelfAfronden,
    @Inject(ReactieEnUitstel) private readonly reactieEnUitstel: ReactieEnUitstel,
    @Inject(JeugdaanvraagAanvullen) private readonly aanvullen: JeugdaanvraagAanvullen,
  ) {}

  /** Het concept met wat er nog ontbreekt; versie 0 als er nog geen is. */
  @Get('aanvragen/:id/besluit')
  @ToegangInUseCase()
  concept(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<BesluitVoorDeConsulent & MetJeugdzaakkop> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.voorbereiden.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie; onvolledig mag. 409 als een ander scherm intussen opsloeg. */
  @Put('aanvragen/:id/besluit')
  @ToegangInUseCase()
  slaConceptOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie: gezien, ...invoer } = lees(conceptSchema, body);
    return metHttpFout(() => this.voorbereiden.slaOp(gebruiker, aanvraag, gezien, invoer));
  }

  /** 422 met `ontbreekt` als het concept of de beoordeling niet volledig is. */
  @Post('aanvragen/:id/besluit/aanbieden')
  @HttpCode(200)
  @ToegangInUseCase()
  biedAan(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie: gezien } = lees(versieSchema, body);
    return metHttpFout(() => this.voorbereiden.biedAan(gebruiker, aanvraag, gezien));
  }

  /**
   * De brief met het vastgestelde besluit, om af te drukken; het gezag wordt nu opnieuw opgevraagd. POST, want de toets wordt
   * vastgelegd. 409 als er niets te versturen is.
   */
  @Post('aanvragen/:id/besluit/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  openBrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Besluitbrief> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.perPost.openBrief(gebruiker, aanvraag));
  }

  /** De dag waarop de brief op de post ging: die maakt het besluit bekend. Eén keer; 422 als de dag niet kan. */
  @Post('aanvragen/:id/besluit/verzending')
  @HttpCode(200)
  @ToegangInUseCase()
  legVerzendingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdbesluitVerzonden> {
    const aanvraag = leesId(id);
    const { dag } = lees(verzendingSchema, body);
    return metHttpFout(() => this.perPost.legVerzendingVast(gebruiker, aanvraag, dag));
  }

  /**
   * De ouder om een reactie vragen voordat de gemeente afwijst (R-094); het gezag wordt nu opnieuw opgevraagd. `kanaal` is `portaal` (een bericht)
   * of `post` (een brief, zie hieronder). 422 met `reden` als het concept geen afwijzing op afwijkende gegevens is, een veld niet klopt of de ouder
   * het gezag niet heeft; 409 als er al een vraag loopt.
   */
  @Post('aanvragen/:id/besluit/reactieverzoek')
  @HttpCode(200)
  @ToegangInUseCase()
  vraagReactie(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<ReactieGevraagd> {
    const aanvraag = leesId(id);
    const invoer = lees(reactieverzoekSchema, body);
    return metHttpFout(() => this.reactieEnUitstel.vraagReactie(gebruiker, aanvraag, invoer));
  }

  /** De brief met de laatste vraag, om af te drukken; het gezag wordt nu opnieuw opgevraagd. 409 als er geen brief meer te versturen is. */
  @Post('aanvragen/:id/besluit/reactieverzoek/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  openReactiebrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Jeugdreactiebrief> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.reactieEnUitstel.openBrief(gebruiker, aanvraag));
  }

  /** Wat de ouder antwoordde (R-094), één keer per vraag. 422 met `reden` als een veld niet klopt; 409 als er geen vraag openstaat. */
  @Post('aanvragen/:id/besluit/reactie')
  @HttpCode(200)
  @ToegangInUseCase()
  legReactieVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<ReactieVastgelegd> {
    const aanvraag = leesId(id);
    const invoer = lees(reactieSchema, body);
    return metHttpFout(() => this.reactieEnUitstel.legReactieVast(gebruiker, aanvraag, invoer));
  }

  /** Uitstel waarmee de ouder schriftelijk instemde (R-094). Geeft het nieuwe einde van de beslistermijn. 422 met `reden` als het niet kan. */
  @Post('aanvragen/:id/besluit/uitstel')
  @HttpCode(200)
  @ToegangInUseCase()
  legUitstelVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<UitstelVastgelegd> {
    const aanvraag = leesId(id);
    const invoer = lees(uitstelSchema, body);
    return metHttpFout(() => this.reactieEnUitstel.legUitstelVast(gebruiker, aanvraag, invoer));
  }

  /**
   * De ouder vragen om wat er ontbreekt (R-094); het gezag wordt nu opnieuw opgevraagd. De beslistermijn staat stil zolang de gemeente wacht. `kanaal` is
   * `portaal` (een bericht) of `post` (een brief, zie hieronder). 422 met `reden` als een veld niet klopt of de ouder het gezag niet heeft; 409 als er al om
   * een aanvulling is gevraagd of het besluit bij een ander ligt.
   */
  @Post('aanvragen/:id/besluit/aanvulverzoek')
  @HttpCode(200)
  @ToegangInUseCase()
  vraagAanvulling(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdaanvullingGevraagd> {
    const aanvraag = leesId(id);
    const invoer = lees(aanvulverzoekSchema, body);
    return metHttpFout(() => this.aanvullen.vraag(gebruiker, aanvraag, invoer));
  }

  /** De brief met de vraag om aanvulling, om af te drukken; het gezag wordt nu opnieuw opgevraagd. 409 als er geen brief meer te versturen is. */
  @Post('aanvragen/:id/besluit/aanvulverzoek/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  openAanvulbrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Jeugdaanvulbrief> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.aanvullen.openBrief(gebruiker, aanvraag));
  }

  /** Dat een gevraagd stuk er is (R-094), één keer per stuk. 422 met `reden` als een veld niet klopt; 409 als het er al is of er niets is gevraagd. */
  @Post('aanvragen/:id/besluit/aanvulling')
  @HttpCode(200)
  @ToegangInUseCase()
  legStukVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdstukVastgelegd> {
    const aanvraag = leesId(id);
    const invoer = lees(ontvangstSchema, body);
    return metHttpFout(() => this.aanvullen.legStukVast(gebruiker, aanvraag, invoer));
  }

  /** Een nieuw bericht voor de aanbieder bij dezelfde toewijzing (R-045); 409 als er niets te versturen is. */
  @Post('aanvragen/:id/toewijzing/opnieuw-versturen')
  @HttpCode(200)
  @ToegangInUseCase()
  verstuurOpnieuw(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly stand: Toewijzingsstand }> {
    const aanvraag = leesId(id);
    const { telefoon } = lees(opnieuwSchema, body);
    return metHttpFout(() => this.opnieuw.verstuurOpnieuw(gebruiker, aanvraag, telefoon));
  }

  /** Trekt het wachtende bericht in, met hoe het met de hulp verder gaat (R-044); 409 als het weg is of niet wacht. Niet terug te draaien. */
  @Post('aanvragen/:id/toewijzing/zelf-afronden')
  @HttpCode(200)
  @ToegangInUseCase()
  rondZelfAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly stand: Toewijzingsstand }> {
    const aanvraag = leesId(id);
    const invoer = lees(afrondenSchema, body);
    return metHttpFout(() => this.zelfAfronden.rondAf(gebruiker, aanvraag, invoer));
  }

  /** Alleen een taak die een oordeel vraagt; de andere verdwijnen vanzelf. Over de toewijzing alleen met een uitkomst (R-045). */
  @Post('aanvragen/:id/taken/afhandelen')
  @HttpCode(200)
  @ToegangInUseCase()
  sluitTaakAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly taak: string }> {
    const aanvraag = leesId(id);
    const { taak, ...invoer } = lees(taakSchema, body);
    return metHttpFout(() => this.voorbereiden.sluitTaakAf(gebruiker, aanvraag, taak, invoer));
  }

  /** Wat nu op vaststellen wacht; vaste velden zonder inhoud. */
  @Get('besluiten')
  @Rollen('jeugdbesluitvormer')
  lijst(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<JeugdbesluitInDeLijst[]> {
    return metHttpFout(() => this.besluiten.lijst(gebruiker));
  }

  @Get('besluiten/:id')
  @ToegangInUseCase()
  besluit(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<JeugdbesluitTerVaststelling> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.besluiten.inzien(gebruiker, aanvraag));
  }

  /**
   * Vaststellen, en met instemming voor het portaal meteen bekendmaken; anders is `bezwaarTot` null en verstuurt de consulent het
   * besluit per post. Het gezag wordt nu opnieuw opgevraagd. 409 als het concept of de beoordeling
   * intussen veranderde.
   */
  @Post('besluiten/:id/vaststellen')
  @HttpCode(200)
  @ToegangInUseCase()
  stelVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdbesluitVastgesteld> {
    const aanvraag = leesId(id);
    const gezien = lees(gezienSchema, body);
    return metHttpFout(() => this.besluiten.stelVast(gebruiker, aanvraag, gezien));
  }

  /** Terug naar de consulent, met een reden; 422 zonder. 409 als het concept of de beoordeling intussen veranderde (R-043). */
  @Post('besluiten/:id/terugsturen')
  @HttpCode(200)
  @ToegangInUseCase()
  stuurTerug(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string }> {
    const aanvraag = leesId(id);
    const { reden, ...gezien } = lees(terugSchema, body);
    return metHttpFout(() => this.besluiten.stuurTerug(gebruiker, aanvraag, gezien, reden));
  }
}
