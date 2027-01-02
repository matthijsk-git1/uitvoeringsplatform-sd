import { z } from 'zod';
import { CSRF, json } from './basis';
import {
  type Herverdeelinvoer,
  type Herverdeling,
  stuurNaarTeam,
  stuurToewijzing,
  type Teamoverdracht,
} from './herverdelen';
import { intrekwegSchema } from './intrekking';
import { jeugdwegSchema, verwijzingSchema } from './verwijzing';
import { anderTeamSchema, collegaSchema, type MijnTeams } from './mijn-teams';
import { zaakverwijzingSchema } from './zaakverwijzing';
import { haal } from '../sessie';

// Jeugd in de werkplek (R-041 van jeugd, ADR-0042; de routes onder `/api/jeugd/`). De schema's volgen precies de vaste
// velden van de API (`JEUGDWERK_VELDEN` en `JEUGDZAAK_VELDEN` in apps/api/src/jeugd/application/jeugdzaken-behandelen.ts,
// `JEUGDTEAM_VELDEN` in jeugdwerk-verdelen.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop.
// De stand en de beslisdatum komen uit de API; de werkplek rekent niets uit.

/** De uiterste beslisdatum met uitleg (R-038 van jeugd); null als ze niet te berekenen is (ADR-0015). */
export const beslissingSchema = z
  .object({
    einddatum: z.string().nullable(),
    uitleg: z.string(),
    /** De gemeente wacht op een aanvulling (R-094 van jeugd): er is dan nog geen einddatum. */
    staatStil: z.boolean(),
  })
  .strict();
// De vaste waarden hieronder zijn die van de API; `jeugdeisen.test.ts` legt ze ernaast (ADR-0028).
export const JEUGDSTANDEN = ['nog niet toegewezen', 'toegewezen', 'in behandeling', 'gesloten'] as const;
const standSchema = z.enum(JEUGDSTANDEN);
/** Hoe ver het besluit is (R-043 van jeugd). */
export const BESLUITSTANDEN = [
  'geen concept',
  'concept',
  'wacht op vaststellen',
  'teruggestuurd',
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
  'ingetrokken',
  'doorgestuurd',
  'gesloten',
] as const;
export const besluitstandSchema = z.enum(BESLUITSTANDEN);
/** Een taak over de toewijzing noemt meteen waarom (R-044 en R-045 van jeugd; `TOEWIJZINGSREDENEN` in de API). */
export const TOEWIJZINGSTAKEN = [
  'toewijzing: afgekeurd',
  'toewijzing: uitgebleven',
  'toewijzing: contactgegeven beoordelen',
  'toewijzing: niet via het berichtenverkeer',
  'toewijzing: bericht niet geldig',
] as const;
/** Het bericht wacht nog en het systeem probeert het zelf: deze taken gaan vanzelf weg (R-044 van jeugd). */
export const TAKEN_DIE_VANZELF_VERDWIJNEN = [
  'toewijzing: niet verzonden',
  'toewijzing: gezagsdrager veranderd',
  'toewijzing: bron niet bereikbaar',
] as const;
/** De taken die een oordeel vragen: die sluit de consulent zelf af (R-039 en R-043 tot en met R-046 van jeugd). */
export const AF_TE_SLUITEN_TAKEN = [
  'bevoegdheid veranderd',
  'bekendmaking aan de andere ouder',
  ...TOEWIJZINGSTAKEN,
  'retourbericht na sluiten',
] as const;
/** Wat er voor de consulent openstaat (R-039, R-040, R-043 en R-044 van jeugd); de API leidt het af. */
export const JEUGDTAKEN = [
  'andere ouder',
  'kind twaalf geworden',
  'besluit teruggestuurd',
  'besluit opnieuw aanbieden',
  'besluit versturen',
  'gezag vaststellen',
  'blokkade bij een ouder',
  'buiten het platform afhandelen',
  ...TAKEN_DIE_VANZELF_VERDWIJNEN,
  ...AF_TE_SLUITEN_TAKEN,
] as const;
const taakSchema = z.enum(JEUGDTAKEN);

/** De keuzes bij het vastleggen (`apps/api/src/jeugd/domain/andere-ouder.ts` en `blokkade.ts`); de API toetst ze. */
export const ANDERE_OUDER_UITKOMSTEN = ['geen bezwaar gebleken', 'bezwaar', 'niet bereikt'] as const;
export const CONTACTMANIEREN = ['telefoon', 'gesprek', 'brief', 'e-mail'] as const;
export const BLOKKADEREDENEN = ['uitspraak nog niet in de bron', 'onduidelijk wie het gezag heeft'] as const;
/** R-047 van jeugd (`apps/api/src/jeugd/domain/woonplaats.ts`), de gronden in de volgorde van de wet. */
export const WOONPLAATS_UITKOMSTEN = ['in deze gemeente', 'in een andere gemeente'] as const;
export const WOONPLAATS_GRONDEN = [
  'woonadres',
  'woonadres voor het verblijf',
  'inschrijving van de moeder bij de geboorte',
  'werkelijk verblijf',
] as const;

/** Hoe de beslistermijn ervoor staat (R-038 van jeugd); null als er geen loopt of de einddatum niet te berekenen is. */
const lopendeTermijnSchema = z
  .object({
    status: z.enum(['ruim', 'let op', 'vandaag', 'verstreken', 'staat stil']),
    /** Null zolang de termijn stilstaat (R-094 van jeugd). */
    resterendeDagen: z.number().int().nullable(),
  })
  .strict()
  .nullable();

/** Op wie een aanvraag wacht (R-041 van jeugd, AUD-065); de API leidt het af. */
export const JEUGD_WACHT_OP = ['consulent', 'besluitvormer', 'aanbieder', 'inwoner', 'teamleider'] as const;
const wachtOpSchema = z.enum(JEUGD_WACHT_OP);

const jeugdwerkregelSchema = z
  .object({
    id: z.string(),
    /** Het nummer waaronder ouder en gemeente de zaak kennen (R-051 van wmo-melding); alleen om te tonen. */
    zaaknummer: z.string(),
    /** Hoe de zaak begon (R-111 van jeugd). */
    weg: jeugdwegSchema,
    datumVanOntvangst: z.string(),
    voorziening: z.string(),
    beslissing: beslissingSchema,
    termijn: lopendeTermijnSchema,
    stand: standSchema,
    besluit: besluitstandSchema,
    taken: z.array(taakSchema),
    wachtOp: wachtOpSchema,
  })
  .strict();
export const jeugdwerkvoorraadSchema = z.array(jeugdwerkregelSchema);

// Wat over het kind, het gezag en de woonplaats is vastgelegd: de consulent en de jeugdbesluitvormer zien hetzelfde.
export const kindSchema = z.object({ naam: z.string(), leeftijd: z.number().nullable() }).strict();
export const aanvragerSchema = z.object({ naam: z.string() }).strict();
export const GEZAGSANTWOORDEN = [
  'eenhoofdig ouderlijk gezag',
  'gezamenlijk ouderlijk gezag',
  'gezamenlijk gezag',
  'voogdij',
  'niet te bepalen',
  'tijdelijk geen gezag',
] as const;
/** Het laatste antwoord van de gezagsbron over de aanvrager; null als de bron nog nooit antwoordde. */
export const gezagSchema = z
  .object({
    antwoord: z.enum(GEZAGSANTWOORDEN),
    /** Zei de bron erbij dat het gezag in onderzoek is? Dan mag de ouder in het portaal nu niets (R-039). */
    inOnderzoek: z.boolean(),
    op: z.string(),
  })
  .strict()
  .nullable();
/** Waarom vaststellen niet kan (R-040 en R-047 van jeugd). */
export const REDENEN_ANDERE_OUDER = [
  'andere ouder niet vastgelegd',
  'andere ouder niet bereikt',
  'bezwaar van de andere ouder',
] as const;
export const REDENEN_WOONPLAATS = [
  'woonplaats niet vastgelegd',
  'woonplaats in een andere gemeente',
  'grond past niet bij de woonplaats',
] as const;
export const andereOuderSchema = z
  .object({
    nodig: z.boolean(),
    houdtTegen: z.enum(REDENEN_ANDERE_OUDER).nullable(),
    /** De nieuwste eerst; de nieuwste geldt. */
    uitkomsten: z.array(
      z
        .object({
          uitkomst: z.enum(ANDERE_OUDER_UITKOMSTEN),
          dag: z.string(),
          manier: z.enum(CONTACTMANIEREN),
          vastgelegdOp: z.string(),
        })
        .strict(),
    ),
  })
  .strict();
export const woonplaatsSchema = z
  .object({
    houdtTegen: z.enum(REDENEN_WOONPLAATS).nullable(),
    vastgelegd: z
      .object({
        uitkomst: z.enum(WOONPLAATS_UITKOMSTEN),
        grond: z.enum(WOONPLAATS_GRONDEN),
        vastgelegdOp: z.string(),
      })
      .strict()
      .nullable(),
  })
  .strict();

export const TOEWIJZINGSSTANDEN = [
  'geen bericht',
  'klaargezet',
  'verzonden',
  'geaccepteerd',
  'afgekeurd',
  'uitgebleven',
  'ingetrokken',
] as const;
/** Hoe het met de hulp verder gaat als de toewijzing niet als bericht slaagde (`AFRONDINGSUITKOMSTEN` in de API). */
export const AFRONDINGSUITKOMSTEN = ['hulp op een andere manier toegewezen', 'hulp gaat niet door', 'anders'] as const;
export const TOELICHTING_MAX = 500;
/** Waarom er een bericht aan de aanbieder is (R-044 en R-045 van jeugd). */
export const BERICHTAANLEIDINGEN = ['bekendmaking', 'opnieuw versturen'] as const;
const toewijzingsstandSchema = z.enum(TOEWIJZINGSSTANDEN);
/** De toewijzing aan de aanbieder na het bekendmaken (R-044 en R-045 van jeugd); niets uit het bericht zelf. */
const toewijzingSchema = z
  .object({
    toewijzingsnummer: z.number().int(),
    aanbieder: z.string(),
    stand: toewijzingsstandSchema,
    redenNietViaBerichtenverkeer: z.string().nullable(),
    magOpnieuwVersturen: z.boolean(),
    magZelfAfronden: z.boolean(),
    /** Bij elke taak over de toewijzing die de consulent afsloot; de nieuwste eerst. */
    afrondingen: z.array(
      z
        .object({
          reden: z.string(),
          uitkomst: z.enum(AFRONDINGSUITKOMSTEN),
          toelichting: z.string(),
          vastgelegdOp: z.string(),
        })
        .strict(),
    ),
    /** De nieuwste eerst. */
    berichten: z.array(
      z
        .object({
          aanleiding: z.enum(BERICHTAANLEIDINGEN),
          gemaaktOp: z.string(),
          stand: toewijzingsstandSchema,
          retourcodes: z.array(z.string()),
          /** Wanneer de laatste poging begon waarvan niet vaststaat of het bericht aankwam (AUD-044), of null. */
          uitkomstOnbekendOp: z.string().nullable(),
        })
        .strict(),
    ),
  })
  .strict();

/** Wat het sluiten van een dossier tegenhoudt (`DOSSIERPUNTEN` in de API). */
export const DOSSIERPUNTEN = [
  'besluit niet bekendgemaakt',
  'toewijzing onderweg',
  'mail niet verstuurd',
  'open taak',
] as const;
const dossierpuntSchema = z.enum(DOSSIERPUNTEN);
/** Hoe het met het dossier staat (R-046 van jeugd): wat het sluiten tegenhoudt, en na het sluiten hoe lang het blijft. */
const dossierSchema = z
  .object({
    geslotenOp: z.string().nullable(),
    openstaand: z.array(dossierpuntSchema),
    bezwaarTot: z.string().nullable(),
    /** Null zolang het dossier open is; `geen categorie` als de gemeente er geen heeft ingericht, of na het intrekken. */
    bewaring: z
      .union([
        z
          .object({
            categorie: z.object({ nummer: z.string(), omschrijving: z.string() }).strict(),
            grondslag: z.string(),
            bewaartermijnJaren: z.number().int(),
            laatsteWijziging: z.string(),
            /** Null als niet vastligt tot wanneer de hulp is toegekend. */
            vroegsteDagVanVernietigen: z.string().nullable(),
          })
          .strict(),
        z.literal('geen categorie'),
      ])
      .nullable(),
  })
  .strict();

/** Eén aanvraag met de inhoud, voor de jeugdconsulent bij wie ze ligt. Nooit een BSN, en de verjaardag alleen in het jaar voor de twaalfde. */
export const jeugdzaakSchema = jeugdwerkregelSchema
  .extend({
    /** Null na een verwijzing: dan staat er een verzoek van een aanbieder (R-111 van jeugd). */
    hulpvraag: z.string().nullable(),
    verwijzing: verwijzingSchema.nullable(),
    kind: kindSchema.extend({ wordtTwaalfOp: z.string().nullable() }).strict(),
    /** Null na een verwijzing. */
    aanvrager: aanvragerSchema.nullable(),
    instemmingPortaal: z.boolean(),
    gezag: gezagSchema,
    andereOuder: andereOuderSchema,
    blokkade: z
      .object({ reden: z.enum(BLOKKADEREDENEN), sinds: z.string() })
      .strict()
      .nullable(),
    /** De ouder trok de aanvraag in (R-049 van jeugd); het kanaal is dat van de bevestiging. */
    intrekking: z
      .object({
        ingetrokkenOp: z.string(),
        weg: intrekwegSchema,
        vastgelegdOp: z.string(),
        kanaal: z.enum(['portaal', 'post']),
      })
      .strict()
      .nullable(),
    woonplaats: woonplaatsSchema,
    toewijzing: toewijzingSchema.nullable(),
    dossier: dossierSchema,
  })
  .strict();

/** De kop bij de beoordeling, de documenten en het besluit (`JEUGDZAAKKOP_VELDEN` in de API; R-041 van jeugd). */
export const jeugdzaakkopSchema = z
  .object({
    kind: kindSchema.strict(),
    /** Null na een verwijzing (R-111 van jeugd): daaraan ziet de kop hoe de zaak begon. */
    aanvrager: aanvragerSchema.nullable(),
    stand: standSchema,
    termijn: lopendeTermijnSchema,
  })
  .strict();
export type Jeugdzaakkop = z.infer<typeof jeugdzaakkopSchema>;

const jeugdteamregelSchema = z
  .object({
    id: z.string(),
    zaaknummer: z.string(),
    weg: jeugdwegSchema,
    datumVanOntvangst: z.string(),
    beslissing: beslissingSchema,
    termijn: lopendeTermijnSchema,
    stand: standSchema,
    bekendgemaakt: z.boolean(),
    wachtOp: wachtOpSchema,
    consulent: z.string().nullable(),
  })
  .strict();

/** De eigen Jeugdteams met hun consulenten en aanvragen, zonder de inhoud. */
export const jeugdteamsSchema = z.array(
  z
    .object({
      id: z.string(),
      naam: z.string(),
      consulenten: z.array(collegaSchema),
      /** De andere Jeugdteams met een teamleider: daar kan een aanvraag heen (R-041, AUD-017). */
      andereTeams: z.array(anderTeamSchema),
      aanvragen: z.array(jeugdteamregelSchema),
      /** De aanvragen waarbij de e-mail over een bericht na 48 uur nog niet weg is; alleen het ID en het zaaknummer. */
      emailNietVerstuurd: z.array(zaakverwijzingSchema),
    })
    .strict(),
);

/** De eigen Jeugdteams met de consulenten, zonder de aanvragen (`GET /api/jeugd/mijn-teams`): voor werk overdragen (AUD-069). */
export const mijnJeugdteamsSchema = z.array(
  z.object({ id: z.string(), naam: z.string(), consulenten: z.array(collegaSchema) }).strict(),
);
export type MijnJeugdteams = z.infer<typeof mijnJeugdteamsSchema>;

export const jeugdToegewezenSchema = z.object({ id: z.string(), consulent: z.string() }).strict();
export const jeugdNaarTeamSchema = z.object({ id: z.string(), team: z.string() }).strict();

export type Jeugdwerkvoorraad = z.infer<typeof jeugdwerkvoorraadSchema>;
export type Jeugdzaak = z.infer<typeof jeugdzaakSchema>;
export type Jeugdteams = z.infer<typeof jeugdteamsSchema>;
export type Jeugdteam = Jeugdteams[number];
export type JeugdToegewezen = z.infer<typeof jeugdToegewezenSchema>;

export type Jeugdtoewijzing = z.infer<typeof toewijzingSchema>;
export type Jeugddossier = Jeugdzaak['dossier'];
export type Jeugdtaak = Jeugdzaak['taken'][number];
export type Besluitstand = Jeugdzaak['besluit'];

/** Vastgesteld is vast, ook als het besluit nog op de post moet. */
export const isVastgesteld = (besluit: Besluitstand): boolean =>
  besluit === 'vastgesteld, nog te versturen' || besluit === 'bekendgemaakt';

/** Er komt geen besluit: de ouder trok de aanvraag in (R-049), of de gemeente stuurde haar door of sloot de zaak (R-095, R-096). */
export const eindigdeZonderBesluit = (besluit: Besluitstand): boolean =>
  besluit === 'ingetrokken' || besluit === 'doorgestuurd' || besluit === 'gesloten';

/** Kan er nog een besluit komen? */
export const wachtOpBesluit = ({ besluit }: Pick<Jeugdzaak, 'besluit'>): boolean =>
  !eindigdeZonderBesluit(besluit) && !isVastgesteld(besluit);

/** Het adres van het scherm met het overzicht; een onderdeel komt erachter. */
export const jeugdaanvraagscherm = (id: string): string => `/jeugd/aanvragen/${encodeURIComponent(id)}`;

export const jeugdaanvraagPad = (id: string): string => `/api/jeugd/aanvragen/${encodeURIComponent(id)}`;

/** De eigen aanvragen; een auditregel per aanvraag met het doel `jeugdhulp beoordelen`. */
export async function haalJeugdwerkvoorraad(): Promise<Jeugdwerkvoorraad> {
  return json(await haal('/api/jeugd/werkvoorraad'), jeugdwerkvoorraadSchema);
}

/** Eén aanvraag; undefined als ze niet bestaat of niet aan jou is toegewezen (404). */
export async function haalJeugdzaak(id: string): Promise<Jeugdzaak | undefined> {
  const antwoord = await haal(jeugdaanvraagPad(id));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, jeugdzaakSchema);
}

/** Pakt een aanvraag op en geeft de tekst voor de gebruiker. */
export async function pakJeugdaanvraagOp({ id, zaaknummer }: Pick<Jeugdzaak, 'id' | 'zaaknummer'>): Promise<string> {
  const status = await haal(`${jeugdaanvraagPad(id)}/oppakken`, { method: 'POST', headers: CSRF }).then(
    (antwoord) => antwoord.status,
    () => 0,
  );
  if (status === 200) return `Aanvraag ${zaaknummer} is opgepakt en staat nu in behandeling.`;
  if (status === 404) return `Aanvraag ${zaaknummer} is niet (meer) aan jou toegewezen.`;
  return `Oppakken van aanvraag ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}

/** De eigen Jeugdteams; een auditregel per team en per aanvraag met het doel `jeugd werk verdelen`. */
export async function haalJeugdteams(): Promise<Jeugdteams> {
  return json(await haal('/api/jeugd/teams'), jeugdteamsSchema);
}

/** De eigen Jeugdteams in de vorm van `GET /api/mijn-teams`; een auditregel per team met het doel `jeugd werk verdelen`. */
export async function haalMijnJeugdteams(): Promise<MijnTeams> {
  const teams = await json(await haal('/api/jeugd/mijn-teams'), mijnJeugdteamsSchema);
  return { teams: teams.map((team) => ({ ...team, andereTeams: [] })) };
}

/** Wijst een aanvraag toe, of herverdeelt haar met een reden. */
export const wijsJeugdaanvraagToe = (id: string, invoer: Herverdeelinvoer): Promise<Herverdeling> =>
  stuurToewijzing(`${jeugdaanvraagPad(id)}/toewijzen`, invoer, jeugdToegewezenSchema);

/** Brengt een aanvraag naar een ander Jeugdteam. */
export const jeugdaanvraagNaarTeam = (id: string, invoer: Herverdeelinvoer): Promise<Teamoverdracht> =>
  stuurNaarTeam(`${jeugdaanvraagPad(id)}/ander-team`, invoer, jeugdNaarTeamSchema);
