# LES-0018: De eerste test van een bestand betaalt de koude start binnen de wachttijd van findBy

- Context: werkplek, componenttests (Vitest, Testing Library, jsdom)
- Categorie: ontbrekende-test
- Herhaling van: nee (verwant aan LES-0016: een wachttijd die niet past bij wat er echt gebeurt)
- Status: voorstel

## Wat ging er mis

In golf 1 van `plan-vervolg-in-sporen.md` faalden `VerslagCorrecties.test.tsx` en `VerslagScherm.test.tsx` (van
#272) elk één keer in een volledige `pnpm controle`. Los slaagden ze steeds. Er veranderde niets aan de code
tussen de rode en de groene run.

## Hoe ontdekt

In twee sessies van golf 1, bij `pnpm controle`. Niet in CI: geen job `controles` van na #272 faalde op de
unittests. Nagespeeld in spoor 6, stap 5, op 2026-12-05:

- 15 keer de hele suite van de werkplek: groen. 10 keer met 6 processen die de processor vol houden (4 kernen):
  groen, maar ruim twee keer zo traag.
- 6 keer met 20 van zulke processen: twee runs rood, elk met `TestingLibraryElementError: Unable to find role=...`
  in de eerste test van een bestand (hier `TeamwerkvoorraadHerverdelen.test.tsx`). Welk bestand het treft, hangt af
  van welke tests tegelijk lopen; de verslagschermen zijn de grootste en dus het vaakst de klos.

## Oorzaak

`findBy*` en `waitFor` wachten standaard 1000 ms, op de klok aan de muur. In de eerste test van een bestand valt
daar ook de koude start onder: React, de NL DS-componenten en jsdom renderen voor het eerst in die worker. Gemeten
met het verslag (`metOpenCorrectie`):

| | Eerste keer openen | Tweede keer openen | Eén `getByRole` |
| --- | --- | --- | --- |
| Rustige machine | 226 ms | 46 ms | 3 ms |
| 12 processen die de processor vol houden | 847 ms | 159 ms | 18 ms |

De rolquery's zijn niet het probleem; de eerste render is het. Bij nog meer belasting (een sessie die ook Docker,
de omgevingstest of een tweede suite draait) gaat de eerste render over de 1000 ms, en faalt de test terwijl het
scherm goed is. De grens van 1000 ms was een aanname over hoe snel de machine is, niet iets wat de test wilde
toetsen.

## Oplossing

In de PR van spoor 6, stap 5:

- `apps/werkplek/src/test/wachttijd.ts` zet `asyncUtilTimeout` op 4000 ms, via `setupFiles` in elk testbestand.
- `apps/werkplek/src/test/tijden.ts` legt de tijd per test (5000 ms) en de wachttijd vast; `wachttijd.ts` zet beide
  (`vi.setConfig` en `configure`). De wachttijd blijft een seconde onder de tijd per test: verschijnt iets nooit, dan
  faalt de test nog steeds met de melding van Testing Library, die zegt waar hij op wachtte.
- Een groene test wacht niet langer dan eerst: `findBy*` is klaar zodra het element er staat.
- Na de wijziging: 8 keer met 20 processen erbij, alles groen.

Geen test overgeslagen of veranderd.

## Les

Een wachttijd op de klok aan de muur meet ook de machine. Kies hem naar wat de test toetst ("verschijnt het
wel"), houd hem onder de time-out van de test, en reken niet op de snelheid van een rustige machine; de eerste test
van een bestand betaalt de koude start.

## Borging

- Gekozen borging: een test. `apps/werkplek/src/test/wachttijd.test.ts` toetst dat de wachttijd in elk testbestand
  geldt, meer is dan 1000 ms en minder dan de tijd per test.
- Waar: `apps/werkplek/src/test/wachttijd.ts`, `tijden.ts`, `wachttijd.test.ts` en `apps/werkplek/vite.config.ts`.
- Het portaal had dezelfde standaard van 1000 ms en faalde op 2026-12-24 op dezelfde manier: `AlsnogInstemmen.test.tsx`, eerste test,
  alleen op een drukke machine. Sindsdien geldt daar hetzelfde, met een eigen `wachttijd.ts`, `tijden.ts` en `wachttijd.test.ts` in
  `apps/portaal/src/test/`.
