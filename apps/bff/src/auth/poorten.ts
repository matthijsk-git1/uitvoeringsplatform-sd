import type { InlogPoging } from '../sessie/sessie-opslag.js';

export type Inlog = InlogPoging;

export interface Tokens {
  readonly accessToken: string;
  /** Epoch-milliseconden. */
  readonly verlooptOp: number;
  readonly refreshToken?: string | undefined;
  readonly idToken?: string | undefined;
}

/** De OIDC-provider per gemeente (Keycloak-realm). Adapter: oidc-aanbieder.ts. */
export interface Identiteitsaanbieder {
  /** Nieuwe state, nonce en PKCE-verifier, en de URL waarheen de browser moet. */
  nieuweInlog(gemeente: string): Promise<{ url: URL; inlog: Inlog }>;
  /** Controleert state, nonce en PKCE, en wisselt de code in voor tokens. */
  wisselCode(gemeente: string, callback: URL, inlog: Inlog): Promise<Tokens>;
  ververs(gemeente: string, refreshToken: string): Promise<Tokens>;
  uitlogUrl(gemeente: string, idToken: string | undefined): Promise<URL>;
}

export interface Ik {
  readonly id: string;
  readonly gemeente: string;
  readonly rollen: readonly string[];
}

/** De API, aangeroepen met het access-token uit de sessie. */
export interface Api {
  ik(accessToken: string): Promise<{ status: number; lichaam?: Ik }>;
}

export const AANBIEDER = Symbol('Identiteitsaanbieder');
export const API = Symbol('Api');
export const OPSLAG = Symbol('SessieOpslag');
export const SESSIES = Symbol('SessieService');
export const INLOGLIMIET = Symbol('Inloglimiet');
