import { z } from 'zod';
import { CSRF, json, opnieuwNa, redenVan422 } from './basis';
import { metPeildatum } from '../adres';
import { cliëntSchema } from './client';
import { zaakkopSchema } from './werkvoorraad';
import { haal } from '../sessie';

// Het verslag van het onderzoek (W4; R-012, R-014, ADR-0028): het concept lezen en opslaan, en delen met de inwoner
// (plan-werkplek-zaak-en-verslag.md, stap 2 en 3), en een correctieverzoek afhandelen: verwerken in een nieuwe versie
// of niet overnemen met een uitleg (R-017, stap 4).
// [A] De schema's blijven in de werkplek; gedeelde schema's in packages/ zijn stap 5.3 van het herstelplan.

const letterSchema = z.enum(['a', 'b', 'c', 'd', 'e', 'f', 'g']);

/** Een onderwerp zoals de API het geeft: de letter, de wettekst als uitleg en de stand (afgeleid in de API). */
const onderwerpSchema = z.object({
  letter: letterSchema,
  wettekst: z.string(),
  stand: z.enum(['ingevuld', 'niet van toepassing', 'leeg']),
  inhoud: z.string().nullable(),
  nietVanToepassingReden: z.string().nullable(),
  herkomst: z.string().nullable(),
});

/** De laatste reactie van de cliënt op een versie (R-015). */
const reactieSchema = z.object({
  verslag: z.enum(['klopt', 'klopt niet']),
  oplossing: z.enum(['eens', 'niet eens', 'niet opgegeven']),
  aanvraag: z.enum(['wil aanvragen', 'ziet af', 'niet opgegeven']),
  tijdstip: z.string(),
});

/** Een correctieverzoek bij een versie, met de afhandeling (R-017). */
const correctieverzoekSchema = z.object({
  id: z.string(),
  tekst: z.string(),
  ingediendOp: z.string(),
  status: z.enum(['open', 'verwerkt', 'niet overgenomen']),
  uitleg: z.string().nullable(),
  nieuweVersie: z.number().int().nullable(),
});

/** Een verstrekte versie (R-014); de laatste is `verstrekt`, eerdere zijn `vervangen`. */
const versieSchema = z.object({
  versie: z.number().int(),
  verstrektOp: z.string(),
  /** Het interne ID van de persoon aan wie is verstrekt: de cliënt. Het scherm toont het niet. */
  verstrektAan: z.string(),
  reactie: reactieSchema.nullable(),
  correctieverzoeken: z.array(correctieverzoekSchema),
  status: z.enum(['verstrekt', 'vervangen']),
});

/**
 * Het verslag voor de consulent (`GET` en `PUT /api/meldingen/:id/verslag`, `ConceptVoorDeConsulent` in de API):
 * altijd de zeven onderwerpen in de volgorde van de wet, ook als er nog geen verslag is.
 */
export const verslagSchema = z.object({
  melding: z.string(),
  zaaknummer: z.string(),
  cliënt: cliëntSchema,
  /** null als er nog geen verslag is. */
  verslag: z.string().nullable(),
  status: z.enum(['concept', 'verstrekt']),
  /** ISO-tijdstip van de laatste keer opslaan, of null. */
  conceptversie: z.number().int().positive().nullable(),
  bijgewerkt: z.string().nullable(),
  onderwerpen: z.array(onderwerpSchema),
  versies: z.array(versieSchema),
});

/** Alleen bij het ophalen: ook de stand en de termijn van de zaak, voor de kop (R-052). */
export const verslagMetKopSchema = verslagSchema.extend({ zaakkop: zaakkopSchema });

export type Verslag = z.infer<typeof verslagSchema>;
export type VerslagMetKop = z.infer<typeof verslagMetKopSchema>;
export type Onderwerp = Verslag['onderwerpen'][number];
export type Letter = Onderwerp['letter'];

/** Een onderwerp zoals het scherm het opslaat; de API toetst het (R-012). */
export interface OnderwerpInvoer {
  letter: Letter;
  inhoud: string;
  nietVanToepassing?: { reden: string };
  herkomst: string;
}

/** Het verslag; undefined als de melding niet bestaat of niet aan jou is toegewezen (404, ADR-0020). */
export async function haalVerslag(id: string, peildatum?: string): Promise<VerslagMetKop | undefined> {
  const antwoord = await haal(metPeildatum(`/api/meldingen/${encodeURIComponent(id)}/verslag`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, verslagMetKopSchema);
}

// Wat er veranderde tussen een versie en de versie ervoor (R-017; #273, B10). De API vergelijkt; het scherm toont.

const onderwerpinhoudSchema = z.object({
  inhoud: z.string().nullable(),
  nietVanToepassingReden: z.string().nullable(),
  herkomst: z.string().nullable(),
});

/** Het antwoord van `GET /api/meldingen/:id/verslag/versies/:versie/verschillen` (`VerschillenTussenVersies`). */
export const verschillenSchema = z.object({
  verslag: z.string(),
  versie: z.number().int(),
  vorigeVersie: z.number().int(),
  onderwerpen: z.array(
    z.discriminatedUnion('stand', [
      z.object({ letter: letterSchema, stand: z.literal('ongewijzigd') }),
      z.object({
        letter: letterSchema,
        stand: z.literal('gewijzigd'),
        vorige: onderwerpinhoudSchema,
        nieuwe: onderwerpinhoudSchema,
      }),
    ]),
  ),
});

export type Verschillen = z.infer<typeof verschillenSchema>;
export type Onderwerpinhoud = z.infer<typeof onderwerpinhoudSchema>;

export type VerschillenOphalen =
  | { uitkomst: 'gevonden'; verschillen: Verschillen }
  /** 404: niet (meer) aan jou toegewezen, of de versie is er niet. */
  | { uitkomst: 'niet gevonden' }
  | { uitkomst: 'sessie verlopen' }
  | { uitkomst: 'fout' };

/**
 * Haalt op wat er veranderde in deze versie ten opzichte van de vorige. Elke aanroep is één auditregel `raadplegen`
 * op het verslag (de inhoud van een vervangen versie lezen). Geeft de uitkomst, nooit een uitzondering.
 */
export async function haalVerschillen(id: string, versie: number): Promise<VerschillenOphalen> {
  try {
    const antwoord = await haal(`/api/meldingen/${encodeURIComponent(id)}/verslag/versies/${versie}/verschillen`);
    if (antwoord.status === 404) return { uitkomst: 'niet gevonden' };
    if (antwoord.status === 401) return { uitkomst: 'sessie verlopen' };
    return { uitkomst: 'gevonden', verschillen: await json(antwoord, verschillenSchema) };
  } catch {
    return { uitkomst: 'fout' };
  }
}

export type Opslaan =
  | { uitkomst: 'concept veranderd' }
  | { uitkomst: 'opgeslagen'; verslag: Verslag }
  | { uitkomst: 'niet gevonden' }
  /** 422: de API noemt in `message` wat er niet klopt, zoals `onderwerp a: reden ontbreekt`. */
  | { uitkomst: 'ongeldig'; reden: string | undefined }
  /** 503 met Retry-After: de melding is even bezet (ADR-0033, aanvulling 2026-11-14). */
  | { uitkomst: 'bezet' }
  /** 401 van de BFF: de sessie is verlopen; opnieuw inloggen helpt, opnieuw proberen niet. */
  | { uitkomst: 'sessie verlopen' }
  /** 400: de API nam de vorm niet aan, zoals een tekst boven de grens van het verzoek (Zod in de controller). */
  | { uitkomst: 'niet aangenomen' }
  /** 413: het verzoek is groter dan de BFF of de API aanneemt. */
  | { uitkomst: 'te groot' }
  | { uitkomst: 'fout' };

const weigeringSchema = z.object({ message: z.string() });

/**
 * Slaat het hele concept op: wat niet meegaat, wordt leeg (`PUT` vervangt). Eén auditregel per keer (R-012).
 * Geeft de uitkomst, nooit een uitzondering: de invoer blijft op het scherm staan.
 */
export async function slaConceptOp(
  id: string,
  onderwerpen: readonly OnderwerpInvoer[],
  conceptversie: number | null,
): Promise<Opslaan> {
  let antwoord: Response;
  try {
    antwoord = await haal(`/api/meldingen/${encodeURIComponent(id)}/verslag`, {
      method: 'PUT',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify({ onderwerpen, conceptversie }),
    });
  } catch {
    return { uitkomst: 'fout' };
  }
  if (antwoord.status === 409 && (await isConceptVeranderd(antwoord))) return { uitkomst: 'concept veranderd' };
  if (antwoord.status === 404 || antwoord.status === 403) return { uitkomst: 'niet gevonden' };
  if (antwoord.status === 503) return { uitkomst: 'bezet' };
  if (antwoord.status === 401) return { uitkomst: 'sessie verlopen' };
  if (antwoord.status === 400) return { uitkomst: 'niet aangenomen' };
  if (antwoord.status === 413) return { uitkomst: 'te groot' };
  if (antwoord.status === 422) {
    const lichaam = weigeringSchema.safeParse(await antwoord.json().catch(() => undefined));
    return { uitkomst: 'ongeldig', reden: lichaam.success ? lichaam.data.message : undefined };
  }
  try {
    return { uitkomst: 'opgeslagen', verslag: await json(antwoord, verslagSchema) };
  } catch {
    return { uitkomst: 'fout' };
  }
}

/** Het antwoord van `POST /api/meldingen/:id/verslag/verstrekken` (R-014): de nieuwe versie, `Verstrekt` in de API. */
export const verstrektSchema = z.object({
  verslag: z.string(),
  versie: z.number().int(),
  /** ISO-tijdstip waarop de versie in het portaal toegankelijk werd (B-007 art. 2:19 onder b). */
  verstrektOp: z.string(),
  /** Het interne ID van de cliënt. Het scherm toont het niet. */
  verstrektAan: z.string(),
});

export type Verstrekt = z.infer<typeof verstrektSchema>;

/**
 * Een 422 van verstrekken (ADR-0028, aanvulling 2026-11-14): naast de zin in `message` de reden als vaste waarde, en
 * bij een leeg onderwerp de lege letters in `leeg`. Het scherm leest de reden, nooit de zin (besluit 1 in het plan).
 */
export const nietGedeeldSchema = z.object({
  statusCode: z.literal(422),
  error: z.string(),
  message: z.string(),
  reden: z.string(),
  leeg: z.array(letterSchema).optional(),
  /** Bij `ongeldig onderwerp` van verwerken: het onderwerp dat niet klopt (ADR-0028, aanvulling 2026-12-04). */
  onderwerp: letterSchema.optional(),
});

export type Delen =
  | { uitkomst: 'gedeeld'; verstrekt: Verstrekt }
  /** 422: een of meer onderwerpen zijn leeg (R-014, punt 5). */
  | { uitkomst: 'leeg onderwerp'; leeg: readonly Letter[] }
  /** 422: de cliënt stemde niet in met berichten via het portaal (B-007 art. 2:8); per post kan nog niet. */
  | { uitkomst: 'geen instemming' }
  /** 422: er is nog niets opgeslagen. */
  | { uitkomst: 'geen verslag' }
  /** 422 met een reden die het scherm niet kent, of zonder leesbare reden. */
  | { uitkomst: 'niet gedeeld' }
  /** 409: het verslag is al gedeeld; een nieuwe versie komt alleen met een correctieverzoek (R-017). */
  | { uitkomst: 'al gedeeld' }
  /**
   * 409 met de reden `concept veranderd`: het concept is opgeslagen nadat het scherm het ophaalde, in een ander tabblad
   * of door een collega (besluit B5, #257; ADR-0028, aanvulling 2026-12-04). Er is niets gedeeld.
   */
  | { uitkomst: 'concept veranderd' }
  /** 409 met de reden `zaak gesloten` (R-092 van wmo-aanvraag): eerst weer openen. */
  | { uitkomst: 'zaak gesloten' }
  | { uitkomst: 'niet gevonden' }
  /** 503 met Retry-After: de melding is even bezet (ADR-0033, aanvulling 2026-11-14); niets is gedeeld. */
  | { uitkomst: 'bezet'; opnieuwNa: number | null }
  | { uitkomst: 'sessie verlopen' }
  /**
   * Geen duidelijk antwoord (502, 504, een verbinding die wegviel, een geslaagd antwoord dat niet te lezen is): de API
   * kan het verslag wel hebben gedeeld. Zoals bij de documenten (review PR #241, M1).
   */
  | { uitkomst: 'onzeker' }
  | { uitkomst: 'fout' };

const ONZEKER = [502, 504];

/**
 * Een 409 van delen of verwerken met de reden `concept veranderd` (besluit B5; ADR-0028, aanvulling 2026-12-04): het
 * concept is opgeslagen nadat het scherm het ophaalde. Andere 409's hebben geen reden. Het scherm leest alleen `reden`.
 */
export const conceptVeranderdSchema = z.object({
  statusCode: z.literal(409),
  error: z.string(),
  message: z.string(),
  reden: z.literal('concept veranderd'),
});

async function isConceptVeranderd(antwoord: Response): Promise<boolean> {
  const lichaam: unknown = await antwoord.json().catch(() => undefined);
  return conceptVeranderdSchema.pick({ reden: true }).safeParse(lichaam).success;
}

/**
 * Deelt het opgeslagen concept met de inwoner: de API verstrekt wat is opgeslagen, niet wat op het scherm staat
 * (R-014), en alleen als dat nog het concept is dat het scherm ophaalde: `bijgewerkt` zoals de API het gaf (besluit
 * B5). Eén aanroep, één auditregel `verstrekken` of `verstrekken geweigerd`. Geeft de uitkomst, nooit een uitzondering.
 */
export async function deelVerslag(id: string, bijgewerkt: string | null): Promise<Delen> {
  let antwoord: Response;
  try {
    antwoord = await haal(`/api/meldingen/${encodeURIComponent(id)}/verslag/verstrekken`, {
      method: 'POST',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify({ bijgewerkt }),
    });
  } catch {
    return { uitkomst: 'onzeker' };
  }
  if (ONZEKER.includes(antwoord.status)) return { uitkomst: 'onzeker' };
  if (antwoord.status === 404) return { uitkomst: 'niet gevonden' };
  if (antwoord.status === 409) {
    const reden = await redenVan422(antwoord);
    if (reden === 'concept veranderd' || reden === 'zaak gesloten') return { uitkomst: reden };
    return { uitkomst: 'al gedeeld' };
  }
  if (antwoord.status === 401) return { uitkomst: 'sessie verlopen' };
  if (antwoord.status === 503) return { uitkomst: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) {
    const lichaam = nietGedeeldSchema.partial().safeParse(await antwoord.json().catch(() => undefined));
    const reden = lichaam.success ? lichaam.data.reden : undefined;
    const leeg = lichaam.success ? lichaam.data.leeg : undefined;
    if (reden === 'leeg onderwerp' && leeg !== undefined && leeg.length > 0)
      return { uitkomst: 'leeg onderwerp', leeg };
    if (reden === 'geen instemming') return { uitkomst: 'geen instemming' };
    if (reden === 'geen verslag') return { uitkomst: 'geen verslag' };
    return { uitkomst: 'niet gedeeld' };
  }
  if (!antwoord.ok) return { uitkomst: 'fout' };
  try {
    return { uitkomst: 'gedeeld', verstrekt: await json(antwoord, verstrektSchema) };
  } catch {
    return { uitkomst: 'onzeker' };
  }
}

// Een correctieverzoek afhandelen (R-017; plan stap 4). Eén aanroep per keer, één auditregel `corrigeren` of
// `correctie afhandelen` (of de weigering ervan). Geeft de uitkomst, nooit een uitzondering: wat op het scherm staat,
// blijft staan.

/** Het antwoord van verwerken (`Verwerkt` in de API): de nieuwe versie, verstrekt aan de cliënt. */
export const verwerktSchema = verstrektSchema.extend({
  correctieverzoek: z.string(),
  status: z.literal('verwerkt'),
});

export type Verwerkt = z.infer<typeof verwerktSchema>;

/** Het antwoord van niet overnemen (`NietOvergenomen` in de API): de afhandeling met de uitleg. */
export const nietOvergenomenSchema = z.object({
  correctieverzoek: z.string(),
  status: z.literal('niet overgenomen'),
  uitleg: z.string(),
});

export type NietOvergenomen = z.infer<typeof nietOvergenomenSchema>;

/** Wat beide handelingen kunnen opleveren, buiten het gelukte antwoord en een 422. */
type NietAfgehandeld =
  /** 409: het verzoek is al afgehandeld, bijvoorbeeld in een ander tabblad (R-017). */
  | { uitkomst: 'al afgehandeld' }
  /** 404: niet gevonden of niet (meer) aan jou toegewezen, of het verzoek hoort niet bij deze melding. */
  | { uitkomst: 'niet gevonden' }
  /** 503 met Retry-After: de melding is even bezet (ADR-0033, aanvulling 2026-11-14); er is niets afgehandeld. */
  | { uitkomst: 'bezet'; opnieuwNa: number | null }
  | { uitkomst: 'sessie verlopen' }
  /** 400: de API nam de vorm niet aan, zoals een tekst boven de grens van het verzoek. */
  | { uitkomst: 'niet aangenomen' }
  /** 413: het verzoek is groter dan de BFF of de API aanneemt. */
  | { uitkomst: 'te groot' }
  /** Geen duidelijk antwoord (502, 504, een verbinding die wegviel, een antwoord dat niet te lezen is). */
  | { uitkomst: 'onzeker' }
  | { uitkomst: 'fout' };

export type Verwerken =
  | { uitkomst: 'verwerkt'; verwerkt: Verwerkt }
  /** 422: een of meer onderwerpen zijn leeg (R-014, punt 5). */
  | { uitkomst: 'leeg onderwerp'; leeg: readonly Letter[] }
  /** 422: de onderwerpen zijn gelijk aan de laatste versie; dan is niet overnemen met uitleg de weg (R-017). */
  | { uitkomst: 'geen wijziging' }
  /**
   * 422: een onderwerp klopt niet, zoals niet van toepassing zonder reden (R-012). `onderwerp` is null als de API het
   * niet noemt, zoals bij een onbekende letter.
   */
  | { uitkomst: 'ongeldig onderwerp'; onderwerp: Letter | null }
  /** 422: de cliënt stemde niet in met berichten via het portaal (B-007 art. 2:8). */
  | { uitkomst: 'geen instemming' }
  /** 422 met een reden die het scherm niet kent, of zonder leesbare reden. */
  | { uitkomst: 'niet verwerkt' }
  /** 409 met de reden `concept veranderd`: het concept is intussen elders opgeslagen; er is niets verwerkt (B5). */
  | { uitkomst: 'concept veranderd' }
  | NietAfgehandeld;

export type NietOvernemen =
  | { uitkomst: 'niet overgenomen'; nietOvergenomen: NietOvergenomen }
  /** 422: de uitleg ontbreekt of is te lang (R-017); de API geeft hier geen reden als veld. */
  | { uitkomst: 'ongeldige uitleg' }
  | NietAfgehandeld;

const correctiePad = (id: string, correctie: string, handeling: 'verwerken' | 'niet-overnemen') =>
  `/api/meldingen/${encodeURIComponent(id)}/verslag/correcties/${encodeURIComponent(correctie)}/${handeling}`;

/** Een POST met JSON; een verbinding die wegvalt, is undefined. */
async function stuur(pad: string, lichaam: unknown): Promise<Response | undefined> {
  try {
    return await haal(pad, {
      method: 'POST',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify(lichaam),
    });
  } catch {
    return undefined;
  }
}

/** De uitkomsten die bij beide handelingen hetzelfde zijn; undefined bij een geslaagd antwoord of een 422. */
function nietAfgehandeld(antwoord: Response | undefined): NietAfgehandeld | undefined {
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { uitkomst: 'onzeker' };
  if (antwoord.status === 404) return { uitkomst: 'niet gevonden' };
  if (antwoord.status === 409) return { uitkomst: 'al afgehandeld' };
  if (antwoord.status === 401) return { uitkomst: 'sessie verlopen' };
  if (antwoord.status === 503) return { uitkomst: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 400) return { uitkomst: 'niet aangenomen' };
  if (antwoord.status === 413) return { uitkomst: 'te groot' };
  if (antwoord.status === 422 || antwoord.ok) return undefined;
  return { uitkomst: 'fout' };
}

/**
 * Verwerkt het verzoek: de onderwerpen zoals ze op het scherm staan, worden een nieuwe versie, verstrekt aan de cliënt,
 * en ook het concept (R-017), met `bijgewerkt` van het concept zoals het scherm het kende (besluit B5). Een weigering
 * leest het scherm uit het veld `reden`, nooit uit de zin (besluit 1).
 */
export async function verwerkCorrectie(
  id: string,
  correctie: string,
  onderwerpen: readonly OnderwerpInvoer[],
  bijgewerkt: string | null,
): Promise<Verwerken> {
  const antwoord = await stuur(correctiePad(id, correctie, 'verwerken'), { onderwerpen, bijgewerkt });
  if (antwoord?.status === 409 && (await isConceptVeranderd(antwoord))) return { uitkomst: 'concept veranderd' };
  const anders = nietAfgehandeld(antwoord);
  if (anders !== undefined) return anders;
  if (antwoord === undefined) return { uitkomst: 'onzeker' };
  if (antwoord.status === 422) {
    const lichaam = nietGedeeldSchema.partial().safeParse(await antwoord.json().catch(() => undefined));
    const reden = lichaam.success ? lichaam.data.reden : undefined;
    const leeg = lichaam.success ? lichaam.data.leeg : undefined;
    if (reden === 'leeg onderwerp' && leeg !== undefined && leeg.length > 0)
      return { uitkomst: 'leeg onderwerp', leeg };
    if (reden === 'geen wijziging') return { uitkomst: 'geen wijziging' };
    if (reden === 'ongeldig onderwerp')
      return { uitkomst: 'ongeldig onderwerp', onderwerp: (lichaam.success && lichaam.data.onderwerp) || null };
    if (reden === 'geen instemming') return { uitkomst: 'geen instemming' };
    return { uitkomst: 'niet verwerkt' };
  }
  try {
    return { uitkomst: 'verwerkt', verwerkt: await json(antwoord, verwerktSchema) };
  } catch {
    return { uitkomst: 'onzeker' };
  }
}

/** Neemt het verzoek niet over, met een uitleg die de cliënt in het portaal leest (R-017, GC-060, GC-061). */
export async function neemCorrectieNietOver(id: string, correctie: string, uitleg: string): Promise<NietOvernemen> {
  const antwoord = await stuur(correctiePad(id, correctie, 'niet-overnemen'), { uitleg });
  const anders = nietAfgehandeld(antwoord);
  if (anders !== undefined) return anders;
  if (antwoord === undefined) return { uitkomst: 'onzeker' };
  if (antwoord.status === 422) return { uitkomst: 'ongeldige uitleg' };
  try {
    return { uitkomst: 'niet overgenomen', nietOvergenomen: await json(antwoord, nietOvergenomenSchema) };
  } catch {
    return { uitkomst: 'onzeker' };
  }
}
