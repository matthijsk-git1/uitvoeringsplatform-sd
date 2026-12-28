# LES-0023 · Een tijdstip zegt niet wat er het eerst was

- Context: API en ketenverzender, dossier van Jeugd sluiten (R-046)
- Categorie: architectuur
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Een antwoord van de aanbieder dat na het sluiten van een dossier komt, hoort een taak te geven. Het systeem vergeleek daarvoor twee
tijdstippen. De verzender geeft elk antwoord het tijdstip waarop zijn ronde begon. Begon die ronde vóór het sluiten en kwam het antwoord
erna, dan leek het antwoord ouder. Er kwam geen taak, en niemand zag het.

## Hoe ontdekt

Bevinding van Codex op PR #538, nagespeeld met een test op de use case.

## Oorzaak

Het sluiten en de verzender lopen naast elkaar zonder gedeelde lock. Een tijdstip dat vóór het vastleggen is gekozen, zegt dan niets over
de volgorde van vastleggen. De tests lieten het late antwoord altijd in een latere ronde komen.

## Oplossing

Bij het sluiten, en bij het afsluiten van de taak, legt het systeem vast hoeveel antwoorden er toen waren (`retouren_gezien`). Zijn het
er nu meer, dan is er een nieuw. Het telt eerst en toetst daarna: komt er een antwoord tussendoor, dan is dat hoogstens een taak te veel.

## Les

Leg vast wat er gezien is (een aantal, een versie of een ID) als twee processen los van elkaar schrijven. Vergelijk geen tijdstippen om te
weten wat nieuw is. Test met een ronde die eerder begon en later klaar is.

## Borging

- `toewijzingroute.test.ts` (use case) en `jeugdverzending.integratie.test.ts` (postgres): een ronde van vóór het sluiten.
