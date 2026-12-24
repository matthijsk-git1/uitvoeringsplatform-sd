# GC-199: Een beschikking die per post naar de cliënt gaat

- Regel: R-030; R-004; R-031
- Bron: B-007 art. 2:8, 3:40, 3:41 lid 1, 6:7 en 6:8 lid 1 [F]; B-001 art. 2.3.5 lid 2 [F]; de twee handelingen en de taak: eigen
  productregel [P], besloten door Matthijs op 2026-12-23 (ADR-0037, aanvulling "een besluit per post").
- Peildatum: 2027-02-18 (donderdag)
- Gegeven: [A] zoals GC-152: Tara stelde de beschikking bij `A-1` vast op maandag 2027-02-15, en `P-1` stemde niet in met berichten
  via het portaal. Fatima heeft de taak "besluit versturen". Ze opent de brief, drukt hem af en doet hem op woensdag 2027-02-17 op
  de post. Op 2027-02-18 legt ze die dag vast.
- Verwacht:
  1. De beschikking is bekendgemaakt op 2027-02-17, met stand `bekendgemaakt`. De laatste dag voor bezwaar is 2027-03-31. De
     uiterste datum was 2027-02-22, dus er is op tijd beslist.
  2. Pas nu is `M-1` `afgerond`, en krijgt de aanbieder één toewijzing met één bericht. `P-1` krijgt geen bericht in het portaal.
  3. Deze verzenddagen weigert het systeem, en dan verandert er niets: 2027-02-14 (`verzenddag voor het vaststellen`) en
     2027-02-19 (`verzenddag in de toekomst`).
  4. Een tweede verzenddag, of de brief nog eens openen, geeft `al bekendgemaakt`.
- Toelichting:
  - Bekendmaken is toezenden of uitreiken (art. 3:41). De zes weken beginnen de dag na de bekendmaking: 2027-02-17 + 42 dagen is
    woensdag 2027-03-31, een gewone werkdag.
  - De brief is de vastgestelde tekst met de naam van de cliënt. Er staat geen adres in en geen laatste dag voor bezwaar.
  - [Q] Welk bewijs van verzending genoeg is als de cliënt zegt dat er niets is aangekomen: jurist.
- Opgesteld door / datum: Claude Code / 2026-12-23
