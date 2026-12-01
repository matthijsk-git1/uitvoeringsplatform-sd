# Plan van aanpak: de werkplek van twee naar acht schermen

- Datum: 2026-11-14; tweede versie op dezelfde dag (zie "Wat er veranderd is")
- **Status: besloten.** Akkoord van Matthijs op 2026-11-14, met een ja op de zes keuzes (zie "Besluiten").
  Claude Code bouwt door zonder per spoor opnieuw te vragen, behalve bij het plan voor T2 en T3 en bij alles wat
  volgens `CLAUDE.md` een ADR raakt.
- Uitgangspunt: `main` op `c4eb32d`
- De plannen per spoor:

| Spoor | Plan | Status |
| --- | --- | --- |
| Fundament (W2), Verslag (W4), stap 0 | `plan-werkplek-zaak-en-verslag.md` | besloten |
| Teamwerkvoorraad (T1) | `plan-werkplek-teamwerkvoorraad.md` | besloten |
| Documenten (W5) | `plan-werkplek-documenten.md` | besloten |
| Contactmoment (W8) | `plan-werkplek-contactmoment.md` | besloten |
| Schermenboek | `plan-schermenboek.md` | besloten |
| Herverdelen en overdragen (T2, T3) | volgt, terwijl de andere sporen lopen | – |

## Wat er veranderd is sinds de eerste versie

- De vier korte plannen per spoor zijn geschreven; de eerste versie had per spoor alleen een tabelrij.
- De omgeving is getest (zie "Wat hier kan en wat niet").
- **Een spoor wacht niet op een merge** (Matthijs, 2026-11-14): het start vanaf de branch van zijn voorganger
  zodra die groen is.
- **Twee PR's minder** (Matthijs, 2026-11-14): de versie in het portaal en de portaal-driver gaan mee in V3, en
  de concept-specificatie voor documenten gaat mee in D1.
- Het schermenboek en de componenttests delen hun voorbeeldgegevens; F1 zet dat op.

## Doel

Het verhaal van melding tot afgehandelde correctie in twee browsers. De werkplek krijgt zes schermen erbij:
de zaak (W2), het verslag (W4), de teamwerkvoorraad (T1), de documenten (W5), het contactmoment (W8), en
straks herverdelen en overdragen (T2, T3). Na elke PR een afbeelding van elk scherm (schermenboek).

## Hoe het werk loopt

- **Ik ben de regisseur.** Ik verdeel het werk, start de agents, merge `main` in hun branches als jij iets hebt
  gemerged, houd de stand bij en schrijf het plan voor T2 en T3. Ik bouw zelf geen scherm.
- **Een bouwagent per spoor,** elk in een eigen werkmap (git worktree) en op een eigen branch. Hij bouwt de PR's
  van zijn spoor na elkaar, tests eerst.
- **Een reviewagent per PR,** vers gestart, zonder de bouw te hebben gezien. Hij krijgt alleen het PR-nummer,
  dit plan, het plan van het spoor, `CLAUDE.md` en `.claude/rules/`, en zet zijn bevindingen als commentaar in
  de PR. Hij keurt niet goed. De bouwagent verwerkt wat klopt en zegt bij de rest waarom niet.
- **Jij merget.** Ik merge niets. Een PR is klaar voor jou als `controles`, `omgeving` en (waar het draait)
  `cluster` groen zijn en de review verwerkt is.
- **Eén PR per scherm,** met een schermafdruk uit het schermenboek in de beschrijving. Uitzondering: het
  opsplitsen (F1) en stap 0 (A1) laten geen scherm zien.
- **Buiten het scherm** (tests, pipeline, infra die het scherm niet nodig heeft): een issue, niet bouwen.

### Bouwen op een voorganger

Een spoor wacht niet op jouw merge. Zodra de branch van de voorganger groen is in CI, start de volgende agent
vanaf die branch. Dat geldt voor F1 → F2, F2 → de schermen, en V2 → V3 → V4.

- De PR van de opvolger gaat open zodra de voorganger is gemerged; dan toont hij alleen het eigen werk. Tot dan
  staat de branch klaar en noem ik hem in de stand.
- Verandert jouw review iets aan de voorganger, dan merget de opvolger die wijziging in. Dat is het risico van
  deze keuze: werk op een fundament dat nog kan schuiven. Bij F2 is dat het grootst, dus de reviewagent kijkt F2
  na voordat de schermen erop starten.
- Een agent merget in; hij rebaset geen branch waar een PR op openstaat.

## Wat hier kan en wat niet

[F] Getest op 2026-11-14 in deze omgeving:

| Wat | Hier | Opmerking |
| --- | --- | --- |
| `pnpm install`, unittests, componenttests, build, lint, typecheck | ja | de componenttests van de werkplek in drie seconden |
| Het schermenboek (Chromium met een nagebootste BFF) | ja | met een expliciet pad naar de browser; de build van Chromium hier past niet bij Playwright 1.65 |
| `pnpm controle` in zijn geheel | nee | `kubectl` ontbreekt; de stappen die het nodig hebben, draaien alleen in CI. De agents draaien de overige stappen los |
| De specificaties via de browser, axe tegen de echte stack, `pnpm controle:omgeving` | nee | geen Docker; alleen in de job `omgeving` |
| Het cluster | nee | alleen in de job `cluster` |

Gevolg: of een scenario in de browser groen is, weet een agent pas na een run in CI. Ik reken op een of twee
extra rondes per PR met scenario's (V3, V4, T1, D2). De "rode run op een tijdelijke mutatie" uit het plan voor
het verslag is dan een aparte commit die CI rood maakt en weer wordt teruggedraaid; die staat in de PR.

Er staan geen open PR's die deze bestanden raken (#229 is een aanvulling op ADR-0033; #187 hoogt jsdom op en
kan de componenttests raken: liefst eerst mergen of sluiten).

## De sporen

| Spoor | Agent | Branch(es) | PR's, in volgorde | Start |
| --- | --- | --- | --- | --- |
| Plannen | ik | `claude/werkplek-acht-schermen-dkyd4k` | P0: de plannen | – |
| Fundament | F | `claude/werkplek-opsplitsen`, `claude/werkplek-kop-en-zaak` | F1: opsplitsen per scherm en gedeelde voorbeeldgegevens, zonder gedragswijziging. F2: bouwstenen in `packages/design-system/`, de kop met navigatie en doelbalk, W2 (stap 1) | meteen |
| Schermenboek | S | `claude/schermenboek` | S1: het commando, met de schermen die er zijn | op F1 |
| API | A | `claude/verslag-reden-weigering` | A1: stap 0 (de reden als veld, R-014, R-017, aanvulling ADR-0028) | meteen |
| Verslag (W4) | V | `claude/werkplek-verslag-concept`, `-delen`, `-correcties` | V2: concept lezen en opslaan (stap 2). V3: delen en weigeringen, de versie in het portaal en de portaal-driver voor het lezen (stap 3, scenario 1–4). V4: versies en correcties, en de rest van de portaal-driver (stap 4, scenario 5–8) | op F2; V3 ook op A1 |
| Teamwerkvoorraad (T1) | T | `claude/werkplek-teamwerkvoorraad` | T1: de lijst, de wissel in de kop, twaalf scenario's | op F2 |
| Documenten (W5) | D | `claude/werkplek-documenten`, `claude/documenten-scenarios` | D1: het scherm en de concept-specificatie. D2: de scenario's | op F2; D2 na jouw goedkeuring |
| Contactmoment (W8) | C | `claude/werkplek-contactmoment` | C1: het scherm, de link in de kop en de concept-specificatie. C2: de scenario's | op F2 |
| Herverdelen (T2, T3) | ik, daarna T | `claude/plan-teamleden`, later per scherm | Het plan voor de route met de leden van een team; na akkoord de route, T2 en T3, en de zes scenario's van `herverdelen.feature` | het plan meteen |
| Afronden | ik | `claude/werkplek-afronden` | Stap 5: `CLAUDE.md`, de stand in `docs/voortgang/`, het demoscript met alle schermen | als alles erin zit |

De reviewagents (één per PR) staan niet in de tabel. Tegelijk actief: eerst F, A en ik (plan T2/T3); na F1 ook S;
na F2 hoogstens vijf bouwagents (S, V, T, D, C).

## Fundament: wat F1 opsplitst

Na F1 voegt een spoor vooral bestanden toe. Zonder gedragswijziging; de bestaande tests blijven groen.

| Nu | Na F1 |
| --- | --- |
| `apps/werkplek/src/bff.ts` | `apps/werkplek/src/bff/`: `basis.ts` (fetch, Zod, `BffFout`, CSRF), en per scherm een bestand (`ik.ts`, `werkvoorraad.ts`, `melding.ts`) |
| `apps/werkplek/src/App.test.tsx` | een test per scherm, `App.test.tsx` alleen voor de wissel tussen schermen, en een gedeelde nep-BFF in `src/test/nep-bff.ts` |
| de voorbeeldgegevens in de tests | `apps/werkplek/src/voorbeelden/`, per scherm; de nep-BFF en straks het schermenboek lezen dezelfde bestanden, en een test haalt elk voorbeeld door het Zod-schema van het scherm |
| `tests/drivers/browser/werk-via-de-browser.ts` | `tests/drivers/browser/werkplek/`: `browser.ts` (browser, context, CSP, sporen, `logIn`), en per scherm een module (`werkvoorraad.ts`, `melding.ts`, `verslag.ts`, `teamwerkvoorraad.ts`, `herverdelen.ts`). De klasse delegeert elke methode naar zijn module; de modules van nog niet gebouwde schermen gooien de fout van nu. `werk-via-de-browser.ts` blijft als ingang, zodat de stappen en `terug-na-uitloggen` niet veranderen |
| `tests/toegankelijkheid/werkplek.ts` | per scherm een lijst toestanden in `tests/toegankelijkheid/werkplek/`; het script loopt ze allemaal af |

F2 zet de schermen in een kleine tabel in `App.tsx` (pad naar scherm), zonder router. Een nieuw scherm is daar
één regel.

**Bouwstenen** (F2, `packages/design-system/`): kop, kaart, veld, tabel en melding als React-componenten met
semantische HTML en tokens, elk met een eigen CSS-bestand; `thema.css` houdt alleen de tokens. React wordt
een peerDependency van `@uitvoeringsplatform/design-system`, in dezelfde versie als de apps: geen nieuw pakket
in de monorepo, en ADR-0007 zet componenten in dit pakket (besloten, keuze 2). Het portaal neemt in F2 alleen `veld` over (dat is nu al
`uitvoeringsplatform-veld`); de rest wordt een issue.

## Bestanden die meer dan één spoor raakt

| Bestand | Sporen | Hoe |
| --- | --- | --- |
| `apps/werkplek/src/App.tsx` (tabel met schermen) | V, T, D, C, T2/T3 | één regel per scherm; ik los botsingen op bij het inmergen van `main` |
| `apps/werkplek/src/Kop.tsx` | T (wissel tussen de lijsten), C (link Contactmoment) | elk een eigen regel |
| `apps/werkplek/src/ZaakScherm.tsx` (W2) | V2 (link naar het verslag), V4 (taak linkt naar het verzoek), D1 (link naar de documenten) | elk een eigen blok |
| `tests/drivers/browser/werkplek/werk-via-de-browser.ts` (de klasse) | F1; D2 en C2 voor nieuwe handelingen | de bestaande sporen schrijven in hun eigen module |
| `tests/scenarios.ts` | V3, V4, T1, D2, C2, T2/T3 | elk spoor raakt alleen de eigen regels |
| `tests/dsl/poorten.ts`, de API-driver en `tests/stappen/` | A1 (de API-driver leest het veld), D2, C2 (nieuwe handelingen) | verschillende methoden |
| `tests/drivers/browser/portaal-via-de-browser.ts` | V3, V4; D2 voor documenten | V en D raken andere methoden |
| `apps/portaal/src/VerslagScherm.tsx` | alleen V3 | F2 raakt in het portaal alleen `veld` |
| `packages/design-system/` | F2; daarna wie een bouwsteen nodig heeft | een nieuw bestand per bouwsteen; `thema.css` alleen tokens erbij, onderaan |
| `docs/ontwerp/lofi-walking-skeleton.md` | elk scherm een eigen rij (W2, W4, W5, W8, T1) | rijen niet uitlijnen (ADR-0019) |
| `docs/ontwerp/schermen/` | elk spoor | alleen de afbeeldingen van de eigen schermen |
| `docs/dreigingsmodel/` | C1 (`contactmoment.md`), D1 (`documenten.md`), V (`verslag.md` als het scherm een [A] raakt) | elk een eigen bestand |
| `CLAUDE.md`, `docs/voortgang/` | alleen de afronding, en S1 voor het nieuwe commando | – |

## Volgorde van mergen

1. **P0** (de plannen).
2. **F1** en **A1**, in willekeurige volgorde; ze raken elkaar niet.
3. **S1** en **F2**. S1 kan voor of na F2; komt het ervoor, dan voegt F2 de afbeeldingen van de kop en de zaak toe.
4. Daarna los van elkaar, in de volgorde waarin ze klaar zijn: **V2**, **T1**, **C1**, **D1**.
5. **V3**, dan **V4**. Daarna pas jij de kopregel van `verslag-en-correctie.feature` aan.
6. **D2** (en **C2**) zodra jij de concept-specificatie hebt verplaatst.
7. **T2/T3** na jouw akkoord op het plan.
8. **Afronden**: documentatie en demoscript.

## Beslissingen die ik zelf neem (met de reden in de PR)

- De open punten van het plan voor W2 en W4: "van jou" via `/api/ik`, het formulier na het delen, de schema's
  in de werkplek.
- De [P]'s in de plannen per spoor die het scherm zelf betreffen, zoals de bevestiging bij vrijgeven en de naam
  "Omschrijving" bij een document, en "toegewezen of niet" in de teamwerkvoorraad.

## Besluiten (Matthijs, 2026-11-14)

Akkoord op dit plan en de vier plannen per spoor, en ja op alle zes keuzes:

| # | Keuze | Besluit |
| --- | --- | --- |
| 1 | Branches per agent | De namen uit de tabel "De sporen"; het akkoord is de toestemming om daarnaar te pushen |
| 2 | React in `packages/design-system/` | React wordt een peerDependency, in dezelfde versie als de apps; geen nieuw pakket in de monorepo (ADR-0007) |
| 3 | Het schermenboek | De afbeeldingen in de repo, in `docs/ontwerp/schermen/`, één bestand per scherm per toestand |
| 4 | Het contactmoment zonder specificatie | Een concept-specificatie in C1, zoals bij de documenten; C2 na de goedkeuring |
| 5 | Het startscherm bij beide rollen | De eigen werkvoorraad, met de teamwerkvoorraad in de kop |
| 6 | Een teamleider die het adres van een zaak opent | Telt als handeling van de werkplek: de twee scenario's "kan een melding niet bekijken" gaan naar de browser. "Kan een melding niet oppakken" blijft alleen via de API |

## Wat op Matthijs wacht

- Elke PR beoordelen en mergen: P0, F1, F2, S1, A1, V2, V3, V4, T1, D1, D2, C1 en de afronding, plus T2/T3 en C2.
- De concept-specificatie voor documenten (in D1), en voor het contactmoment (in C1): goedkeuren en
  verplaatsen naar `tests/specificaties/`.
- De nieuwe redenen in `ALLEEN_VIA_DE_API`: scenario 9 van het verslag en het oppakken door een teamleider.
- De kopregel van `verslag-en-correctie.feature`, na V4.
- De aanvulling op ADR-0028 (A1): je besluit 1 is het akkoord op de inhoud; de tekst lees je in de PR.
- Het plan voor de route met de leden van een team (T2, T3).

## Nieuwe [Q]'s

- [Q] Een contactmoment kan alleen worden geregistreerd in het scherm waarin het is vastgelegd: er is geen route
  die het teruggeeft. Later registreren vraagt een eigen plan (plan W8).
- [Q] "Toegewezen aan" in de teamwerkvoorraad: nu alleen toegewezen of niet. Een naam komt terug bij het plan
  voor de leden van een team (T2).

## Aanvulling 2026-11-14: stand na de ronde

De besloten tekst hierboven blijft staan. De stand na de ronde staat in
[`docs/reviews/2026-11-14-stand-werkplek-acht-schermen.md`](../reviews/2026-11-14-stand-werkplek-acht-schermen.md), het
demoscript in [`docs/demo/werkplek-en-portaal.md`](../demo/werkplek-en-portaal.md).

- [F] Gemerged: P0 (#230), A1 (#233), F1 (#234), H1 (#236), F2 (#238), S1 (#239, #244), T1 (#240), D1 (#241), V2
  (#242), C1 (#243), V3 (#247), T2 (#248, #249), T3 (#250) en V4 (#251). Het plan voor T2 en T3 is #231.
- [F] Van de 48 scenario's lopen er 43 ook via de browser; 5 alleen via de API, elk met een reden in
  `tests/scenarios.ts`. Aan het begin (`c4eb32d`) stonden er 28 in `ALLEEN_VIA_DE_API`.
- [F] Open uit de tabel "De sporen": D2 en C2, na de goedkeuring van de concept-specificaties.
- [F] De rij "Afronden" noemt `docs/voortgang/`. Die map is sinds 2026-10-28 geschiedenis (#221,
  `docs/voortgang/README.md`); de stand staat daarom in `docs/reviews/`, zoals elke stand sindsdien.
- Wat op Matthijs wacht, de nieuwe [Q]'s en de kandidaat-issues staan in de stand.

## Aanvulling 2026-12-01: D2 en C2

De besloten tekst hierboven blijft staan.

- [F] D2 is gemerged (#292). C2 staat op `claude/peaceful-cannon-k9d4xq`: de acht scenario's van
  `contactmoment.feature` zijn uitgevoerd, drie alleen via de API (`plan-werkplek-contactmoment.md`, "C2: de
  scenario's").
- [F] Van de 64 scenario's lopen er 55 ook via de browser; 9 alleen via de API, elk met een reden in
  `tests/scenarios.ts`. Er is geen scenario meer uitgesteld.
- [P] De tekst van de drie redenen voor het contactmoment wacht op akkoord van Matthijs.
