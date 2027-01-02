import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Res, type StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  alsBijlage,
  type DownloadAntwoord,
  inhoudInBase64,
  uitBase64,
} from '../../../documentinhoud/adapters/http/bijlage.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { BijstandAanvullen } from '../../application/bijstand-aanvullen.js';
import type { AanvullingVoorDeConsulent } from '../../application/aanvulling-lezen.js';
import { type BeoordelingMetKop, BijstandBeoordelen } from '../../application/bijstand-beoordelen.js';

import {
  BijstandBerekenen,
  type BerekeningVoorDeConsulent,
  type Proefberekening,
} from '../../application/bijstand-berekenen.js';
import { BijstandBehandelen, type BijstandszaakVoorDeConsulent } from '../../application/bijstand-behandelen.js';
import type { BijstandswerkRegel } from '../../application/voortgang.js';
import {
  type BesluitVoorDeConsulent,
  BijstandsbesluitVoorbereiden,
} from '../../application/bijstandsbesluit-voorbereiden.js';
import { BijstandsbesluitVersturen } from '../../application/bijstandsbesluit-versturen.js';
import {
  type BijstandsbesluitInDeLijst,
  type BijstandsbesluitTerVaststelling,
  type BijstandsbesluitVastgesteld,
  Bijstandsbesluiten,
} from '../../application/bijstandsbesluiten.js';
import { BijstandVervolgen, type VervolgVoorDeConsulent } from '../../application/bijstand-vervolgen.js';
import {
  type DossierVoorDeConsulent,
  type GeslotenDossier,
  InkomensdossierSluiten,
} from '../../application/dossier-sluiten.js';
import {
  VervolgbesluitVoorbereiden,
  type VervolgbesluitVoorDeConsulent,
} from '../../application/vervolgbesluit-voorbereiden.js';
import { type BetalingVoorDeConsulent, RekeningnummerWijzigen } from '../../application/rekeningnummer-wijzigen.js';
import { StukNaBesluitToevoegen } from '../../application/stuk-na-besluit-toevoegen.js';
import { type InkomensteamMetWerk, InkomenswerkVerdelen } from '../../application/inkomenswerk-verdelen.js';
import {
  type Inkomensstappen,
  InkomensstappenBekijken,
  type InkomenszakenInStap,
} from '../../application/inkomensstappen-bekijken.js';
import { INKOMENSSTAPPEN } from '../../domain/stap.js';
import { ANTWOORDEN } from '../../domain/beoordeling.js';
import { centen, HOOGSTE_BEDRAG } from '../../domain/centen.js';
import { AANVULSTUKKEN, STUKKEN_NA_BESLUIT } from '../../domain/document.js';
import { INTREKKINGSREDENEN, TERUGBETALERS, TOESTEMMINGEN } from '../../domain/inkomensfeit.js';
import { TOEVOEGINGSOORTEN } from '../../domain/raadsbesluit.js';
import { LEEFVORMEN } from '../../domain/route.js';
import type { Inkomensstand } from '../../domain/toewijzen.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

const toewijsSchema = z.strictObject({
  van: z.string().min(1).max(64).nullable(),
  // De inhoud toetst de use case (422 met de reden), ook of er iemand is gekozen; hier alleen een grens aan de grootte.
  naar: z.string().trim().max(64).default(''),
  reden: z.string().max(100).optional(),
  toelichting: z.string().max(2000).optional(),
});

const datum = z.iso.date().transform(kalenderdatum);
const bedrag = z.int().min(0).max(HOOGSTE_BEDRAG).transform(centen);
// Ruimer dan de grenzen van het domein: te lang geeft daar 422 met de reden.
const tekst = z.string().trim().max(8000);
const antwoord = z.strictObject({ antwoord: z.enum(ANTWOORDEN).nullable(), toelichting: tekst.default('') });

const beoordelingSchema = z.strictObject({
  versie: z.int().min(0),
  kosten: antwoord,
  noodzaak: antwoord,
  omstandigheden: antwoord,
  uitzondering: antwoord,
});

const vastlegverzoek = {
  gezien: z.int().min(0),
  bekendOp: datum,
  vervangt: z.int().min(1).nullable(),
};

const feitSchema = z.strictObject({
  ...vastlegverzoek,
  geldtVanaf: datum,
  waarde: z.discriminatedUnion('soort', [
    z.strictObject({ soort: z.literal('inkomen'), bedrag, overDrieMaanden: z.literal(true).optional() }),
    z.strictObject({ soort: z.literal('vermogen'), getoondeGrens: bedrag, bedrag: bedrag.nullable() }),
    z.strictObject({ soort: z.literal('leefvorm'), leefvorm: z.enum(LEEFVORMEN) }),
    /** Van papier: de consulent neemt het getekende antwoord over (R-098). */
    z.strictObject({ soort: z.literal('toestemming partner'), toestemming: z.enum(TOESTEMMINGEN) }),
  ]),
});

const raadsbesluitSchema = z.strictObject({
  ...vastlegverzoek,
  eigenBijdrage: bedrag,
  besluit: z.strictObject({
    datum,
    kenmerk: tekst,
    soort: z.enum(TOEVOEGINGSOORTEN),
    verlaging: z.boolean(),
    ontvangenDoorAdvocaat: datum.nullable(),
  }),
});

const document = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const vervolgfeitSchema = z.strictObject({
  ...vastlegverzoek,
  /** Het stuk van na het besluit waar dit in staat (V-I34). */
  uitStuk: document.optional(),
  nieuw: z.discriminatedUnion('soort', [
    z.strictObject({
      soort: z.literal('besluit van de Raad'),
      eigenBijdrage: bedrag,
      besluit: z.strictObject({ datum, kenmerk: tekst, soort: z.enum(TOEVOEGINGSOORTEN), verlaging: z.boolean() }),
    }),
    z.strictObject({
      soort: z.literal('teruggave'),
      bedrag,
      betaaldDoor: z.enum(TERUGBETALERS),
      stuk: tekst,
      geldtVanaf: datum,
    }),
    z.strictObject({
      soort: z.literal('toevoeging ingetrokken'),
      reden: z.enum(INTREKKINGSREDENEN),
      geldtVanaf: datum,
    }),
  ]),
});
const afhandelSchema = z.strictObject({ feit: z.int().min(1), toelichting: tekst });
const stukAfhandelSchema = z.strictObject({ toelichting: tekst });
// De inhoud komt als base64 in JSON; alleen het toevoegen mag een grote body hebben (`app-instellingen.ts`).
const stukSchema = z.strictObject({ soort: z.enum(STUKKEN_NA_BESLUIT), inhoud: inhoudInBase64 });

const opgegeven = z.strictObject({ bedrag, herkomst: tekst });
const opgave = {
  // [P] Een grens tegen misbruik.
  andereKosten: z.array(opgegeven).max(50).default([]),
  eerdereKosten: opgegeven.nullable().default(null),
  verlaging: tekst.nullable().default(null),
};
const proefSchema = z.strictObject(opgave);
const berekeningSchema = z.strictObject({ ...opgave, gezien: z.int().min(0), bijstand: bedrag });

const besluitSchema = z.strictObject({
  versie: z.int().min(0),
  rustOp: z.strictObject({
    beoordeling: z.int().min(0),
    berekening: z.int().min(1).nullable(),
    feit: z.int().min(0),
  }),
  // Ruimer dan de grenzen van het domein, zoals `tekst`.
  motivering: z.string().trim().max(20_000).default(''),
  nietBehandelen: z.boolean().default(false),
  weigertOmDrempel: z.boolean().nullable().default(null),
  afwijking: z.strictObject({ bedrag, reden: tekst }).nullable().default(null),
  aanbieden: z.boolean(),
});

// De use case toetst of het een dag is (422 met een auditregel).
const verzendSchema = z.strictObject({ dag: z.string().max(40) });
const verbeterSchema = z.strictObject({ dag: z.string().max(40), reden: tekst });
/** Welk besluit in de reeks de besluitvormer las, en in welke versie. */
const gelezen = { volgnummer: z.int().min(1), versie: z.int().min(1) };
const vaststelSchema = z.strictObject(gelezen);
const terugstuurSchema = z.strictObject({ ...gelezen, reden: tekst });

/** Een later besluit; `bedrag` is null als de gemeente niets terugvordert. */
const vervolgbesluitSchema = z.strictObject({
  volgnummer: z.int().min(2),
  versie: z.int().min(0),
  feit: z.int().min(1),
  bedrag: bedrag.nullable(),
  motivering: z.string().trim().max(20_000).default(''),
  aanbieden: z.boolean(),
});
const vervolgverzendSchema = z.strictObject({ volgnummer: z.int().min(2), dag: z.string().max(40) });
const vervolgverbeterSchema = vervolgverzendSchema.extend({ reden: tekst });

const soort = z.enum(AANVULSTUKKEN);
const aanvulSchema = z.strictObject({ stukken: z.array(soort).max(AANVULSTUKKEN.length), uiterlijk: datum });
const ontvangstSchema = z.strictObject({ soort, ontvangenOp: datum });

/** De use case toetst het nummer (422 met een auditregel); het komt nooit in een foutmelding. */
const rekeningSchema = z.strictObject({ gezien: z.int().min(0), rekeningnummer: z.string().trim().min(1).max(64) });

const meldingSchema = z.strictObject({ gemeldOp: datum, reden: tekst });

/**
 * Bijzondere bijstand in de werkplek (R-063 en R-072 van inkomen; ADR-0050). De lijsten eisen de rol (403). Op één aanvraag beslist de use case, zodat
 * elke weigering een 404 met een auditregel is, ook voor wie alleen een rol van de Wmo of Jeugd heeft (V-I14).
 */
@Controller('inkomen')
export class InkomenWerkplekController {
  constructor(
    @Inject(BijstandBehandelen) private readonly zaken: BijstandBehandelen,
    @Inject(InkomenswerkVerdelen) private readonly werk: InkomenswerkVerdelen,
    @Inject(InkomensstappenBekijken) private readonly stappen: InkomensstappenBekijken,
    @Inject(BijstandBeoordelen) private readonly beoordelen: BijstandBeoordelen,
    @Inject(BijstandAanvullen) private readonly aanvullen: BijstandAanvullen,
    @Inject(BijstandBerekenen) private readonly berekenen: BijstandBerekenen,
    @Inject(BijstandsbesluitVoorbereiden) private readonly voorbereiden: BijstandsbesluitVoorbereiden,
    @Inject(BijstandsbesluitVersturen) private readonly versturen: BijstandsbesluitVersturen,
    @Inject(Bijstandsbesluiten) private readonly besluiten: Bijstandsbesluiten,
    @Inject(BijstandVervolgen) private readonly vervolgen: BijstandVervolgen,
    @Inject(StukNaBesluitToevoegen) private readonly stukken: StukNaBesluitToevoegen,
    @Inject(VervolgbesluitVoorbereiden) private readonly vervolgbesluiten: VervolgbesluitVoorbereiden,
    @Inject(RekeningnummerWijzigen) private readonly rekening: RekeningnummerWijzigen,
    @Inject(InkomensdossierSluiten) private readonly dossiers: InkomensdossierSluiten,
  ) {}

  @Get('werkvoorraad')
  @Rollen('inkomensconsulent')
  werkvoorraad(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BijstandswerkRegel[]> {
    return metHttpFout(() => this.zaken.werkvoorraad(gebruiker));
  }

  @Get('teams')
  @Rollen('inkomensteamleider')
  teams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<InkomensteamMetWerk[]> {
    return metHttpFout(() => this.werk.teams(gebruiker));
  }

  /** Waar het werk ligt (R-085, ADR-0053): per eigen team en per stap het aantal aanvragen en de langst wachtende; één auditregel per team. */
  @Get('teams/stappen')
  @Rollen('inkomensteamleider')
  stappenPerTeam(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Inkomensstappen> {
    return metHttpFout(() => this.stappen.overzicht(gebruiker));
  }

  /** De aanvragen in één stap, met een auditregel per aanvraag. Geen teamleider van dit team: 404 met een auditregel op het team. */
  @Get('teams/:team/stappen/:stap')
  @Rollen('inkomensteamleider')
  zakenInStap(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Param('stap') stap: unknown,
  ): Promise<InkomenszakenInStap> {
    const teamId = leesId(team);
    const gekozen = lees(z.enum(INKOMENSSTAPPEN), stap);
    return metHttpFout(() => this.stappen.zaken(gebruiker, teamId, gekozen));
  }

  /** Een gesloten dossier op zaaknummer, voor de consulent bij wie het ligt en voor de teamleider van het team (R-071). */
  @Get('gesloten-dossiers/:zaaknummer')
  @ToegangInUseCase()
  geslotenDossier(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('zaaknummer') zaaknummer: unknown,
  ): Promise<GeslotenDossier> {
    const nummer = leesId(zaaknummer);
    return metHttpFout(() => this.dossiers.zoek(gebruiker, nummer));
  }

  @Get('aanvragen/:id')
  @ToegangInUseCase()
  aanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BijstandszaakVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.zaken.inzien(gebruiker, aanvraag));
  }

  /** Het besluit van de Raad kan iets zeggen over een rechtszaak: alleen de consulent van de aanvraag opent het hier (R-072). */
  @Get('aanvragen/:id/documenten/:document')
  @ToegangInUseCase()
  async document(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const [aanvraag, nummer] = [leesId(id), leesId(document)];
    return alsBijlage(antwoord, await metHttpFout(() => this.zaken.haalDocument(gebruiker, aanvraag, nummer)));
  }

  /**
   * Een stuk dat na de toekenning per post kwam (V-I34): 201 met wat `GET .../vervolg` geeft. 409 zonder toekenning; 422 met de reden als het bestand niet past.
   */
  @Post('aanvragen/:id/documenten')
  @HttpCode(201)
  @ToegangInUseCase()
  voegStukToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { soort, inhoud } = lees(stukSchema, body);
    return metHttpFout(() => this.stukken.voegToe(gebruiker, aanvraag, soort, uitBase64(inhoud)));
  }

  @Post('aanvragen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  pakOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly stand: Inkomensstand }> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.zaken.pakOp(gebruiker, aanvraag));
  }

  /** Voor het eerst toewijzen, of herverdelen met een reden; 409 als de aanvraag intussen bij een ander ligt. */
  @Post('aanvragen/:id/toewijzen')
  @HttpCode(200)
  @ToegangInUseCase()
  wijsToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly consulent: string }> {
    const aanvraag = leesId(id);
    const invoer = lees(toewijsSchema, body);
    return metHttpFout(() => this.werk.wijsToe(gebruiker, aanvraag, invoer));
  }

  /** De antwoorden, de feiten en wat eruit volgt (R-063); versie 0 als er nog niets is opgeslagen. */
  @Get('aanvragen/:id/beoordeling')
  @ToegangInUseCase()
  beoordeling(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BeoordelingMetKop> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.beoordelen.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie; 409 als een ander scherm intussen opsloeg. */
  @Put('aanvragen/:id/beoordeling')
  @ToegangInUseCase()
  slaBeoordelingOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingMetKop> {
    const aanvraag = leesId(id);
    const { versie, ...antwoorden } = lees(beoordelingSchema, body);
    return metHttpFout(() => this.beoordelen.slaOp(gebruiker, aanvraag, versie, antwoorden));
  }

  /** Een inkomen, vermogen of leefvorm; de eigen bijdrage komt uit het besluit van de Raad. */
  @Post('aanvragen/:id/feiten')
  @HttpCode(200)
  @ToegangInUseCase()
  legFeitVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingMetKop> {
    const aanvraag = leesId(id);
    const feit = lees(feitSchema, body);
    return metHttpFout(() => this.beoordelen.legFeitVast(gebruiker, aanvraag, feit));
  }

  /** Wat in het besluit van de Raad staat, met de eigen bijdrage (R-060). */
  @Post('aanvragen/:id/raadsbesluit')
  @HttpCode(200)
  @ToegangInUseCase()
  legRaadsbesluitVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingMetKop> {
    const aanvraag = leesId(id);
    const nieuw = lees(raadsbesluitSchema, body);
    return metHttpFout(() => this.beoordelen.legRaadsbesluitVast(gebruiker, aanvraag, nieuw));
  }

  /** De inwoner meldde zich al vóór de aanvraag (R-060). */
  @Post('aanvragen/:id/melding')
  @HttpCode(200)
  @ToegangInUseCase()
  legMeldingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingMetKop> {
    const aanvraag = leesId(id);
    const melding = lees(meldingSchema, body);
    return metHttpFout(() => this.beoordelen.legMeldingVast(gebruiker, aanvraag, melding));
  }

  /** Eén keer per aanvraag om stukken vragen; de beslistermijn staat stil vanaf morgen (R-061 en R-063). 409 als het al is gebeurd. */
  @Post('aanvragen/:id/aanvulling')
  @HttpCode(200)
  @ToegangInUseCase()
  vraagAanvulling(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<AanvullingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const gevraagd = lees(aanvulSchema, body);
    return metHttpFout(() => this.aanvullen.vraag(gebruiker, aanvraag, gevraagd));
  }

  /** Een gevraagd stuk dat per post of aan de balie binnenkwam, met de dag van ontvangst. */
  @Post('aanvragen/:id/ontvangst')
  @HttpCode(200)
  @ToegangInUseCase()
  legOntvangstVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<AanvullingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const stuk = lees(ontvangstSchema, body);
    return metHttpFout(() => this.aanvullen.legOntvangstVast(gebruiker, aanvraag, stuk));
  }

  /** De laatst vastgelegde berekening met alle stappen, en of ze nog klopt met wat er nu bekend is (R-067). */
  @Get('aanvragen/:id/berekening')
  @ToegangInUseCase()
  berekening(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BerekeningVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.berekenen.inzien(gebruiker, aanvraag));
  }

  /** Rekent en legt niets vast; ontbreekt er iets, dan zegt `soort` wat. */
  @Post('aanvragen/:id/proefberekening')
  @HttpCode(200)
  @ToegangInUseCase()
  proefberekening(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Proefberekening> {
    const aanvraag = leesId(id);
    const invoer = lees(proefSchema, body);
    return metHttpFout(() => this.berekenen.proef(gebruiker, aanvraag, invoer));
  }

  /** Legt vast wat de proefberekening op het scherm toonde; 409 als er iets anders uit zou komen. */
  @Post('aanvragen/:id/berekening')
  @HttpCode(200)
  @ToegangInUseCase()
  legBerekeningVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BerekeningVoorDeConsulent> {
    const aanvraag = leesId(id);
    const invoer = lees(berekeningSchema, body);
    return metHttpFout(() => this.berekenen.legVast(gebruiker, aanvraag, invoer));
  }

  /** Wat er uit de beoordeling en de berekening volgt, het opgeslagen concept en de brief zoals ze wordt (R-068). */
  @Get('aanvragen/:id/besluit')
  @ToegangInUseCase()
  besluit(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.voorbereiden.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie, en met `aanbieden` meteen ter vaststelling; 409 als er iets veranderde nadat het scherm laadde. */
  @Put('aanvragen/:id/besluit')
  @ToegangInUseCase()
  slaBesluitOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie: gezien, rustOp, aanbieden, ...keuzes } = lees(besluitSchema, body);
    return metHttpFout(() => this.voorbereiden.slaOp(gebruiker, aanvraag, { gezien, rustOp, aanbieden, keuzes }));
  }

  /** De dag waarop de brief op de post ging: daarmee is het besluit bekendgemaakt (R-068). 409 als dat al is gebeurd of het nog niet is vastgesteld. */
  @Post('aanvragen/:id/besluit/verzending')
  @HttpCode(200)
  @ToegangInUseCase()
  legVerzendingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { dag } = lees(verzendSchema, body);
    return metHttpFout(() => this.versturen.legVerzendingVast(gebruiker, aanvraag, dag));
  }

  /** Een andere dag van verzending, met een reden (V-I33). 409 als er nog geen dag staat of het besluit via het portaal ging. */
  @Post('aanvragen/:id/besluit/verzending/verbeteren')
  @HttpCode(200)
  @ToegangInUseCase()
  verbeterVerzending(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const nieuw = lees(verbeterSchema, body);
    return metHttpFout(() => this.versturen.verbeterVerzending(gebruiker, aanvraag, nieuw));
  }

  /** Wat er na de toekenning veranderde, het verschil en wat er nog te doen is (R-070). `vervolg` is null zonder toekenning. */
  @Get('aanvragen/:id/vervolg')
  @ToegangInUseCase()
  vervolg(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<VervolgVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.vervolgen.inzien(gebruiker, aanvraag));
  }

  /** Een nieuw besluit van de Raad, een teruggave of een ingetrokken toevoeging; 409 zonder toekenning. */
  @Post('aanvragen/:id/vervolg/feiten')
  @HttpCode(200)
  @ToegangInUseCase()
  legVervolgVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgVoorDeConsulent> {
    const aanvraag = leesId(id);
    const feit = lees(vervolgfeitSchema, body);
    return metHttpFout(() => this.vervolgen.legVast(gebruiker, aanvraag, feit));
  }

  /** De taak bij een feit is klaar, met wat de consulent deed; 409 als er bij dat feit niets af te handelen is. */
  @Post('aanvragen/:id/vervolg/afhandeling')
  @HttpCode(200)
  @ToegangInUseCase()
  handelVervolgAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { feit, toelichting } = lees(afhandelSchema, body);
    return metHttpFout(() => this.vervolgen.handelAf(gebruiker, aanvraag, feit, toelichting));
  }

  /** Een stuk van na de toekenning gaf geen nieuw feit; de toelichting zegt waarom (V-I34). 409 als het al is beoordeeld. */
  @Post('aanvragen/:id/vervolg/stukken/:document/afhandeling')
  @HttpCode(200)
  @ToegangInUseCase()
  handelStukAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') waarde: unknown,
    @Body() body: unknown,
  ): Promise<VervolgVoorDeConsulent> {
    const [aanvraag, stuk] = [leesId(id), leesId(waarde)];
    const { toelichting } = lees(stukAfhandelSchema, body);
    return metHttpFout(() => this.vervolgen.handelStukAf(gebruiker, aanvraag, stuk, toelichting));
  }

  /** Het besluit na de toekenning: terugvorderen, of daarvan afzien (R-070). `belet` zegt waarom het nu niet kan. */
  @Get('aanvragen/:id/vervolgbesluit')
  @ToegangInUseCase()
  vervolgbesluit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.vervolgbesluiten.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie, zo nodig meteen aangeboden. 409 als er iets veranderde of niets terug te vorderen is, 422 met wat er niet klopt of ontbreekt. */
  @Put('aanvragen/:id/vervolgbesluit')
  @ToegangInUseCase()
  slaVervolgbesluitOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie: gezien, ...nieuw } = lees(vervolgbesluitSchema, body);
    return metHttpFout(() => this.vervolgbesluiten.slaOp(gebruiker, aanvraag, { ...nieuw, gezien }));
  }

  /** De dag waarop de brief van dit besluit op de post ging. */
  @Post('aanvragen/:id/vervolgbesluit/verzending')
  @HttpCode(200)
  @ToegangInUseCase()
  legVervolgverzendingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { volgnummer, dag } = lees(vervolgverzendSchema, body);
    return metHttpFout(() => this.versturen.legVervolgverzendingVast(gebruiker, aanvraag, volgnummer, dag));
  }

  @Post('aanvragen/:id/vervolgbesluit/verzending/verbeteren')
  @HttpCode(200)
  @ToegangInUseCase()
  verbeterVervolgverzending(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { volgnummer, ...nieuw } = lees(vervolgverbeterSchema, body);
    return metHttpFout(() => this.versturen.verbeterVervolgverzending(gebruiker, aanvraag, volgnummer, nieuw));
  }

  /** Of het dossier dicht is, en zo niet wat het sluiten tegenhoudt (R-071). */
  @Get('aanvragen/:id/dossier')
  @ToegangInUseCase()
  dossier(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<DossierVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.dossiers.inzien(gebruiker, aanvraag));
  }

  /** 409 met `openstaand` zolang er iets openstaat. Een nieuw feit of een betaling die terugkomt, opent het dossier vanzelf weer. */
  @Post('aanvragen/:id/sluiting')
  @HttpCode(200)
  @ToegangInUseCase()
  sluit(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<DossierVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.dossiers.sluit(gebruiker, aanvraag));
  }

  /** Hoe het met de betaling staat, en of een ander rekeningnummer nu kan (R-069). Nooit het rekeningnummer zelf. */
  @Get('aanvragen/:id/betaling')
  @ToegangInUseCase()
  betaling(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BetalingVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.rekening.inzien(gebruiker, aanvraag));
  }

  /** Een ander rekeningnummer zolang de betaling niet is aangeboden; een vrijgave vervalt. 409 als dat niet meer kan. */
  @Post('aanvragen/:id/rekeningnummer')
  @HttpCode(200)
  @ToegangInUseCase()
  wijzigRekeningnummer(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BetalingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const invoer = lees(rekeningSchema, body);
    return metHttpFout(() => this.rekening.wijzig(gebruiker, aanvraag, invoer));
  }

  /** Eén nieuwe betaalopdracht voor een betaling die terugkwam of om het rekeningnummer is geweigerd (ADR-0049); anders 409. */
  @Post('aanvragen/:id/vervangende-betaling')
  @HttpCode(200)
  @ToegangInUseCase()
  vervangBetaling(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BetalingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const invoer = lees(rekeningSchema, body);
    return metHttpFout(() => this.rekening.vervang(gebruiker, aanvraag, invoer));
  }

  /** Wat op vaststellen wacht (R-068). */
  @Get('besluiten')
  @Rollen('inkomensbesluitvormer')
  terVaststelling(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BijstandsbesluitInDeLijst[]> {
    return metHttpFout(() => this.besluiten.lijst(gebruiker));
  }

  @Get('besluiten/:id')
  @ToegangInUseCase()
  terVaststellingInzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<BijstandsbesluitTerVaststelling> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.besluiten.inzien(gebruiker, aanvraag));
  }

  @Get('besluiten/:id/documenten/:document')
  @ToegangInUseCase()
  async documentBijBesluit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const [aanvraag, stuk] = [leesId(id), leesId(document)];
    return alsBijlage(antwoord, await metHttpFout(() => this.besluiten.haalDocument(gebruiker, aanvraag, stuk)));
  }

  /** Met het `volgnummer` en de `versie` die de besluitvormer las; 409 als er intussen iets veranderde, 422 in een eigen zaak. */
  @Post('besluiten/:id/vaststellen')
  @HttpCode(200)
  @ToegangInUseCase()
  stelVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BijstandsbesluitVastgesteld> {
    const aanvraag = leesId(id);
    const besluit = lees(vaststelSchema, body);
    return metHttpFout(() => this.besluiten.stelVast(gebruiker, aanvraag, besluit));
  }

  @Post('besluiten/:id/terugsturen')
  @HttpCode(200)
  @ToegangInUseCase()
  stuurTerug(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string }> {
    const aanvraag = leesId(id);
    const { reden, ...besluit } = lees(terugstuurSchema, body);
    return metHttpFout(() => this.besluiten.stuurTerug(gebruiker, aanvraag, besluit, reden));
  }
}
