# GC-024: Inwoner meldt namens een ander

- Regel: R-007 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P1, P2 en P3; GC-011; Q3 optie B. B-001 art. 1.1.1 (definitie van cliënt) en art. 2.3.2 lid 1.
- Peildatum: 2026-10-20
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaan precies twee personen: P-1, Marieke Zaal, met `BSN-A` (herkomst gesimuleerde DigiD-respons DIGID-1), en P-2, Kees de Hoop, met `BSN-B` (herkomst gesimuleerde BRP-bevraging BRP-1). Er zijn nog geen meldingen. Marieke logt in; het token heeft rol `inwoner` en verwijst via DIGID-1 naar P-1. De testklok staat op 2026-10-20. Marieke dient INVOER-1 in: een melding namens Kees, met `BSN-B` als BSN van de cliënt en een synthetische hulpvraag over Kees. Dit is de use case melding indienen (handeling `melding indienen`, doel `melden`).
- Verwacht:
  - In Vlietdorp ontstaat melding M-1 in domein `wmo`, status `nieuw`, meldingsdatum 2026-10-20.
  - M-1 heeft precies twee betrokkenheden: P-1 met rol `melder namens` en P-2 met rol `cliënt`. P-1 heeft bij M-1 geen rol `cliënt`.
  - Vlietdorp heeft nog steeds precies twee personen; er komt niemand bij en niemand wordt samengevoegd.
  - De hulpvraag staat bij M-1. De gegevens van P-1 en P-2 veranderen niet.
  - In de audittrail van Vlietdorp komt precies één regel met handeling `melding indienen` bij: objecttype `melding`, object M-1, actor P-1, doel `melden`.
  - Geen URL, applicatielog of auditregel die door deze aanvraag ontstaat bevat `BSN-A` of `BSN-B`.
- Toelichting: P3: wie namens een ander meldt, levert twee personen op, een `melder namens` en een `cliënt`. [F] Dat past bij B-001 art. 1.1.1: de cliënt is degene door of namens wie de melding is gedaan, dus Kees en niet Marieke. P-2 bestaat vooraf, zodat deze case alleen de betrokkenheden toetst; het aanmaken van een nieuwe cliënt zit in GC-020. [A] Het door Marieke opgegeven `BSN-B` is hier al door BRP-1 bevestigd; een niet-bevestigd ingetypt BSN is randgeval RG10. De rol `melder namens` geeft Marieke geen rol `wettelijk vertegenwoordiger`; dat is een andere, latere rol (P1). Q3 optie B is besloten 2026-10-21; voor de doelenlijst geldt hetzelfde als bij GC-023.
- Opgesteld door / datum: Matthijs / 2026-10-21
