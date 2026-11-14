# Dreigingsmodel: het contactmoment

Stand 2026-11-12, bij ADR-0032 (voorgesteld). Kort dreigingsmodel voor het contactmoment (R-019; R-VB2 en de
besluiten voor de bouw B1 in `docs/context/wmo-melding/besluiten-briefing-b.md`). Een consulent legt een
vraag over een algemene voorziening vast als contactmoment: anoniem, of aan een persoon die de gemeente al
kent. Was het contactmoment al een melding, dan registreert een consulent het als melding (GC-034). Alleen
via de API; er is nog geen scherm in de werkplek. Methode: STRIDE, op wat er nu in de code staat; wat al in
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
| G2 API → database | Contactmoment, persoon (alleen lezen), melding, koppeling en audit in één transactie | De app-rol van de gemeente: op `contactmoment` en `contactmomentmelding` alleen SELECT en INSERT (migratie 0015) |

## Dreigingen en maatregelen

| ID | STRIDE | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- | --- |
| CM1 | I | Het orakel: uit 201 of 422 afleiden of de gemeente een BSN kent | Alleen een consulent, alleen in de eigen gemeentedatabase. Het antwoord noemt geen naam of BSN, alleen `aanPersoon`. Elke weigering met een BSN schrijft een auditregel `contactmoment vastleggen geweigerd`, doel `contact vastleggen`, in de eigen gemeente; elke geslaagde vastlegging aan een persoon een regel `contactmoment vastleggen` | [F] bewust geaccepteerd risico (ADR-0032). Getest in `contactmoment.test.ts` en `contactmoment.integratie.test.ts` (eigen gemeente en andere gemeente). [F] De audit toont wie het probeerde, wanneer en hoe vaak, niet welk BSN. [Q] Geen signaal bij veel weigeringen (actie CA1) |
| CM2 | E | Een consulent registreert het contactmoment van een collega als melding | Bewust toegestaan: elke consulent van de gemeente mag het (ADR-0032; GC-034). Alleen in de eigen gemeente; het ID is een UUID en er is geen route die contactmomenten opsomt of op persoon zoekt. Het antwoord heeft geen persoonsgegevens, en registreren geeft geen toegang tot de melding (verdeelregel, R-009; toewijzing, ADR-0015) | [F] gedekt, getest: daan registreert het contactmoment van fatima |
| CM3 | E | Een teamleider, inwoner of andere rol legt vast of registreert | De route eist de rol `consulent` (403); de use case toetst het doel bij de rol (`toetsDoel`) en weigert anders | [F] gedekt; inwoner 403 in de integratietest, teamleider in de unittest |
| CM4 | I | Een consulent van gemeente B legt vast of registreert in gemeente A | De gemeente komt uit het token; alleen de eigen gemeentedatabase. Een BSN dat alleen A kent, geeft in B 422; een contactmoment van A geeft in B 404. De weigering staat in de audit van B | [F] gedekt; getest met Heuvelstad en Vlietdorp: de 422 met de auditregel in Heuvelstad en niets in Vlietdorp, en de 404 |
| CM5 | I | Het BSN in een antwoord, foutmelding, log of auditregel | Het BSN alleen in de body; de foutmelding is vast; de auditregel noemt het ID van het contactmoment (bij een weigering een ID dat geen contactmoment werd) | [F] gedekt, getest op antwoord, foutmelding en auditregel |
| CM6 | I | Persoonsgegevens bij een anonieme vraag, of meer dan nodig | Alleen vaste velden: kanaal, onderwerp en tijdstip, met een check in de database; geen vrije tekst (B1.3, B-020 art. 5 lid 1 onder c). Anoniem: geen persoon en geen auditregel (GC-033). Geen nieuwe persoon bij een onbekend BSN | [F] gedekt, getest. [Q] Vrije tekst vraagt een eigen besluit |
| CM7 | T | Een contactmoment wijzigen, of twee keer als melding registreren | De app-rol mag alleen toevoegen; `contactmomentmelding` heeft het contactmoment als primaire sleutel, dus één melding per contactmoment; een tweede keer 409 met een auditregel | [F] gedekt, getest |
| CM8 | R | Een consulent ontkent een vastlegging of registratie | Bij het contactmoment staat `vastgelegd_door`; bij de registratie `geregistreerd_door` en het tijdstip; daarnaast de auditregels met de medewerker als actor | [F] gedekt. [F] De regel `contactmoment vastleggen geweigerd` maakt geen onderscheid tussen een onbekend BSN en een ongeldig kanaal of onderwerp met een BSN erbij |
| CM9 | D | Veel BSN's proberen, of veel contactmomenten vastleggen | Geen snelheidslimiet op de API (zoals D2 in `werkvoorraad.md`); wel een auditregel per poging met een BSN | [A] acceptabel voor de PoC met synthetische data; [Q] een limiet per consulent (actie CA1) |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| CA1 | Bepalen wie de audit op patronen naloopt (veel weigeringen door één consulent), en of er een limiet komt | Voor gebruik met echte gegevens |
| CA2 | De grondslag van het doel `contact vastleggen` laten toetsen door de privacy officer (B1.2) | Voor gebruik met echte gegevens |
| CA3 | De bewaartermijn van contactmomenten bepalen met de archiefcollega (B1.4) | Voor gebruik met echte gegevens |
| CA4 | Dit model nalopen bij het scherm in de werkplek, en bij zoeken per persoon (B1.5): dat maakt het orakel groter | Met die stap |

## Buiten dit model

- Het melden door de inwoner zelf in het portaal (`portaal.md`).
- Het verdelen van de geregistreerde melding (R-009, ADR-0027).
