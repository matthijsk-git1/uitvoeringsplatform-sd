# Domeinlaag Wmo-melding

Regels en invarianten van de bounded context Wmo-melding (`docs/context/wmo-melding/`).

- Geen framework-, database-, HTTP- of UI-code. Alleen relatieve imports binnen `domain/`;
  een lintregel dwingt dat af (ADR-0001, ADR-0010).
- Tijd komt binnen als parameter (`peildatum`); geen `Date.now()` of `new Date()` zonder
  argument.
- Elke regel verwijst naar een regel-ID en een bron. Zie `.claude/rules/domein.md`.

Welke regel in welk bestand staat, met bron en golden cases: `docs/context/wmo-melding/regels.md`
(onder "Code" per regel).
