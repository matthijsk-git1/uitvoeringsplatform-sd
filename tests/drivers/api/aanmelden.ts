import { randomBytes } from 'node:crypto';
import { omgeving } from '../context.ts';

// Aanmelden bij Keycloak (ADR-0014). Per gebruiker eenmalig een willekeurig wachtwoord via de
// Admin REST API; daarna per aanroep een vers token via de testclient. Niets staat in de repo.

interface Aanmelding {
  readonly realm: string;
  readonly id: string;
  readonly wachtwoord: string;
}
const aanmeldingen = new Map<string, Aanmelding>();
const keycloak = (): string => omgeving('KEYCLOAK_URL').replace(/\/$/, '');

async function formulier(url: string, velden: Record<string, string>): Promise<Record<string, unknown>> {
  const antwoord = await fetch(url, { method: 'POST', body: new URLSearchParams(velden) });
  if (!antwoord.ok) throw new Error(`${url}: ${antwoord.status}`);
  return (await antwoord.json()) as Record<string, unknown>;
}

async function beheerkop(): Promise<Record<string, string>> {
  const beheer = await formulier(`${keycloak()}/realms/master/protocol/openid-connect/token`, {
    grant_type: 'password',
    client_id: 'admin-cli',
    username: omgeving('KEYCLOAK_ADMIN_USER'),
    password: omgeving('KEYCLOAK_ADMIN_PASSWORD'),
  });
  return { authorization: `Bearer ${String(beheer['access_token'])}`, 'content-type': 'application/json' };
}

async function bereidVoor(realm: string, gebruiker: string): Promise<Aanmelding> {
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
  return { realm, id, wachtwoord };
}

async function aanmelding(realm: string, gebruiker: string): Promise<Aanmelding> {
  const bestaand = aanmeldingen.get(gebruiker);
  if (bestaand) return bestaand;
  const nieuw = await bereidVoor(realm, gebruiker);
  aanmeldingen.set(gebruiker, nieuw);
  return nieuw;
}

/** Het wegwerpwachtwoord van deze run, voor inloggen via het Keycloak-formulier (browserdriver). */
export async function wachtwoord(realm: string, gebruiker: string): Promise<string> {
  return (await aanmelding(realm, gebruiker)).wachtwoord;
}

/** Het Keycloak-ID (= sub in het token) van een gebruiker. */
export async function gebruikerId(realm: string, gebruiker: string): Promise<string> {
  return (await aanmelding(realm, gebruiker)).id;
}

export async function token(realm: string, gebruiker: string): Promise<string> {
  const { wachtwoord } = await aanmelding(realm, gebruiker);
  const antwoord = await formulier(`${keycloak()}/realms/${realm}/protocol/openid-connect/token`, {
    grant_type: 'password',
    client_id: 'testclient',
    username: gebruiker,
    password: wachtwoord,
    scope: 'openid',
  });
  return String(antwoord['access_token']);
}

// Een extra realmrol voor de duur van een scenario ("werkt ook als consulent"). Het volgende token
// draagt de rol; herstelRollen haalt elke toegevoegde rol weer weg, na elk scenario.
const toegevoegd: { realm: string; id: string; rol: { id: string; name: string } }[] = [];

async function rolmapping(
  realm: string,
  id: string,
  rol: { id: string; name: string },
  method: 'POST' | 'DELETE',
): Promise<void> {
  const antwoord = await fetch(`${keycloak()}/admin/realms/${realm}/users/${id}/role-mappings/realm`, {
    method,
    headers: await beheerkop(),
    body: JSON.stringify([rol]),
  });
  if (antwoord.status !== 204) throw new Error(`Rol ${rol.name} ${method} voor ${id} in ${realm}: ${antwoord.status}`);
}

export async function voegRolToe(realm: string, gebruiker: string, rolnaam: string): Promise<void> {
  const { id } = await aanmelding(realm, gebruiker);
  const antwoord = await fetch(`${keycloak()}/admin/realms/${realm}/roles/${encodeURIComponent(rolnaam)}`, {
    headers: await beheerkop(),
  });
  if (!antwoord.ok) throw new Error(`Rol ${rolnaam} in ${realm}: ${antwoord.status}`);
  const rol = (await antwoord.json()) as { id: string; name: string };
  await rolmapping(realm, id, { id: rol.id, name: rol.name }, 'POST');
  toegevoegd.push({ realm, id, rol: { id: rol.id, name: rol.name } });
}

export async function herstelRollen(): Promise<void> {
  for (const { realm, id, rol } of toegevoegd.splice(0).reverse()) await rolmapping(realm, id, rol, 'DELETE');
}
