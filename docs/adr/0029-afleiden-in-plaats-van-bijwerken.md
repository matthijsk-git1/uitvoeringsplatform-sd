# ADR-0029: Taken, reacties en correcties: afleiden in plaats van bijwerken

- Status: voorgesteld
- Datum: 2026-10-22
- Beslisser: Matthijs (bouwplan D2 met de keuzes hieronder akkoord op 2026-10-22; besluiten in
  `docs/context/wmo-melding/besluiten-briefing-d.md`, punt 4, 8, 11, 12, 16 en 20)

## Context

Bouwstap D2 brengt reageren op het verslag en correctie (golden cases GC-057 t/m GC-062). Daarvoor moet
een taak kunnen worden afgehandeld, een correctieverzoek een uitkomst krijgen, en moet een open taak
meegaan als de teamleider de melding herverdeelt of overdraagt (punt 16). [F]

Nu mag de app-rol een taak alleen toevoegen (migratie 0005, 0009). De taak `overdracht` heeft een
opgeslagen eigenaar en altijd de status `open`. Er is geen tabel voor reacties of correctieverzoeken. [F]

Elders in het systeem verandert wat is vastgelegd niet: de audit, de geschiedenis van toewijzingen
(ADR-0027) en de verstrekte versies van het verslag (ADR-0028) groeien alleen. [F]

## Opties

### Optie A: afleiden; afhandelen is een eigen rij
- Een open taak hoort bij de melding; de eigenaar is de consulent aan wie de melding nu is toegewezen.
  Daarmee gaan open taken vanzelf mee bij herverdelen en overdragen. [P]
- Afhandelen van een taak is een rij in `taakafhandeling`; de status (`open`, `afgehandeld`) wordt
  afgeleid. Een correctieverzoek blijft zoals de inwoner het indiende; de uitkomst (`verwerkt` met de
  nieuwe versie, of `niet overgenomen` met uitleg) is een rij in `correctieafhandeling`. [P]
- Voor: de database dwingt af dat niets ongemerkt verandert, zoals bij de audit en de versies; elke
  stap is uit te leggen; geen code die bij herverdelen taken moet verplaatsen. [P]
- Tegen: statussen worden bij elke opvraging afgeleid; de opgeslagen eigenaar van `overdracht` wordt
  overbodig. [P]

### Optie B: bijwerken
- De app-rol krijgt `UPDATE` op eigenaar en status van een taak en op de status van een
  correctieverzoek; herverdelen en overdragen verplaatsen elke open taak. [P]
- Voor: eenvoudiger te lezen. [P]
- Tegen: de geschiedenis gaat verloren; elke nieuwe handeling die taken raakt, moet eraan denken ze
  bij te werken. [P]

## Besluit

- **Optie A.** Een open taak hoort bij de melding; de eigenaar wordt afgeleid uit de toewijzing van
  dat moment. Afhandelen is een rij in `taakafhandeling`, waaraan alleen wordt toegevoegd.
- **De kolom `taak.eigenaar`** blijft staan voor bestaande rijen, maar wordt niet meer gelezen; de
  afgeleide eigenaar geldt. Voor `overdracht` is die na herverdelen of overdragen dezelfde (GC-044,
  GC-047, GC-048).
- **Correctie:** `correctieverzoek` (bij een verstrekte versie, met de tekst van de inwoner; die tekst
  wordt nooit gelogd) en `correctieafhandeling` (uitkomst, uitleg of de nieuwe versie, wie, wanneer).
  Een nieuwe versie van het verslag ontstaat alleen door een correctieverzoek te verwerken (punt 20).
- **Reactie:** een tabel `reactie` per versie, met drie losse antwoorden (punt 4 en 12). Een tweede
  reactie op dezelfde versie is een nieuwe rij; de laatste telt (punt 20).
- De app-rol voegt aan al deze tabellen alleen toe.

## Gevolgen

- Positief: herverdelen en overdragen hoeven niets aan taken te doen; een correctie is altijd terug te
  volgen tot het verzoek en de versie.
- Negatief: wie de taken van een consulent wil zien, moet ze via de toewijzing van de meldingen
  zoeken; een takenlijst bestaat nog niet. [P]
- Negatief: de kolom `taak.eigenaar` blijft als overblijfsel; opruimen kan in een latere migratie. [P]
- Omkeerbaarheid: hoog. Naar optie B kan door de afgeleide waarden één keer op te slaan; de rijen
  blijven bestaan.
