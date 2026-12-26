# GC-237: De beheerder kiest welk team nieuwe meldingen krijgt

- Regel: R-023; R-009; R-005; R-050
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0035, aanvulling 2026-12-25; AUD-017).
- Peildatum: 2026-12-08 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp met Team Noord (`noord`), Team Anker (`anker`) en Team Oost (`oost`), alle drie van de Wmo. Nieuwe meldingen
  komen bij Team Noord binnen. Team Anker heeft een teamleider, Team Oost niet. Beheerder Bram kiest eerst Team Anker, en daarna Team Oost.
- Verwacht:
  1. Na de eerste keuze komen nieuwe meldingen bij `anker` binnen, en niet meer bij `noord`.
  2. Bij het bekijken van de teams komt er per team één auditregel `raadplegen`.
  3. De keuze voor Team Oost wordt geweigerd met `team zonder teamleider`, met een auditregel `ontvangend team kiezen geweigerd` en doel
     `inrichting beheren`. Nieuwe meldingen blijven bij `anker` binnenkomen.
- Toelichting:
  - Zonder teamleider ziet niemand een melding die nog geen consulent heeft (R-022).
  - Meldingen die er al zijn, blijven bij hun team.
  - De gelukte keuze zelf legt de database vast: een rij in de geschiedenis van de inrichting en een auditregel met Bram als actor (R-050).
    Dat staat in `migratie-0075.integratie.test.ts` en `ander-team.integratie.test.ts`.
- Opgesteld door / datum: Claude Code / 2026-12-25
