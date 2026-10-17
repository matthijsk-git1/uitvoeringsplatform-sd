# ADR-0007: Design system: NL Design System, bron in de repository

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Gemeenten herkennen NL Design System, en het is open en toegankelijk. Ontwerpkennis mag niet alleen in een ontwerptool staan. [P]

## Besluit

NL Design System als basis, met een eigen thema via tokens. Tokens, componenten, patronen en documentatie staan versieerbaar in packages/design-system/. Claude Design of Figma gebruiken die bron, maar zijn nooit de enige plek. Een latere huisstijl is een themawissel.

Aanvulling (2026-10-17, Matthijs): pakketten uit `@nl-design-system-candidate` (componenten en hun CSS) vallen onder dit besluit en mogen erbij zonder eigen ADR, zoals heading, paragraph, button, link en data-badge. Andere UI-pakketten niet. Wat NL Design System nog niet als kandidaat heeft (zoals een tabel), maken we zelf als semantische HTML met tokens in packages/design-system/.

## Gevolgen

- Positief: herkenbaar, toegankelijk, overdraagbaar.
- Negatief: minder vrijheid in vormgeving dan een eigen systeem.
- Omkeerbaarheid: hoog, via tokens.
