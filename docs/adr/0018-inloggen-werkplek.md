# ADR-0018: Inloggen in de werkplek: backend-for-frontend, tokens nooit in de browser

- Status: besloten
- Datum: 2026-10-17
- Beslisser: Matthijs (akkoord op optie B, 2026-10-17)

## Context

De werkplek moet een consulent laten inloggen en de werkvoorraad tonen (PoC-plan, week 2). De
API accepteert alleen een bearer-token uit de realm van een gemeente en leidt de gemeente af uit
de issuer (ADR-0014). ADR-0014 liet "inloggen in de werkplek (OIDC met PKCE)" open. Te kiezen:
waar de tokens leven, hoe de werkplek weet bij welke gemeente iemand inlogt, en welke library.

- [F] RFC 10017 (BCP 212, augustus 2026), "OAuth 2.0 for Browser-Based Applications", beschrijft
  drie patronen. Een backend-for-frontend (BFF) is een vertrouwelijke client die de tokens op de
  server houdt achter een sessiecookie; de RFC raadt die "strongly" aan voor zakelijke en
  gevoelige toepassingen. Een browser-client die zelf tokens haalt, is volgens de RFC kwetsbaar
  voor alle beschreven aanvallen; PKCE is dan verplicht en refresh-tokens moeten roteren.
- [F] De werkplek toont persoonsgegevens uit het sociaal domein; nu synthetisch, straks echt.
- [F] `openid-client` 6.8.8 (MIT, 2026-09-05) is een OIDC-client voor de server, met als
  dependencies `jose` (gebruiken we al, ADR-0014) en `oauth4webapi`. `oidc-client-ts` 3.5.0
  (Apache-2.0, 2026-03-13) is de gangbare client voor de browser (npm, opgevraagd 2026-10-17).
- [F] De Keycloak-realms hebben nu een client `uitvoeringsplatform-api` als audience en een
  `testclient` met de grant `password`, alleen voor tests (ADR-0014).

## Opties

### Optie A: de werkplek als publieke OIDC-client in de browser
`oidc-client-ts` met PKCE; het access-token in het geheugen van de browser; de werkplek roept
de API rechtstreeks aan met dat token.
- Voor: geen extra onderdeel; de API blijft zoals hij is. [A]
- Voor: het minste werk. [A]
- Tegen: het token staat in de browser; een kwaadaardig script (XSS, een gecompromitteerde
  dependency) kan het stelen of zelf een nieuwe flow starten (RFC 10017). [F]
- Tegen: de API moet CORS toestaan voor de werkplek. [A]

### Optie B: een aparte, dunne BFF (`apps/bff`)
Een NestJS-app (ADR-0002) die de OIDC-flow doet als vertrouwelijke client met PKCE, de tokens
server-side in een sessie houdt en `/api/*` doorzet naar de API met het bearer-token erbij.
De browser krijgt alleen een sessiecookie.
- Voor: het patroon dat RFC 10017 aanraadt voor gevoelige toepassingen. [F]
- Voor: de API blijft een pure resource server met bearer-tokens; ADR-0014, de API-driver en
  alle bestaande tests blijven ongewijzigd. [A]
- Voor: werkplek en BFF op één origin, dus geen CORS. [A]
- Tegen: een extra onderdeel om te bouwen, te testen en uit te rollen. [F]
- Tegen: sessies moeten ergens leven; in het geheugen gaan ze verloren bij een herstart en
  werken ze niet met meer dan één replica. [F]
- Tegen: een cookie vraagt bescherming tegen CSRF. [F]

### Optie C: de BFF in het API-proces
Dezelfde flow als B, maar als module in de API; de API accepteert dan naast bearer-tokens ook
een sessiecookie.
- Voor: geen extra onderdeel om uit te rollen. [A]
- Tegen: de API krijgt twee manieren van authenticatie, en de guard die nu alleen issuer en
  token controleert, wordt complexer; dat is precies de code die de scheiding tussen
  gemeenten bewaakt (ADR-0014). [P]

### Kiezen van de gemeente
De realm moet bekend zijn vóór het inloggen. Mogelijkheden: een keuzescherm met de gemeenten,
een pad per gemeente (`/vlietdorp/`), of een hostnaam per gemeente. De keuze bepaalt alleen bij
welke realm iemand inlogt; de API vertrouwt daarna alleen de issuer van het token (ADR-0014),
dus een gemanipuleerde keuze geeft geen toegang tot een andere gemeente. [F]

## Besluit

Optie B, een aparte BFF met `openid-client`.

- **Flow:** authorization code met PKCE (S256), als vertrouwelijke client `werkplek` per realm,
  met dezelfde audience-mapper als de `testclient`. Routes in de BFF:
  `/auth/inloggen/:gemeente`, `/auth/terug`, `/auth/uitloggen` (ook uitloggen bij Keycloak) en
  `/auth/ik`. De gemeente in `/auth/inloggen/:gemeente` moet in `GEMEENTEN` staan.
- **Sessie:** willekeurig sessie-ID van 256 bits in een cookie met `HttpOnly`, `SameSite=Strict`
  en `Secure` (behalve op `localhost`). Access- en refresh-token alleen in de BFF. Voor de PoC
  een sessieopslag in het geheugen, achter een interface, zodat een gedeelde opslag later kan.
- **CSRF:** naast `SameSite=Strict` eist de BFF bij elk verzoek dat iets wijzigt een vaste
  header die een formulier van een andere site niet kan meesturen.
- **API-verkeer:** de BFF zet `/api/*` door naar de API, met het bearer-token uit de sessie en
  zonder de cookie. Verloopt het access-token, dan ververst de BFF het met het refresh-token.
- **Gemeente kiezen:** een startscherm met de gemeenten uit `GEMEENTEN`. Een hostnaam per
  gemeente kan later in de uitrol (week 4) zonder de BFF te veranderen. [A]
- **Eén origin:** in ontwikkeling zet de Vite-devserver `/auth` en `/api` door naar de BFF; bij
  de uitrol serveert de BFF ook de gebouwde werkplek. De API staat geen CORS toe.
- **Geheimen:** het client-secret per realm staat niet in de realm-bestanden. Het script van de
  lokale omgeving zet een wegwerpsecret via de Admin REST API, zoals nu de wachtwoorden.
- **Nieuwe dependency:** alleen `openid-client` (in `apps/bff`). Cookies lezen en zetten doen we
  zonder extra pakket.

Bewust buiten deze ADR: het werkvoorraadscherm zelf (NL Design System, ADR-0007) en de
browserdriver voor de acceptatietests (ADR-0006); die volgen op deze ADR.

## Uitwerking (2026-10-17, bij de bouw)

- Naast het sessiecookie (`SameSite=Strict`) is er een kortlevend inlogcookie met state, nonce
  en PKCE-verifier (alleen het ID; de waarden blijven in de BFF). Dat cookie is
  `SameSite=Lax`, met `Path=/auth/terug` en 10 minuten geldig: de terugkeer van Keycloak is
  een navigatie vanaf een andere site, en een `Strict`-cookie gaat dan niet mee [F]. Het is
  maar één keer te gebruiken.
- Het sessie-ID is altijd nieuw na het inloggen, nooit het ID van de inlogpoging (geen session
  fixation).
- Termijnen [P]: een sessie vervalt na 30 minuten zonder gebruik en na 8 uur hoe dan ook. Het
  access-token wordt ververst als het binnen 30 seconden verloopt; lukt dat niet, dan is de
  sessie weg.
- `/auth/ik` vraagt gemeente en rollen op bij `GET /ik` van de API. De BFF leest zelf geen
  rollen uit tokens; dat blijft op één plek (ADR-0014).
- `http` naar Keycloak alleen op de eigen machine (`127.0.0.1`, `localhost`); daarbuiten eist
  `openid-client` https.
- `/api/*` (proxy): het pad gaat letterlijk achter `API_URL` en de BFF controleert daarna dat
  de origin die van de API is, zodat `//andere-host` de host niet kan vervangen. Naar de API
  gaan alleen `accept`, `accept-language` en `content-type`, plus het bearer-token uit de
  sessie; terug naar de browser alleen `content-type` en de status. Een lichaam alleen als
  JSON [P]: de API kent geen andere invoer. Antwoordt de API niet binnen 10 seconden, dan 504;
  is ze onbereikbaar, dan 502. Op de twee routes met de grote body 45 seconden (ADR-0030, aanvulling
  2026-12-04).
- Auth en proxy delen één set afhankelijkheden, dus één sessieopslag; de test van de proxy
  loopt via de `AppModule` om juist die bedrading te bewaken.
- Aanvulling (2026-10-19): het adres van de afzender voor de inloglimiet (dreigingsmodel D1).
  `VERTROUWDE_PROXY_HOPS` zegt hoeveel proxy's vóór de BFF hun afzender achteraan in
  `X-Forwarded-For` zetten; Express (`trust proxy` met een aantal) neemt dan het adres op die
  plek van achteren. Standaard 0: de header telt niet. In het cluster 1, voor nginx in de pod van
  de werkplek. Bewust een aantal en geen adresbereik [P]: in kind komt verkeer van buiten via NAT
  binnen, en een bereik dat de pods omvat, kan ook het adres omvatten dat nginx als afzender
  ziet; dan telt een adres dat de afzender zelf invult. Een aantal hangt alleen af van wie de BFF
  kan bereiken, en dat legt de NetworkPolicy vast (LES-0008).
- Aanvulling (2026-11-12): wat de BFF nu doet, waar het afwijkt van de tekst hierboven.
  - **Headers terug naar de browser:** de status en alleen `content-type`, `content-disposition`,
    `x-content-type-options`, `content-security-policy` en `cache-control`. De vier na `content-type` zet de
    API bij een document: altijd als bijlage, niet als ander type geraden, niet in de pagina en niet in een
    cache (ADR-0030, dreigingsmodel documenten DOC5). Nooit `set-cookie` of andere headers van de API. [F]
    Bijgewerkt 2026-12-03 (#302 punt 2): ook `retry-after`, bij de 503 als de melding of het team even bezet is
    (ADR-0033, aanvulling 2026-11-14). De BFF probeert het niet zelf opnieuw (`MEE_NAAR_BROWSER` in
    `api-proxy.controller.ts`). [F]
  - **De build:** bij de uitrol serveert nginx de gebouwde werkplek en het portaal, en zet `/auth` en `/api`
    door naar de BFF van die app (ADR-0021, ADR-0026). De BFF serveert geen bestanden. Dat vervangt "bij de
    uitrol serveert de BFF ook de gebouwde werkplek" onder Eén origin. [F]
  - **Logging:** de BFF logt nu geen verzoeken, ook niet methode, pad en status (dreigingsmodel I7 in
    `docs/dreigingsmodel/werkvoorraad.md`). De [P] onder Gevolgen is dus niet gebouwd; wat er gelogd moet
    worden, blijft daar open. [F]
  - **De grote body:** op de ene route met een grote body van de app (ADR-0030) toetst de BFF eerst de
    CSRF-header (403) en de sessie (401), met dezelfde controles als op elke route, en leest hij de body pas
    daarna (dreigingsmodel documenten DOC4). [F]
- Aanvulling (2026-11-13): `Cache-Control` (dreigingsmodel verslag I5, VS1). De API zet `no-store` op elk
  antwoord, ook op een fout. De BFF zet `no-store` op elk eigen antwoord, ook `/auth/ik`, de redirects van
  inloggen en elke weigering. Op `/api/*` geeft hij daarna de `cache-control` van de API door, zoals hierboven;
  zet de API er geen, dan blijft `no-store`. Beide op één plek, in `pasInstellingenToe`. Getest in
  `guards.test.ts` en `portaal.controller.test.ts` van de API en `api-proxy.controller.test.ts` van de BFF. [F]
- Aanvulling (2026-11-13): de schermen zelf (dreigingsmodel verslag I5, VS8). nginx zette `no-cache` op de HTML
  van werkplek en portaal; Chromium liet een scherm met persoonsgegevens dan na uitloggen via Terug uit de
  back/forward-cache weer zien. Nu zet nginx `no-store` op elk scherm (een `map` op het pad: niet op `/assets/`,
  en op `/auth/` en `/api/` zet de BFF de header al), en vite preview leest die waarde uit het template
  (LES-0006). Komt een scherm toch uit die cache, dan herlaadt de app en vraagt de sessie opnieuw op. Getest
  in `tests/veiligheid/terug-na-uitloggen.ts` en `terugcache.test.ts`. Geen nieuw besluit: dezelfde regel als
  hierboven, nu ook voor de HTML. [F]
- Aanvulling (2026-12-04, besluit B9 van 2026-12-03; #196 punt 3): het foutfilter. Tot nu toe logde NestJS in de
  BFF een onverwachte fout met de melding en de stack, en zonder gemeente; de melding kan een waarde uit een antwoord
  van Keycloak of de API bevatten. Nu heeft de BFF hetzelfde filter als de API (`apps/bff/src/log/`, met een eigen
  kopie van `logregel`: BFF en API delen geen code): een HttpException gaat ongewijzigd door en komt niet in de log;
  een onverwachte fout krijgt hetzelfde antwoord als van NestJS, en één regel met de gemeente uit de sessie (zonder
  sessie `-`, nooit uit de URL), de route als patroon en de naam en code van de fout. Het filter staat in
  `pasInstellingenToe`, dus ook in de tests. Een lintregel `no-console` geldt nu ook in `apps/bff/src`. Getest in
  `onverwachte-fout.filter.test.ts` en `log.test.ts` van de BFF. De BFF logt nog steeds geen verzoeken. [F]

## Gevolgen

- Positief: geen token in de browser; een XSS-lek kan hooguit verzoeken doen zolang de pagina
  open is, maar geen token meenemen (RFC 10017).
- Positief: de API en alle bestaande tests blijven ongewijzigd.
- Negatief: een extra onderdeel, ook in Kubernetes in week 4.
- Negatief: sessies in het geheugen: een herstart van de BFF logt iedereen uit, en meer
  replica's kunnen pas met een gedeelde sessieopslag. [Q] Welke opslag dat wordt, besluiten we
  bij de uitrol.
- Negatief: de BFF ziet alle API-verkeer van de werkplek. Hij logt geen inhoud, alleen
  methode, pad en status. [P]
- Negatief: meer werk dan optie A; schatting twee à drie PR's voor de BFF. [A]
- Omkeerbaarheid: middel. Terug naar optie A kan, want de API blijft bearer-only; de BFF
  verdwijnt dan en de werkplek krijgt een OIDC-client.

## Bronnen

- RFC 10017, OAuth 2.0 for Browser-Based Applications:
  https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/
- npm: `openid-client`, `oidc-client-ts`, `react-oidc-context`, `keycloak-js` (opgevraagd
  2026-10-17)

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

## Aanvulling (2026-12-25): terug naar dezelfde zaak na het inloggen (werkplek)

- Status: besloten (Matthijs, 2026-12-24: akkoord op het voorstel over de inwoner en de consulent, AUD-064).
- [F] Een sessie vervalt na dertig minuten zonder verzoek. Wie daarna een zaak vernieuwde of een link naar een zaak opende, kwam na het
  inloggen op het startscherm en moest de zaak opnieuw zoeken.
- **Vorm.** Het startscherm van de werkplek op een scherm over één zaak zet `?scherm=<naam>&zaak=<nummer>` in de links om in te loggen
  (`inloggenBij` in `apps/werkplek/src/zaakdoel.ts`). De BFF kent een vaste lijst met namen en paden (`ZAAKSCHERMEN` in
  `apps/bff/src/auth/doel-na-inloggen.ts`), neemt als nummer alleen één waarde aan die past bij `^[A-Za-z0-9-]{1,100}$`, en bouwt het adres
  zelf. Alles anders geeft geen doel: dan gewoon inloggen, zonder fout. `doelUitVerzoek` vervangt `berichtUitVerzoek` en doet het bericht van
  het portaal op dezelfde manier. Het pad blijft in de inlogpoging in de BFF (`InlogPoging.doel`), niet in een cookie of in de state naar
  de realm.
- **Geen open redirect:** er gaat nooit een adres mee, ook geen pad (KG12 in `kennisgeving.md`). Of de medewerker de zaak mag zien, beslist
  de API na het inloggen (404 met een auditregel), ook als iemand anders inlogt.
- **Niet:** lijsten en startschermen. Een lijst opent zonder zoeken opnieuw via de kop.
- **Toetsen:** `doel-na-inloggen.test.ts` (ook dat de lijst in de BFF en die in de werkplek gelijk zijn), `auth.controller.test.ts`,
  `inloggen.integratie.test.ts`, `zaakdoel.test.ts` (elk scherm met een nummer in het pad staat in de lijst) en `App.test.tsx`.

## Aanvulling (2026-12-25): het verzoeknummer (AUD-009)

- **Aanleiding.** Een medewerker met een foutscherm kon niets doorgeven waarmee de regel in de log te vinden is, en de regels van de BFF en de API
  waren niet aan elkaar te koppelen.
- **Vorm.** `pasInstellingenToe` geeft elk verzoek als eerste een nummer, in de kop `X-Verzoeknummer` van het antwoord en van het verzoek aan
  de API. Wat de browser in die kop stuurt, telt niet. De vorm van de log en de regels bij het nummer staan in ADR-0003, aanvulling 2026-12-25.
- **Kopieën.** `plek.ts` en `verzoeknummer.ts` staan in de BFF en in de API, met dezelfde inhoud: ze delen geen code. Een test houdt ze gelijk.
- **Logging.** De BFF logt nog steeds geen verzoeken. Nieuw is alleen een regel als de API geen antwoord gaf, of niet op tijd.
