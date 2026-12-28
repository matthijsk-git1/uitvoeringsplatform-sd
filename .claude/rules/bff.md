---
paths:
  - "apps/bff/**"
---

# BFF

- `pnpm --filter @uitvoeringsplatform/bff start`: BFF van de werkplek na `pnpm build` (ADR-0018),
  op `127.0.0.1:3001` (`HOST`, `BFF_PORT`); vereist `GEMEENTEN`, `KEYCLOAK_URL`, `API_URL`,
  `WERKPLEK_URL` en `WERKPLEK_CLIENT_SECRET_<NAAM>` per gemeente. Met `BFF_APP=portaal` dezelfde
  BFF voor het portaal (ADR-0026): client `portaal`, `PORTAAL_URL` en `PORTAAL_CLIENT_SECRET_<NAAM>`,
  cookies `portaal_*`. Na het inloggen toetst de BFF de rol via `GET /ik`: het portaal eist
  `inwoner`, de werkplek weigert die (terug met `?inloggen=geweigerd`); de proxy zet in het portaal
  alleen `/api/ik` en `/api/portaal/*` door, in de werkplek alles behalve `/api/portaal/*`; optioneel `VERTROUWDE_PROXY_HOPS`
  (standaard 0; achter nginx 1: dan telt het adres dat nginx in `X-Forwarded-For` zet). Routes: `GET /health`,
  `GET /auth/gemeenten`, `GET /auth/inloggen/:gemeente` (hoogstens 20 per minuut per IP-adres, anders 429;
  hoogstens 1000 open pogingen, anders 503; dreigingsmodel M4; in het portaal optioneel `?bericht=<ID>`: na het
  inloggen naar dat bericht, alleen een getoetst ID, nooit een adres, KG12; in de werkplek optioneel
  `?scherm=<naam>&zaak=<nummer>`: terug naar dezelfde zaak, `doel-na-inloggen.ts`), `GET /auth/terug`, `GET /auth/ik`,
  `POST /auth/uitloggen`, en `/api/*` door naar de API met het token uit de sessie; elk
  wijzigend verzoek vereist de header `X-Werkplek: 1` (CSRF)
- Elk antwoord heeft een `X-Verzoeknummer`; hetzelfde nummer gaat naar de API en staat in de log van beide (ADR-0003, aanvulling 2026-12-25).
  `log/plek.ts` en `log/verzoeknummer.ts` staan ook in de API, met dezelfde inhoud: wijzig ze samen
- `pnpm --filter @uitvoeringsplatform/bff test:integratie`: inloggen en `/api/*` via de BFF van de
  werkplek en die van het portaal tegen de echte Keycloak en API, met dezelfde variabelen als de
  integratietests van de API plus `API_URL`, `WERKPLEK_URL`, `PORTAAL_URL` en de client-secrets van
  beide clients
