# GC-243: Wie een team het laatst wijzigde, en wat er veranderde

- Regel: R-023
- Bron: eigen productregel [P], geen wettelijke regel (R-023). Akkoord van Matthijs op 2026-12-24 (AUD-075); ADR-0035, aanvulling 2026-12-25.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: gemeente Vlietdorp met het team Noord, waar nieuwe meldingen binnenkomen. Op deze dag, in Nederlandse tijd:
  - 09:00: beheerder Bram maakt Team Oost.
  - 09:05: hij maakt Tara er teamleider, en om 09:10 Daan consulent.
  - 09:15: hij wijzigt de naam in Wijkteam Oost.
  - 09:20: hij beëindigt het lidmaatschap van Daan.
  - 09:25: beheerder Lies laat nieuwe meldingen bij dit team binnenkomen.

  Daarna opent Bram de pagina van het team.
- Verwacht:
  1. Het team heet `Wijkteam Oost`, met alleen `u-tara` als lid.
  2. Er staan zes wijzigingen, de laatste eerst:
     - `09:25`: `nieuwe zaken hier`, door `u-lies`.
     - `09:20`: `lidmaatschap beeindigd` van `Daan Synthetisch` als `consulent`, door `u-bram`.
     - `09:15`: `naam gewijzigd` van `Team Oost` in `Wijkteam Oost`, door `u-bram`.
     - `09:10`: `lid toegevoegd`, `Daan Synthetisch` als `consulent`, door `u-bram`.
     - `09:05`: `lid toegevoegd`, `Tara Synthetisch` als `teamleider`, door `u-bram`.
     - `09:00`: `team aangemaakt` met de naam `Team Oost`, door `u-bram`.
  3. In de audit staan twee regels over dit team: `raadplegen` en `geschiedenis raadplegen`.
  4. Bij het team Noord staat `nieuwe zaken elders`, door `u-lies`.
- Toelichting:
  - De naam bij een wijziging is die van nu; de audit noemt alleen ID's.
  - De pagina toont hoogstens twintig wijzigingen. Zijn er meer, dan staat dat erbij.
  - De database toetst dezelfde soorten in `migratie-0077.integratie.test.ts`.
- Opgesteld door / datum: Claude Code / 2026-12-25
