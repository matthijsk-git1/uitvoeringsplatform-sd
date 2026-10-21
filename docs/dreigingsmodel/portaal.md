# Dreigingsmodel: portaal, melden en koppelen

Stand 2026-10-21, na ADR-0025. Kort dreigingsmodel voor de eerste route van de inwoner: inloggen met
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
| G1 inwoner → API | Bearer-token met rol `inwoner` en claim `bsn`; de melding in de body | Iedere inwoner met een account; nu alleen via de testclient, de client `portaal` volgt |
| G2 API → gesimuleerde BRP | Een BSN | Een adapter in het proces, met synthetische gegevens (ADR-0025, 2A) |
| G3 API → database | Melding, personen, betrokkenheden en audit in één transactie | De app-rol van de gemeente: alleen SELECT en INSERT (migratie 0005) |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| S1 | Een inwoner doet zich voor als een ander | Het BSN komt alleen uit het token, nooit uit URL of body; de API neemt het alleen aan bij de rol `inwoner` en eist negen cijfers (`token-controle.ts`); unittests | [F] gedekt voor de gesimuleerde DigiD; [A] de echte DigiD levert het BSN betrouwbaar (ADR-0025, nog geen `B-`bron) |
| S2 | Een account is inwoner én medewerker, en ziet zo meer | De API weigert een token met `inwoner` en `consulent` of `teamleider` (401); `controleer-realms.mjs` weigert zo'n gebruiker in de realm-export; de routes van de werkplek geven een inwoner 403, ook met `@ToegangInUseCase` (`guards.ts`) | [F] gedekt |
| S3 | Een melder namens geeft het BSN van een ander op | Het BSN geldt alleen als de BRP het kent (422 anders, RG10); de melder namens ziet daarna niets van de inhoud | [Q] DigiD Machtigen of een andere toets dat iemand namens een ander mag melden (P3); nu kan een inwoner een melding op naam van een bekend BSN doen (P1) |
| T1 | Persoonsgegevens stil overschrijven of samenvoegen | De app-rol mag personen, betrokkenheden en herkomst niet wijzigen of verwijderen; koppelen voegt alleen toe; getest tegen de database (`gemeente-scheiding.integratie.test.ts`) | [F] gedekt |
| T2 | Twee personen met hetzelfde BSN door gelijktijdige meldingen | Unieke index op `persoon.bsn`; de transactie wordt bij een conflict één keer opnieuw gedaan en vindt dan de persoon (RG2); integratietest met twee gelijktijdige koppelingen | [F] gedekt |
| T3 | Een melding zonder cliënt of zonder auditregel | Melding, koppelingen en auditregels in één transactie; precies één cliënt per melding met een unieke index; unittest "mislukt het koppelen" | [F] gedekt |
| R1 | Een inwoner ontkent een melding | Auditregel `melding indienen` met de persoon als actor (actortype `persoon`, migratie 0006) | [F] gedekt |
| R2 | Niet te zien wie een persoon aanmaakte of koppelde | Auditregels `raadplegen` (BRP), `persoon aanmaken` en `koppelen` door de systeemactor (K1, K4) | [F] gedekt; [Q] V9: de regel noemt de melding niet |
| I1 | Het BSN in een URL, log of auditregel | Het BSN alleen in de body of het token; de audit noemt het interne ID; databasefouten uit de zaakopslag gaan zonder detail verder, en zonder `cause`; invoerfouten geven een vaste melding. Getest: unittests met een opgevangen console en Nest-logger, en de integratietest van het portaal (V10) | [F] gedekt voor deze routes; [A] Keycloak logt geen tokeninhoud |
| I2 | Het BSN in het access-token | Het token staat alleen in de BFF (ADR-0018) en in de header naar de API; looptijd 5 minuten | [A] acceptabel voor de gesimuleerde DigiD; [P] bij een echte DigiD het BSN niet in het token maar via een vertrouwde koppeling (P2) |
| I3 | De melder namens ziet de inhoud of het verslag | Inhoud alleen bij betrokkenheid `cliënt`; anders 404 met een auditregel (GC-026); vaste velden met een test | [F] gedekt; [Q] V1: of de melder namens de status mag zien |
| I4 | Een inwoner van gemeente B ziet een melding van A | Gemeente uit de issuer; persoon en melding in de database van de eigen gemeente; integratietest met Heuvelstad | [F] gedekt |
| I5 | Uit 422 afleiden dat een BSN niet bestaat | Een melder namens hoort zo dat de BRP het nummer niet kent | [A] acceptabel in de PoC; [Q] met echte gegevens een vorm van opsommen; snelheidslimiet (P4) |
| D1 | Veel meldingen of BRP-bevragingen | Geen snelheidslimiet op het portaal | [P] limiet per inwoner, na de PoC (P4) |
| E1 | De systeemactor doet meer dan koppelen | Eén vaste actor met rol `systeem`, die volgens de tabel van rol en doel alleen `persoon koppelen` mag; de use case controleert dat bij het opstarten (`persoon-koppelen.ts`, `rol-doel.ts`) | [F] gedekt |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| P1 | Toets namens een ander melden (DigiD Machtigen of iets anders), met bron | Met de schermen van het portaal |
| P2 | Bij een echte DigiD: hoe het BSN de API bereikt, zonder in een token te staan | Na de PoC |
| P3 | Client `portaal` met de claim `bsn`, alleen voor inwoners; de client `werkplek` krijgt die claim niet | Met de schermen van het portaal |
| P4 | Snelheidslimiet op het portaal en op BRP-bevragingen | Na de PoC |
| P5 | De officiële test-BSN's als bron (V11), en dan de elfproef in `parseBsn` en `controleer-realms.mjs` | Zodra de bron er is |

## Buiten dit model

- De echte DigiD en BRP: beide gesimuleerd (ADR-0025).
- De schermen van het portaal: die volgen met een eigen plan.
