# GC-195: Een nieuwe versie van het verslag tussen het openen en de toets

- Regel: R-028; R-029; R-017
- Bron: eigen productregel, besloten door Matthijs op 2026-12-23 (ADR-0037, aanvulling) [P]; B-001 art. 2.3.5 lid 3
  [F] als achtergrond.
- Peildatum: 2027-02-12 (vrijdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum 2027-01-11
  (maandag) en status `in behandeling`, en is toegewezen aan consulent Fatima (`C-15`). `P-1` stemde in met berichten
  via het portaal. Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). Op 2027-02-08 (maandag)
  deed `P-1` aanvraag `A-1` voor `hulp bij het huishouden`. Fatima bereidde conceptbeschikking BES-1
  voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3 uur per
  week, met een motivering. Fatima bood BES-1 aan op versie 1. Tara opent haar om te toetsen; daarna
  verwerkt Fatima een correctie en is versie 2 verstrekt. Fatima heeft zelf ook nog een scherm open met versie 1.
- Verwacht:
  1. Goedkeuren vanaf het open scherm wordt geweigerd met HTTP 409, de reden `verslag veranderd` en een auditregel
     `toetsen geweigerd`; terugsturen ook, met `terugsturen geweigerd`. Er is geen toets vastgelegd.
  2. Biedt Fatima opnieuw aan vanaf het scherm met versie 1, dan wordt dat geweigerd met `verslag veranderd` en
     `beschikking voorbereiden geweigerd`. Na vernieuwen (versie 2) slaagt het.
  3. Vraagt `P-1` alleen om een correctie, of neemt Fatima haar niet over, dan verandert er niets: de stand blijft
     `wacht op toets` en Tara kan goedkeuren.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
- Opgesteld door / datum: Claude Code / 2026-12-23
