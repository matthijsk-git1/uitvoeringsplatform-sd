# V-WZ5: Een back-up van de hele database staat niet als regel in de lijst (concept)

- Regel: R-024 (voorstel, WZ12); R-005 ([Q] over het doel van de beheerscripts)
- Bron: eigen productregel [P] (WZ7 B); de auditregel van de back-up: ADR-0012, aanvulling, en
  `scripts/cluster/back-up.sh` [F].
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: zoals V-WZ1. Daarnaast maakt de beheerder op 2026-11-10 met `pnpm cluster:back-up vlietdorp` een back-up; de
  audittrail van Vlietdorp krijgt `raadplegen` op objecttype `database`, object `gemeente_vlietdorp`, actortype
  `beheer`. Op 2026-11-18 opent Kees "Wie heeft mijn gegevens bekeken?".
- Verwacht:
  1. Kees ziet geen regel van 10 november 2026. [P] WZ7 B
  2. Onder de lijst staat: "De gemeente maakt reservekopieën van alle gegevens. Die staan niet in deze lijst." [P]
     WZ7 B; de tekst stelt Matthijs vast
- Toelichting:
  - Concept, opgesteld door de agent van spoor 10 voor de eigenaar. De golden case schrijft Matthijs.
  - Bij WZ7 A wordt verwachting 1: "10 november 2026 · Beheer · bekeken · een reservekopie maken van alle gegevens";
    dan vervalt verwachting 2.
  - De regels die een herstel per persoon schrijft (op `bericht` en `kennisgeving`), staan in alle opties wel in de
    lijst, als "Beheer".
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 10, 2026-12-06)
