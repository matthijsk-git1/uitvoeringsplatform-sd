# GC-010: Termijnstatus rekent met de verschoven einddatum

- Regel: R-002 (einddatum volgens R-001)
- Bron: R-002 is een eigen productregel [P]; einddatum: B-001, Wmo 2015 art. 2.3.2 lid 1 en
  B-006, Algemene termijnenwet art. 1 lid 1
- Peildatum: 2026-12-21
- Gegeven: een melding bij gemeente Vlietdorp (M-12), ontvangen op zaterdag 2026-11-07
- Verwacht: termijnstatus `vandaag` (0 dagen resterend)
- Toelichting: Einddatum ma 2026-12-21: za 2026-11-07 + 42 = za 2026-12-19, verschoven naar
  ma 2026-12-21 (besluiten B1 en B2, zie GC-002).
  Resterend op peildatum ma 2026-12-21: 0 dagen, dus `vandaag`.
  Wie met de onverschoven datum (za 2026-12-19) rekent, krijgt -2 en dus `verstreken`, terwijl
  de wettelijke termijn nog loopt. Deze case vangt die fout.
- Opgesteld door / datum: Matthijs / 2026-10-16
