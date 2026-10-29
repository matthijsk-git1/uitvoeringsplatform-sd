# GC-018: Consulent mag de teamwerkvoorraad niet opvragen

- Regel: R-005
- Bron: eigen productregel [P]; ADR-0024 P6; projectbesluit T6 ("Teamwerkvoorraad zonder rol teamleider: 403", zonder auditregel).
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat melding M-1 in domein `wmo`, status `nieuw`, met P-1 als `cliënt`, in TEAM-1 en toegewezen aan Fatima (MEDEWERKER-1). Fatima heeft alleen tokenrol `consulent` en is consulent in TEAM-1. Fatima vraagt de werkvoorraad van TEAM-1 op (handeling `raadplegen`, doel `termijnen bewaken`).
- Verwacht:
  - De server antwoordt met HTTP 403. De response bevat geen werkvoorraadrijen en geen gegevens van M-1 of P-1.
  - M-1 en P-1 blijven ongewijzigd.
  - Er komt geen regel bij in de audittrail van Vlietdorp.
- Toelichting: Projectbesluit T6: een 403 op de lijst verraadt niets over een melding, dus geen 404 en geen auditregel. Dit is een vastgelegde uitzondering op P6 ("een weigering is altijd 404, met een auditregel"). Q1 (besloten 2026-10-21): `termijnen bewaken` hoort niet bij de rol `consulent`. Teamlidmaatschap en toewijzing zijn bewust geldig, zodat de weigering alleen uit de roltoets kan komen.
- Opgesteld door / datum: Matthijs / 2026-10-21
