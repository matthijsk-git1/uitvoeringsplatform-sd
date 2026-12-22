# LES-0021 · De database sorteert naar haar taalinstelling

- Context: API, integratietest van migratie 0049 (Jeugd)
- Categorie: aanname-zonder-bron
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

De test op de rechten per rol vergeleek een lijst uit `order by 1` met een vaste lijst. Lokaal was ze groen, in de job
`omgeving` rood, terwijl de rechten klopten.

## Hoe ontdekt

In de volle run van PR #532. Nagespeeld met een lokale postgres met `en_US.UTF-8`: dezelfde test werd rood.

## Oorzaak

De volgorde van tekst hangt af van de taalinstelling van de database. De wegwerp-postgres in de cloudomgeving heeft `C`, het
image van postgres `en_US`. Met `C` staat `jeugdbesluit:insert` voor `jeugdbesluitconcept:insert`, met `en_US` erna, omdat
leestekens daar pas later meetellen.

## Oplossing

De test sorteert zelf, in JavaScript.

## Les

Vergelijk geen lijst uit de database op volgorde als die volgorde uit `order by` op tekst komt. Sorteer in de test, of
vergelijk zonder volgorde.

## Borging

- Regel in `.claude/rules/testen.md`.
