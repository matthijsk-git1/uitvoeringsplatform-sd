import { createRemoteJWKSet, decodeJwt, type JWTVerifyGetKey, jwtVerify } from 'jose';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { type Bsn, parseBsn } from '../personen/domain/koppelen.js';
import type { AuthenticatieConfiguratie } from './configuratie.js';

/** De geauthenticeerde gebruiker. Alleen interne ID's; het BSN alleen bij een inwoner, en de naam alleen bij wie beheert of goedkeurt. */
export interface Gebruiker {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
  /**
   * Alleen bij de rol inwoner: het BSN uit de gesimuleerde DigiD (ADR-0025, 1A). Nooit loggen of
   * teruggeven; het dient alleen om de persoon te vinden.
   */
  readonly bsn?: Bsn;
  /**
   * Alleen bij de rol beheerder of goedkeurder, en als de inlogdienst hem geeft: de naam bij een wijziging van de inrichting (R-023; ADR-0034, aanvulling
   * 2026-12-29). Nooit loggen of teruggeven.
   */
  readonly naam?: string;
}

/**
 * Rollen van een medewerker; een token met een van deze rollen én `inwoner` of `beheerder` is ongeldig (ADR-0025,
 * ADR-0035). `toetser` en `besluitvormer` zijn rollen per gemeente, los van het team; samen met `consulent` of
 * `teamleider` mag (ADR-0037, optie 3A; besluit 5 en 7 in docs/context/wmo-aanvraag/besluiten-briefing-e.md). Jeugd heeft
 * eigen rollen, en Inkomen ook (R-072 van inkomen); een medewerker mag rollen van meer domeinen hebben (ADR-0042, optie 2A).
 */
export const MEDEWERKERSROLLEN = [
  'consulent',
  'teamleider',
  'toetser',
  'besluitvormer',
  'jeugdconsulent',
  'jeugdteamleider',
  'jeugdbesluitvormer',
  'inkomensconsulent',
  'inkomensteamleider',
  'inkomensbesluitvormer',
  'uitkeringsadministrateur',
] as const;

/**
 * De rol van de vaste systeemactoren (R-005). Die hebben geen token; een token met deze rol is ongeldig, zodat
 * niemand met een token de rechten van de systeemactor krijgt (ADR-0025, aanvulling 2026-11-12).
 */
export const SYSTEEMROL = 'systeem';

/**
 * De vaste rol van de beheerrol van de database (R-005, ADR-0035). Die heeft geen token; een token met deze rol is
 * ongeldig, net als met `systeem`.
 */
export const BEHEERROL = 'beheer';

/**
 * De rol van wie teams en medewerkers inricht (R-023, ADR-0035). Een token met deze rol en een rol van een
 * medewerker of `inwoner` is ongeldig: wie beheert, geeft zichzelf zo geen toegang tot meldingen (BH2, BE-S3).
 */
export const BEHEERDERSROL = 'beheerder';

/**
 * De rol van wie voorstellen van een beheerder beoordeelt (R-079; ADR-0052, aanvulling 2026-12-29, deel 4). Samen met `beheerder` mag, zodat twee
 * beheerders elkaar controleren: niemand beoordeelt zijn eigen voorstel. Samen met een rol van een medewerker of `inwoner` is een token ongeldig.
 */
export const GOEDKEURDERSROL = 'goedkeurder';

export class NietGeauthenticeerd extends Error {
  constructor(reden: string) {
    super(reden);
    this.name = 'NietGeauthenticeerd';
  }
}

/** Levert de sleutels van een issuer. In productie de JWKS van Keycloak; in tests lokaal. */
export type SleutelBron = (issuer: string) => JWTVerifyGetKey;

// Keycloak-specifiek (ADR-0004, ADR-0014): de JWKS-locatie van een realm.
export const keycloakSleutels: SleutelBron = (issuer) =>
  createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));

/**
 * Controleert een bearer-token en bepaalt de gemeente uit de issuer (ADR-0014). Een token wordt
 * alleen geaccepteerd met een bekende issuer, de sleutels van precies die issuer, de juiste
 * audience, RS256 en een geldige looptijd.
 */
export class TokenControle {
  readonly #configuratie: AuthenticatieConfiguratie;
  readonly #sleutels: ReadonlyMap<string, JWTVerifyGetKey>;

  constructor(configuratie: AuthenticatieConfiguratie, bron: SleutelBron = keycloakSleutels) {
    this.#configuratie = configuratie;
    this.#sleutels = new Map([...configuratie.issuers.keys()].map((issuer) => [issuer, bron(issuer)]));
  }

  async controleer(authorization: string | undefined): Promise<Gebruiker> {
    const token = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1];
    if (!token) {
      throw new NietGeauthenticeerd('Geen bearer-token');
    }

    // De ongeverifieerde issuer dient alleen om de sleutels te kiezen; jwtVerify controleert
    // daarna de handtekening met precies die sleutels en eist dezelfde issuer.
    let issuer: string | undefined;
    try {
      issuer = decodeJwt(token).iss;
    } catch {
      throw new NietGeauthenticeerd('Geen geldig JWT');
    }
    const gemeente = issuer === undefined ? undefined : this.#configuratie.issuers.get(issuer);
    const sleutels = issuer === undefined ? undefined : this.#sleutels.get(issuer);
    if (issuer === undefined || gemeente === undefined || sleutels === undefined) {
      throw new NietGeauthenticeerd('Onbekende issuer');
    }

    try {
      const { payload } = await jwtVerify(token, sleutels, {
        issuer,
        audience: this.#configuratie.audience,
        algorithms: ['RS256'],
      });
      if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
        throw new NietGeauthenticeerd('Token zonder subject');
      }
      const rollen = realmRollen(payload);
      if (rollen.includes(SYSTEEMROL)) throw new NietGeauthenticeerd('Token met de rol systeem');
      if (rollen.includes(BEHEERROL)) throw new NietGeauthenticeerd('Token met de rol beheer');
      const beheert = [BEHEERDERSROL, GOEDKEURDERSROL].some((rol) => rollen.includes(rol));
      if (beheert && [...MEDEWERKERSROLLEN, 'inwoner'].some((rol) => rollen.includes(rol))) {
        throw new NietGeauthenticeerd(
          'Token met de rol beheerder of goedkeurder en een rol van een medewerker of inwoner',
        );
      }
      if (beheert && typeof payload['name'] === 'string') {
        return { id: payload.sub, gemeente, rollen, naam: payload['name'] };
      }
      if (!rollen.includes('inwoner')) return { id: payload.sub, gemeente, rollen };
      if (MEDEWERKERSROLLEN.some((rol) => rollen.includes(rol))) {
        throw new NietGeauthenticeerd('Token met de rol inwoner en een rol van een medewerker');
      }
      return { id: payload.sub, gemeente, rollen, bsn: bsnUitDigid(payload) };
    } catch (fout) {
      if (fout instanceof NietGeauthenticeerd) throw fout;
      throw new NietGeauthenticeerd('Token ongeldig');
    }
  }
}

// Keycloak-specifiek: realm-rollen staan in realm_access.roles.
function realmRollen(payload: Record<string, unknown>): string[] {
  const toegang = payload['realm_access'];
  if (typeof toegang !== 'object' || toegang === null) return [];
  const rollen = (toegang as { roles?: unknown }).roles;
  return Array.isArray(rollen) ? rollen.filter((rol): rol is string => typeof rol === 'string') : [];
}

// De gesimuleerde DigiD (ADR-0025, 1A): het BSN in de claim `bsn`. Zonder geldig BSN geen inwoner.
function bsnUitDigid(payload: Record<string, unknown>): Bsn {
  const waarde = payload['bsn'];
  if (typeof waarde !== 'string') throw new NietGeauthenticeerd('Inwoner zonder BSN');
  try {
    return parseBsn(waarde);
  } catch {
    throw new NietGeauthenticeerd('Inwoner zonder geldig BSN');
  }
}
