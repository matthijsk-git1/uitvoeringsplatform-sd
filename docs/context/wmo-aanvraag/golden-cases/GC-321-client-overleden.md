# GC-321: De cliënt is overleden

- Regel: R-092; R-021 van wmo-melding
- Bron: [P] ADR-0055; [Q] jurist.
- Peildatum: 2027-02-17 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Kees de Hoop (`P-1`) vroeg op 2027-02-08 (maandag) hulp bij het huishouden aan (`A-1`, bij melding
  `M-1`) en stemde in met berichten via het portaal. De beslistermijn eindigt op 2027-02-22 (maandag). Fatima (`C-15`) behandelt de zaak. Een besluit ligt
  bij Tara (`T-1`) om vast te stellen, en er staat nog een mail klaar over een eerder bericht. Op 2027-02-17 hoort Fatima dat Kees is overleden.
- Verwacht:
  1. Fatima sluit de zaak met `overleden`. Het besluit gaat van de lijst van Tara, en vaststellen wordt geweigerd (`zaak gesloten`).
  2. Er komt geen bericht en geen brief. De mail die nog klaarstond, gaat niet weg.
  3. De zaak heeft geen categorie en wordt niet vernietigd.
- Toelichting:
  - Dat de mail niet weggaat en dat de zaak niet wordt vernietigd, toetsen de integratietests (`zaakeinde.integratie.test.ts` en `vernietigen.integratie.test.ts`).
  - [Q] Of een open aanvraag zo dicht mag, of dat de erfgenamen iets moeten horen: jurist.
  - Alle personen en nummers zijn verzonnen. Concept-case V-Z10 tot stap 5 van ADR-0055.
- Opgesteld door / datum: Claude Code / 2026-12-31
