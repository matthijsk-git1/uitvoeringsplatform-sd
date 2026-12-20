# GC-152: Zonder instemming met het portaal wordt vaststellen geweigerd (concept)

- Regel: R-030; R-027
- Bron: B-007 art. 2:8 en 3:40 [F]; besluit 9 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Zoals GC-151, maar `P-1` stemde niet in met berichten via het portaal: de aanvraag
  `A-1` is op 2027-02-08 door Fatima geregistreerd uit een brief. `BES-1` is goedgekeurd. Tara stelt vast en maakt
  bekend.
- Verwacht:
  1. De server antwoordt met HTTP 422 met de reden "bekendmaken per post is nog niet mogelijk". [P] besluit 9
  2. Er ontstaat geen bericht; BES-1 blijft `wacht op vaststellen` en `M-1` blijft `in behandeling`.
  3. De beslistermijn loopt door: op 2027-02-23 is de termijnstatus van `M-1` `verstreken`, met uiterste datum
     2027-02-22.
  4. In de audittrail komt precies één regel bij: handeling `vaststellen en bekendmaken geweigerd`, objecttype
     `beschikking`, object `A-1`, actor Tara, doel `besluit nemen`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Een besluit dat vastgesteld heet maar de inwoner niet bereikt, werkt niet (art. 3:40); daarom één handeling.
  - Stemt `P-1` daarna in, dan slaagt dezelfde handeling.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
