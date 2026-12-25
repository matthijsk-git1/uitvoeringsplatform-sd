import { randomBytes } from 'node:crypto';

// Alleen voor integratietests tegen de echte Keycloak uit infra/compose (job omgeving).
// Wachtwoorden zijn per run willekeurig en worden via de Admin REST API gezet; niets staat in
// de repo (ADR-0014).
const keycloak = (): string => (process.env['KEYCLOAK_URL'] ?? '').replace(/\/$/, '');

async function formulier(url: string, velden: Record<string, string>): Promise<Record<string, unknown>> {
  const antwoord = await fetch(url, { method: 'POST', body: new URLSearchParams(velden) });
  if (!antwoord.ok) throw new Error(`${url}: ${antwoord.status}`);
  return (await antwoord.json()) as Record<string, unknown>;
}

async function beheertoken(): Promise<string> {
  const antwoord = await formulier(`${keycloak()}/realms/master/protocol/openid-connect/token`, {
    grant_type: 'password',
    client_id: 'admin-cli',
    username: process.env['KEYCLOAK_ADMIN_USER'] ?? '',
    password: process.env['KEYCLOAK_ADMIN_PASSWORD'] ?? '',
  });
  return antwoord['access_token'] as string;
}

export interface TestGebruiker {
  /** Keycloak-gebruikers-ID; gelijk aan `sub` in het token. */
  readonly id: string;
  readonly token: string;
}

const beheerkop = async (): Promise<Record<string, string>> => ({
  authorization: `Bearer ${await beheertoken()}`,
  'content-type': 'application/json',
});

/** Zet een willekeurig wachtwoord voor een gebruiker; geeft het Keycloak-ID en het wachtwoord. */
export async function zetWachtwoord(realm: string, gebruiker: string): Promise<{ id: string; wachtwoord: string }> {
  const kop = await beheerkop();
  const lijst = (await (
    await fetch(`${keycloak()}/admin/realms/${realm}/users?username=${gebruiker}&exact=true`, { headers: kop })
  ).json()) as { id: string }[];
  const id = lijst[0]?.id;
  if (!id) throw new Error(`Gebruiker ${gebruiker} niet gevonden in realm ${realm}`);

  const wachtwoord = randomBytes(18).toString('base64url');
  const gezet = await fetch(`${keycloak()}/admin/realms/${realm}/users/${id}/reset-password`, {
    method: 'PUT',
    headers: kop,
    body: JSON.stringify({ type: 'password', value: wachtwoord, temporary: false }),
  });
  if (gezet.status !== 204) throw new Error(`Wachtwoord zetten voor ${gebruiker}: ${gezet.status}`);
  return { id, wachtwoord };
}

/** Probeert een token te halen met gebruikersnaam en wachtwoord via de testclient. */
export async function probeerWachtwoord(realm: string, gebruiker: string, wachtwoord: string): Promise<boolean> {
  const antwoord = await fetch(`${keycloak()}/realms/${realm}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'testclient',
      username: gebruiker,
      password: wachtwoord,
      scope: 'openid',
    }),
  });
  return antwoord.ok;
}

/** Of Keycloak de gebruiker tijdelijk heeft geblokkeerd na mislukte pogingen (brute-forcebescherming). */
export async function isGeblokkeerd(realm: string, id: string): Promise<boolean> {
  const antwoord = await fetch(`${keycloak()}/admin/realms/${realm}/attack-detection/brute-force/users/${id}`, {
    headers: await beheerkop(),
  });
  if (!antwoord.ok) throw new Error(`Status brute-forcebescherming: ${antwoord.status}`);
  return ((await antwoord.json()) as { disabled?: boolean }).disabled === true;
}

/** Heft de blokkade van een gebruiker op. */
export async function hefBlokkadeOp(realm: string, id: string): Promise<void> {
  const antwoord = await fetch(`${keycloak()}/admin/realms/${realm}/attack-detection/brute-force/users/${id}`, {
    method: 'DELETE',
    headers: await beheerkop(),
  });
  if (antwoord.status !== 204) throw new Error(`Blokkade opheffen: ${antwoord.status}`);
}

/** Zet per gebruiker een willekeurig wachtwoord en haalt een token op via de testclient. */
export async function meldAan(
  gebruikers: readonly (readonly [realm: string, gebruiker: string])[],
): Promise<Record<string, TestGebruiker>> {
  const uitkomst: Record<string, TestGebruiker> = {};

  for (const [realm, gebruiker] of gebruikers) {
    const { id, wachtwoord } = await zetWachtwoord(realm, gebruiker);
    const token = await formulier(`${keycloak()}/realms/${realm}/protocol/openid-connect/token`, {
      grant_type: 'password',
      client_id: 'testclient',
      username: gebruiker,
      password: wachtwoord,
      scope: 'openid',
    });
    uitkomst[gebruiker] = { id, token: token['access_token'] as string };
  }
  return uitkomst;
}

/** Vraagt de Admin REST API van een realm; faalt bij een fout. */
async function beheer(realm: string, pad: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
  const antwoord = await fetch(`${keycloak()}/admin/realms/${realm}/${pad}`, {
    method: init.method ?? 'GET',
    headers: await beheerkop(),
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
  });
  if (!antwoord.ok) throw new Error(`${init.method ?? 'GET'} ${realm}/${pad.split('?')[0]}: ${antwoord.status}`);
  return antwoord;
}

/** Maakt een account zonder rol of wachtwoord, alleen voor deze test; geeft het ID. */
export async function maakAccount(realm: string, gebruiker: string): Promise<string> {
  const antwoord = await beheer(realm, 'users', { method: 'POST', body: { username: gebruiker, enabled: true } });
  return antwoord.headers.get('location')?.split('/').at(-1) ?? '';
}

export const verwijderAccount = async (realm: string, id: string): Promise<unknown> =>
  beheer(realm, `users/${id}`, { method: 'DELETE' });

/** Geeft of neemt een rol, zoals een beheerder in de console van Keycloak doet. */
export async function wijzigRol(realm: string, id: string, rol: string, methode: 'POST' | 'DELETE'): Promise<void> {
  const body = [await (await beheer(realm, `roles/${rol}`)).json()];
  await beheer(realm, `users/${id}/role-mappings/realm`, { method: methode, body });
}

export interface Beheergebeurtenis {
  /** Milliseconden sinds 1970. */
  readonly time: number;
  readonly operationType: string;
  readonly resourceType: string;
  readonly resourcePath: string;
  readonly authDetails: { readonly userId: string };
  readonly representation?: string;
}

/** Wat Keycloak bewaart over wijzigingen aan dit account, de oudste eerst. */
export async function beheergebeurtenissen(realm: string, id: string): Promise<Beheergebeurtenis[]> {
  const antwoord = await beheer(realm, `admin-events?resourcePath=users/${id}*&max=100`);
  return ((await antwoord.json()) as Beheergebeurtenis[]).reverse();
}

/** Het ID van de beheerder waarmee deze tests werken. */
export async function beheerderId(): Promise<string> {
  const naam = encodeURIComponent(process.env['KEYCLOAK_ADMIN_USER'] ?? '');
  const antwoord = await beheer('master', `users?username=${naam}&exact=true`);
  return ((await antwoord.json()) as { id: string }[])[0]?.id ?? '';
}
