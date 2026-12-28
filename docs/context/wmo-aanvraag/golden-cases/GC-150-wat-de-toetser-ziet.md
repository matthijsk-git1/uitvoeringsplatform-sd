# GC-150: Wat de toetser ziet

- Regel: R-029; R-005
- Bron: B-020 art. 5 lid 1 onder c en art. 25 lid 2 [F]; besluit 5 [P].
- Peildatum: 2027-02-11 (donderdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Bij `M-1` staan ook document `DOC-1` (een medisch advies, niet vrijgegeven) en
  een werkaantekening. Fatima bood `BES-1` aan. Tara opent `BES-1` om te toetsen.
- Verwacht:
  1. Tara ziet de aanvraag `A-1`, verslag `V-1` versie 1 en de conceptbeschikking BES-1, en dat er 0 correctieverzoeken openstaan.
  2. Tara ziet `DOC-1` en de werkaantekening niet; de route voor de documenten van `M-1` geeft haar HTTP 404.
  3. In de audittrail komt precies één regel bij: handeling `raadplegen`, objecttype `beschikking`, object `A-1`,
     actor Tara, doel `besluit toetsen`.
  4. De inwoner ziet deze raadpleging later in "wie zag mijn gegevens" met de rol en het doel, zonder naam (R-024).
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - [Q] voor de privacy officer: is dit genoeg als het besluit op een medisch advies steunt (besluit 5)?
  - Het aantal open correctieverzoeken kwam er op 2026-12-24 bij (AUD-022, akkoord van Matthijs). Staat er wel een open: GC-221.
  - De toetser heeft geen toewijzing; de toegang volgt uit rol en doel (R-029).
- Opgesteld door / datum: Matthijs / 2026-12-20
