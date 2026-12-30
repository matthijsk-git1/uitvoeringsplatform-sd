# Dreigingsmodel: portaal, melden en koppelen

Stand 2026-11-12, na ADR-0025 (met de aanvulling van 2026-11-12) en ADR-0026 (ook in het lokale cluster); E1 bijgewerkt op 2026-12-23: sinds ADR-0038 en ADR-0044 zijn er vier systeemactoren. Kort dreigingsmodel voor de eerste route van de inwoner: inloggen met
de gesimuleerde DigiD, melden voor zichzelf of namens een ander, de eigen zaak inzien, en het
koppelen van personen door de systeemactor. Methode: STRIDE per vertrouwensgrens, op wat er nu in de
code staat; wat al in `werkvoorraad.md` staat (tokens, gemeentescheiding, audit append-only) geldt
hier ook en wordt niet herhaald. Elke maatregel verwijst naar code, test of ADR; elke open dreiging
heeft een actie (P1 t/m P5).
Labels: [F] feit (staat in de code of is getest), [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Het BSN: het staat alleen in de tabel `persoon` en in het access-token van de inwoner (ADR-0024 P4,
  ADR-0025).
- De hulpvraag en het verslag: vrije tekst die gezondheidsgegevens kan bevatten (V13).
- Wie bij welke melding hoort: de betrokkenheid `cliënt` of `melder namens`.
- Dat een persoon nooit stil wordt samengevoegd of bijgewerkt (P4).

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 inwoner → API | Bearer-token met rol `inwoner` en claim `bsn`; de melding in de body | Iedere inwoner met een account; via de client `portaal` en de BFF van het portaal (ADR-0026), in tests ook via de testclient |
| G2 API → gesimuleerde BRP | Een BSN | Een adapter in het proces, met synthetische gegevens (ADR-0025, 2A) |
| G3 API → database | Melding, personen, betrokkenheden en audit in één transactie | De app-rol van de gemeente: alleen SELECT en INSERT (migratie 0005) |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| S1 | Een inwoner doet zich voor als een ander | Het BSN komt alleen uit het token, nooit uit URL of body; de API neemt het alleen aan bij de rol `inwoner` en eist negen cijfers (`token-controle.ts`); unittests | [F] gedekt voor de gesimuleerde DigiD; [A] de echte DigiD levert het BSN betrouwbaar (ADR-0025, nog geen `B-`bron) |
| S2 | Een account is inwoner én medewerker, en ziet zo meer | De API weigert een token met `inwoner` en `consulent` of `teamleider` (401); `controleer-realms.mjs` weigert zo'n gebruiker in de realm-export; de routes van de werkplek geven een inwoner 403, ook met `@ToegangInUseCase` (`guards.ts`). Eigen BFF en client per app (ADR-0026): het portaal geeft alleen een inwoner een sessie, de werkplek nooit; de proxy zet per app alleen de eigen routes door (`app-soort.ts`, unit- en integratietests) | [F] gedekt |
| S3 | Een melder namens geeft het BSN van een ander op | Het BSN geldt alleen als de BRP het kent (422 anders, RG10); de melder namens ziet daarna niets van de inhoud | [Q] DigiD Machtigen of een andere toets dat iemand namens een ander mag melden (P3); tot dan staat melden namens een ander uit tenzij de gemeente het aanzet (AUD-031, GC-222), en waar het aan staat kan een inwoner een melding op naam van een bekend BSN doen (P1) |
| T1 | Persoonsgegevens stil overschrijven of samenvoegen | De app-rol mag personen, betrokkenheden en herkomst niet wijzigen of verwijderen; koppelen voegt alleen toe; getest tegen de database (`gemeente-scheiding.integratie.test.ts`) | [F] gedekt |
| T2 | Twee personen met hetzelfde BSN door gelijktijdige meldingen | Unieke index op `persoon.bsn`; de transactie wordt bij een conflict één keer opnieuw gedaan en vindt dan de persoon (RG2); integratietest met twee gelijktijdige koppelingen | [F] gedekt |
| T3 | Een melding zonder cliënt of zonder auditregel | Melding, koppelingen en auditregels in één transactie; precies één cliënt per melding met een unieke index; unittest "mislukt het koppelen" | [F] gedekt |
| T4 | Een verloren antwoord geeft bij een nieuwe poging een tweede melding; of iemand gebruikt de sleutel van een ander om diens melding te zien of te laten verdwijnen | Eén sleutel per formulier met een unieke index (ADR-0046). De API vergelijkt altijd van wie de melding is en wat erin staat; wijkt iets af, dan steeds dezelfde 409 en een auditregel, en bij de sleutel van een ander zonder diens melding te noemen. De app-rol kan de sleutel niet wijzigen (`migratie-0063.integratie.test.ts`) | [F] gedekt (GC-205); [A] het verschil tussen 409 en 201 zegt alleen dat een willekeurige sleutel al bestaat |
| R1 | Een inwoner ontkent een melding | Auditregel `melding indienen` met de persoon als actor (actortype `persoon`, migratie 0006) | [F] gedekt |
| R2 | Niet te zien wie een persoon aanmaakte of koppelde | Auditregels `raadplegen` (BRP), `persoon aanmaken` en `koppelen` door de systeemactor (K1, K4). Kent de BRP een opgegeven BSN niet, dan gaat het melden terug en schrijft een nieuwe transactie één regel `melding indienen geweigerd`, met de inlog als actor en het ID dat geen melding werd, zonder BSN (`melding-indienen.ts`; #290 punt 1); getest in `melden.test.ts` en `portaal.integratie.test.ts` | [F] gedekt; [Q] V9: de regel noemt de melding niet; [Q] een regel `raadplegen` van de systeemactor voor een BRP-bevraging zonder uitkomst (K4), en op welk object, want er is geen persoon (#290) |
| I1 | Het BSN in een URL, log of auditregel | Het BSN alleen in de body of het token; de audit noemt het interne ID; databasefouten uit de zaakopslag gaan zonder detail verder, en zonder `cause`; invoerfouten geven een vaste melding. Getest: unittests met een opgevangen console en Nest-logger, en de integratietest van het portaal (V10) | [F] gedekt voor deze routes; [A] Keycloak logt geen tokeninhoud |
| I2 | Het BSN in het access-token | Het token staat alleen in de BFF (ADR-0018) en in de header naar de API; looptijd 5 minuten. De claim `bsn` alleen in de client `portaal`; `controleer-realms.mjs` weigert een mapper voor `bsn` in een andere client of in een clientscope (ADR-0026) | [A] acceptabel voor de gesimuleerde DigiD; [P] bij een echte DigiD het BSN niet in het token maar via een vertrouwde koppeling (P2) |
| I3 | De melder namens ziet de inhoud of het verslag | Inhoud alleen bij betrokkenheid `cliënt`; anders 404 met een auditregel (GC-026); vaste velden met een test | [F] gedekt; [Q] V1: of de melder namens de status mag zien |
| I4 | Een inwoner van gemeente B ziet een melding van A | Gemeente uit de issuer; persoon en melding in de database van de eigen gemeente; integratietest met Heuvelstad | [F] gedekt |
| I5 | Uit 422 afleiden dat een BSN niet bestaat | Een melder namens hoort zo dat de BRP het nummer niet kent. Elke poging laat een auditregel `melding indienen geweigerd` na (R2), dus proberen blijft niet zonder spoor | [F] Waar melden namens een ander uit staat, geven een bekend en een onbekend BSN hetzelfde antwoord (GC-222). [A] Elders acceptabel in de PoC; [Q] met echte gegevens een vorm van opsommen; snelheidslimiet (P4) |
| I6 | De eigen gegevens uit de BRP lekken naar een ander | `GET /portaal/mijn-gegevens` geeft alleen de gegevens bij het BSN uit het eigen token, zonder het BSN zelf; een auditregel per bevraging, ook als de BRP niets kent (`eigen-gegevens-inzien.ts`, unittests en integratietest) | [F] gedekt; zonder persoon noemt de auditregel de inlog, met actortype en objecttype `inlog` (ADR-0025) |
| D1 | Veel meldingen of BRP-bevragingen | Geen snelheidslimiet op de routes van het portaal. Wel op het inloggen: de BFF van het portaal heeft een eigen inloglimiet per adres, achter nginx getoetst in het cluster (`controleer-inloglimiet.sh`, LES-0008) | [P] limiet per inwoner, na de PoC (P4) |
| E1 | Een systeemactor doet meer dan zijn eigen taak, of iemand krijgt met een token de rechten van een systeemactor | Vier vaste actoren zonder token, elk met de rol `systeem`. Drie hebben één vast doel in de use case: `koppelen` met `persoon koppelen`, `verdelen` met `werk verdelen` (R-009, ADR-0027) en `kennisgever` met `kennisgeving sturen` (R-021, ADR-0031). De vierde, `ketenverzender`, heeft er één per domein: `levering door aanbieder` voor de Wmo (R-031, ADR-0038) en `jeugdhulp laten leveren` voor Jeugd (R-044 van jeugd, ADR-0044). De tabel van rol en doel geeft `systeem` precies die vijf doelen (`rol-doel.ts`). Elke actor eist zijn doel bij het opstarten met `eisDoel`; zonder dat doel start hij niet (`persoon-koppelen.ts`, `melding-verdelen.ts`, `kennisgever.ts`, en `verzendproces.ts` per domein, met per actor een unittest). De tokencontrole weigert een token met de rol `systeem`, alleen of naast een andere rol, met 401 (`token-controle.ts`, `token-controle.test.ts`; ADR-0025, aanvulling 2026-11-12). Geen route roept een systeemactor rechtstreeks aan: koppelen en verdelen volgen alleen op `melding indienen` en `registreren als melding` (`wmo-melding.module.ts`); de kennisgever en de ketenverzender zijn elk een eigen proces met een eigen databaserol (KG2 in `kennisgeving.md`, KB-I2 in `ketenbericht.md`, JG-I11 in `jeugd.md`). De toewijzing zelf schrijft de API bij het vaststellen, met `ketenverzender` als actor (`vaststellen.ts`, `toewijzingsberichten.ts`) | [F] gedekt: geen token met de rol `systeem`, en elke actor start alleen met zijn eigen doel. [A] De vier actoren delen de rol `systeem`, dus `eisDoel` scheidt ze niet van elkaar, en ook de Wmo niet van Jeugd: wat elke actor doet, ligt vast in de code van zijn use case, niet in de tabel. Nagelopen op 2026-12-23: bij de kennisgever en de ketenverzender begrenst de databaserol wat ze kunnen. Eén ketenverzender per gemeente verzendt voor beide domeinen met dezelfde rol; die rol scheidt de domeinen dus niet, de code per domein wel (`domeingrenzen.test.ts`). `koppelen` en `verdelen` draaien in de API met de app-rol; daar is de code de enige grens. [A] `verdelen` verschuift wie een melding mag inzien, want de toewijzing is de grondslag voor toegang (zie `verdelen.md`). [Q] De grondslag van `werk verdelen` (R-009, punt 8) |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| P1 | Toets namens een ander melden (DigiD Machtigen of iets anders), met bron | Met de schermen van het portaal |
| P2 | Bij een echte DigiD: hoe het BSN de API bereikt, zonder in een token te staan | Na de PoC |
| P3 | Gedaan (ADR-0026): client `portaal` in de realms, bewaakt door `controleer-realms.mjs` | Met de schermen van het portaal |
| P4 | Snelheidslimiet op het portaal en op BRP-bevragingen | Na de PoC |
| P5 | De officiële test-BSN's als bron (V11), en dan de elfproef in `parseBsn` en `controleer-realms.mjs` | Gedaan. De bron is er (B-030, B-031; de elfproef zelf B-033 en B-034) en het besluit ook (ADR-0025, aanvulling 2026-12-02). `parseBsn` toetst de elfproef: een nummer dat haar niet haalt, is in de body een invoerfout (400) en in een token geen inwoner (401). `controleer-realms.mjs` laat alleen de testinwoners uit de tabel toe (stap B2) |

## Wie zag mijn gegevens (P5, voorstel)

Stand 2026-12-07: WZ1 tot en met WZ12 akkoord en ADR-0036 besloten (Matthijs, 2026-12-07); de domeinlaag en de route
`GET /portaal/raadplegingen` zijn gebouwd, het scherm nog niet. De rijen gaan uit van de voorstellen bij WZ1 tot en met WZ11: per dag de datum, de rol, "bekeken" of
"vastgelegd", het doel in gewone taal en het aantal keer; zonder naam, ID, team of tijdstip. Nieuwe grens: de audit
wordt voor het eerst gelezen voor iemand buiten de gemeente. De stand wordt bij elke bouwstap bijgewerkt.

Sinds 2026-12-29 staan ook de regels van bijzondere bijstand in de lijst (ADR-0036, aanvulling van die dag). Inkomen leest ze met de eigen databaserol. De dreigingen daarvan staan bij IN-R2 en IN-I15 in
`inkomen.md`; Z1 tot en met Z10 gelden er ook voor.

Sinds 2026-12-30 staan ook de regels van jeugdhulp in de lijst, alleen voor de ouder die zelf aanvroeg en nu mag handelen (ADR-0036 en ADR-0043, aanvullingen van die dag). De dreigingen daarvan staan bij JG-I18 tot en met
JG-I20 en JG-R6 in `jeugd.md`.

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| Z1 | Een inwoner ziet de raadplegingen van een ander: een andere inwoner, een andere gemeente, of als melder namens de zaak van de cliënt | De persoon alleen uit het BSN in het token (S1); de query alleen in de database van de eigen gemeente; bij een melding alleen als de persoon er `cliënt` is (WZ10 A). Integratietests met een andere inwoner, een melder namens en Heuvelstad (`raadplegingen.integratie.test.ts`) | [F] gedekt in de API; het scherm toont alleen wat de API geeft (`RaadplegingenScherm.tsx`) |
| Z2 | Wat de inwoner over een **medewerker** kan afleiden: in een gemeente met één teamleider, of een team van één consulent, is "Teamleider" of "Consulent Wmo" met een datum tot één persoon te herleiden. Met een tijdstip of een team wordt dat makkelijker | Geen naam, geen ID, geen team, geen tijdstip (WZ1 B, WZ2 C); een vaste veldenlijst met een test. [F] B-019 punt 80: zo mogelijk een vorm die de medewerker niet schaadt, zonder de inwoner alles te onthouden | [A] Restrisico in een kleine gemeente: acceptabel, want de rol is een categorie en de inwoner kent zijn consulent meestal al. [Q] Privacy officer |
| Z3 | De actor-ID (`sub`) van een medewerker in het antwoord: een vast kenmerk waarmee een inwoner, of inwoners samen, raadplegingen aan één medewerker koppelen, over zaken heen | De API geeft `actor` nooit terug; alleen de rol, afgeleid uit het doel (ADR-0036). Test op de sleutels van het antwoord (`RAADPLEGINGEN_VELDEN`, unit- en integratietest) | [F] gedekt |
| Z4 | Wat het voor een **medewerker** betekent: zijn werk wordt zichtbaar voor de inwoner, per dag en hoe vaak (B-019 punt 70 wil precies dat). Een inwoner kan hem aanspreken op een raadpleging op een vrije dag, of op lang niets | Alleen de datum, geen tijd; per dag samengevat. [P] Medewerkers vooraf informeren dat de inwoner hun raadplegingen als rol ziet | [Q] Privacy officer: informeren, en of de ondernemingsraad mee moet kijken (geen bron gelezen) |
| Z5 | Een misleidend beeld: de werkvoorraad schrijft bij elke opening een regel per melding, ook als de consulent alleen de lijst zag. De inwoner leest "bekeken, 12 keer" | Per dag samengevat (WZ2 C); de tekst "bekeken" dekt een lijst en de zaak. [F] Oude regels zijn niet te onderscheiden (ADR-0036, gevolgen) | [A] Acceptabel; een eigen handeling voor "in een lijst" kan later, alleen voor nieuwe regels |
| Z6 | Uit de lijst afleiden wat er intern gebeurt: wanneer de melding werd herverdeeld of overgedragen (`werk verdelen`), en dat er een overdracht was bij afwezigheid | Het doel noemt het toewijzen, niet de reden of de afwezigheid; geen consulent en geen team | [A] Acceptabel: het gaat over de eigen zaak. De reden van herverdelen (R-010) komt niet in de lijst |
| Z7 | Een weigering of een poging uit nieuwsgierigheid blijft voor de inwoner onzichtbaar | Weigeringen en "bezet" worden niet getoond (WZ4 A); ze staan wel in de audit van de gemeente, met het doel van de gevraagde use case (ADR-0015) | [Q] Privacy officer (WZ4); de gemeente kan de weigeringen zelf nalopen |
| Z8 | Veel opvragingen, of een audit die groeit: de query met een tak per objecttype wordt traag en houdt de database bezig (D) | Een index op `audit (objecttype, object_id)`; de query per persoon; de bestaande inloglimiet van de BFF (D1) | [F] de index staat er (migratie 0028); [A] geen limiet per inwoner in de PoC (P4) |
| Z9 | Na een herstel wijzen auditregels over een verslag, document of bericht van na de back-up naar niets; de inwoner ziet die regels niet (R) | Het herstel bewaart de auditregels (LES-0009) maar niet de objecten; de afleiding vindt ze dan niet (ADR-0036, optie A) | [A] Zeldzaam en acceptabel in de PoC; optie B of C van ADR-0036 lost het alleen voor nieuwe regels op |
| Z10 | Een kind of een vertegenwoordiger: een inwoner onder de zestien ziet de lijst zelf, of de wettelijk vertegenwoordiger niet (B-001 art. 5.3.2 lid 2 en 3) | Geen: het scherm kent geen leeftijd; de testinwoners zijn volwassen en de BRP is gesimuleerd | [Q] Privacy officer, vóór echte gegevens (actie P6) |

Acties:

| # | Actie | Wanneer |
| --- | --- | --- |
| P6 | De vragen over leeftijd (Z10), weigeringen (Z7) en het informeren van medewerkers (Z4) aan de privacy officer | Vóór echte gegevens |

## Buiten dit model

- De echte DigiD en BRP: beide gesimuleerd (ADR-0025).
- De schermen van het portaal: die volgen met een eigen plan.
- Het verslag lezen, reageren en een correctie vragen (R-014, R-015, R-017): `verslag.md`.
