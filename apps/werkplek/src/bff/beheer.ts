import { z } from 'zod';
import { CSRF, json, opnieuwNa, redenVan422 } from './basis';
import { haal } from '../sessie';

// Beheer van teams en medewerkers (R-023, ADR-0035; de routes onder `/api/beheer/`). Alleen met de rol `beheerder`;
// de API toetst alles. De schema's volgen precies de vaste velden van de API (`BEHEER_VELDEN` in
// apps/api/src/beheer/application/teams-beheren.ts): teams met hun domein, leden met ID, naam en rol, medewerkers met ID en naam, en van beide
// of ze ooit inlogden.
// `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

/** De rollen in een team, per domein (`TEAMROLLEN_PER_DOMEIN` in de API; ADR-0042). */
export const TEAMROLLEN = {
  wmo: ['consulent', 'teamleider'],
  jeugd: ['jeugdconsulent', 'jeugdteamleider'],
  inkomen: ['inkomensconsulent', 'inkomensteamleider'],
} as const;

export const beheerLidSchema = z
  .object({
    medewerker: z.string(),
    naam: z.string().nullable(),
    rol: z.enum([...TEAMROLLEN.wmo, ...TEAMROLLEN.jeugd, ...TEAMROLLEN.inkomen]),
    /** Of er ooit met dit account is ingelogd (AUD-018). */
    ingelogd: z.boolean(),
  })
  .strict();
export const beheerTeamSchema = z
  .object({
    id: z.string(),
    naam: z.string(),
    domein: z.enum(['wmo', 'jeugd', 'inkomen']),
    /** Of nieuwe meldingen (Wmo) of aanvragen (Jeugd en Inkomen) bij dit team binnenkomen: hoogstens één team per domein (AUD-017). */
    ontvangtNieuweZaken: z.boolean(),
    leden: z.array(beheerLidSchema),
  })
  .strict();
export const beheerTeamsSchema = z.object({ teams: z.array(beheerTeamSchema) }).strict();
export const wieSchema = z.object({ id: z.string(), naam: z.string().nullable() }).strict();
/** Eén wijziging van een team (AUD-075); wat niet bij de soort hoort, is null. */
export const teamwijzigingSchema = z
  .object({
    tijdstip: z.string(),
    soort: z.enum([
      'team aangemaakt',
      'naam gewijzigd',
      'lid toegevoegd',
      'lidmaatschap beeindigd',
      'nieuwe zaken hier',
      'nieuwe zaken elders',
    ]),
    /** Wie het deed, of null als het buiten de werkplek om gebeurde. */
    door: wieSchema.nullable(),
    naam: z.string().nullable(),
    naamOud: z.string().nullable(),
    lid: wieSchema.nullable(),
    rol: beheerLidSchema.shape.rol.nullable(),
  })
  .strict();
export const beheerTeamMetWijzigingenSchema = z
  .object({ team: beheerTeamSchema, wijzigingen: z.array(teamwijzigingSchema), meer: z.boolean() })
  .strict();
export const beheerMedewerkerSchema = z.object({ id: z.string(), naam: z.string(), ingelogd: z.boolean() }).strict();
export const beheerMedewerkersSchema = z.object({ medewerkers: z.array(beheerMedewerkerSchema) }).strict();

export const teamrolSchema = beheerLidSchema.shape.rol;

export type BeheerLid = z.infer<typeof beheerLidSchema>;
export type BeheerTeam = z.infer<typeof beheerTeamSchema>;
export type BeheerTeams = z.infer<typeof beheerTeamsSchema>;
export type Teamwijziging = z.infer<typeof teamwijzigingSchema>;
export type BeheerTeamMetWijzigingen = z.infer<typeof beheerTeamMetWijzigingenSchema>;
export type BeheerMedewerker = z.infer<typeof beheerMedewerkerSchema>;
export type BeheerMedewerkers = z.infer<typeof beheerMedewerkersSchema>;
export type Teamrol = BeheerLid['rol'];
export type Domein = BeheerTeam['domein'];

/** Alle teams van de gemeente met de leden; een auditregel per team met het doel `toegang inrichten`. */
export async function haalBeheerTeams(): Promise<BeheerTeams> {
  return json(await haal('/api/beheer/teams'), beheerTeamsSchema);
}

/** Eén team met de leden en de laatste wijzigingen; een auditregel voor het team en een voor de geschiedenis (AUD-075). */
export async function haalBeheerTeam(id: string): Promise<BeheerTeamMetWijzigingen> {
  return json(await haal(team(id)), beheerTeamMetWijzigingenSchema);
}

/** De medewerkers van de gemeente met hun naam; een auditregel per medewerker. */
export async function haalBeheerMedewerkers(): Promise<BeheerMedewerkers> {
  return json(await haal('/api/beheer/medewerkers'), beheerMedewerkersSchema);
}

/** De uitkomst van een wijziging. */
export type Wijziging =
  | { soort: 'gelukt' }
  /** Zonder de rol beheerder (403, zonder auditregel). */
  | { soort: 'geen beheerder' }
  /** Een onbekend team of een onbekende medewerker (404, met een auditregel). */
  | { soort: 'niet gevonden' }
  /** Een fout in de inhoud (422), of een collega was eerder (409, R-076); met een auditregel. `reden` als vaste waarde, of leeg. */
  | { soort: 'ongeldig'; reden: string }
  /** Een verzoek zonder de goede vorm (400, zonder auditregel), zoals een ID dat geen account-ID is. */
  | { soort: 'vormfout' }
  /** De sessie bij de BFF is verlopen (401): er ging niets naar de API. */
  | { soort: 'sessie verlopen' }
  /** Het team of de medewerker is even bezet (503, ADR-0033): niets veranderd. */
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord (502, 504, de verbinding viel weg): de wijziging kan wel gelukt zijn. */
  | { soort: 'onzeker' }
  /** Hetzelfde bij het nakijken vooraf, dat niets vastlegt: er is zeker niets veranderd. */
  | { soort: 'niet nagekeken' };

/** Verstuurt een wijziging van de beheerder. */
const stuur = (methode: 'POST' | 'PUT', pad: string, lichaam: unknown): Promise<Response> =>
  haal(pad, {
    method: methode,
    headers: { ...CSRF, 'Content-Type': 'application/json' },
    body: JSON.stringify(lichaam),
  });

/** Wat het antwoord van de API betekent. */
async function uitkomstVan(antwoord: Response): Promise<Wijziging> {
  if (antwoord.ok) return { soort: 'gelukt' };
  switch (antwoord.status) {
    case 400:
      return { soort: 'vormfout' };
    case 401:
      return { soort: 'sessie verlopen' };
    case 403:
      return { soort: 'geen beheerder' };
    case 404:
      return { soort: 'niet gevonden' };
    case 409:
    case 422:
      return { soort: 'ongeldig', reden: await redenVan422(antwoord) };
    case 503:
      return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
    default:
      return { soort: 'onzeker' };
  }
}

/** Een wijziging door de beheerder. Het antwoord van de API blijft liggen: het scherm haalt daarna opnieuw op wat er staat. */
export async function wijzig(methode: 'POST' | 'PUT', pad: string, lichaam: unknown): Promise<Wijziging> {
  try {
    return await uitkomstVan(await stuur(methode, pad, lichaam));
  } catch {
    return { soort: 'onzeker' };
  }
}

/** Wat een wijziging nu zou doen (`…/gevolgen`). De API legt niets vast, en weigert al wat niet kan; er is dus nooit twijfel of er iets veranderde. */
export async function kijkNa<T>(
  pad: string,
  wens: unknown,
  schema: z.ZodType<T>,
): Promise<{ soort: 'gelukt'; gevolgen: T } | Exclude<Wijziging, { soort: 'gelukt' }>> {
  try {
    const antwoord = await stuur('POST', pad, wens);
    const uitkomst = await uitkomstVan(antwoord);
    if (uitkomst.soort === 'gelukt') return { soort: 'gelukt', gevolgen: await json(antwoord, schema) };
    return uitkomst.soort === 'onzeker' ? { soort: 'niet nagekeken' } : uitkomst;
  } catch {
    return { soort: 'niet nagekeken' };
  }
}

const team = (id: string) => `/api/beheer/teams/${encodeURIComponent(id)}`;

/** Het domein staat bij het aanmaken vast en verandert nooit (ADR-0042). */
export const maakTeam = (naam: string, domein: Domein) => wijzig('POST', '/api/beheer/teams', { naam, domein });
export const hernoemTeam = (id: string, naam: string) => wijzig('PUT', `${team(id)}/naam`, { naam });
export const voegLidToe = (id: string, medewerker: string, rol: Teamrol) =>
  wijzig('POST', `${team(id)}/leden`, { medewerker, rol });
export const beeindigLid = (id: string, medewerker: string, rol: Teamrol) =>
  wijzig('POST', `${team(id)}/leden/beeindigen`, { medewerker, rol });
/** Nieuwe zaken van het domein van dit team komen vanaf nu bij dit team binnen. */
export const laatOntvangen = (id: string) => wijzig('POST', `${team(id)}/nieuwe-zaken`, {});
export const voegMedewerkerToe = (id: string, naam: string) => wijzig('POST', '/api/beheer/medewerkers', { id, naam });
export const wijzigNaam = (id: string, naam: string) =>
  wijzig('PUT', `/api/beheer/medewerkers/${encodeURIComponent(id)}/naam`, { naam });
