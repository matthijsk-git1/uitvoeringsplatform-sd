# GC-225: Een besluit over jeugdhulp noemt de functie en het mandaatbesluit van Jeugd

- Regel: R-043
- Bron: B-007 art. 10:3 en 10:10 [F]: mandaat, en het besluit noemt namens welk bestuursorgaan het is genomen. Dat Jeugd een eigen functie en een
  eigen mandaatbesluit heeft, is een productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0042, aanvulling 2026-12-24; AUD-030).
- Peildatum: 2027-03-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, aanvraag `JA-1`. Jasmijn (`u-jasmijn`) vulde de beoordeling, de woonplaats en het concept volledig in. Voor Jeugd
  stelde de gemeente nog niet allebei in: de functie, het mandaatbesluit of beide ontbreken.
- Verwacht:
  1. Aanbieden wordt geweigerd met HTTP 422 en de reden `gemeente niet ingesteld`, met een auditregel `aanbieden geweigerd` op `jeugdbesluit` `JA-1`
     en doel `jeugdhulp beoordelen`. Er is geen aanbieding, en het concept blijft staan.
  2. Daarna stelt de gemeente voor Jeugd de functie `teammanager Jeugd` en het mandaatbesluit `Mandaatbesluit Jeugd 2027 (synthetisch)` in. Aanbieden en
     vaststellen slagen, en het besluit noemt die twee.
- Toelichting:
  - De functie en het mandaatbesluit zijn synthetisch; de PoC verzint geen echt mandaatbesluit.
  - Wat de Wmo instelde, telt voor Jeugd niet, en andersom ook niet.
- Opgesteld door / datum: Claude Code / 2026-12-24
