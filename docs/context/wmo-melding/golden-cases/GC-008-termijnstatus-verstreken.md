# GC-008: Termijnstatus verstreken, een dag na de einddatum

- Regel: R-002 (einddatum volgens R-001)
- Bron: R-002 is een eigen productregel [P]; einddatum: B-001, Wmo 2015 art. 2.3.2 lid 1
- Peildatum: 2026-11-19
- Gegeven: een melding bij gemeente Vlietdorp (M-14), ontvangen op woensdag 2026-10-07
- Verwacht: termijnstatus `verstreken` (-1 dag resterend)
- Toelichting: Einddatum wo 2026-11-18, zoals in GC-004.
  Resterend op peildatum do 2026-11-19: 2026-11-18 - 2026-11-19 = -1 dag.
  Minder dan 0 dagen is `verstreken`.
- Opgesteld door / datum: Matthijs / 2026-10-16
