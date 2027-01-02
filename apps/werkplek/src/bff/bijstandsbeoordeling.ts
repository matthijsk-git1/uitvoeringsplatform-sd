import { z } from 'zod';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';
import {
  aanvullingSchema,
  type Aanvulling,
  bijstandsaanvraagPad,
  bijstandszaakkopSchema,
  centenSchema,
  type Aanvulstuk,
  LEEFVORMEN,
  REDENEN_BUITEN_DE_ROUTE,
} from './inkomen';
import { haal } from '../sessie';

// Beoordelen, rekenen en om stukken vragen bij bijzondere bijstand (R-061 en R-063 tot en met R-067 van inkomen). De schema's volgen precies de vaste
// velden van de API (`BEOORDELING_VELDEN`, `BEREKENING_VELDEN` en `AANVULLING_VELDEN` in apps/api/src/inkomen/application/). Alle bedragen zijn hele
// centen. De werkplek rekent niets uit: elke uitkomst, elk signaal en elke stap komt uit de API.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const VRAGEN = ['kosten', 'noodzaak', 'omstandigheden'] as const;
export const ANTWOORDEN = ['ja', 'nee'] as const;
export const TOEVOEGINGSOORTEN = ['gewone toevoeging', 'eenvoudig rechtskundig advies'] as const;
export const RAADSBESLUITSIGNALEN = [
  'verlaging ontbreekt',
  'bedrag niet bekend',
  'bedragen van dat jaar niet bekend',
] as const;
export const REKENPARAMETERS = [
  'norm alleenstaande',
  'vermogensgrens alleenstaande',
  'norm gehuwden',
  'vermogensgrens gehuwden',
  'drempelbedrag',
  'vrijgesteld percentage',
  'draagkrachtpercentage',
  'draagkrachtperiode',
  'drempelbedrag toepassen',
  'eigen drempelbedrag',
] as const;
/** De grenzen van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_TOELICHTING = 4000;
export const MAX_HERKOMST = 500;

const ONDERDELEN = [...VRAGEN, 'uitzondering'] as const;
export type Onderdeel = (typeof ONDERDELEN)[number];

const antwoordSchema = z.object({ antwoord: z.enum(ANTWOORDEN).nullable(), toelichting: z.string() }).strict();
export const antwoordenSchema = z
  .object({
    kosten: antwoordSchema,
    noodzaak: antwoordSchema,
    omstandigheden: antwoordSchema,
    uitzondering: antwoordSchema,
  })
  .strict();

const vastgelegd = {
  volgnummer: z.number().int(),
  geldtVanaf: z.string(),
  bekendOp: z.string(),
  /** Bij een correctie: het volgnummer van het gegeven dat niet klopte. */
  vervangt: z.number().int().nullable(),
  /** `partner`: de partner gaf zelf antwoord in het portaal (R-098). */
  herkomst: z.enum(['inwoner', 'medewerker', 'op papier', 'partner']),
  vastgelegdOp: z.string(),
  /** Rust de beoordeling erop? */
  telt: z.boolean(),
};

const feitSchema = z.discriminatedUnion('soort', [
  z.object({ ...vastgelegd, soort: z.literal('eigen bijdrage'), bedrag: centenSchema }).strict(),
  z
    .object({
      ...vastgelegd,
      soort: z.literal('inkomen'),
      bedrag: centenSchema,
      /** Het gemiddelde van drie maanden; `geldtVanaf` is dan de eerste. */
      overDrieMaanden: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      ...vastgelegd,
      soort: z.literal('vermogen'),
      getoondeGrens: centenSchema,
      bedrag: centenSchema.nullable(),
    })
    .strict(),
  z.object({ ...vastgelegd, soort: z.literal('leefvorm'), leefvorm: z.enum(LEEFVORMEN) }).strict(),
  z.object({ ...vastgelegd, soort: z.literal('toestemming partner'), toestemming: z.enum(ANTWOORDEN) }).strict(),
]);

const uitkomstSchema = z.discriminatedUnion('uitkomst', [
  z
    .object({ uitkomst: z.literal('onvolledig'), ontbreekt: z.array(z.enum([...ONDERDELEN, 'eigen bijdrage'])) })
    .strict(),
  z.object({ uitkomst: z.literal('afwijzen'), wegens: z.enum(ONDERDELEN) }).strict(),
  z.object({ uitkomst: z.literal('rekenen') }).strict(),
]);

export const bijstandsbeoordelingSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    antwoorden: antwoordenSchema,
    /** Wat er uit de antwoorden volgt; null buiten de route. */
    uitkomst: uitkomstSchema.nullable(),
    buitenDeRoute: z.array(z.enum(REDENEN_BUITEN_DE_ROUTE)),
    feiten: z.array(feitSchema),
    /** Wat een aanvraag op papier niet zei, en het antwoord van de partner; `geldtVanaf` is de dag waarvoor het nodig is (R-097, R-098). */
    nogOnbekend: z.array(
      z
        .object({ soort: z.enum(['inkomen', 'vermogen', 'leefvorm', 'toestemming partner']), geldtVanaf: z.string() })
        .strict(),
    ),
    /** Null zolang de eigen bijdrage niet uit een besluit van de Raad is overgenomen. */
    raadsbesluit: z
      .object({
        datum: z.string(),
        kenmerk: z.string(),
        soort: z.enum(TOEVOEGINGSOORTEN),
        verlaging: z.boolean(),
        ontvangenDoorAdvocaat: z.string().nullable(),
        volgnummer: z.number().int(),
        eigenBijdrage: centenSchema,
        signalen: z.array(z.enum(RAADSBESLUITSIGNALEN)),
        nieuwBesluitTotEnMet: z.string().nullable(),
      })
      .strict()
      .nullable(),
    opTijd: z
      .object({
        uitkomst: z.enum(['op tijd', 'te laat', 'geen termijn ingesteld']),
        uiterlijk: z.string().nullable(),
      })
      .strict()
      .nullable(),
    melding: z.object({ gemeldOp: z.string(), reden: z.string() }).strict().nullable(),
    vermogensgrens: centenSchema.nullable(),
    zaakkop: bijstandszaakkopSchema,
  })
  .strict();

export type Bijstandsbeoordeling = z.infer<typeof bijstandsbeoordelingSchema>;
export type Bijstandsantwoorden = Bijstandsbeoordeling['antwoorden'];
export type Beoordelingsuitkomst = NonNullable<Bijstandsbeoordeling['uitkomst']>;
export type Bijstandsfeit = Bijstandsbeoordeling['feiten'][number];
export type Raadsbesluit = NonNullable<Bijstandsbeoordeling['raadsbesluit']>;

const parameterSchema = z
  .object({
    id: z.string(),
    naam: z.enum(REKENPARAMETERS),
    waarde: z.number().int(),
    geldtVan: z.string(),
    geldtTotEnMet: z.string(),
    bron: z.string(),
    geregistreerdOp: z.string(),
  })
  .strict();
const GEDEELDE_PARAMETERS = {
  drempelbedrag: parameterSchema,
  'vrijgesteld percentage': parameterSchema,
  draagkrachtpercentage: parameterSchema,
  draagkrachtperiode: parameterSchema,
  'drempelbedrag toepassen': parameterSchema,
  'eigen drempelbedrag': parameterSchema.nullable(),
};
const opgegevenSchema = z.object({ bedrag: centenSchema, herkomst: z.string() }).strict();

export const bijstandsberekeningSchema = z
  .object({
    /** De versie van de rekenregels. */
    regels: z.string(),
    invoer: z
      .object({
        maandinkomen: centenSchema,
        vermogen: z.discriminatedUnion('bovenDeGrens', [
          z.object({ bovenDeGrens: z.literal(false), getoondeGrens: centenSchema }).strict(),
          z.object({ bovenDeGrens: z.literal(true), bedrag: centenSchema }).strict(),
        ]),
        noodzakelijkeKosten: centenSchema,
        andereKosten: z.array(opgegevenSchema),
        eerdereKosten: opgegevenSchema.nullable(),
        /** Waarom de inwoner om een lagere draagkracht vraagt dan voor de lopende periode is vastgesteld. */
        verlaging: z.string().nullable(),
      })
      .strict(),
    /** Met de norm en de vermogensgrens van een alleenstaande, of die van een stel (R-099). */
    parameters: z.union([
      z
        .object({
          'norm alleenstaande': parameterSchema,
          'vermogensgrens alleenstaande': parameterSchema,
          ...GEDEELDE_PARAMETERS,
        })
        .strict(),
      z
        .object({
          'norm gehuwden': parameterSchema,
          'vermogensgrens gehuwden': parameterSchema,
          ...GEDEELDE_PARAMETERS,
        })
        .strict(),
    ]),
    periode: z.object({ begin: z.string(), einde: z.string() }).strict(),
    /** Wat eerdere besluiten voor deze periode vaststelden en verbruikten; null als de aanvraag een nieuwe opent. */
    lopend: z
      .object({
        begin: z.string(),
        einde: z.string(),
        vaststelling: z.number().int().positive(),
        bedrag: centenSchema,
        verbruikt: centenSchema,
      })
      .strict()
      .nullable(),
    stappen: z
      .object({
        uitVermogen: centenSchema,
        vrijgesteldInkomenInTienduizendsten: z.number().int(),
        inkomenDaarbovenInTienduizendsten: z.number().int(),
        /** In centen, met de cijfers achter de punt die bij het afronden vervallen. */
        uitInkomenVoorAfronden: z.string(),
        uitInkomen: centenSchema,
      })
      .strict(),
    /** Wat de gegevens van nu geven; `geldendeDraagkracht` telt. */
    draagkracht: centenSchema,
    geldendeDraagkracht: centenSchema,
    draagkrachtNogOver: centenSchema,
    zelfTeDragen: centenSchema,
    bijstand: centenSchema,
    drempel: z.union([
      z.object({ uitkomst: z.literal('niet toegepast') }).strict(),
      z
        .object({
          uitkomst: z.enum(['erboven', 'eerdere kosten nodig', 'weigeren kan']),
          drempelbedrag: centenSchema,
        })
        .strict(),
    ]),
  })
  .strict();

export const berekeningBijAanvraagSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** 0 als er nog niets is vastgelegd. */
    volgnummer: z.number().int().nonnegative(),
    vastgelegdOp: z.string().nullable(),
    berekening: bijstandsberekeningSchema.nullable(),
    /** Er is daarna iets veranderd; de vastgelegde berekening blijft zoals ze is. */
    verouderd: z.boolean(),
    /** Een ander besluit verbruikte daarna draagkracht: dit is er nu nog over. */
    draagkrachtNu: centenSchema.nullable(),
    /** Alleen uit aanvragen die deze consulent zelf mag zien; de berekening noemt het totaal. */
    eerderVerbruik: z.array(
      z
        .object({
          aanvraag: z.string(),
          zaaknummer: z.string(),
          bedrag: centenSchema,
          /** Null voor de kosten van die aanvraag zelf. */
          herkomst: z.string().nullable(),
        })
        .strict(),
    ),
    zaakkop: bijstandszaakkopSchema,
  })
  .strict();

/** Rekenen op proef; ontbreekt er iets, dan zegt `soort` wat. */
export const proefberekeningSchema = z.discriminatedUnion('soort', [
  z.object({ soort: z.literal('berekend'), berekening: bijstandsberekeningSchema }).strict(),
  z
    .object({
      soort: z.literal('feiten ontbreken'),
      feiten: z.array(z.enum(['eigen bijdrage', 'inkomen', 'vermogen', 'leefvorm', 'toestemming partner'])),
    })
    .strict(),
  z
    .object({ soort: z.literal('parameters ontbreken'), dag: z.string(), namen: z.array(z.enum(REKENPARAMETERS)) })
    .strict(),
  z.object({ soort: z.literal('eigen drempelbedrag te hoog'), dag: z.string() }).strict(),
  z.object({ soort: z.literal('geen rekenregels'), dag: z.string() }).strict(),
  z.object({ soort: z.literal('vermogen opnieuw vragen'), grens: centenSchema }).strict(),
  z.object({ soort: z.literal('andere draagkrachtperiode') }).strict(),
]);

export type Bijstandsberekening = z.infer<typeof bijstandsberekeningSchema>;
export type BerekeningBijAanvraag = z.infer<typeof berekeningBijAanvraagSchema>;
export type Proefberekening = z.infer<typeof proefberekeningSchema>;

/** Wat de consulent zelf opgeeft; al het andere komt uit de vastgelegde gegevens. */
export type Rekenopgave = Pick<Bijstandsberekening['invoer'], 'andereKosten' | 'eerdereKosten' | 'verlaging'>;

/** Bij elke vastlegging: het hoogste volgnummer dat het scherm toonde, en wanneer de gemeente het wist. */
export interface Vastlegging {
  gezien: number;
  bekendOp: string;
  vervangt: number | null;
}

export type NieuwFeit = Vastlegging & {
  geldtVanaf: string;
  waarde:
    | { soort: 'inkomen'; bedrag: number; overDrieMaanden?: true }
    | { soort: 'vermogen'; getoondeGrens: number; bedrag: number | null }
    | { soort: 'leefvorm'; leefvorm: (typeof LEEFVORMEN)[number] }
    | { soort: 'toestemming partner'; toestemming: (typeof ANTWOORDEN)[number] };
};

export type NieuwRaadsbesluit = Vastlegging & {
  eigenBijdrage: number;
  besluit: Pick<Raadsbesluit, 'datum' | 'kenmerk' | 'soort' | 'verlaging' | 'ontvangenDoorAdvocaat'>;
};

const pad = (aanvraag: string, deel: string) => `${bijstandsaanvraagPad(aanvraag)}/${deel}`;

async function haalOf404<T>(adres: string, schema: z.ZodType<T>): Promise<T | undefined> {
  const antwoord = await haal(adres);
  return antwoord.status === 404 ? undefined : json(antwoord, schema);
}

/** De laatste versie met de gegevens; undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export const haalBijstandsbeoordeling = (aanvraag: string): Promise<Bijstandsbeoordeling | undefined> =>
  haalOf404(pad(aanvraag, 'beoordeling'), bijstandsbeoordelingSchema);

type Beoordeeld = Promise<Handeling<Bijstandsbeoordeling>>;

/** Een nieuwe versie; `versie` is de versie die het scherm toonde. Onvolledig mag. */
export const slaBijstandsbeoordelingOp = (
  aanvraag: string,
  versie: number,
  antwoorden: Bijstandsantwoorden,
): Beoordeeld =>
  stuurHandeling('PUT', pad(aanvraag, 'beoordeling'), { versie, ...antwoorden }, bijstandsbeoordelingSchema);

/** Een inkomen, vermogen of leefvorm. */
export const legFeitVast = (aanvraag: string, feit: NieuwFeit): Beoordeeld =>
  stuurHandeling('POST', pad(aanvraag, 'feiten'), feit, bijstandsbeoordelingSchema);

export const legRaadsbesluitVast = (aanvraag: string, besluit: NieuwRaadsbesluit): Beoordeeld =>
  stuurHandeling('POST', pad(aanvraag, 'raadsbesluit'), besluit, bijstandsbeoordelingSchema);

/** De inwoner meldde zich al vóór de aanvraag (R-060). */
export const legMeldingVast = (aanvraag: string, melding: { gemeldOp: string; reden: string }): Beoordeeld =>
  stuurHandeling('POST', pad(aanvraag, 'melding'), melding, bijstandsbeoordelingSchema);

/** De laatst vastgelegde berekening; undefined bij een 404. */
export const haalBerekening = (aanvraag: string): Promise<BerekeningBijAanvraag | undefined> =>
  haalOf404(pad(aanvraag, 'berekening'), berekeningBijAanvraagSchema);

/** Rekent en legt niets vast. */
export const rekenOpProef = (aanvraag: string, opgave: Rekenopgave): Promise<Handeling<Proefberekening>> =>
  stuurHandeling('POST', pad(aanvraag, 'proefberekening'), opgave, proefberekeningSchema);

/** Legt vast wat de proefberekening op het scherm toonde; `bijstand` is dat bedrag. */
export const legBerekeningVast = (
  aanvraag: string,
  invoer: Rekenopgave & { gezien: number; bijstand: number },
): Promise<Handeling<BerekeningBijAanvraag>> =>
  stuurHandeling('POST', pad(aanvraag, 'berekening'), invoer, berekeningBijAanvraagSchema);

/** Eén keer per aanvraag (R-063); de beslistermijn staat stil vanaf morgen. */
export const vraagOmStukken = (
  aanvraag: string,
  invoer: { stukken: readonly Aanvulstuk[]; uiterlijk: string },
): Promise<Handeling<Aanvulling>> => stuurHandeling('POST', pad(aanvraag, 'aanvulling'), invoer, aanvullingSchema);

/** Een gevraagd stuk dat per post of aan de balie kwam. */
export const legOntvangstVast = (
  aanvraag: string,
  invoer: { soort: Aanvulstuk; ontvangenOp: string },
): Promise<Handeling<Aanvulling>> => stuurHandeling('POST', pad(aanvraag, 'ontvangst'), invoer, aanvullingSchema);
