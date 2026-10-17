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
