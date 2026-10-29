# GC-014: Een afgeronde melding kan niet worden opgepakt

- Regel: R-004
- Bron: R-004 is een eigen productregel [P]; besluiten S3 en S4 in
  `besluiten-statusmodel.md`
- Peildatum: 2026-11-16
- Gegeven: een melding bij gemeente Vlietdorp (M-1) met status `afgerond`, toegewezen aan
  consulent Fatima. Fatima probeert de melding op te pakken.
- Verwacht: het oppakken wordt geweigerd als conflict (niet als "niet gevonden"); status
  blijft `afgerond`; één auditregel in de audittrail van Vlietdorp met handeling
  `oppakken geweigerd`, actor Fatima en doel `onderzoek`
- Toelichting: `afgerond` is definitief; elke overgang eruit is niet toegestaan (S3). Fatima
  heeft wel toegang tot de melding, dus de weigering is een conflict en geen 404 (S4). Ook
  deze geweigerde poging komt in de audit, net als een weigering omdat de melding niet aan
  haar is toegewezen (S4, ADR-0015).
- Opgesteld door / datum: Matthijs / 2026-10-17
