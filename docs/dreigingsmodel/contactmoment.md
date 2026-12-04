# Dreigingsmodel: het contactmoment

Stand 2026-11-12, bij ADR-0032 (besloten); bijgewerkt op 2026-11-14 bij het scherm in de werkplek (W8, actie CA4). Kort dreigingsmodel voor het contactmoment (R-019; R-VB2 en de
besluiten voor de bouw B1 in `docs/context/wmo-melding/besluiten-briefing-b.md`). Een consulent legt een
vraag over een algemene voorziening vast als contactmoment: anoniem, of aan een persoon die de gemeente al
kent. Was het contactmoment al een melding, dan registreert een consulent het als melding (GC-034). Via de
API en sinds W8 via het scherm `/contactmoment` in de werkplek (`plan-werkplek-contactmoment.md`). Methode: STRIDE, op wat er nu in de code staat; wat al in
`werkvoorraad.md` en `portaal.md` staat (tokens, gemeentescheiding, audit append-only, het BSN alleen in de
tabel `persoon`) geldt hier ook en wordt niet herhaald. Alleen synthetische data.
Labels: [F] feit (staat in de code of is getest), [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Of de gemeente een persoon kent. Een persoon staat in de gemeentedatabase zodra hij bij een melding
  betrokken was, als cliënt of als melder (ADR-0024, R-006) [F]; "bekend" zegt dus dat hij eerder iets met de gemeente in het sociaal domein
  had [A].
- Het BSN dat de consulent opgeeft: alleen in de body, nooit in een antwoord, log of auditregel.
- Wie welk contactmoment vastlegde en wie het als melding registreerde.
- De meldingsdatum: een geregistreerde melding krijgt het tijdstip van het contactmoment (besluit B4).

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 werkplek → API | Bearer-token met rol `consulent`; kanaal, onderwerp en optioneel een BSN (`POST /contactmomenten`); een ID van een contactmoment (`POST /contactmomenten/:id/melding`) | Elke consulent van de gemeente; via de BFF van de werkplek, in tests ook via de testclient |
| G0 browser → nginx → BFF (W8) | Het formulier van het scherm `/contactmoment`: kanaal, onderwerp en optioneel een BSN in de JSON-body; daarna het ID van het contactmoment in de toestand van het scherm | De consulent in de werkplek; nginx van de werkplek en de BFF zetten de body door naar G1 |
| G2 API → database | Contactmoment, persoon (alleen lezen), melding, koppeling en audit in één transactie | De app-rol van de gemeente: op `contactmoment` en `contactmomentmelding` alleen SELECT en INSERT (migratie 0015) |

## Dreigingen en maatregelen

| ID | STRIDE | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- | --- |
| CM1 | I | Het orakel: uit 201 of 422 afleiden of de gemeente een BSN kent | Alleen een consulent, alleen in de eigen gemeentedatabase. Het antwoord noemt geen naam of BSN, alleen `aanPersoon`. Elke weigering met een BSN schrijft een auditregel `contactmoment vastleggen geweigerd`, doel `contact vastleggen`, in de eigen gemeente, ook een 400 omdat de rest van de body niet klopt (sinds 2026-12-03, #261; een nummer dat de elfproef niet haalt is geen BSN, R-006); elke geslaagde vastlegging aan een persoon een regel `contactmoment vastleggen` | [F] bewust geaccepteerd risico (ADR-0032). Getest in `contactmoment.test.ts` en `contactmoment.integratie.test.ts` (eigen gemeente en andere gemeente; de 400 met een geldig BSN en zonder BSN). [F] De audit toont wie het probeerde, wanneer en hoe vaak, niet welk BSN. [Q] Geen signaal bij veel weigeringen (actie CA1) |
| CM2 | E | Een consulent registreert het contactmoment van een collega als melding | Bewust toegestaan: elke consulent van de gemeente mag het (ADR-0032; GC-034). Alleen in de eigen gemeente; het ID is een UUID en er is geen route die contactmomenten opsomt of op persoon zoekt. Het antwoord heeft geen persoonsgegevens, en registreren geeft geen toegang tot de melding (verdeelregel, R-009; toewijzing, ADR-0015) | [F] gedekt, getest: daan registreert het contactmoment van fatima |
| CM3 | E | Een teamleider, inwoner of andere rol legt vast of registreert | De route eist de rol `consulent` (403); de use case toetst het doel bij de rol (`toetsDoel`) en weigert anders | [F] gedekt. Vastleggen: zonder token 401 en inwoner 403 in de integratietest, teamleider in de unittest. Registreren (`POST /contactmomenten/:id/melding`, #302 punt 1): zonder token 401, inwoner en teamleider 403 in de integratietest, zonder registratie en zonder auditregel; teamleider en inwoner ook in de unittest van `registreer` |
| CM4 | I | Een consulent van gemeente B legt vast of registreert in gemeente A | De gemeente komt uit het token; alleen de eigen gemeentedatabase. Een BSN dat alleen A kent, geeft in B 422; een contactmoment van A geeft in B 404. De weigering staat in de audit van B | [F] gedekt; getest met Heuvelstad en Vlietdorp: de 422 met de auditregel in Heuvelstad en niets in Vlietdorp, en de 404 |
| CM5 | I | Het BSN in een antwoord, foutmelding, log of auditregel | Het BSN alleen in de body; de foutmelding is vast; de auditregel noemt het ID van het contactmoment (bij een weigering een ID dat geen contactmoment werd) | [F] gedekt, getest op antwoord, foutmelding en auditregel |
| CM6 | I | Persoonsgegevens bij een anonieme vraag, of meer dan nodig | Alleen vaste velden: kanaal, onderwerp en tijdstip, met een check in de database; geen vrije tekst (B1.3, B-020 art. 5 lid 1 onder c). Anoniem: geen persoon en geen auditregel (GC-033). Geen nieuwe persoon bij een onbekend BSN | [F] gedekt, getest. [Q] Vrije tekst vraagt een eigen besluit |
| CM7 | T | Een contactmoment wijzigen, of twee keer als melding registreren | De app-rol mag alleen toevoegen; `contactmomentmelding` heeft het contactmoment als primaire sleutel, dus één melding per contactmoment; een tweede keer 409 met een auditregel | [F] gedekt, getest |
| CM8 | R | Een consulent ontkent een vastlegging of registratie | Bij het contactmoment staat `vastgelegd_door`; bij de registratie `geregistreerd_door` en het tijdstip; daarnaast de auditregels met de medewerker als actor | [F] gedekt. [F] De regel `contactmoment vastleggen geweigerd` maakt geen onderscheid tussen een onbekend BSN en een ongeldig kanaal of onderwerp met een BSN erbij |
| CM9 | D | Veel BSN's proberen, of veel contactmomenten vastleggen | Geen snelheidslimiet op de API (zoals D2 in `werkvoorraad.md`); wel een auditregel per poging met een BSN | [A] acceptabel voor de PoC met synthetische data; [Q] een limiet per consulent (actie CA1) |
| CM10 | I | Het BSN uit het formulier blijft achter in de browser: in het adres, de opslag van de browser, het automatisch aanvullen, een foutmelding, het scherm of een afbeelding | Het BSN is een gewoon tekstveld met `autocomplete="off"` en zonder `name`, dus nooit in een gewone formulierverzending of een adres. Het gaat alleen in de JSON-body van `POST /api/contactmomenten`; het veld is leeg zodra het antwoord er is, ook na een weigering. Elke fout is een vaste zin, nooit de tekst van de API. Het antwoord noemt alleen `aanPersoon`, dus het scherm toont alleen "aan een inwoner", niet wie. Geen opslag in de browser; de HTML heeft `no-store`, dus geen scherm in de back/forward-cache (VS8). De werkplek toetst alleen de vorm (negen cijfers); de API beslist | [F] gedekt, getest in `apps/werkplek/src/ContactmomentScherm.test.tsx`: na 201, 422, 400, 401, 403, 500, 502, 503, 504, zonder verbinding en na een antwoord dat niet past staat het BSN niet meer in het document, in een veld, in het adres of in `localStorage` en `sessionStorage`, en het verzoek heeft het alleen in de body. Het schermenboek faalt op negen cijfers op het scherm, en elke handeling met een BSN toetst dat het veld leeg is (`tests/schermenboek/werkplek/80-contactmoment.ts`); de axe-run ook (`tests/toegankelijkheid/werkplek/80-contactmoment.ts`). [A] Het BSN staat tussen typen en antwoord in het geheugen van de browser, en extensies of een gedeeld scherm zien het veld; dat valt buiten de app |
| CM11 | I | Het BSN in een log van nginx of de BFF, op het pad van de body | nginx van de werkplek logt met het standaardformaat (`combined`: de verzoekregel, de status, geen body); het template zet geen eigen `log_format` (`infra/images/werkplek/default.conf.template`). De body is klein en blijft in het geheugen. Het pad is `/api/contactmomenten`, zonder BSN. De BFF logt per verzoek niets: de proxy zet de body alleen door naar de API (`api-proxy.controller.ts`), en bij een time-out of verbindingsfout geeft hij 504 of 502 zonder log. Een body boven 100 kB weigert de BFF (413) | [F] nagelopen in de code op 2026-11-14. [F] Proef met de gebouwde BFF (zonder Keycloak): een body met een synthetisch BSN, als geldige JSON, ongeldige JSON en te groot, gaf 401, 403, 400 of 413, en het BSN stond niet in de uitvoer van het proces en niet in het antwoord. [P] Die proef als unittest van de BFF (kandidaat-issue) |
| CM12 | I/E | Het scherm maakt het orakel (CM1) makkelijker, of geeft meer dan de API | Het scherm doet wat de API al toestaat, niet meer: één BSN per keer, met een auditregel per poging met een BSN (CM1). Geen lijst van contactmomenten en geen zoeken per persoon (B1.5, ADR-0032): er is geen route. Het ID van het contactmoment staat alleen in de toestand van het scherm, niet op het scherm, in het adres of in de opslag; wie het scherm verlaat, kan het niet meer vanuit de werkplek registreren. Het blijft staan tot er een nieuw contactmoment is vastgelegd, ook als een volgende poging mislukt. Zonder antwoord van de API zegt het scherm dat de uitkomst onzeker is, niet dat het mislukt is; opnieuw registreren geeft dan 409, geen tweede melding (CM7). Registreren geeft het nummer van de melding, geen link: de melding volgt de verdeelregel (R-009) en de toewijzing (ADR-0015) | [F] gedekt; getest in de componenttests. [Q] Een contactmoment later registreren vraagt een route die het teruggeeft, en raakt CM2: een eigen plan (`plan-werkplek-contactmoment.md`) |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| CA1 | Bepalen wie de audit op patronen naloopt (veel weigeringen door één consulent), en of er een limiet komt | Voor gebruik met echte gegevens |
| CA2 | De grondslag van het doel `contact vastleggen` laten toetsen door de privacy officer (B1.2) | Voor gebruik met echte gegevens |
| CA3 | De bewaartermijn van contactmomenten bepalen met de archiefcollega (B1.4) | Voor gebruik met echte gegevens |
| CA4 | Dit model nalopen bij het scherm in de werkplek, en bij zoeken per persoon (B1.5): dat maakt het orakel groter | Het scherm: gedaan op 2026-11-14 (W8): CM10, CM11, CM12 en grens G0; CM1 tot en met CM9 veranderen niet, want het scherm gebruikt alleen de twee routes. Zoeken per persoon: met die stap |

## Buiten dit model

- Het melden door de inwoner zelf in het portaal (`portaal.md`).
- Het verdelen van de geregistreerde melding (R-009, ADR-0027).
