import { randomBytes } from 'node:crypto';
import { bekendeGebruikers, gebruikersnaam, gemeenteVan, omgeving } from '../context.ts';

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

/**
 * Wie dit is in de specificatie, uit het ID van het account of de weergavenaam ("Fatima Synthetisch"), of "een ander". Alleen de
 * gebruikers van deze gemeente die het scenario noemt.
 */
export async function wieIs(idOfNaam: string, gemeente: string): Promise<string> {
  for (const naam of bekendeGebruikers()) {
    if (gemeenteVan(naam) !== gemeente) continue;
    if (idOfNaam === `${naam} Synthetisch` || idOfNaam === (await gebruikerId(gemeente, gebruikersnaam(naam))))
      return naam;
  }
  return 'een ander';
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

// Een tijdelijke inwoner voor de duur van een check (spoor 6, stap 2 van plan-vervolg-in-sporen.md; akkoord van
// Matthijs op 2026-12-06): een gebruiker met de rol inwoner en een BSN als claim, zoals de gesimuleerde DigiD
// (ADR-0025), maar met een nummer dat de BRP niet kent en dat nog niets heeft. Zo zijn "de BRP kent u niet" en lege
// lijsten te toetsen zonder een vaste testinwoner te veranderen (LES-0011). Een unieke gebruikersnaam per run;
// verwijderTijdelijkeGebruikers haalt elke tijdelijke gebruiker weer weg, ook na een fout.
const tijdelijkeGebruikers: { realm: string; id: string; gebruiker: string }[] = [];

export async function maakTijdelijkeInwoner(realm: string, gebruiker: string, bsn: string): Promise<void> {
  const kop = await beheerkop();
  const gemaakt = await fetch(`${keycloak()}/admin/realms/${realm}/users`, {
    method: 'POST',
    headers: kop,
    body: JSON.stringify({
      username: gebruiker,
      enabled: true,
      emailVerified: true,
      // Het profiel van de realm vraagt naam en e-mail; anders vraagt Keycloak ze bij het inloggen.
      firstName: 'Tijdelijk',
      lastName: 'Synthetisch',
      email: `${gebruiker}@${realm}.example`,
      attributes: { bsn: [bsn] },
      requiredActions: [],
    }),
  });
  if (gemaakt.status !== 201) throw new Error(`Tijdelijke inwoner ${gebruiker} in ${realm}: ${gemaakt.status}`);
  // Het ID uit de Location van het antwoord, en meteen op de lijst om op te ruimen: mislukt wat hierna komt (het
  // wachtwoord, de rol), dan gaat de gebruiker toch weer weg.
  const id = gemaakt.headers.get('location')?.split('/').pop();
  if (!id) throw new Error(`Tijdelijke inwoner ${gebruiker} in ${realm}: geen Location in het antwoord`);
  tijdelijkeGebruikers.push({ realm, id, gebruiker });
  await aanmelding(realm, gebruiker);
  const rol = await fetch(`${keycloak()}/admin/realms/${realm}/roles/inwoner`, { headers: kop });
  if (!rol.ok) throw new Error(`Rol inwoner in ${realm}: ${rol.status}`);
  const { id: rolId, name } = (await rol.json()) as { id: string; name: string };
  await rolmapping(realm, id, { id: rolId, name }, 'POST');
}

export async function verwijderTijdelijkeGebruikers(): Promise<void> {
  for (const { realm, id, gebruiker } of tijdelijkeGebruikers.splice(0)) {
    const weg = await fetch(`${keycloak()}/admin/realms/${realm}/users/${id}`, {
      method: 'DELETE',
      headers: await beheerkop(),
    });
    if (weg.status !== 204)
      throw new Error(`Tijdelijke gebruiker ${gebruiker} verwijderen uit ${realm}: ${weg.status}`);
    aanmeldingen.delete(gebruiker);
  }
}
