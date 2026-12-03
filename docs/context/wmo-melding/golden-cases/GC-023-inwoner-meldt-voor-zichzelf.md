# GC-023: Inwoner meldt voor zichzelf

- Regel: R-007 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P1, P2 en P3; GC-011 (meldingsdatum is ontvangstdatum); Q3 optie B. B-001 art. 2.3.2 lid 1 is de te toetsen grondslag voor het nieuwe doel `melden`.
- Peildatum: 2026-10-20
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat precies één persoon: P-1, Kees de Hoop, met `BSN-A` (herkomst gesimuleerde DigiD-respons DIGID-1). Er zijn nog geen meldingen. Inwoner Kees logt in; het token heeft rol `inwoner` en verwijst via DIGID-1 naar P-1. De testklok staat op 2026-10-20. Kees dient INVOER-1 in: een melding voor zichzelf met een synthetische hulpvraag. Dit is de use case melding indienen (handeling `melding indienen`, doel `melden`).
- Verwacht:
  - In Vlietdorp ontstaat melding M-1 in domein `wmo`, status `nieuw`, meldingsdatum 2026-10-20.
  - M-1 heeft precies één betrokkenheid: P-1 met rol `cliënt`. Er is geen betrokkenheid met rol `melder namens`.
  - Vlietdorp heeft nog steeds precies één persoon.
  - De hulpvraag staat bij M-1. De gegevens van P-1 veranderen niet.
  - In de audittrail van Vlietdorp komt precies één regel met handeling `melding indienen` bij: objecttype `melding`, object M-1, actor P-1, doel `melden`.
  - Geen URL, applicatielog of auditregel die door deze aanvraag ontstaat bevat `BSN-A`.
- Toelichting: P3: wie inlogt is de melder, en wie voor zichzelf meldt is ook de `cliënt`. P2: de hulpvraag hoort bij de zaak. GC-011: de meldingsdatum is de ontvangstdatum; de testklok legt die vast. Q3 optie B (besloten 2026-10-21): een nieuw doel `melden`, omdat `eigen zaak volgen` over inzage gaat en niet over het indienen. [F] B-001 art. 2.3.2 lid 1 legt vast dat het college na een melding een onderzoek doet en de ontvangst bevestigt; dat is een kandidaat-grondslag, nog geen getoetste. Nog te doen vóór de bouw: `melden` toevoegen aan de gesloten doelenlijst en de rollenmatrix (P5, P6), met de grondslag als te toetsen punt. P-1 bestaat vooraf, zodat de koppelstap hier niets nieuws doet; de koppel-auditregel wordt in deze case niet getoetst. De handelingnaam `melding indienen` volgt besluit K3 (besloten 2026-10-21). Een persoon als actor (P-1) is nieuw; tot nu toe was de actor altijd een medewerker. Dat komt in het bouwplan.
- Opgesteld door / datum: Matthijs / 2026-10-21
