# ADR-0026: Het portaal voor de inwoner: een eigen app en een eigen BFF-proces met de client `portaal`

- Status: besloten
- Datum: 2026-10-21
- Beslisser: Matthijs (richting gekozen 2026-10-21: optie A)
- Correctie (2026-12-05, drift): hier stond ook "nog niet besloten", naast de status besloten. De status is
  besloten, zoals in `README.md` van de ADR's; de datum van het akkoord op optie A staat niet in de repository.

## Context

Stap 1 van de walking skeleton is melden via het inwonerportaal (`docs/ontwerp/flows-walking-skeleton.md`,
schermen P1 Melden, P2 Ontvangstbevestiging en P3 Mijn zaak). De API heeft de routes al
(`POST /portaal/meldingen`, `GET /portaal/meldingen/:id`, ADR-0025), maar er is geen scherm en geen
manier om als inwoner in te loggen buiten de testclient. ADR-0025 liet dat open: "Een client `portaal`
voor de schermen van de inwoner volgt met het plan voor die schermen." Dit ADR legt vast waar de
schermen draaien en hoe de inwoner inlogt.

Wat vastligt:

- [F] Tokens leven alleen in een BFF; de browser krijgt een sessiecookie (ADR-0018, RFC 10017).
- [F] De BFF kent nu één client, `werkplek`, met vaste namen: `clientId: 'werkplek'`, `WERKPLEK_URL`,
  `WERKPLEK_CLIENT_SECRET_<NAAM>` en het inlogcookie `werkplek_inlog` (`apps/bff/src/configuratie.ts`,
  `auth.controller.ts`).
- [F] De BFF vraagt na het inloggen gemeente en rollen op bij `GET /ik`; die route laat nu alleen
  `consulent` en `teamleider` toe, dus een inwoner krijgt 403.
- [F] Inwoners en medewerkers staan in dezelfde realm; de scheiding rust op de rollen, op de weigering
  van gemengde tokens in de API en op `controleer-realms.mjs` (ADR-0025).
- [F] De claim `bsn` staat nu alleen in de testclient (`scripts/ci/keycloak/testclient.json`). Actie
  P3 in `docs/dreigingsmodel/portaal.md`: een client `portaal` met de claim, de client `werkplek` zonder.
- [F] Cookies zijn per host, niet per poort (RFC 6265, par. 8.5). `localhost:5173` en
  `localhost:5174` delen dus cookies; twee apps met dezelfde cookienaam overschrijven elkaars sessie.
- [F] Het lo-fi ontwerp maakt het portaal eerst voor de telefoon (`docs/ontwerp/lofi-walking-skeleton.md`).

## Opties

### Optie A: een eigen app `apps/portaal` en dezelfde BFF-code als tweede proces

Een React-app op een eigen origin (lokaal `localhost:5174`), en een tweede proces van `apps/bff` met
`BFF_APP=portaal`: client `portaal`, eigen URL, eigen secrets en eigen cookienamen.

- Voor: werkplek en portaal hebben elk een eigen sessieopslag, eigen cookies en een eigen origin; een
  inwonersessie kan nooit een medewerkersessie zijn, ook niet door een fout in de routering. [P]
- Voor: per app een vaste lijst van routes naar de API: het portaal alleen `/api/portaal/*` en
  `/api/ik`, de werkplek alles behalve `/api/portaal/*`. [P]
- Voor: één codebase voor de BFF; de tests van de inlogflow gelden voor beide. [F]
- Voor: de bundel van de inwoner bevat geen code van de werkplek, en andersom. [F]
- Tegen: een proces en een app meer in `lokaal.sh`, `test-omgeving.sh` en later het cluster (een
  image, een Deployment, NetworkPolicies). [F]
- Tegen: de BFF krijgt een configuratiekeuze; een fout in die keuze (de werkplek-BFF met de
  portaalclient) moet een test tegenhouden. [P]

### Optie B: één BFF-proces met twee clients

De BFF bedient beide apps; per verzoek kiest hij de client op basis van de origin of het pad.

- Voor: één proces minder. [F]
- Tegen: de sessies en routes van inwoners en medewerkers lopen door één proces en één sessieopslag;
  de keuze van de client per verzoek is precies de code die beide soorten gebruikers scheidt. [P]
- Tegen: de inloglimiet (D1) en de grens van 1000 open pogingen worden gedeeld. [F]

### Optie C: de schermen van de inwoner in de werkplek-app

- Voor: de minste code; geen nieuwe app of nieuw proces. [F]
- Tegen: één bundel, één origin en één client voor inwoner en medewerker; de client zou de claim `bsn`
  moeten krijgen, en dan krijgt ook een medewerker die claim in het token als het attribuut bestaat. [P]
- Tegen: telefoon eerst voor de inwoner, een breed scherm voor de werkplek; twee lay-outs in één app. [A]

## Besluit

Voorgesteld: optie A.

- **App:** `apps/portaal`, React met NL Design System en het thema uit `packages/design-system`
  (ADR-0007), zelfde opbouw als `apps/werkplek` (Vite, Vitest). Lokaal op `localhost:5174`, de
  devserver en `vite preview` zetten `/auth` en `/api` door naar de BFF van het portaal. Dezelfde
  securityheaders als de werkplek (M3, LES-0006).
- **BFF:** `BFF_APP` is `werkplek` (standaard, zodat alles van nu blijft werken) of `portaal`.
  - Bij `portaal`: client `portaal`, `PORTAAL_URL` en `PORTAAL_CLIENT_SECRET_<NAAM>`, poort uit
    `BFF_PORT` (lokaal 3002).
  - Cookienamen per app (`portaal_sessie`, `portaal_inlog`), omdat cookies per host gelden.
  - Na het inloggen controleert de BFF de rollen uit `GET /ik`: het portaal eist `inwoner`, de werkplek
    weigert `inwoner`. Klopt de rol niet, dan geen sessie en terug naar het startscherm met een melding.
  - De proxy laat per app alleen de eigen routes door; andere paden geven 404 zonder de API te vragen.
- **Keycloak:** per realm een vertrouwelijke client `portaal` met PKCE, de audience-mapper en een mapper
  voor `bsn`; redirect-URI `http://localhost:5174/auth/terug` (en https). De client `werkplek` krijgt geen
  mapper voor `bsn`. Het secret staat niet in de realm-export; de scripts zetten een wegwerpsecret, zoals
  bij de werkplek (ADR-0018).
- **Controle:** `controleer-realms.mjs` weigert een mapper voor `bsn` in een andere client dan
  `portaal`; `test-controles.sh` krijgt daar een geval voor.
- **API:** `GET /ik` ook voor de rol `inwoner`, met alleen ID, gemeente en rollen, nooit het BSN.
- **Nieuwe dependency:** geen. Formuliervelden uit `@nl-design-system-candidate` als ze er zijn (valt
  onder ADR-0007); anders semantische HTML met tokens in `packages/design-system`.
- **Het cluster** (image, Deployment, NetworkPolicies, `cluster:specificaties`) volgt in een eigen stap,
  als het portaal lokaal werkt.

## Uitwerking (2026-10-21, bij de bouw van de BFF)

- De rolcontrole gebeurt bij `/auth/terug`, vóór er een sessie is: past de rol niet, of kan de API de
  rollen niet geven, dan geen sessie en terug naar `?inloggen=geweigerd`. De BFF leest zelf geen rollen
  uit het token; het blijft `GET /ik` van de API (ADR-0018).
- Bij een weigering logt de BFF niet uit bij Keycloak [A]. De sessie bij de realm blijft, dus wie met het
  verkeerde account is ingelogd, moet daar eerst uitloggen. Uitloggen bij de realm vraagt een eigen
  terugkeer-URL per melding; dat volgt als het in de schermen lastig blijkt.
- De proxy toetst het pad nadat de URL-parser het heeft genormaliseerd, zonder onderscheid tussen hoofd-
  en kleine letters (de router van de API maakt dat onderscheid ook niet), en weigert een dubbele of
  gecodeerde slash of backslash (`app-soort.ts`). Een geweigerd pad geeft 404 zonder de API te vragen.
- De header tegen CSRF blijft `X-Werkplek: 1`, ook in het portaal [P]: een vaste header die een
  formulier van een andere site niet kan meesturen; de naam doet er niet toe.
- `controleer-realms.mjs` weigert een mapper voor `bsn` in een andere client dan `portaal` en in elke
  clientscope, want een clientscope kan voor elke client gelden.

## Uitwerking (2026-10-21, het portaal in het lokale cluster)

- Volgens het patroon van de werkplek (ADR-0021 tot en met ADR-0023), zonder nieuwe dependency of
  extern image: een vierde eigen image `portaal` (nginx-unprivileged met hetzelfde template, dus
  dezelfde securityheaders) en een tweede Deployment van het BFF-image, `bff-portaal`, met
  `BFF_APP=portaal` en het Secret `portaal-client`.
- Van buiten op `https://localhost:5174` (NodePort 30174), met een eigen certificaat en sleutel in
  `portaal-tls`; dezelfde host als de werkplek, dus eigen cookienamen blijven nodig.
- NetworkPolicies: het portaal alleen naar `bff-portaal`, en alleen het portaal bij `bff-portaal`;
  de werkplek en het portaal kunnen niet bij elkaars BFF. Daarop rust `VERTROUWDE_PROXY_HOPS=1` voor
  de BFF van het portaal (D1, LES-0008).
- Het image wordt gescand, krijgt een SBOM, wordt keyless ondertekend en met de SBOM-attestatie
  gecontroleerd zoals de andere; de `ClusterImagePolicy` voor `localhost:5001/uitvoeringsplatform/*`
  dekt het al.
- Getoetst in het cluster: de rooktest logt ook als `sam` in via het portaal, `controleer-afscherming.sh`
  toetst de verbindingen van en naar het portaal en `bff-portaal`, `controleer-inloglimiet.sh` de
  inloglimiet van beide BFF's, en `cluster:specificaties` draait axe ook op het portaal.

## Gevolgen

- Positief: de inwoner logt in via een scherm, zonder token in de browser, en de claim `bsn` komt alleen
  in tokens van de client `portaal` (dreigingsmodel, P3).
- Positief: twee gescheiden sessies; een fout in de ene app geeft geen toegang tot de andere.
- Negatief: een proces en een app meer om te starten, te testen en straks uit te rollen; de omgevingstest
  wordt langer.
- Negatief: inwoner en medewerker blijven in één realm (ADR-0025); de rolcontrole in de BFF is een extra
  laag, geen vervanging van de controle in de API.
- Omkeerbaarheid: hoog. Naar optie B kost het een keuze per verzoek in de BFF; de API en de apps blijven
  gelijk. De client `portaal` blijft in elke optie nodig.

## Bronnen

- RFC 6265, HTTP State Management Mechanism, par. 8.5 (cookies gelden niet per poort):
  https://www.rfc-editor.org/rfc/rfc6265#section-8.5
- RFC 10017, OAuth 2.0 for Browser-Based Applications (zie ADR-0018)

## Aanvulling (2026-12-05): het bericht als doel na het inloggen (portaal)

- Status: besloten (Matthijs, 2026-12-05: akkoord op V1 uit ADR-0031, aanvulling 2026-12-05).
- [F] De link in de kennisgeving gaat naar het bericht zelf (Awb art. 2:10 lid 2, per 2027-01-01). Wie hem zonder
  sessie opent, moet na het inloggen bij dat bericht uitkomen, niet op "mijn zaken".
- **Vorm.** `GET /auth/inloggen/:gemeente` neemt in de BFF van het portaal een optionele `?bericht=<ID>`. De BFF neemt
  het alleen aan als één waarde die past bij `^[A-Za-z0-9-]{1,100}$` (`berichtUitVerzoek` in
  `apps/bff/src/auth/doel-na-inloggen.ts`); anders logt de inwoner gewoon in, zonder fout. Het ID gaat mee in de
  inlogpoging in de opslag van de BFF (`InlogPoging.bericht`), niet in een cookie of in de state naar de realm. Na een
  geslaagde `/auth/terug` gaat de browser naar `PORTAAL_URL` + `/berichten/` + het gecodeerde ID
  (`adresNaInloggen`); na een fout of weigering naar `/?inloggen=...` zoals voorheen. De werkplek negeert de parameter.
- **Geen open redirect** (dreigingsmodel `kennisgeving.md`, KG12): het adres komt altijd uit de vaste origin van de app,
  een vast pad en een getoetst ID; geen invoer kan naar een andere site leiden. Of het bericht van de inwoner is,
  beslist de API (404 met een auditregel).
- **Het portaal**: het startscherm op `/berichten/:id` zet `?bericht=<ID>` in de links om in te loggen
  (`inloggenBij` in `apps/portaal/src/Startscherm.tsx`).
- **Toetsen**: `doel-na-inloggen.test.ts` en `auth.controller.test.ts` (een adres, `//`, een backslash, een pad omhoog,
  een gecodeerde slash, een regeleinde, twee waarden, te lang, de werkplek, een geweigerde inlog, niets in de cookie of
  de doorverwijzing naar de realm); `inloggen.integratie.test.ts` tegen de echte Keycloak; `Startscherm.test.tsx` in het
  portaal.
