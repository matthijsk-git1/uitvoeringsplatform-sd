# GC-192: Een nieuwe versie van het verslag na de goedkeuring: vaststellen kan niet meer

- Regel: R-028; R-029; R-030; R-017
- Bron: eigen productregel, besloten door Matthijs op 2026-12-23 (ADR-0037, aanvulling) [P]; B-001 art. 2.3.5 lid 3
  [F] als achtergrond.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum 2027-01-11
  (maandag) en status `in behandeling`, en is toegewezen aan consulent Fatima (`C-15`). `P-1` stemde in met berichten
  via het portaal. Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). Op 2027-02-08 (maandag)
  deed `P-1` aanvraag `A-1` voor `hulp bij het huishouden`. Fatima bereidde conceptbeschikking BES-1
  voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3 uur per
  week, met een motivering. Fatima bood BES-1 aan op versie 1 van het verslag en Tara keurde haar goed.
  Op 2027-02-12 (vrijdag) verwerkt Fatima een correctie van `P-1`: versie 2 van `V-1` is verstrekt. Op 2027-02-15
  probeert Tara vast te stellen, eerst vanaf een scherm dat nog versie 1 toont.
- Verwacht:
  1. Vaststellen vanaf het oude scherm wordt geweigerd met HTTP 409 en de reden `verslag veranderd`. Er is geen
     beschikking, geen bericht aan `P-1`, geen toewijzing en geen bericht aan de aanbieder; `M-1` is niet `afgerond`.
  2. In de audittrail komt één regel bij: `vaststellen en bekendmaken geweigerd`, objecttype `beschikking`, object
     `A-1`, actor Tara, doel `besluit nemen`.
  3. De stand van BES-1 is `aanbieding vervallen`. `A-1` staat niet in de lijst Besluiten; opnieuw openen geeft HTTP
     404. Een poging met versie 2 wordt ook geweigerd met `verslag veranderd`.
  4. Fatima biedt opnieuw aan, met dezelfde tekst: de stand is `wacht op toets`, en de goedkeuring van versie 1 telt
     niet mee.
  5. Na een nieuwe goedkeuring slaagt vaststellen, met precies één beschikking, die versie 2 van het verslag noemt.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - `aanbieding vervallen` is iets anders dan `teruggestuurd` (GC-148): Tara stuurde niets terug, dus er is geen reden.
  - Vóór dit besluit slaagde stap 1 en noemde de beschikking versie 2, die bij de toets niemand had gezien (#533).
- Opgesteld door / datum: Claude Code / 2026-12-23
