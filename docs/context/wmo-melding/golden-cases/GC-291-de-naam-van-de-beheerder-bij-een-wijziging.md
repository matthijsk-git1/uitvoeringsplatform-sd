# GC-291: De naam van de beheerder bij een wijziging

- Regel: R-023
- Bron: eigen productregel [P], geen wettelijke regel (R-023). Akkoord van Matthijs op 2026-12-29; ADR-0034, aanvulling 2026-12-29.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: gemeente Vlietdorp. Beheerder Bram (`u-bram`) logt in met de naam `Bram Synthetisch`. Niemand voegde hem als medewerker toe, en hij zit in geen team.
  1. Hij maakt Team Oost en wijzigt de naam in Wijkteam Oost.
  2. Later heet hij in de inlogdienst `Bram Voorbeeld`, en wijzigt hij de naam van het team opnieuw.
- Verwacht:
  1. Na stap 1 staat bij beide wijzigingen `Bram Synthetisch`. Bram staat niet bij de medewerkers.
  2. Er is één auditregel `naam uit de inlog vastleggen`, met `u-bram` en zonder de naam.
  3. Na stap 2 staat bij alle drie de wijzigingen `Bram Voorbeeld`, en is er een tweede auditregel.
  4. In Heuvelstad staat niets.
- Toelichting:
  - De naam bij een wijziging is die van nu (GC-243). Wie het was, volgt uit het ID in de geschiedenis en de audit.
  - Geeft de inlogdienst geen naam, een lege naam of een naam van meer dan 200 tekens, dan gaat de wijziging door. Dan telt de naam bij de medewerkers, en
    anders toont het scherm het ID.
- Opgesteld door / datum: Claude Code / 2026-12-29
