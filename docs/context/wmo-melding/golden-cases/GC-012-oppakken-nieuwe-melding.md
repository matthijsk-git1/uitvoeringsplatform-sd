# GC-012: Oppakken van een nieuwe melding

- Regel: R-004
- Bron: R-004 is een eigen productregel [P]; besluiten S1, S3 en S5 in
  `besluiten-statusmodel.md`
- Peildatum: 2026-11-16
- Gegeven: een melding bij gemeente Vlietdorp (M-1) met status `nieuw`, toegewezen aan
  consulent Fatima. Fatima pakt de melding op.
- Verwacht: status `in behandeling`; precies één auditregel in de audittrail van Vlietdorp met
  handeling `oppakken`, objecttype `melding`, object M-1, actor Fatima en doel
  `onderzoek`
- Toelichting: Oppakken is de enige overgang vanuit `nieuw` en mag alleen door de consulent
  aan wie de melding is toegewezen (S3). Een `nieuw`e melding kan al toegewezen zijn, want
  status en toewijzing staan los van elkaar (S1). Een geslaagde overgang schrijft één
  auditregel; het tijdstip zet de database (S5).
- Opgesteld door / datum: Matthijs / 2026-10-17
