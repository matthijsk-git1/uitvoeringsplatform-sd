# GC-155: De inwoner leest de beschikking; een ander niet (concept)

- Regel: R-030; R-021
- Bron: B-007 art. 3:41 lid 1 [F]; R-021 [P].
- Peildatum: 2027-02-16 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). `BES-1` is op 2027-02-15
  bekendgemaakt; daarbij ontstond bericht `BER-2` van de soort `beschikking` voor `P-1`. (a) `P-1` opent `BER-2`.
  (b) Marieke (`P-2`) probeert `BER-2` te openen.
- Verwacht:
  1. (a) `P-1` ziet de beschikking: de aanvraagdatum 2027-02-08, de voorziening `hulp bij het huishouden`, de
     motivering, de rechtsmiddelen met zes weken, namens wie, en de dagtekening 2027-02-15.
  2. (a) In de audittrail komt één regel bij: handeling `raadplegen`, objecttype `bericht`, object `BER-2`, actor
     `P-1`, doel `eigen zaak volgen`.
  3. (b) De server antwoordt met HTTP 404 en er komt één auditregel `raadplegen geweigerd` bij. [P] zoals GC-105
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De beschikking is een momentopname in het bericht; ze verandert niet (R-030).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
