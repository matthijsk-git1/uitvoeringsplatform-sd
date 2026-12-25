# GC-152: Zonder instemming met het portaal is de beschikking vastgesteld, maar nog niet bekendgemaakt

- Regel: R-030; R-027
- Bron: B-007 art. 2:8, 3:40 en 3:41 lid 1 [F]; de twee handelingen: eigen productregel [P], besloten door Matthijs op 2026-12-23
  (ADR-0037, aanvulling "een besluit per post"). Vervangt voor dit punt besluit 9.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Zoals GC-151, maar `P-1` stemde niet in met berichten via het portaal: de aanvraag
  `A-1` is op 2027-02-08 door Fatima geregistreerd uit een brief. `BES-1` is goedgekeurd. Tara stelt vast.
- Verwacht:
  1. De beschikking staat vast met dagtekening 2027-02-15 en stand `vastgesteld, nog te versturen`. Ze is niet bekendgemaakt.
  2. Er ontstaat geen bericht voor `P-1` en geen toewijzing voor de aanbieder, en `M-1` blijft `in behandeling`.
  3. De beslistermijn loopt door: op 2027-02-23 is de termijnstatus van `M-1` `verstreken`, met uiterste datum
     2027-02-22.
  4. In de audittrail komt precies één regel bij: handeling `vaststellen`, objecttype `beschikking`, object `A-1`, actor Tara,
     doel `besluit nemen`.
  5. De beschikking staat niet meer in de lijst Besluiten. Nog eens vaststellen, of het concept veranderen, geeft
     `al vastgesteld`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Een besluit dat de inwoner niet bereikt, werkt niet (art. 3:40). Daarom telt vaststellen hier niet als beslissen binnen de
    termijn: dat doet pas de dag van verzending. GC-199 gaat verder waar deze case ophoudt.
  - Tot 2026-12-23 weigerde het systeem dit vaststellen: per post kon toen nog niet.
- Opgesteld door / datum: Matthijs / 2026-12-20; gewijzigd door Claude Code / 2026-12-23
