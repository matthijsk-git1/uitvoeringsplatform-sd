# Domeinlaag archief

Regels en invarianten van de bounded context archief (`docs/context/archief/`): de bewaartermijn van een zaak
(R-034), en later de vernietigingslijst en het vernietigen (R-035, R-036). De grens van de module: ADR-0040, optie 4A.

- Geen framework-, database-, HTTP- of UI-code. Alleen relatieve imports binnen een `domain/`; een lintregel dwingt
  dat af (ADR-0001, ADR-0010). Kalenderdatums en de dag in Nederlandse tijd komen uit `../../wmo-melding/domain/`.
- `archief` kent `wmo-melding` en `wmo-aanvraag`, niet andersom (ADR-0040, optie 4A).
- Tijd komt binnen als parameter (`peildatum`); geen `Date.now()` of `new Date()` zonder argument.
- Elke regel verwijst naar een regel-ID en een bron. Zie `.claude/rules/domein.md`.

Welke regel in welk bestand staat, met bron en concept-cases: `docs/context/archief/regels.md` (onder "Code" per regel).
