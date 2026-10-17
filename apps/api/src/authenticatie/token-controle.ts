import { createRemoteJWKSet, decodeJwt, type JWTVerifyGetKey, jwtVerify } from 'jose';
import type { GemeenteId } from '../gemeente/gemeente.js';
import type { AuthenticatieConfiguratie } from './configuratie.js';

/** De geauthenticeerde gebruiker. Alleen interne ID's, geen persoonsgegevens. */
export interface Gebruiker {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
}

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
      return { id: payload.sub, gemeente, rollen: realmRollen(payload) };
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
