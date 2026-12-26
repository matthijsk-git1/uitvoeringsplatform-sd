# ADR-0007: Design system: NL Design System, bron in de repository

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Gemeenten herkennen NL Design System, en het is open en toegankelijk. Ontwerpkennis mag niet alleen in een ontwerptool staan. [P]

## Besluit

NL Design System als basis, met een eigen thema via tokens. Tokens, componenten, patronen en documentatie staan versieerbaar in packages/design-system/. Claude Design of Figma gebruiken die bron, maar zijn nooit de enige plek. Een latere huisstijl is een themawissel.

Aanvulling (2026-10-17, Matthijs): pakketten uit `@nl-design-system-candidate` (componenten en hun CSS) vallen onder dit besluit en mogen erbij zonder eigen ADR, zoals heading, paragraph, button, link en data-badge. Andere UI-pakketten niet. Wat NL Design System nog niet als kandidaat heeft (zoals een tabel), maken we zelf als semantische HTML met tokens in packages/design-system/.

Aanvulling (2026-12-26, Matthijs, akkoord op het voorstel voor AUD-078): één stijl voor alle schermen.

- De nieuwe stijl (variant A: een lichtblauw vlak met witte kaarten) is voorlopig de standaard, voor de werkplek en daarna het portaal. Het blijft een themawissel op dezelfde tokens. [P]
- De app zet het thema één keer, op `body`. Een scherm zet zelf geen thema aan; zo kan er binnen één taak geen tweede stijl ontstaan. [P]
- De kop, de doelbalk en de inhoud beginnen op één lijn, en het vlak loopt van rand tot rand. De kop toont elk domein waarin iemand werkt (ADR-0042). [P]
- De doelbalk is één regel: het doel en dat de raadpleging in de audittrail komt. De uitleg met de grondslag staat één klik verder. [P]
- [Q] Voor de privacyfunctionaris: moeten het doel en de grondslag op elk scherm volledig in beeld staan? Zo ja, dan staat de uitleg van de doelbalk standaard open.
- [A] Consulenten werken met deze stijl sneller of even snel. Dat toetsen we met vijf tot acht consulenten; tot dan is de keuze voorlopig.

## Gevolgen

- Positief: herkenbaar, toegankelijk, overdraagbaar.
- Negatief: minder vrijheid in vormgeving dan een eigen systeem.
- Omkeerbaarheid: hoog, via tokens.
