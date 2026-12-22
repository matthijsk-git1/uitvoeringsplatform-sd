# V-J19: Een retourbericht komt dubbel, te laat of na het sluiten

- Regel: R-045
- Bron: B-061 OP080, OP090 en IV028 [F].
- Peildatum: 2027-03-19 (vrijdag)
- Gegeven: [A] Bericht `JU-1` ging weg op 2027-03-15 en er kwam geen antwoord.
- Verwacht:
  1. De retourtermijn eindigt op 2027-03-18 (donderdag). Op 2027-03-19 is `JT-1` `uitgebleven`, met één taak.
  2. Jasmijn verstuurt `JU-2`. Komt daarna de afkeuring van `JU-1` alsnog, dan blijft de stand die van `JU-2`.
  3. Komt hetzelfde retourbericht nog eens, dan verandert er niets en staat er `retourbericht dubbel` in de audit.
  4. Komt er een retourbericht na het sluiten, dan krijgt het team een taak en blijft het dossier gesloten.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-22 (nog niet beoordeeld)
