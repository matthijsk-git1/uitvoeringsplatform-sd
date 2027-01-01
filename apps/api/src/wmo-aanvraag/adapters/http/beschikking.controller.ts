import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  alsHttpFout,
  leesMeldingId,
  leesPeildatum,
} from '../../../wmo-melding/adapters/http/werkvoorraad.controller.js';
import {
  type AanvullingGevraagd,
  type Aanvulbrief,
  AanvraagAanvullen,
  type StukVastgelegd,
} from '../../application/aanvullen.js';
import {
  type Beschikkingbrief,
  BeschikkingPerPost,
  type BeschikkingVerzonden,
} from '../../application/beschikking-per-post.js';
import {
  type Besluitmoment,
  type BeschikkingVoorDeConsulent,
  BeschikkingVoorbereiden,
} from '../../application/beschikking-voorbereiden.js';
import { type Besluit, type BesluitInDeLijst, Besluiten } from '../../application/besluiten.js';
import { BeschikkingGeweigerd, GeenRol, StandVeranderd } from '../../application/dossier.js';
import {
  type OpnieuwVerstuurd,
  OpnieuwVersturenKanNiet,
  ToewijzingOpnieuwVersturen,
} from '../../application/opnieuw-versturen.js';
import {
  type ReactieGevraagd,
  type Reactiebrief,
  ReactieEnUitstel,
  type ReactieVastgelegd,
  type UitstelVastgelegd,
} from '../../application/reactie-en-uitstel.js';
import { BeschikkingVaststellen, type Vastgesteld } from '../../application/vaststellen.js';
import { AFWIJZINGSGRONDEN, GEVRAAGD_MAX, GEVRAAGD_OP_MAX } from '../../../afwijzen/domain/gronden.js';
import { STUK_MAX, STUKKEN_MAX } from '../../../afwijzen/domain/aanvulling.js';
import { AFWIJKING_MAX, REACTIE_MAX } from '../../../afwijzen/domain/reactieverzoek.js';
import { MOTIVERING_MAX, REDEN_NIET_VIA_BERICHTENVERKEER_MAX } from '../../domain/conceptbeschikking.js';
import { REDEN_NIET_OPNIEUW_VERSTUREN_MAX } from '../../domain/opnieuw-versturen.js';
import type { MetZaakkop } from '../../../wmo-melding/application/zaakkop.js';

// Invoer aan de grens altijd met Zod (security.md). Alleen de vorm en een bovengrens aan de lengte; of de inhoud
// klopt, toetst de use case, zodat een fout in de inhoud 422 met een auditregel geeft en geen 400 zonder.
const tekst = (max: number) => z.string().max(max).nullish();
const conceptSchema = z.strictObject({
  conceptversie: z.number().int().positive().nullable(),
  // Zonder uitkomst een toekenning (R-088).
  uitkomst: tekst(100),
  afwijzing: z
    .strictObject({
      gronden: z
        .array(z.string().max(100))
        .max(AFWIJZINGSGRONDEN.length * 2)
        .nullish(),
      gevraagd: tekst(GEVRAAGD_MAX * 2),
      gevraagdOp: z
        .array(z.string().max(10))
        .max(GEVRAAGD_OP_MAX * 2)
        .nullish(),
      steuntOpAfwijkendeGegevens: z.boolean().nullish(),
    })
    .nullish(),
  // Ruimer dan de grens van het domein, zodat "te lang" een 422 met een auditregel is.
  motivering: tekst(MOTIVERING_MAX * 2),
  ingangsdatum: tekst(10),
  einddatum: tekst(10),
  omvang: z.strictObject({ volume: z.number().nullish(), eenheid: tekst(200), frequentie: tekst(200) }).nullish(),
  // R-031 (B-002 OP003): de reden is verplicht bij het vinkje; dat toetst de use case (422).
  nietViaBerichtenverkeer: z.boolean().nullish(),
  redenNietViaBerichtenverkeer: tekst(REDEN_NIET_VIA_BERICHTENVERKEER_MAX * 2),
});
// Wat er op het scherm stond (`GezieneVersies`): ontbreekt een van beide of klopt ze niet, dan weigert de use case met
// 409 en een auditregel. `verslagversie` is null als er geen verslag stond.
const gezieneVersies = {
  versie: z.number().int().positive().optional(),
  verslagversie: z.number().int().positive().nullish(),
};
const versieSchema = z.strictObject(gezieneVersies);
// Wie de hulp levert zoals het op het scherm stond; ontbreekt het, dan vergelijkt de use case het niet (R-028).
const aanbiedenSchema = z.strictObject({
  ...gezieneVersies,
  aanbod: z
    .strictObject({ aanbieder: z.string().max(200), categorie: z.string().max(10), code: z.string().max(10) })
    .nullish(),
});
const terugSchema = z.strictObject({
  ...gezieneVersies,
  reden: z.string().max(4000).optional(),
});
// Of de dag kan, toetst de use case (422 met een auditregel).
const verzendingSchema = z.strictObject({ dag: z.string().max(100) });
// R-089: of een dag of een manier kan, toetst de use case (422 met een auditregel).
const reactieverzoekSchema = z.strictObject({
  afwijking: z
    .string()
    .max(AFWIJKING_MAX * 2)
    .optional(),
  uiterlijk: z.string().max(100).optional(),
});
const reactieSchema = z.strictObject({
  /** De hoeveelste vraag, zoals het scherm haar toonde. */
  vraag: z.int().positive(),
  dag: z.string().max(100).optional(),
  weg: z.string().max(100).optional(),
  inhoud: z
    .string()
    .max(REACTIE_MAX * 2)
    .optional(),
});
// R-090, zoals hierboven: de use case toetst de inhoud.
const aanvulverzoekSchema = z.strictObject({
  stukken: z
    .array(z.string().max(STUK_MAX * 2))
    .max(STUKKEN_MAX * 2)
    .optional(),
  uiterlijk: z.string().max(100).optional(),
});
const ontvangstSchema = z.strictObject({
  /** Het hoeveelste stuk uit de vraag. */
  stuk: z.int().positive(),
  dag: z.string().max(100).optional(),
  weg: z.string().max(100).optional(),
});
const uitstelSchema = z.strictObject({
  ingestemdOp: z.string().max(100).optional(),
  weg: z.string().max(100).optional(),
  eersteDag: z.string().max(100).optional(),
  laatsteDag: z.string().max(100).optional(),
});
// Ruimer dan de grens van het domein, zodat "te lang" een 422 met een auditregel is.
const nietOpnieuwSchema = z.strictObject({ reden: tekst(REDEN_NIET_OPNIEUW_VERSTUREN_MAX * 2) });
const aanvraagIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

function leesBody<T>(schema: z.ZodType<T>, waarde: unknown): T {
  const uitkomst = schema.safeParse(waarde ?? {});
  if (!uitkomst.success) throw new BadRequestException('Ongeldig verzoek');
  return uitkomst.data;
}

function leesAanvraagId(waarde: unknown): string {
  const uitkomst = aanvraagIdSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldig aanvraag-ID');
  return uitkomst.data;
}

/**
 * Weigeringen naar HTTP: zonder de rol 403; de stand is veranderd 409 met `reden`; een fout in de inhoud 422 met
 * `reden` en, bij `onvolledig`, `ontbreekt`; mag niet of bestaat niet 404. Zonder gegevens van de melding of de
 * persoon.
 */
function alsHttpFoutVanBeschikking(fout: unknown): unknown {
  if (fout instanceof GeenRol) return new ForbiddenException();
  if (fout instanceof StandVeranderd || fout instanceof OpnieuwVersturenKanNiet) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (fout instanceof BeschikkingGeweigerd) {
    return new UnprocessableEntityException({
      ...(new UnprocessableEntityException(fout.message).getResponse() as object),
      reden: fout.reden,
      ...(fout.ontbreekt === undefined ? {} : { ontbreekt: fout.ontbreekt }),
    });
  }
  return alsHttpFout(fout);
}

async function uitvoeren<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    throw alsHttpFoutVanBeschikking(fout);
  }
}

/**
 * De conceptbeschikking voorbereiden (R-028; ADR-0037): routes op één melding, voor de consulent van die melding.
 * Elke weigering op de toegang is 404 met een auditregel, ook zonder de rol consulent (`@ToegangInUseCase`, ADR-0020).
 */
@Controller('meldingen/:id/beschikking')
export class BeschikkingController {
  constructor(
    @Inject(BeschikkingVoorbereiden) private readonly voorbereiden: BeschikkingVoorbereiden,
    @Inject(BeschikkingPerPost) private readonly perPost: BeschikkingPerPost,
    @Inject(ReactieEnUitstel) private readonly reactieEnUitstel: ReactieEnUitstel,
    @Inject(AanvraagAanvullen) private readonly aanvullen: AanvraagAanvullen,
  ) {}

  @Get('momenten')
  @ToegangInUseCase()
  async momenten(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Besluitmoment[]> {
    return uitvoeren(() => this.voorbereiden.momenten(gebruiker, leesMeldingId(id), leesPeildatum(peildatum)));
  }

  @Get()
  @ToegangInUseCase()
  async inzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<BeschikkingVoorDeConsulent & MetZaakkop> {
    const melding = leesMeldingId(id);
    const dag = leesPeildatum(peildatum);
    return uitvoeren(() => this.voorbereiden.inzien(gebruiker, melding, dag));
  }

  /** Slaat een versie van het concept op; onvolledig mag. 422 bij een fout in de vorm of zonder aanvraag. */
  @Put('concept')
  @ToegangInUseCase()
  async opslaan(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeschikkingVoorDeConsulent> {
    const melding = leesMeldingId(id);
    const { conceptversie, ...invoer } = leesBody(conceptSchema, body);
    return uitvoeren(() => this.voorbereiden.opslaan(gebruiker, melding, invoer, conceptversie));
  }

  /**
   * Biedt de versie aan die de consulent zag. 422 met `ontbreekt` als een verplicht deel leeg is; 409 als het concept of
   * het verslag veranderde. Een afwijzing op gegevens die afwijken kan pas nadat de cliënt kon reageren (R-089): anders 422.
   */
  @Post('aanbieden')
  @HttpCode(200)
  @ToegangInUseCase()
  async aanbieden(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeschikkingVoorDeConsulent> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(aanbiedenSchema, body);
    return uitvoeren(() => this.voorbereiden.aanbieden(gebruiker, melding, invoer));
  }

  /**
   * De brief met de vastgestelde beschikking, om af te drukken (R-030). POST, zodat er geen brief in een cache of een
   * geschiedenis staat. 409 met `reden` als er niets te versturen is.
   */
  @Post('brief')
  @HttpCode(200)
  @ToegangInUseCase()
  async openBrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Beschikkingbrief> {
    const melding = leesMeldingId(id);
    return uitvoeren(() => this.perPost.openBrief(gebruiker, melding));
  }

  /**
   * De dag waarop de brief op de post ging: die maakt de beschikking bekend (R-030). Eén keer; 422 met `reden` als de dag
   * niet kan of er geen bericht voor de aanbieder kan, 409 als er niets te versturen is.
   */
  @Post('verzending')
  @HttpCode(200)
  @ToegangInUseCase()
  async legVerzendingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeschikkingVerzonden> {
    const melding = leesMeldingId(id);
    const { dag } = leesBody(verzendingSchema, body);
    return uitvoeren(() => this.perPost.legVerzendingVast(gebruiker, melding, dag));
  }

  /**
   * De cliënt om een reactie vragen voordat de gemeente afwijst (R-089). `kanaal` is `portaal` (een bericht) of `post` (een brief, zie
   * hieronder). 422 met `reden` als het concept geen afwijzing op afwijkende gegevens is of een veld niet klopt; 409 als er al een vraag loopt.
   */
  @Post('reactieverzoek')
  @HttpCode(200)
  @ToegangInUseCase()
  async vraagReactie(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<ReactieGevraagd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(reactieverzoekSchema, body);
    return uitvoeren(() => this.reactieEnUitstel.vraagReactie(gebruiker, melding, invoer));
  }

  /** De brief met de laatste vraag, om af te drukken. POST, zoals de brief met een besluit. 409 als de vraag geen brief is. */
  @Post('reactieverzoek/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  async openReactiebrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Reactiebrief> {
    const melding = leesMeldingId(id);
    return uitvoeren(() => this.reactieEnUitstel.openBrief(gebruiker, melding));
  }

  /** Wat de cliënt antwoordde (R-089), één keer per vraag. 422 met `reden` als een veld niet klopt; 409 als er geen vraag openstaat. */
  @Post('reactie')
  @HttpCode(200)
  @ToegangInUseCase()
  async legReactieVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<ReactieVastgelegd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(reactieSchema, body);
    return uitvoeren(() => this.reactieEnUitstel.legReactieVast(gebruiker, melding, invoer));
  }

  /** Uitstel waarmee de cliënt schriftelijk instemde (R-089). Geeft het nieuwe einde van de beslistermijn. 422 met `reden` als het niet kan. */
  @Post('uitstel')
  @HttpCode(200)
  @ToegangInUseCase()
  async legUitstelVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<UitstelVastgelegd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(uitstelSchema, body);
    return uitvoeren(() => this.reactieEnUitstel.legUitstelVast(gebruiker, melding, invoer));
  }

  /**
   * De cliënt vragen om wat er ontbreekt (R-090); de beslistermijn staat stil zolang de gemeente wacht. `kanaal` is `portaal` (een bericht) of `post` (een
   * brief, zie hieronder). 422 met `reden` als een veld niet klopt; 409 als er al om een aanvulling is gevraagd of het besluit bij een ander ligt.
   */
  @Post('aanvulverzoek')
  @HttpCode(200)
  @ToegangInUseCase()
  async vraagAanvulling(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<AanvullingGevraagd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(aanvulverzoekSchema, body);
    return uitvoeren(() => this.aanvullen.vraag(gebruiker, melding, invoer));
  }

  /** De brief met de vraag om aanvulling, om af te drukken. POST, zoals de brief met een besluit. 409 als de vraag geen brief is. */
  @Post('aanvulverzoek/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  async openAanvulbrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Aanvulbrief> {
    const melding = leesMeldingId(id);
    return uitvoeren(() => this.aanvullen.openBrief(gebruiker, melding));
  }

  /** Dat een gevraagd stuk er is (R-090), één keer per stuk. 422 met `reden` als een veld niet klopt; 409 als het er al is of er niets is gevraagd. */
  @Post('aanvulling')
  @HttpCode(200)
  @ToegangInUseCase()
  async legStukVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<StukVastgelegd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(ontvangstSchema, body);
    return uitvoeren(() => this.aanvullen.legStukVast(gebruiker, melding, invoer));
  }
}

/**
 * De lijst Besluiten en de toets (R-029; PL6; ADR-0037, optie 3A): op rol en doel, zonder toewijzing. De lijst vraagt
 * de rol toetser of besluitvormer (anders 403 zonder auditregel, zoals de teamwerkvoorraad). Op één beschikking
 * beslist de use case, zodat ook een weigering op de rol een auditregel schrijft; een inwoner krijgt 403 van de guard.
 */
@Controller('besluiten')
export class BesluitenController {
  constructor(
    @Inject(Besluiten) private readonly besluiten: Besluiten,
    @Inject(BeschikkingVaststellen) private readonly vaststellen: BeschikkingVaststellen,
  ) {}

  @Get()
  @Rollen('toetser', 'besluitvormer')
  async lijst(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ besluiten: readonly BesluitInDeLijst[] }> {
    return uitvoeren(() => this.besluiten.lijst(gebruiker));
  }

  @Get(':aanvraag')
  @ToegangInUseCase()
  async inzien(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('aanvraag') id: unknown): Promise<Besluit> {
    const aanvraag = leesAanvraagId(id);
    return uitvoeren(() => this.besluiten.inzien(gebruiker, aanvraag));
  }

  /** Goedkeuren (handeling `toetsen`). 422 `eigen zaak` voor wie voorbereidde; 422 in een gemeente zonder toets. */
  @Post(':aanvraag/goedkeuren')
  @HttpCode(200)
  @ToegangInUseCase()
  async keurGoed(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('aanvraag') id: unknown,
    @Body() body: unknown,
  ): Promise<Besluit> {
    const aanvraag = leesAanvraagId(id);
    const invoer = leesBody(versieSchema, body);
    return uitvoeren(() => this.besluiten.keurGoed(gebruiker, aanvraag, invoer));
  }

  /** Terugsturen met een reden; zonder reden 422. */
  @Post(':aanvraag/terugsturen')
  @HttpCode(200)
  @ToegangInUseCase()
  async stuurTerug(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('aanvraag') id: unknown,
    @Body() body: unknown,
  ): Promise<Besluit> {
    const aanvraag = leesAanvraagId(id);
    const invoer = leesBody(terugSchema, body);
    return uitvoeren(() => this.besluiten.stuurTerug(gebruiker, aanvraag, invoer));
  }

  /**
   * Vaststellen (R-030), voor de besluitvormer. Stemde de cliënt in met het portaal, dan is de beschikking meteen
   * bekendgemaakt; anders is `stand` `vastgesteld, nog te versturen` en verstuurt de consulent haar per post. 403 met een
   * auditregel zonder de rol; 422 met `reden` als het concept niet is aangeboden of (waar de gemeente toetst) niet is
   * goedgekeurd, als een verplicht deel ontbreekt (`ontbreekt`) of als de toewijzing niet kan; 409 als de beschikking al
   * is vastgesteld, of als het concept of het verslag veranderde.
   */
  @Post(':aanvraag/vaststellen')
  @HttpCode(200)
  @ToegangInUseCase()
  async stelVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('aanvraag') id: unknown,
    @Body() body: unknown,
  ): Promise<Vastgesteld> {
    const aanvraag = leesAanvraagId(id);
    const invoer = leesBody(versieSchema, body);
    return uitvoeren(() => this.vaststellen.stelVast(gebruiker, aanvraag, invoer));
  }
}

/**
 * Opnieuw versturen (R-033; ADR-0038, optie 7A): de consulent van de melding, vanuit een open taak `retourbericht`.
 * Opnieuw versturen zonder body. Elke weigering op de toegang, een onbekende taak of een taak van een andere soort is 404 met een
 * auditregel (`@ToegangInUseCase`, ADR-0020); 409 met `reden` als de taak al is afgehandeld of er al een later bericht
 * is; 422 met `reden` als de cliënt geen BSN heeft, de BRP hem niet kent of de gemeente niet is ingesteld.
 */
@Controller('meldingen/:id/taken/:taak')
export class ToewijzingController {
  constructor(@Inject(ToewijzingOpnieuwVersturen) private readonly opnieuw: ToewijzingOpnieuwVersturen) {}

  @Post('opnieuw-versturen')
  @HttpCode(200)
  @ToegangInUseCase()
  async verstuurOpnieuw(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('taak') taak: unknown,
  ): Promise<OpnieuwVerstuurd> {
    const melding = leesMeldingId(id);
    const taakId = leesMeldingId(taak);
    return uitvoeren(() => this.opnieuw.verstuurOpnieuw(gebruiker, melding, taakId));
  }

  /**
   * De taak afhandelen zonder opnieuw te versturen (ADR-0038, aanvulling 2026-12-20), met `reden`. 404 zoals hierboven;
   * 409 met `reden` als de taak al is afgehandeld; 422 met `reden` zonder reden of met een te lange reden.
   */
  @Post('niet-opnieuw-versturen')
  @HttpCode(200)
  @ToegangInUseCase()
  async handelAfZonderVersturen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('taak') taak: unknown,
    @Body() body: unknown,
  ): Promise<OpnieuwVerstuurd> {
    const melding = leesMeldingId(id);
    const taakId = leesMeldingId(taak);
    const invoer = leesBody(nietOpnieuwSchema, body);
    return uitvoeren(() => this.opnieuw.handelAfZonderVersturen(gebruiker, melding, taakId, invoer));
  }
}
