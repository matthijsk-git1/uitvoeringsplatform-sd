# GC-013: Opnieuw oppakken wijzigt niets

- Regel: R-004
- Bron: R-004 is een eigen productregel [P]; besluit S4 in `besluiten-statusmodel.md`
- Peildatum: 2026-11-16
- Gegeven: een melding bij gemeente Vlietdorp (M-1) met status `in behandeling`, toegewezen
  aan consulent Fatima. Fatima pakt de melding nog een keer op.
- Verwacht: het oppakken slaagt; status blijft `in behandeling`; er komt geen nieuwe
  auditregel bij
- Toelichting: Opnieuw oppakken is idempotent (S4). Er wijzigt niets, dus er is ook niets te
  auditen. Weigeren zou fouten geven bij dubbelklikken of opnieuw proberen na een
  netwerkfout, zonder dat het iets beschermt.
- Opgesteld door / datum: Matthijs / 2026-10-17
