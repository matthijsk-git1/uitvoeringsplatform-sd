# Dreigingsmodel: werkvoorraad, melding, oppakken en teamwerkvoorraad

Stand 2026-10-17, na ADR-0020; M1, M2 en M4 daarna uitgevoerd; M3 en M5 (deels) op 2026-10-18 in het cluster (ADR-0021); I8 en M5 bijgewerkt op 2026-11-12 (ADR-0021, aanvulling 2026-11-12); R4 en M8 aangevuld op 2026-11-14 (T2, herverdelen). Kort dreigingsmodel voor de eerste functionele route, zoals het
PoC-plan voor week 3 vraagt. Methode: STRIDE per vertrouwensgrens, op wat er nu in de code
staat. Elke maatregel verwijst naar code, test of ADR; elke open dreiging heeft een actie (M1
t/m M9).
Labels: [F] feit (staat in de code of is getest), [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Meldingen van inwoners. Nu alleen een ID, een meldingsdatum, een status, een team en een
  toewijzing; straks persoonsgegevens, mogelijk bijzondere (besluiten-teamleider, open vragen).
- De scheiding tussen gemeenten: één database en één realm per gemeente (ADR-0003, ADR-0014).
- De audittrail: wie wat wanneer en waarom raadpleegde of wijzigde (`security.md`).
- Tokens en sessies van medewerkers.

## Route en vertrouwensgrenzen

```mermaid
flowchart LR
  subgraph browser[Browser van de medewerker]
    W[Werkplek, React]
  end
  subgraph server[Platform]
    B[BFF, sessie en tokens]
    A[API, autorisatie en audit]
    DV[(gemeente_vlietdorp)]
    DH[(gemeente_heuvelstad)]
  end
  K[Keycloak, realm per gemeente]
  W -- "1. sessiecookie, X-Werkplek" --> B
  B -- "2. OIDC met PKCE" --> K
  B -- "3. bearer-token" --> A
  A -- "4. JWKS per issuer" --> K
  A -- "5. app-rol van de gemeente uit het token" --> DV
  A -.-> DH
```

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 browser → BFF | Sessiecookie, `/auth/*`, `/api/*` | Iedereen op het netwerk; een kwaadaardige site in dezelfde browser |
| G2 BFF ↔ Keycloak | Autorisatiecode, tokens | Keycloak; wie het verkeer kan zien |
| G3 BFF → API | Bearer-token van de gebruiker | Alleen de BFF hoort de API aan te roepen [A] |
| G4 API → database | Queries als app-rol van één gemeente | De database; de beheerrol staat buiten de API |
| G5 gemeente ↔ gemeente | Niets: er is geen pad | Een medewerker van een andere gemeente |

## Dreigingen en maatregelen

### S: vervalsen van identiteit

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| S1 | Vervalst of gemanipuleerd token, ook met een andere gemeente in de issuer | Alleen bekende issuers, de sleutels van precies die issuer, RS256, audience en looptijd (`token-controle.ts`, ADR-0014); integratietests "vervalst token" en "gemanipuleerde issuer" geven 401 | [F] gedekt |
| S2 | Verlopen of gestolen token wordt hergebruikt | Access-token 5 minuten (`accessTokenLifespan` 300); tokens alleen in de BFF, nooit in de browser (ADR-0018) | [F] gedekt |
| S3 | Sessiecookie stelen | `HttpOnly`, `SameSite=Strict`, 256 bits willekeurig, 30 minuten inactief en 8 uur maximaal (`cookies.ts`, `sessie-opslag.ts`); `Secure` alleen als de werkplek op https draait | [F] gedekt; [A] productie draait op https |
| S4 | Inlogflow kapen (code-injectie, replay) | PKCE, state en nonce; elke inlogpoging één keer te gebruiken (`neemInlog`); inlogcookie alleen op `/auth/terug` | [F] gedekt |
| S5 | Wachtwoorden raden bij Keycloak | Brute-forcebescherming in beide realms: na 5 mislukte pogingen een blokkade van 60 seconden, oplopend tot 15 minuten; de teller vervalt na 12 uur; geen permanente blokkade (ADR-0004); integratietest blokkeert na vijf foute wachtwoorden, ook het juiste | [F] gedekt (M1, 2026-10-17); [A] een aanvaller kan zo een account tijdelijk blokkeren |
| S6 | De `testclient` met wachtwoordgrant gaat mee naar een echte omgeving | Niet meer in de realm-export; `scripts/ci/testclient.sh` zet hem alleen in de testomgeving; `pnpm controle` weigert een realm-export met een testclient of de wachtwoordgrant (`controleer-realms.mjs`, ADR-0014) | [F] gedekt (M2, 2026-10-17) |

### T: knoeien met gegevens

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| T1 | SQL-injectie via melding-ID of peildatum | Zod aan de grens (ID-patroon, datumformaat), alleen geparametriseerde queries via Kysely (`security.md`, ADR-0011); SAST met Semgrep (ADR-0017) | [F] gedekt |
| T2 | Status wijzigen van een melding die niet van jou is | Rol consulent én toewijzing in de use case (`magBehandelen`); de update controleert status en toewijzing nog eens in dezelfde transactie (R-004, S4) | [F] gedekt |
| T3 | De audittrail achteraf aanpassen | App-rol heeft alleen SELECT en INSERT op `audit` (ADR-0012); test "de app-rol mag geen UPDATE, DELETE of TRUNCATE". Een herstel laat de audit alleen groeien en meldt regels die afwijken van de back-up; back-up en herstel schrijven zelf een auditregel (ADR-0021; `oefen-herstel.sh` in de job `cluster`) | [F] voor de app-rol en voor een herstel (2026-10-19); [Q] de beheerrol kan buiten het herstel om wel alles (M6) |
| T4 | Jezelf teamleider maken | De app-rol mag `team` en `teamlid` alleen lezen (migratie 0004, ADR-0020); getest. Wie de beheerrol heeft, kan lidmaatschappen wel wijzigen, en dat komt nu niet in de audit | [F] voor de app; [P] audit bij beheer van teams (besluiten-teamleider T2) |
| T5 | Proxy van de BFF naar een andere host laten wijzen | Pad achter de API-origin geplakt en de origin daarna gecontroleerd; geen redirects volgen; alleen een vaste lijst headers mee (`api-proxy.controller.ts`) | [F] gedekt |

### R: ontkennen

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| R1 | Een medewerker ontkent dat hij een melding zag | Auditregel per getoonde melding, in de lijst en bij inzien, met actor (`sub`), doel en tijdstip uit de database (ADR-0015, ADR-0020); de raadpleging faalt als de auditregel niet geschreven kan worden | [F] gedekt |
| R2 | Een geweigerde poging blijft onzichtbaar | Elke weigering op een melding geeft een auditregel, ook bij een verkeerde rol of een andere gemeente, in de eigen gemeente (ADR-0020; integratietests) | [F] gedekt |
| R3 | Niemand merkt een reeks geweigerde pogingen op | De auditregels staan er, maar niemand kijkt ernaar; er is geen logging of melding | [P] na de PoC: signaal bij veel `geweigerd` per medewerker (M7) |
| R4 | Een auditregel `raadplegen` van een teamleider lijkt een gerichte handeling, maar komt van het binnenkomen in de werkplek | Sinds T1 (2026-11-14) is de teamwerkvoorraad het startscherm van een teamleider zonder rol consulent (keuze 5). De BFF stuurt na het inloggen altijd naar `/` (`apps/bff/src/auth/auth.controller.ts`). Bij elke inlog en elk bezoek aan `/` of `/team` raadpleegt die teamleider dus de hele lijst van de eigen teams, met een auditregel per melding, doel `termijnen bewaken` (ADR-0020, gevolgen). Een regel van het binnenkomen is in de audit niet te onderscheiden van een regel van het bewust openen van de lijst. In de browserrun staat zo'n regel bijvoorbeeld vlak vóór een `raadplegen geweigerd` op dezelfde melding. Sinds T2 (2026-11-14) vraagt hetzelfde scherm bij elk bezoek ook `GET /mijn-teams`, voor de namen in de kolom Toegewezen en de keuzelijst bij herverdelen: bij het binnenkomen komt er dus ook per eigen team een auditregel `raadplegen` met doel `werk verdelen` (objecttype `team`, ADR-0034), ook als de teamleider niets herverdeelt. Na elk herverdelen haalt het scherm de lijst opnieuw op: nog eens een regel per melding van alle eigen teams. Dat gebeurt ook na een weigering op toegang (404) en na een antwoord dat niet zeker is (502, 504, een verbinding die wegvalt, of een geslaagd antwoord dat niet te lezen is): een geweigerde poging geeft dus, naast de regel `herverdelen geweigerd`, ook een regel `raadplegen` per melding (`TeamwerkvoorraadScherm.tsx`; review PR #248, punt 4) | [A] bedoeld: de teamleider komt binnen op het werk van de eigen teams (keuze 5); [Q] moet de audit het binnenkomen onderscheiden van een raadpleging op verzoek, of begint het startscherm van een teamleider liever zonder melding te tonen (bijvoorbeeld met tellers, zie de [Q] in `lofi-walking-skeleton.md`)? Sinds 2026-12-30 is er een tabblad met alleen aantallen (R-083, ADR-0053): dat geeft één regel `stappen raadplegen` per team en geen regel per melding. Het is niet het startscherm, dus aan het binnenkomen verandert niets |

### I: lekken van gegevens

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| I1 | Een medewerker van gemeente B ziet iets van gemeente A | Gemeente alleen uit de issuer, nooit uit URL of body; databaseverbinding per gemeente als eigen app-rol, zonder pad naar een andere database (ADR-0003, ADR-0012, ADR-0014); omgevingstest controleert dat de rollen elkaars database niet in kunnen; integratietest met een team met hetzelfde ID in Heuvelstad | [F] gedekt |
| I2 | Uit de foutcode afleiden dat een melding bestaat | Elke weigering op een melding is 404, wat de reden ook is (ADR-0015, ADR-0020) | [F] gedekt |
| I3 | Een consulent ziet meldingen van collega's via het team | Toegang tot een melding alleen via de toewijzing; het team geeft leden geen toegang (T3); scenario's en integratietests | [F] gedekt |
| I4 | De teamlijst groeit ongemerkt met persoonsgegevens | Vaste veldenlijst met een test die faalt bij een extra veld (T4). Sinds 2026-12-26 staat `wachtOp` erbij: alleen wie aan zet is, niet welke taak er openstaat of wat er in het besluit staat (ADR-0024, aanvulling 2026-12-26) | [F] gedekt |
| I9 | De werkvoorraad of het detail van de consulent groeit ongemerkt met persoonsgegevens | Vaste velden per antwoord van het doel `onderzoek`, ook genest (`EIGEN_WERKVOORRAAD_VELDEN`, `AFGERONDE_ZAAK_VELDEN`, `MELDING_DETAIL_VELDEN`); de use case kiest elk veld zelf, niets met `...` uit de opslag. `velden-onderzoek.test.ts` toetst met een opslag die naam, BSN en adres meegeeft (ADR-0024, aanvulling 2026-12-03). Sinds 2026-12-25 staan naam en geboortedatum van de cliënt wel in het detail, het verslag, de documenten en het besluit, alleen voor de toegewezen consulent (R-052, GC-245); de werkvoorraad niet. Sinds 2026-12-26 staan status en termijn ook bij het verslag, de documenten en het besluit (`ZAAKKOP_VELDEN`, en bij Jeugd `JEUGDZAAKKOP_VELDEN`) | [F] gedekt |
| I5 | Lid zijn van een team wordt verward met teamleider zijn | Teamleiderschap per team via de rol in het lidmaatschap, plus de rol teamleider in het token (T5); unit-, integratie- en acceptatietests | [F] gedekt |
| I6 | XSS in de werkplek leest gegevens of doet verzoeken namens de gebruiker | React escapet uitvoer; tokens staan niet in de browser (ADR-0018). In het cluster zet nginx een strikte CSP (`default-src 'self'`, `frame-ancestors 'none'`), `X-Frame-Options`, `X-Content-Type-Options` en `Referrer-Policy` (`infra/images/werkplek/default.conf.template`); de browsertests en axe draaien onder dezelfde headers en falen bij een schending (LES-0006). Met `pnpm lokaal` (devserver) zijn er geen headers | [F] gedekt in het cluster (M3, 2026-10-18); [A] de devserver is alleen voor ontwikkelen |
| I7 | Tokens of persoonsgegevens in logs | API en BFF loggen geen verzoeken; foutmeldingen naar de client zijn generiek (401 zonder reden). Een onverwachte fout in de API logt een exceptionfilter, niet meer NestJS zelf: één regel met de gemeente uit het token (zonder token `-`), de route als patroon en de naam en code van de fout, zonder de melding of de stack, want een databasefout kan waarden bevatten. Sinds 2026-12-25 staan er ook hoogstens vijf plekken in de code bij (bestand en regelnummer; de melding gaat eerst uit de stack) en een willekeurig verzoeknummer dat niets over de gebruiker of de zaak zegt (AUD-009; ADR-0003, aanvulling 2026-12-25). De BFF heeft hetzelfde filter, met de gemeente uit de sessie (besluit B9; ADR-0018, aanvulling 2026-12-04); daarvoor logde NestJS in de BFF een onverwachte fout met melding en stack. Alle logregels van de API, de kennisgever en de migratie gaan via `apps/api/src/log/log.ts` (ADR-0003, aanvulling 2026-11-12) | [F] verzoeken niet gelogd; [F] de API logt bij een fout alleen gemeente, route, foutnaam en code, geen inhoud (`log.test.ts`, `onverwachte-fout.filter.test.ts`, 2026-11-12); [F] de BFF ook, met de gemeente uit de sessie (dezelfde tests in `apps/bff/src/log/`, 2026-12-04); [F] een lintregel `no-console` houdt de log van API en BFF bij `log.ts` (2026-12-04); [F] een melding met een BSN of adres komt ook via de plek niet in de log (`plek.test.ts`, 2026-12-25); [Q] wat er gelogd moet worden, ook in de BFF, komt met R3 |
| I8 | Afluisteren tussen nginx, BFF, API, Keycloak, database, objectopslag en mailserver | In het cluster TLS aan de rand (werkplek en portaal alleen https) en naar Keycloak; naar postgres (`hostssl`, `PGSSLMODE=verify-full`); naar de objectopslag (`OBJECTOPSLAG_URL=https://objectopslag:8443`; DOC3 in `documenten.md`, ADR-0030); en van de kennisgever naar Mailpit (`SMTP_TLS=ja`, Mailpit weigert SMTP zonder TLS; KG4 in `kennisgeving.md`, ADR-0031). Alles met een CA per cluster. Nog http binnen het cluster: van nginx in werkplek en portaal naar de eigen BFF (`BFF_URL=http://bff:3001` en `http://bff-portaal:3001`; `infra/images/Dockerfile`, `infra/k8s/base/platform/werkplek.yaml` en `portaal.yaml`), en van de BFF's naar de API (`API_URL=http://api:3000`, `infra/k8s/base/platform/kustomization.yaml`). Daarover gaan de sessiecookie en het bearer-token, in het portaal met de claim `bsn` (I2 in `portaal.md`). NetworkPolicies laten alleen de nodige verbindingen toe: elke app alleen naar de eigen BFF, alleen die app bij die BFF (ADR-0021; `controleer-afscherming.sh`). In compose nog zonder TLS | [F] deels gedekt (M5: postgres 2026-10-18; objectopslag en Mailpit met ADR-0030 en ADR-0031); [A] binnen één lokaal cluster met NetworkPolicies voldoende; [P] TLS van nginx naar de BFF en van de BFF naar de API bij een gedeeld cluster (M5) |
| I10 | Een medewerker behandelt de zaak van zichzelf, familie of een bekende, of opent een zaak die voor minder mensen zichtbaar hoort te zijn | Geen maatregel vooraf: het systeem kent geen verband tussen een medewerker en een inwoner, en geen zaak die maar enkelen mogen zien. De toewijzing beperkt wel wat een consulent ziet; de rollen toetser, besluitvormer en jeugdbesluitvormer zien elke aangeboden zaak in de gemeente. Elke raadpleging staat in de audit, maar achteraf vindt alleen wie weet waar hij moet zoeken het terug (AUD-033) | [A] aanvaard in de PoC, met alleen synthetische data. [Q] M9 |
| I11 | Een zaaknummer raden (het loopt op) om bij een zaak te komen, of er het domein uit afleiden | Geen route zoekt op nummer; elk pad en elk adres gebruikt het interne ID, en daar geldt de toets op toewijzing, rol en doel. Eén reeks voor de Wmo en Jeugd (R-051; ADR-0024, aanvulling 2026-12-25). Wie twee nummers van verschillende dagen kent, kan wel schatten hoeveel zaken de gemeente krijgt | [F] gedekt; de schatting is aanvaard [P] |
| I12 | Bij een mogelijke dubbele persoon iets te weten komen over iemand die geen zaak bij jou heeft | De API vergelijkt zelf en geeft per gegeven alleen `gelijk`, `verschilt` of `onbekend` (vaste velden met een test); geen naam, adres of ID. Alleen de consulent van de melding, alleen bij een open taak, en pas op zijn verzoek: twee auditregels `raadplegen`, ook op de andere persoon, die ze in "wie zag mijn gegevens" ziet (R-006, R-024). Afhandelen met "gegevens verschillen" geeft ook zo'n regel op die persoon, ook bij een weigering. Geen vrije tekst bij het afhandelen (migratie 0082) | [F] gedekt; een gelijke postcode zegt nog steeds iets over die persoon: aanvaard, want zonder vergelijking is er niets te beoordelen [P] |
| I13 | Een consulent bladert zonder reden door zaken die af zijn | De lijst Afgerond toont alleen de eigen toegewezen meldingen, hoogstens zes weken na het afronden, zonder cliënt, voorziening of besluit. Ze wordt pas opgehaald als de consulent haar opent, met een auditregel per melding (`afgerond-bekijken.ts`, GC-255) | [F] gedekt; [Q] of de toegang tot een afgeronde melding zelf ook moet eindigen (ADR-0024, aanvulling 2026-12-26) |
| I14 | De cijfers over waar het werk ligt worden een lijst van wie traag is | Alleen aantallen en dagen per stap en per team. Bij een geopende stap het zaaknummer, de dagen en de termijn, nooit de naam of het ID van een consulent; geen filter op consulent en geen export. Hoelang stappen duurden, staat er pas vanaf vijf zaken, zonder zaaknummer en zonder het aantal als het er minder zijn (R-086). Vaste velden per antwoord (`STAPPEN_VELDEN`), met een test die faalt bij een extra veld (`stappen-bekijken.test.ts`; R-083, GC-301, ADR-0053) | [F] gedekt voor dit scherm; [A] restrisico: met het zaaknummer is in de teamwerkvoorraad op te zoeken wie de zaak heeft, en in een klein team weet de teamleider dat ook zo. [Q] ondernemingsraad (B-111) |
| I15 | Het tellen van schermgebruik laat zien wat één medewerker doet | Alleen aantallen per week voor de hele gemeente, met namen uit een gesloten lijst; geen kolom voor een medewerker, team, zaak of tijdstip (migratie 0128). De gebruiker gaat niet naar de opslag (`gebruik-tellen.test.ts`), en de route weigert elk extra veld (`gebruik.controller.test.ts`). Niets bij minder dan vijf medewerkers met de rol, en standaard uit (R-087, GC-303, ADR-0054) | [F] gedekt voor de opslag; [A] restrisico: bij weinig gebruik kan één medewerker een cijfer bepalen, en de toegangslog van nginx noemt elk verzoek met tijd en IP-adres, zonder het formulier. [Q] privacyfunctionaris en ondernemingsraad (B-111) |

### D: onbereikbaar maken

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| D1 | Het geheugen van de BFF vullen met inlogpogingen | Hoogstens 20 inlogpogingen per minuut per IP-adres (429 met `Retry-After`) en hoogstens 1000 openstaande pogingen (503) (`snelheidslimiet.ts`, `sessie-opslag.ts`); opruimen stopt bij de eerste poging die nog geldt. Achter nginx telt het adres dat nginx achteraan in `X-Forwarded-For` zet (`VERTROUWDE_PROXY_HOPS=1` in het cluster); wat de afzender er zelf vóór zet, telt niet. Daarop rust dat alleen de werkplek de BFF bereikt (NetworkPolicy). Getest in de unittests en in het cluster (`controleer-inloglimiet.sh`) | [F] gedekt (M4, 2026-10-17; achter nginx pas sinds 2026-10-19: daarvoor blokkeerden 20 verzoeken per minuut van wie dan ook het inloggen voor alle gemeenten, LES-0008); [A] wie 1000 pogingen openzet, blokkeert tien minuten het inloggen voor iedereen; [Q] consulenten achter één kantooradres of VPN delen één teller van 20 per minuut; welke limiet past, is een productkeuze; [Q] bij een loadbalancer vóór nginx: hops op 2, en alleen als die zijn afzender doorgeeft |
| D2 | Veel verzoeken op de API, of grote werkvoorraden met een auditregel per melding | Geen snelheidslimiet; auditregels worden één voor één geschreven | [A] acceptabel voor de PoC; [P] snelheidslimiet en audit in één insert, na de PoC |

### E: meer rechten krijgen

| # | Dreiging | Maatregel | Status |
| --- | --- | --- | --- |
| E1 | Een nieuwe route zonder autorisatie | Rollenguard weigert een route zonder `@Rollen`, `@Publiek` of `@ToegangInUseCase`; de route-dekkingstest maakt het zichtbaar en staat `@ToegangInUseCase` alleen toe op de routes voor één melding, het verslag en de documenten ervan (ADR-0020, 0028, 0029, 0030); de test "@ToegangInUseCase alleen op routes voor één melding of het verslag ervan (ADR-0020, ADR-0028, ADR-0029, ADR-0030)" in `route-dekking.test.ts` noemt ze bij naam (bijgewerkt 2026-12-03, #289 punt 2) | [F] gedekt |
| E2 | Een verkeerde rol komt via `@ToegangInUseCase` toch binnen, of de guard alleen bepaalt wie de werkvoorraad ziet | De use case eist rol én toewijzing samen (`magBehandelen`); test met een melding die aan Tara is toegewezen terwijl zij geen consulent is. `GET /werkvoorraad` toetst in de use case ook zelf rol `consulent` en doel `onderzoek` (R-005), naast `@Rollen`; anders 403 zonder auditregel (`GeenConsulent`, besluit B1 in `plan-achterstand-in-sporen.md`; #289 punt 1). Unittests in `werkvoorraad.test.ts` en `werkvoorraad-doel.test.ts` (een consulent bij wie het doel niet past), 403 in `werkvoorraad.controller.test.ts` | [F] gedekt |
| E3 | CSRF: een andere site laat de browser iets wijzigen | `SameSite=Strict` plus de verplichte header `X-Werkplek: 1` op elk wijzigend verzoek, globaal in de BFF (`csrf.guard.ts`, ADR-0018) | [F] gedekt |
| E4 | Een kwetsbare of kwaadaardige dependency | Trivy, gitleaks en Semgrep in CI; actions op commit-SHA; `minimumReleaseAge` en Dependabot-cooldown; geen nieuwe dependency zonder ADR | [F] gedekt voor zover een scan het ziet |
| E5 | Een ander of aangepast image in het cluster zetten, bijvoorbeeld met kubectl | In de namespace `uitvoeringsplatform` laat de Sigstore policy-controller alleen eigen images toe met een SBOM-attestatie van de bouwidentiteit (keyless, eigen Fulcio en TSA), en images van anderen alleen op hun digest uit de manifests; de rest wordt geweigerd, ook als de controller niet draait (ADR-0023). `cosign verify` vóór de uitrol blijft. Getest in `controleer-afscherming.sh` (job `cluster`) | [F] gedekt in het lokale cluster (2026-10-20, review week 4 punt B); [A] `kube-system`, `flux-system` en `cosign-system` vallen erbuiten; [A] wie kubectl met beheerrechten heeft, kan de controller of de regels weghalen (zie "Buiten dit model") |

## Acties

| ID | Actie | Wanneer |
| --- | --- | --- |
| M1 | ~~`bruteForceProtected` aanzetten in beide realms~~ Gedaan 2026-10-17 (S5) | – |
| M2 | ~~`testclient` uit de gewone realm-export; alleen in de testomgeving~~ Gedaan 2026-10-17 (S6) | – |
| M3 | ~~Securityheaders: een strikte CSP, `X-Content-Type-Options`, `Referrer-Policy`~~ Gedaan 2026-10-18 in nginx (I6), getest in de browser (LES-0006) | – |
| M4 | ~~Bovengrens op openstaande inlogpogingen en een snelheidslimiet op `/auth/inloggen`~~ Gedaan 2026-10-17 (D1); achter nginx per afzender sinds 2026-10-19 (LES-0008) | – |
| M5 | TLS naar de database: gedaan 2026-10-18 (I8). TLS naar de objectopslag (DOC3, ADR-0030) en naar Mailpit (KG4, ADR-0031): gedaan. Nog niet: van nginx in werkplek en portaal naar de eigen BFF, en van de BFF naar de API; binnen één lokaal cluster met NetworkPolicies [A] voldoende [P] | Bij een gedeeld cluster |
| M6 | Integriteit van de audittrail tegen de beheerrol (bijvoorbeeld een hashketen of export naar een aparte opslag) [Q]. Herstel wist de audit niet meer (2026-10-19, T3) | Na de PoC |
| M7 | Signaal bij afwijkend gedrag in de audittrail, zoals veel geweigerde pogingen [P] | Na de PoC |
| M8 | Besluit over R4: binnenkomen en raadplegen op verzoek onderscheiden in de audit, of een startscherm voor de teamleider zonder meldingen [Q]. Wat T2 (2026-11-14) eraan verandert, zonder het te beslissen: bij het binnenkomen komen er nu twee soorten regels, per melding met doel `termijnen bewaken` en per team met doel `werk verdelen`; en na elk herverdelen, en na een 404 of een antwoord dat niet zeker is, nog eens een regel per melding. Hoe meer teams en meldingen, hoe meer regels per inlog (D2). Mogelijke richtingen, elk een besluit voor de eigenaar: de namen pas ophalen als de teamleider een formulier opent (dan toont de kolom Toegewezen alleen "toegewezen", zoals in T1, en vervalt beslispunt C); of het startscherm zonder meldingen (tellers, de [Q] in de lo-fi; het tabblad "Waar ligt het werk" kan dat sinds 2026-12-30 zijn, ADR-0053); of het binnenkomen als eigen handeling in de audit | Besluit eigenaar; niet beslist in T2 |
| M9 | Een eigen besluit over I10: een medewerker geeft een zaak terug omdat hij betrokken is, en een zaak kan beperkt zijn tot wie is aangewezen [P]. [Q] Voor de privacy officer: wie ziet dat een zaak beperkt is, en wie heft dat op | Vóór echte gegevens |

## Buiten dit model

- Overdragen heeft nog geen scherm in de werkplek (T3); het is alleen via de API bereikbaar. De teamwerkvoorraad
  heeft sinds T1 (2026-11-14) een scherm, en sinds T2 herverdeelt de teamleider daar. Het scherm vraagt
  `GET /teamwerkvoorraad` en `GET /mijn-teams`, en herverdelen is `POST /meldingen/:id/herverdelen`, met dezelfde
  autorisatie en audit als via de API [F]; wat dat voor de audit betekent, staat bij R4. Het scherm zelf staat in
  `verdelen.md` (S5, R4, T6, I9).
- Keycloak zelf, de hosting en het cluster. Het lokale cluster is in week 4 gebouwd (ADR-0021,
  ADR-0022, ADR-0023), maar nog niet met STRIDE doorgelopen: onder meer de registry zonder TLS,
  de CA's (cluster, Fulcio, TSA) per cluster in een tijdelijke map, Fulcio en de TSA over http op
  127.0.0.1, en Keycloak in dev-modus. ~~[Q]~~ Sinds 2026-12-05 in `cluster.md`, met een moment per actie.
- Een beheerder van Keycloak of van de database kan alles; dat is een organisatorische
  maatregel, geen maatregel in deze code [A].
- Doelbinding en een DPIA zodra er echte persoonsgegevens komen (besluiten-teamleider, open
  vragen).
