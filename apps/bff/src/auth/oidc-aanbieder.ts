import * as oidc from 'openid-client';
import type { Configuratie } from '../configuratie.js';
import type { Identiteitsaanbieder, Inlog, Tokens } from './poorten.js';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Keycloak-realms via openid-client (ADR-0018): authorization code met PKCE S256. */
export class OidcAanbieder implements Identiteitsaanbieder {
  readonly #configuraties = new Map<string, Promise<oidc.Configuration>>();

  constructor(
    private readonly configuratie: Configuratie,
    private readonly nu: () => number,
  ) {}

  async nieuweInlog(gemeente: string): Promise<{ url: URL; inlog: Inlog }> {
    const config = await this.#voor(gemeente);
    const inlog: Inlog = {
      gemeente,
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: this.configuratie.redirectUri,
      scope: 'openid',
      state: inlog.state,
      nonce: inlog.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(inlog.codeVerifier),
      code_challenge_method: 'S256',
    });
    return { url, inlog };
  }

  async wisselCode(gemeente: string, callback: URL, inlog: Inlog): Promise<Tokens> {
    const tokens = await oidc.authorizationCodeGrant(await this.#voor(gemeente), callback, {
      pkceCodeVerifier: inlog.codeVerifier,
      expectedState: inlog.state,
      expectedNonce: inlog.nonce,
      idTokenExpected: true,
    });
    return this.#naarTokens(tokens);
  }

  async ververs(gemeente: string, refreshToken: string): Promise<Tokens> {
    return this.#naarTokens(await oidc.refreshTokenGrant(await this.#voor(gemeente), refreshToken));
  }

  async uitlogUrl(gemeente: string, idToken: string | undefined): Promise<URL> {
    return oidc.buildEndSessionUrl(await this.#voor(gemeente), {
      post_logout_redirect_uri: `${this.configuratie.werkplekUrl}/`,
      client_id: this.configuratie.clientId,
      ...(idToken ? { id_token_hint: idToken } : {}),
    });
  }

  #naarTokens(tokens: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers): Tokens {
    return {
      accessToken: tokens.access_token,
      verlooptOp: this.nu() + (tokens.expiresIn() ?? 0) * 1000,
      refreshToken: tokens.refresh_token,
      idToken: tokens.id_token,
    };
  }

  // Discovery één keer per realm; mislukt die, dan bij het volgende verzoek opnieuw.
  #voor(gemeente: string): Promise<oidc.Configuration> {
    const realm = this.configuratie.gemeenten.find((g) => g.gemeente === gemeente);
    if (!realm) return Promise.reject(new Error(`Onbekende gemeente ${gemeente}`));
    let config = this.#configuraties.get(gemeente);
    if (!config) {
      const issuer = new URL(realm.issuer);
      // http alleen naar de eigen machine (lokale omgeving); daarbuiten altijd https.
      const opties =
        issuer.protocol === 'http:' && LOOPBACK.has(issuer.hostname)
          ? { execute: [oidc.allowInsecureRequests] }
          : undefined;
      config = oidc.discovery(issuer, this.configuratie.clientId, realm.clientSecret, undefined, opties);
      config.catch(() => this.#configuraties.delete(gemeente));
      this.#configuraties.set(gemeente, config);
    }
    return config;
  }
}
