# GC-026: Melder namens mag de inhoud van de zaak niet inzien

- Regel: R-007 (voorlopig), R-005
- Bron: eigen productregel [P]; ADR-0024 P3 en P6; Q1; Q2 optie A; besluit K2. B-001 art. 1.1.1 (definitie van cliënt).
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat melding M-1 in domein `wmo`, status `in behandeling`, met P-1 (Marieke Zaal) als `melder namens` en P-2 (Kees de Hoop) als `cliënt`. Bij M-1 horen een synthetische hulpvraag en verslag VERSLAG-1. Marieke is ingelogd; het token heeft rol `inwoner` en verwijst naar P-1. Er is geen andere bevoegdheid voor Marieke vastgelegd. Marieke vraagt in het portaal de inhoud van M-1 op, inclusief VERSLAG-1 (handeling `raadplegen`, doel `eigen zaak volgen`).
- Verwacht:
  - De server antwoordt met HTTP 404. De response bevat geen hulpvraag, geen tekst, samenvatting, bijlage of link van VERSLAG-1 en geen gegevens van P-2.
  - M-1, VERSLAG-1, P-1, P-2 en de betrokkenheden blijven ongewijzigd.
  - In de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen geweigerd`, objecttype `melding`, object M-1, actor P-1, doel `eigen zaak volgen`. De regel bevat geen BSN.
- Toelichting: P3: de melder namens ziet het verslag niet. K2 (besloten 2026-10-21): het doel hoort vast bij de use case. De inhoud van een zaak inzien in het portaal is de use case voor de cliënt, met doel `eigen zaak volgen`. De rol `inwoner` mag dat doel (Q1), maar de relatie ontbreekt: daarvoor is de betrokkenheid `cliënt` bij M-1 nodig, en Marieke is `melder namens`. [F] Volgens B-001 art. 1.1.1 is Kees de cliënt, niet Marieke. De weigering komt dus uit de relatietoets van P6. Q2 optie A (besloten 2026-10-21): de auditregel bewaart het doel van de gevraagde use case. Anders dan GC-025 hangt deze case niet aan de juridische vraag (V1), want weigeren is altijd veilig.
- Opgesteld door / datum: Matthijs / 2026-10-21
