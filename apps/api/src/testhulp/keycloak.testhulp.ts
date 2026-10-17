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

/** Zet per gebruiker een willekeurig wachtwoord en haalt een token op via de testclient. */
export async function meldAan(
  gebruikers: readonly (readonly [realm: string, gebruiker: string])[],
): Promise<Record<string, TestGebruiker>> {
  const beheer = await beheertoken();
  const kop = { authorization: `Bearer ${beheer}`, 'content-type': 'application/json' };
  const uitkomst: Record<string, TestGebruiker> = {};

  for (const [realm, gebruiker] of gebruikers) {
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
