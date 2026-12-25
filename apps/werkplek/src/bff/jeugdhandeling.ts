import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa, redenVan422 } from './basis';
import { ONZEKER, verstuur } from './documentinhoud';
import { type Intrekweg, intrekwegSchema } from './intrekking';
import { type AF_TE_SLUITEN_TAKEN, jeugdaanvraagPad } from './jeugd';

// Een handeling op een aanvraag voor jeugdhulp: van de jeugdconsulent op een eigen aanvraag (R-039, R-040, R-042 tot en met
// R-047 en R-049 van jeugd), of van de jeugdbesluitvormer. Elke route weigert op dezelfde manier: 404 als ze er voor jou niet (meer)
// is, 409 en 422 met een vaste `reden`, 503 als ze even bezet is.

export type Jeugdhandeling<T> =
  | { soort: 'gedaan'; antwoord: T }
  | { soort: 'niet gevonden' }
  /** De stand van de aanvraag past niet (409), zoals `nog niet opgepakt`. */
  | { soort: 'past niet'; reden: string }
  /** Het kan zo niet (422), zoals een invoerfout; `ontbreekt` alleen bij `onvolledig`. */
  | { soort: 'ongeldig'; reden: string; ontbreekt: readonly string[] }
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord: de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

const ontbreektSchema = z.object({ ontbreekt: z.array(z.string()) });

/** Stuurt de handeling. Een weigering die het scherm niet apart noemt, gooit `BffFout`. */
export async function stuurHandeling<T>(
  methode: 'POST' | 'PUT',
  pad: string,
  lichaam: object | undefined,
  schema: z.ZodType<T>,
): Promise<Jeugdhandeling<T>> {
  const antwoord = await verstuur(pad, {
    method: methode,
    headers: lichaam === undefined ? CSRF : { ...CSRF, 'content-type': 'application/json' },
    ...(lichaam === undefined ? {} : { body: JSON.stringify(lichaam) }),
  });
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 409) return { soort: 'past niet', reden: await redenVan422(antwoord) };
  if (antwoord.status === 422) {
    const ontbreekt = ontbreektSchema.safeParse(
      await antwoord
        .clone()
        .json()
        .catch(() => null),
    );
    return {
      soort: 'ongeldig',
      reden: await redenVan422(antwoord),
      ontbreekt: ontbreekt.success ? ontbreekt.data.ontbreekt : [],
    };
  }
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const gelezen = schema.safeParse(await antwoord.json().catch(() => null));
  return gelezen.success ? { soort: 'gedaan', antwoord: gelezen.data } : { soort: 'onzeker' };
}

const woonplaatsSchema = z.object({ id: z.string(), uitkomst: z.string() }).strict();
const taakSchema = z.object({ id: z.string(), taak: z.string() }).strict();
const opnieuwVerstuurdSchema = z.object({ id: z.string(), stand: z.string() }).strict();
const zelfAfgerondSchema = z.object({ id: z.string(), stand: z.string() }).strict();
const andereOuderSchema = z.object({ id: z.string(), uitkomst: z.string() }).strict();
const geslotenSchema = z.object({ id: z.string(), stand: z.string() }).strict();
const blokkadeSchema = z.object({ id: z.string(), geblokkeerd: z.boolean() }).strict();

/** Legt vast wat er over de andere ouder met gezag bekend is (R-040); de laatste vastlegging telt. */
export const legAndereOuderVast = (
  aanvraag: string,
  invoer: { uitkomst: string; dag: string; manier: string },
): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/andere-ouder`, invoer, andereOuderSchema);

/** De aanvrager mag vanaf het volgende verzoek niets meer voor dit kind (R-039). */
export const blokkeer = (aanvraag: string, reden: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/blokkade`, { reden }, blokkadeSchema);

/** Daarna beslist de gezagsbron weer. */
export const hefBlokkadeOp = (aanvraag: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/blokkade/opheffen`, undefined, blokkadeSchema);

/** Legt vast in welke gemeente het kind zijn woonplaats heeft, en waarop dat rust (R-047); de laatste vastlegging telt. */
export const legWoonplaatsVast = (
  aanvraag: string,
  invoer: { uitkomst: string; grond: string },
): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/woonplaats`, invoer, woonplaatsSchema);

/** Een nieuw bericht bij dezelfde toewijzing (R-045); een leeg telefoonnummer: wat bij het besluit is ingevuld. */
export const verstuurToewijzingOpnieuw = (aanvraag: string, telefoon: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling(
    'POST',
    `${jeugdaanvraagPad(aanvraag)}/toewijzing/opnieuw-versturen`,
    { telefoon },
    opnieuwVerstuurdSchema,
  );

/** Sluit het dossier (R-046); niet terug te draaien. Staat er nog iets open, dan 409. */
export const sluitDossier = (aanvraag: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/sluiten`, undefined, geslotenSchema);

/** Hoe het met de hulp verder gaat; de API toetst beide velden (R-044 en R-045). */
export interface Afrondingsinvoer {
  uitkomst: string;
  toelichting: string;
}

/** Trekt het wachtende bericht in en rondt de toewijzing zelf af (R-044); niet terug te draaien. */
export const rondToewijzingZelfAf = (aanvraag: string, invoer: Afrondingsinvoer): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/toewijzing/zelf-afronden`, invoer, zelfAfgerondSchema);

/**
 * Sluit een taak die een oordeel vraagt (R-039, R-043 tot en met R-046); de andere taken verdwijnen vanzelf. Alleen een taak over de
 * toewijzing heeft een uitkomst.
 */
export const sluitTaakAf = (
  aanvraag: string,
  taak: (typeof AF_TE_SLUITEN_TAKEN)[number],
  afronding?: Afrondingsinvoer,
): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/taken/afhandelen`, { taak, ...afronding }, taakSchema);

/** Na het intrekken (`JEUGDAANVRAAG_INGETROKKEN_VELDEN` in de API); het kanaal is dat van de bevestiging. */
export const jeugdaanvraagIngetrokkenSchema = z
  .object({ id: z.string(), ingetrokkenOp: z.string(), weg: intrekwegSchema, kanaal: z.enum(['portaal', 'post']) })
  .strict();
export type JeugdaanvraagIngetrokken = z.infer<typeof jeugdaanvraagIngetrokkenSchema>;

/** De bevestiging om af te drukken (`JEUGDINTREKKINGSBRIEF_VELDEN` in de API): zonder adres. */
export const jeugdintrekkingsbriefSchema = z
  .object({
    aanvraag: z.string(),
    aan: z.string(),
    dagtekening: z.string(),
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
    ingetrokkenOp: z.string(),
    weg: intrekwegSchema,
    gevolg: z.string(),
    daarna: z.string(),
  })
  .strict();
export type Jeugdintrekkingsbrief = z.infer<typeof jeugdintrekkingsbriefSchema>;

/** De ouder trok de aanvraag in (R-049); de API vraagt eerst opnieuw wie het gezag heeft. Niet terug te draaien. */
export const trekAanvraagIn = (
  aanvraag: string,
  invoer: { dag: string; weg: Intrekweg },
): Promise<Jeugdhandeling<JeugdaanvraagIngetrokken>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/intrekking`, invoer, jeugdaanvraagIngetrokkenSchema);

/** De bevestiging openen; de API vraagt eerst opnieuw wie het gezag heeft, en legt het openen vast. */
export const openIntrekkingsbrief = (aanvraag: string): Promise<Jeugdhandeling<Jeugdintrekkingsbrief>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/intrekking/brief`, undefined, jeugdintrekkingsbriefSchema);
