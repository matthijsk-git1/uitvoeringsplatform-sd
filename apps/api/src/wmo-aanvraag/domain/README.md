# Domeinlaag Wmo-aanvraag

Regels en invarianten van de bounded context Wmo-aanvraag (`docs/context/wmo-aanvraag/`): de aanvraag, de
beslistermijn, de conceptbeschikking, de toets en de beschikking (R-025 tot en met R-030), en later de toewijzing
(R-031 tot en met R-033). De grens van de module: ADR-0037, optie 1A.

- Geen framework-, database-, HTTP- of UI-code. Alleen relatieve imports binnen een `domain/`; een lintregel dwingt
  dat af (ADR-0001, ADR-0010). Kalenderdatums en de feestdagentabel komen uit `../../wmo-melding/domain/`: er is één
  tabel voor beide termijnen (R-026).
- Tijd komt binnen als parameter (`peildatum`); geen `Date.now()` of `new Date()` zonder argument.
- Elke regel verwijst naar een regel-ID en een bron. Zie `.claude/rules/domein.md`.

Welke regel in welk bestand staat, met bron en concept-cases: `docs/context/wmo-aanvraag/regels.md` (onder "Code" per
regel). De lopende termijn in de werkvoorraad (R-027) staat in `../../wmo-melding/domain/lopende-termijn.ts`: de regel
voor de werkvoorraad blijft bij de melding.
