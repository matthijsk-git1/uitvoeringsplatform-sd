import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';
import type { SleutelBron } from './token-controle.js';

// Alleen voor tests: lokaal gemaakte sleutels en tokens, zonder Keycloak.
export const KEYCLOAK_URL = 'http://keycloak.test';
export const AUDIENCE = 'uitvoeringsplatform-api';
export const issuerVan = (realm: string): string => `${KEYCLOAK_URL}/realms/${realm}`;

type Sleutelpaar = Awaited<ReturnType<typeof generateKeyPair>>;

export interface TestSleutels {
  /** Per realm een eigen sleutelpaar, zoals in Keycloak. */
  readonly paren: ReadonlyMap<string, Sleutelpaar>;
  readonly bron: SleutelBron;
}

export async function maakTestSleutels(realms: readonly string[]): Promise<TestSleutels> {
  const paren = new Map<string, Sleutelpaar>();
  const jwks = new Map<string, ReturnType<typeof createLocalJWKSet>>();
  for (const realm of realms) {
    const paar = await generateKeyPair('RS256');
    const publiek = { ...(await exportJWK(paar.publicKey)), kid: `${realm}-sleutel`, alg: 'RS256', use: 'sig' };
    paren.set(realm, paar);
    jwks.set(issuerVan(realm), createLocalJWKSet({ keys: [publiek] }));
  }
  const bron: SleutelBron = (issuer) => {
    const sleutels = jwks.get(issuer);
    if (!sleutels) throw new Error(`Geen testsleutels voor ${issuer}`);
    return sleutels;
  };
  return { paren, bron };
}

export interface TokenOpties {
  /** De claim `bsn` van de gesimuleerde DigiD (ADR-0025); synthetisch. */
  bsn?: unknown;
  /** De claim `name` uit de standaardscope `profile`; synthetisch. */
  naam?: unknown;
  readonly realm: string;
  /** Onderteken met de sleutel van een andere realm dan de issuer. */
  readonly sleutelVan?: string;
  readonly issuer?: string;
  readonly audience?: string;
  readonly verlooptOver?: string;
  readonly rollen?: readonly string[];
  readonly sub?: string;
}

export async function maakToken(sleutels: TestSleutels, opties: TokenOpties): Promise<string> {
  const sleutelRealm = opties.sleutelVan ?? opties.realm;
  const paar = sleutels.paren.get(sleutelRealm);
  if (!paar) throw new Error(`Geen sleutelpaar voor ${sleutelRealm}`);
  const payload: JWTPayload = {
    realm_access: { roles: [...(opties.rollen ?? ['consulent'])] },
    ...(opties.bsn === undefined ? {} : { bsn: opties.bsn }),
    ...(opties.naam === undefined ? {} : { name: opties.naam }),
  };
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'RS256', kid: `${sleutelRealm}-sleutel`, typ: 'JWT' })
    .setIssuer(opties.issuer ?? issuerVan(opties.realm))
    .setAudience(opties.audience ?? AUDIENCE)
    .setSubject(opties.sub ?? `gebruiker-${opties.realm}`)
    .setIssuedAt()
    .setExpirationTime(opties.verlooptOver ?? '5m')
    .sign(paar.privateKey);
}
