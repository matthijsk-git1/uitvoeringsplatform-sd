# GC-015: Oppakken verandert de termijn niet

- Regel: R-004 (termijn volgens R-001, termijnstatus volgens R-002)
- Bron: besluit S6 in `besluiten-statusmodel.md`; B-001, Wmo 2015 art. 2.3.2 lid 1
- Peildatum: 2026-11-16
- Gegeven: een melding bij gemeente Vlietdorp (M-3), ontvangen op maandag 2026-10-12, met
  status `nieuw` en toegewezen aan consulent Fatima. Fatima pakt de melding op op
  2026-11-16.
- Verwacht: status `in behandeling`; einde onderzoekstermijn blijft maandag 2026-11-23;
  termijnstatus op de peildatum blijft `let op` (7 dagen resterend)
- Toelichting: De termijn loopt vanaf de meldingsdatum, ongeacht wanneer iemand de melding
  oppakt (B-001 art. 2.3.2 lid 1; R-001 besluit B4). Een status zet de termijn niet stil (S6).
  Berekening: ma 2026-10-12 + 42 dagen = ma 2026-11-23, een werkdag (besluiten B1 en B2).
  Resterend op ma 2026-11-16: 7 kalenderdagen, dus `let op`, vóór en na het oppakken.
  Dezelfde data als het scenario "Een melding dicht bij het einde van de termijn krijgt een
  signaal" in `werkvoorraad.feature`.
- Opgesteld door / datum: Matthijs / 2026-10-17
