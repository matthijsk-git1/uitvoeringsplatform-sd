# GC-017: Teamleider mag een melding niet inhoudelijk inzien

- Regel: R-005
- Bron: eigen productregel [P]; ADR-0024 P6; huidige werking [F]: de teamleider ziet geen inhoud, en een weigering schrijft een auditregel met handeling plus "geweigerd" en het gevraagde doel.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat melding M-1 in domein `wmo`, status `nieuw`, met P-1 als `cliënt`, een synthetische hulpvraag en verslag VERSLAG-1. M-1 hoort bij TEAM-1 en is toegewezen aan MEDEWERKER-1. Ruben (MEDEWERKER-2) heeft alleen tokenrol `teamleider` en is teamleider van TEAM-1. Ruben vraagt de inhoud van M-1 op (handeling `raadplegen`, doel `onderzoek`).
- Verwacht:
  - De server antwoordt met HTTP 404. De response bevat geen gegevens van M-1, P-1 of VERSLAG-1.
  - M-1, P-1, VERSLAG-1 en de betrokkenheden blijven ongewijzigd.
  - In de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen geweigerd`, objecttype `melding`, object M-1, actor MEDEWERKER-2, doel `onderzoek`. De regel bevat geen BSN.
- Toelichting: Q1 (besloten 2026-10-21): `onderzoek` hoort niet bij de rol `teamleider`. Q2 optie A (besloten 2026-10-21): de auditregel bewaart het doel van de gevraagde use case, zoals het nu werkt [F]; dat doel in de audit betekent niet dat het is toegestaan. Het teamleiderschap van TEAM-1 is bewust geldig (projectbesluit T5), zodat de weigering alleen uit de rol-doeltoets kan komen (P6). 404 is de vastgestelde weigering uit P6, geen wettelijke eis.
- Opgesteld door / datum: Matthijs / 2026-10-21
