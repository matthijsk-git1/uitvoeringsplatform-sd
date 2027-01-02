import { z } from 'zod';
import { CSRF, json } from './basis';
import { MEDIATYPES } from './documentinhoud';
import { type Herverdeelinvoer, type Herverdeling, stuurToewijzing } from './herverdelen';
import { collegaSchema } from './mijn-teams';
import { zaakverwijzingSchema } from './zaakverwijzing';
import { haal } from '../sessie';

// Bijzondere bijstand in de werkplek (R-063 en R-072 van inkomen, ADR-0050; de routes onder `/api/inkomen/`). De schema's volgen precies de vaste
// velden van de API (`BIJSTANDSWERK_VELDEN` en `BIJSTANDSZAAK_VELDEN` in apps/api/src/inkomen/application/voortgang.ts en bijstand-behandelen.ts,
// `INKOMENSTEAM_VELDEN` in inkomenswerk-verdelen.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop. Alle bedragen zijn hele
// centen. De werkplek rekent niets uit.

/** De uiterste beslisdatum (R-061 van inkomen); `staatStil` zolang de gemeente op stukken wacht. */
const beslissingSchema = z.object({ einddatum: z.string(), uitleg: z.string(), staatStil: z.boolean() }).strict();

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const BIJSTANDSSTANDEN = ['nog niet toegewezen', 'toegewezen', 'in behandeling'] as const;
export const REDENEN_BUITEN_DE_ROUTE = [
  'niet alleenstaand',
  'jonger dan 21',
  'pensioenleeftijd',
  'leeftijd niet te bepalen',
  'kantoor vraagt betaling',
  'partner jonger dan 21',
  'partner pensioenleeftijd',
  'leeftijd partner niet te bepalen',
  'zaak tussen partners',
  'eerst een gesprek',
  'andere draagkrachtperiode',
  'leefvorm past niet bij partner',
  'partner stemt niet in',
] as const;
export const LEEFVORMEN = ['alleen', 'met partner', 'met kind', 'met anderen'] as const;
/** Hoe de aanvraag binnenkwam (R-097). */
export const AANVRAAGWEGEN = ['portaal', 'post', 'balie'] as const;
/** Wat de inwoner nog moet opgeven als een aanvraag op papier het niet zei (R-097), en het antwoord van de partner (R-098). */
export const OPGAVEN = [
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
] as const;
/** Waar de consulent vóór het besluit om kan vragen (R-063). */
export const AANVULSTUKKEN = [
  'besluit van de Raad',
  'bewijs van inkomen',
  'nota van de advocaat',
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
] as const;
/** Wat er na een toekenning nog bij kan (V-I34). */
export const STUKKEN_NA_BESLUIT = ['besluit van de Raad', 'bewijs van teruggave'] as const;
export const DOCUMENTSOORTEN = [
  'besluit van de Raad',
  'bewijs van inkomen',
  'nota van de advocaat',
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
  'aanvraag op papier',
  'bewijs van teruggave',
] as const;
export const AANVULSTANDEN = ['wacht', 'compleet', 'termijn verstreken'] as const;
export const BESLUITSTANDEN = [
  'geen concept',
  'concept',
  'wacht op vaststellen',
  'teruggestuurd',
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
] as const;

/** Op wie een aanvraag wacht (R-072); de API leidt het af. */
export const BIJSTAND_WACHT_OP = [
  'consulent',
  'inwoner',
  'besluitvormer',
  'uitkeringsadministrateur',
  'teamleider',
] as const;

const standSchema = z.enum(BIJSTANDSSTANDEN);
const documentsoortSchema = z.enum(DOCUMENTSOORTEN);
export const aanvulstukSchema = z.enum(AANVULSTUKKEN);
export const centenSchema = z.number().int();

const werkregelSchema = z
  .object({
    id: z.string(),
    /** Het nummer waaronder inwoner en gemeente de zaak kennen (R-051 van wmo-melding); alleen om te tonen. */
    zaaknummer: z.string(),
    datumVanOntvangst: z.string(),
    beslissing: beslissingSchema,
    /** Hoe dringend het besluit is (R-061); null na het bekendmaken, en zolang de gemeente op stukken wacht. */
    termijn: z
      .object({ status: z.enum(['ruim', 'let op', 'vandaag', 'verstreken']), resterendeDagen: z.number().int() })
      .strict()
      .nullable(),
    stand: standSchema,
    /** Waarom een medewerker de aanvraag buiten het systeem behandelt (R-062); leeg als ze in de route past. */
    buitenDeRoute: z.array(z.enum(REDENEN_BUITEN_DE_ROUTE)),
    /** Hoe het met het besluit staat (R-068). */
    besluit: z.enum(BESLUITSTANDEN),
    /** De betaling kwam terug, of het financiële systeem weigerde het rekeningnummer (R-069). */
    rekeningnummerNodig: z.boolean(),
    /** Na de toekenning veranderde er iets aan de eigen bijdrage of de toevoeging, en er is nog iets te doen (R-070). */
    vervolgNodig: z.boolean(),
    /** Er staat al een maand niets meer open: het dossier kan dicht (R-071). */
    sluitenNodig: z.boolean(),
    wachtOp: z.enum(BIJSTAND_WACHT_OP),
  })
  .strict();
export const bijstandswerkvoorraadSchema = z.array(werkregelSchema);

/** Waar de consulent om vroeg (R-063), met de brief die de inwoner kreeg. */
export const aanvullingSchema = z
  .object({
    gevraagdOp: z.string(),
    uiterlijk: z.string(),
    stand: z.enum(AANVULSTANDEN),
    stukken: z.array(z.object({ soort: aanvulstukSchema, ontvangenOp: z.string().nullable() }).strict()),
    /** Staat de brief in het portaal, of stuurt de consulent haar per post? */
    viaPortaal: z.boolean(),
    brief: z
      .object({
        regel: z.string(),
        gevraagdOp: z.string(),
        uiterlijk: z.string(),
        stukken: z.array(z.object({ soort: aanvulstukSchema, uitleg: z.string() }).strict()),
        uitleg: z.array(z.string()),
        bronnen: z.array(z.string()),
      })
      .strict(),
  })
  .strict();

/** Eén aanvraag, voor de consulent bij wie ze ligt. Nooit een BSN of rekeningnummer. */
export const bijstandszaakSchema = werkregelSchema
  .extend({
    inwoner: z.object({ naam: z.string(), leeftijd: z.number().nullable() }).strict(),
    weg: z.enum(AANVRAAGWEGEN),
    /** Het kantoor van de advocaat die de brief stuurde; null als dat niet zo is. */
    kantoor: z.object({ naam: z.string(), wilBetaling: z.boolean() }).strict().nullable(),
    /** Wat de inwoner zelf invulde of schreef; null waar een brief niets zegt. */
    antwoorden: z
      .object({
        leefvorm: z.enum(LEEFVORMEN).nullable(),
        inkomensmaand: z.string().nullable(),
        maandinkomen: centenSchema.nullable(),
        /** Null als het vermogen niet bekend is. */
        getoondeGrens: centenSchema.nullable(),
        /** Null als het niet boven de getoonde grens ligt, of niet bekend is. */
        vermogen: centenSchema.nullable(),
      })
      .strict(),
    /** Wat een brief niet zei en de gemeente nog niet weet, en of de partner al antwoordde. */
    ontbrekendeOpgaven: z.array(z.enum(OPGAVEN)),
    instemmingPortaal: z.boolean(),
    documenten: z.array(
      z
        .object({
          id: z.string(),
          soort: documentsoortSchema,
          mediatype: z.enum(MEDIATYPES),
          grootte: z.number(),
          toegevoegdOp: z.string(),
        })
        .strict(),
    ),
    aanvulling: aanvullingSchema.nullable(),
    /** Wanneer het dossier werd gesloten; null zolang het open is (R-071). */
    geslotenOp: z.string().nullable(),
  })
  .strict();

/** De kop van de zaak bij elk onderdeel (R-072): dezelfde stand en termijn als op het overzicht. */
export const bijstandszaakkopSchema = werkregelSchema
  .pick({
    beslissing: true,
    termijn: true,
    stand: true,
    buitenDeRoute: true,
    besluit: true,
    rekeningnummerNodig: true,
    vervolgNodig: true,
    sluitenNodig: true,
  })
  .extend({ inwoner: z.object({ naam: z.string() }).strict() })
  .strict();

/** De eigen teams van Inkomen met hun consulenten en aanvragen, zonder inwoner, bedragen of reden. */
export const inkomensteamsSchema = z.array(
  z
    .object({
      id: z.string(),
      naam: z.string(),
      consulenten: z.array(collegaSchema),
      aanvragen: z.array(
        werkregelSchema
          .omit({
            buitenDeRoute: true,
            besluit: true,
            rekeningnummerNodig: true,
            vervolgNodig: true,
            sluitenNodig: true,
          })
          .extend({ consulent: z.string().nullable() })
          .strict(),
      ),
      emailNietVerstuurd: z.array(zaakverwijzingSchema),
    })
    .strict(),
);

export const inkomenToegewezenSchema = z.object({ id: z.string(), consulent: z.string() }).strict();

export type Bijstandswerkvoorraad = z.infer<typeof bijstandswerkvoorraadSchema>;
export type Bijstandszaak = z.infer<typeof bijstandszaakSchema>;
export type Bijstandszaakkop = z.infer<typeof bijstandszaakkopSchema>;
export type Bijstandsdocument = Bijstandszaak['documenten'][number];
export type Documentsoort = Bijstandsdocument['soort'];
export type Aanvulstuk = (typeof AANVULSTUKKEN)[number];
export type Opgave = (typeof OPGAVEN)[number];
export type StukNaBesluit = (typeof STUKKEN_NA_BESLUIT)[number];
export type Beslissing = Bijstandszaak['beslissing'];
export type Aanvulling = z.infer<typeof aanvullingSchema>;
export type Inkomensteams = z.infer<typeof inkomensteamsSchema>;
export type Inkomensteam = Inkomensteams[number];
export type InkomenToegewezen = z.infer<typeof inkomenToegewezenSchema>;

/** Het adres van de aanvraag in de werkplek. */
export const bijstandsaanvraagscherm = (id: string): string => `/bijstand/aanvragen/${encodeURIComponent(id)}`;

export const bijstandsaanvraagPad = (id: string): string => `/api/inkomen/aanvragen/${encodeURIComponent(id)}`;

/** Het adres van de inhoud; de API geeft hem altijd als bijlage. */
export const bijstandsdocumentAdres = (aanvraag: string, document: string): string =>
  `${bijstandsaanvraagPad(aanvraag)}/documenten/${encodeURIComponent(document)}`;

/** De eigen aanvragen; een auditregel per aanvraag met het doel `bijstand beoordelen`. */
export async function haalBijstandswerkvoorraad(): Promise<Bijstandswerkvoorraad> {
  return json(await haal('/api/inkomen/werkvoorraad'), bijstandswerkvoorraadSchema);
}

/** Eén aanvraag; undefined als ze niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBijstandszaak(id: string): Promise<Bijstandszaak | undefined> {
  const antwoord = await haal(bijstandsaanvraagPad(id));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, bijstandszaakSchema);
}

/** Pakt een aanvraag op en geeft de tekst voor de gebruiker. */
export async function pakBijstandsaanvraagOp({
  id,
  zaaknummer,
}: Pick<Bijstandszaak, 'id' | 'zaaknummer'>): Promise<string> {
  const status = await haal(`${bijstandsaanvraagPad(id)}/oppakken`, { method: 'POST', headers: CSRF }).then(
    (antwoord) => antwoord.status,
    () => 0,
  );
  if (status === 200) return `Aanvraag ${zaaknummer} is opgepakt en staat nu in behandeling.`;
  if (status === 404) return `Aanvraag ${zaaknummer} is niet (meer) aan jou toegewezen.`;
  return `Oppakken van aanvraag ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}

/** De eigen teams; een auditregel per team en per aanvraag met het doel `inkomen werk verdelen`. Naar een ander team kan nog niet. */
export async function haalInkomensteams(): Promise<(Inkomensteam & { andereTeams: [] })[]> {
  const teams = await json(await haal('/api/inkomen/teams'), inkomensteamsSchema);
  return teams.map((team) => ({ ...team, andereTeams: [] }));
}

/** Wijst een aanvraag toe, of herverdeelt haar met een reden. */
export const wijsBijstandsaanvraagToe = (id: string, invoer: Herverdeelinvoer): Promise<Herverdeling> =>
  stuurToewijzing(`${bijstandsaanvraagPad(id)}/toewijzen`, invoer, inkomenToegewezenSchema);
