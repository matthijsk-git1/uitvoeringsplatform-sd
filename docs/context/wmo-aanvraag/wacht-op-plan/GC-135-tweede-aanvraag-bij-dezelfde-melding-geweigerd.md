# GC-135: Een tweede aanvraag bij dezelfde melding wordt geweigerd (concept)

- Regel: R-025
- Bron: PL2, optie A [P].
- Peildatum: 2027-02-09 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Op 2027-02-09 probeert `P-1` bij
  `M-1` ook `begeleiding` aan te vragen. Handeling: `aanvragen`.
- Verwacht:
  1. De server antwoordt met HTTP 409; er ontstaat geen tweede aanvraag. [P] PL2
  2. `A-1` blijft ongewijzigd: dezelfde voorziening, aanvraagdatum 2027-02-08 en hetzelfde einde van de beslistermijn,
     2027-02-22.
  3. In de audittrail komt precies één regel bij: handeling `aanvragen geweigerd`, objecttype `aanvraag`, object
     `A-1`, actor `P-1`.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Vragen twee verzoeken tegelijk aan, dan ontstaat één aanvraag en krijgt het andere HTTP 409: eerst de lock op de
    melding (ADR-0033, LES-0015). Dat toetst een integratietest met twee transacties, geen golden case.
  - Ook de consulent kan geen tweede aanvraag registreren.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
