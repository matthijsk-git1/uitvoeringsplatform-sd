# Domeinlaag Wmo-melding

Regels en invarianten van de bounded context Wmo-melding (`docs/context/wmo-melding/`).

- Geen framework-, database-, HTTP- of UI-code. Alleen relatieve imports binnen `domain/`;
  een lintregel dwingt dat af (ADR-0001, ADR-0010).
- Tijd komt binnen als parameter (`peildatum`); geen `Date.now()` of `new Date()` zonder
  argument.
- Elke regel verwijst naar een regel-ID en een bron. Zie `.claude/rules/domein.md`.

Nog leeg: de regels R-001 tot en met R-003 wachten op antwoorden op de open vragen en op
golden cases.
