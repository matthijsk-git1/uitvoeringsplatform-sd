# GC-168: Na afkeur: een nieuw bericht met een nieuwe identificatie en hetzelfde toewijzingsnummer (concept)

- Regel: R-033; R-032
- Bron: B-002 TR056, IV066 [F]; K4 [P].
- Peildatum: 2027-02-17 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). `UB-1` is op 2027-02-16 afgekeurd; er is een open taak
  `retourbericht` voor `C-15`. Fatima kiest op 2027-02-17 vanuit de taak voor opnieuw versturen. Handeling: `opnieuw
  versturen`.
- Verwacht:
  1. Er ontstaat een nieuw bericht `UB-2` met een andere berichtidentificatie dan `UB-1` en met hetzelfde
     toewijzingsnummer van `TW-1`. [F] B-002 TR056, IV066
  2. De taak is afgehandeld.
  3. In de audittrail komt precies één regel bij: handeling `opnieuw versturen`, objecttype `toewijzing`, object
     `TW-1`, actor `C-15`.
  4. De retourtermijn van `UB-2` begint op de dag van verzenden van `UB-2`.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Na uitblijven gaat het net zo.
  - Het doel van de handeling is een [Q] in R-033 (ADR-0038).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
