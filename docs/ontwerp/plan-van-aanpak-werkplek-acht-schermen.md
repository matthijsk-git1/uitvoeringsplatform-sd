# Plan van aanpak: de werkplek van twee naar acht schermen

- Datum: 2026-11-14
- **Status: voorstel.** Wacht op het akkoord van Matthijs. Daarna bouwt Claude Code door zonder per spoor
  opnieuw te vragen, behalve bij het plan voor T2 en T3 en bij alles wat volgens `CLAUDE.md` een ADR raakt.
- Uitgangspunt: `main` op `c4eb32d`
- Hoort bij: `plan-werkplek-zaak-en-verslag.md` (besloten), de opdracht van Matthijs van 2026-11-14

## Doel

Het verhaal van melding tot afgehandelde correctie in twee browsers. De werkplek krijgt zes schermen erbij:
de zaak (W2), het verslag (W4), de teamwerkvoorraad (T1), de documenten (W5), het contactmoment (W8), en
straks herverdelen en overdragen (T2, T3). Na elke PR een afbeelding van elk scherm (schermenboek).

## Hoe het werk loopt

- **Ik ben de regisseur.** Ik verdeel het werk, start de agents, merge `main` in hun branches als jij iets hebt
  gemerged, houd de stand bij en schrijf het plan voor T2 en T3. Ik bouw zelf geen scherm.
- **Een bouwagent per spoor,** elk in een eigen werkmap (git worktree) en op een eigen branch. Hij bouwt de PR's
  van zijn spoor na elkaar, tests eerst, en opent de PR zelf.
- **Een reviewagent per PR,** vers gestart, zonder de bouw te hebben gezien. Hij krijgt alleen het PR-nummer,
  dit plan, het plan voor W2 en W4, `CLAUDE.md` en `.claude/rules/`, en zet zijn bevindingen als commentaar in
  de PR. Hij keurt niet goed. De bouwagent verwerkt wat klopt en zegt bij de rest waarom niet.
- **Jij merget.** Ik merge niets. Een PR is klaar voor jou als `pnpm controle`, `omgeving` en (waar het
  draait) `cluster` groen zijn en de review verwerkt is.
- **Eén PR per scherm,** met een schermafdruk uit het schermenboek in de beschrijving. Uitzondering: het
  opsplitsen (F1) en stap 0 (A1) laten geen scherm zien.
- **Buiten het scherm** (tests, pipeline, infra die het scherm niet nodig heeft): een issue, niet bouwen.

[F] In deze omgeving draait geen Docker. De agents draaien hier de unittests, lint, typecheck, build, de
componenttests en het schermenboek (Chromium is er). De specificaties via de browser, axe tegen de echte stack en
de job `omgeving` draaien alleen in CI. Dat maakt een rode browserrun trager om te herstellen; ik reken op
een of twee extra rondes per PR met scenario's.

## De sporen

| Spoor | Agent | Branch(es) | PR's, in volgorde | Wacht op |
| --- | --- | --- | --- | --- |
| Plannen | ik | `claude/werkplek-acht-schermen-dkyd4k` | P0: beide plannen (dit bestand en het plan voor W2 en W4) | jouw akkoord |
| Fundament | F | `claude/werkplek-opsplitsen`, `claude/werkplek-kop-en-zaak` | F1: opsplitsen per scherm, zonder gedragswijziging. F2: bouwstenen in `packages/design-system/`, de kop met navigatie en doelbalk, W2 (stap 1) | F2 wacht op F1 |
| Schermenboek | S | `claude/schermenboek` | S1: het commando, met W1, W2 (zodra F2 er is), de startschermen en de schermen van het portaal | start met F1; rebase op F2 |
| API en portaal | A | `claude/verslag-reden-weigering`, `claude/portaal-versie-verslag` | A1: stap 0 (reden als veld, R-014, R-017, aanvulling ADR-0028). A2: de versie in het portaal, en `leesVerslag`, `vraagCorrectie`, `correctie` in de portaal-driver | A1 start meteen; A2 na F1 |
| Verslag (W4) | V | `claude/werkplek-verslag-concept`, `-delen`, `-correcties` | V2: concept lezen en opslaan (stap 2). V3: delen en weigeringen (stap 3, scenario 1–4). V4: versies en correcties (stap 4, scenario 5–8) | V2 na F2; V3 na A1 en A2; V4 na V3 |
| Teamwerkvoorraad (T1) | T | `claude/werkplek-teamwerkvoorraad` | T1: de lijst van de eigen teams, negen vaste velden (T4), wisselen tussen de twee lijsten bij beide rollen; tot 13 scenario's | na F2 |
| Documenten (W5) | D | `claude/concept-specificatie-documenten`, `claude/werkplek-documenten` | D0: concept-specificatie voor stap 6 in `docs/ontwerp/concept-specificaties/`. D1: het scherm (toevoegen, lijst, openen, vrijgeven), met componenttests en axe. D2: de scenario's naar de browser | D0 meteen; D1 na F2; D2 na jouw goedkeuring van D0 |
| Contactmoment (W8) | C | `claude/werkplek-contactmoment` | C1: vastleggen en omzetten in een melding (ADR-0032, `dreigingsmodel/contactmoment.md`); de link in de kop | na F2 |
| Herverdelen (T2, T3) | ik, daarna T | `claude/plan-teamleden`, later per scherm | Plan voor de route met de leden van een team; na akkoord de route, T2 en T3, de zes scenario's van `herverdelen.feature` | jouw akkoord op het plan |
| Afronden | ik | `claude/werkplek-afronden` | Stap 5: `CLAUDE.md`, de stand in `docs/voortgang/`, het demoscript met alle schermen | alles erin |

De reviewagents (één per PR) staan niet in de tabel. Tegelijk actief: hoogstens zes bouwagents (S, A, V, T, D,
C), en meestal minder.

## Fundament: wat F1 opsplitst

Na F1 voegt een spoor vooral bestanden toe. Zonder gedragswijziging; de bestaande tests blijven groen.

| Nu | Na F1 |
| --- | --- |
| `apps/werkplek/src/bff.ts` | `apps/werkplek/src/bff/`: `basis.ts` (fetch, Zod, `BffFout`, CSRF), en per scherm een bestand (`ik.ts`, `werkvoorraad.ts`, `melding.ts`) |
| `apps/werkplek/src/App.test.tsx` | een test per scherm (`WerkvoorraadScherm.test.tsx`, `MeldingScherm.test.tsx`, `Startscherm.test.tsx`, `App.test.tsx` alleen voor de wissel) en een gedeelde nep-BFF in `src/test/nep-bff.ts` |
| `tests/drivers/browser/werk-via-de-browser.ts` | `tests/drivers/browser/werkplek/`: `browser.ts` (browser, context, CSP, sporen, `logIn`), en per scherm een module (`werkvoorraad.ts`, `melding.ts`, `verslag.ts`, `teamwerkvoorraad.ts`, `herverdelen.ts`). De klasse delegeert elke methode naar zijn module; de modules van nog niet gebouwde schermen gooien de fout van nu. `werk-via-de-browser.ts` blijft als ingang, zodat de stappen en `terug-na-uitloggen` niet veranderen |
| `tests/toegankelijkheid/werkplek.ts` | per scherm een lijst toestanden in `tests/toegankelijkheid/werkplek/`; het script loopt ze allemaal af |

F2 zet de schermen in een kleine tabel in `App.tsx` (pad naar scherm en rol), zonder router. Een nieuw scherm is
daar één regel.

**Bouwstenen** (F2, `packages/design-system/`): kop, kaart, veld, tabel en melding als React-componenten met
semantische HTML en tokens, elk met een eigen CSS-bestand; `thema.css` houdt alleen de tokens. [P] React wordt
een peerDependency van `@uitvoeringsplatform/design-system`, in dezelfde versie als de apps: geen nieuwe
dependency in de monorepo, en ADR-0007 zet componenten in dit pakket. Zie je dat als een nieuwe dependency, dan
alleen CSS-klassen en per app een dunne component. Het portaal neemt in F2 alleen `veld` over (dat is nu al
`uitvoeringsplatform-veld`); de rest wordt een issue.

## Bestanden die meer dan één spoor raakt

| Bestand | Sporen | Hoe |
| --- | --- | --- |
| `apps/werkplek/src/App.tsx` (tabel met schermen) | V, T, D, C, T2/T3 | één regel per scherm; ik los botsingen op bij het mergen van `main` |
| `apps/werkplek/src/Kop.tsx` | T (wissel tussen de lijsten), C (link Contactmoment) | T en C raken elk een eigen regel |
| `apps/werkplek/src/ZaakScherm.tsx` (W2) | V2 (link naar het verslag), V4 (taak linkt naar het verzoek), D1 (link naar de documenten) | elk een eigen blok |
| `tests/drivers/browser/werkplek/werk-via-de-browser.ts` (de klasse) | alleen F1 | de sporen schrijven in hun eigen module |
| `tests/scenarios.ts` (`ALLEEN_VIA_DE_API`) | V3, V4, T1, D2, T2/T3 | elk spoor haalt alleen de eigen regels weg |
| `tests/dsl/poorten.ts`, de API-driver en `tests/stappen/` | D2 (nieuwe handelingen voor documenten), A1 (de API-driver leest het veld) | verschillende methoden |
| `packages/design-system/` | F2; daarna wie een bouwsteen nodig heeft | een nieuw bestand per bouwsteen; `thema.css` alleen tokens erbij, aan het eind |
| `apps/portaal/src/VerslagScherm.tsx`, `portaal-via-de-browser.ts` | A2; F2 alleen voor `veld` | F2 raakt het verslagscherm niet |
| `docs/ontwerp/lofi-walking-skeleton.md` | elk scherm een eigen rij (W2, W4, W5, W8, T1) | rijen niet uitlijnen (ADR-0019) |
| `docs/ontwerp/schermen/` | elk spoor | elk spoor zet alleen de afbeeldingen van zijn eigen schermen erin |
| `CLAUDE.md`, `docs/voortgang/` | alleen de afronding | geen spoor schrijft erin, behalve een nieuw commando (S) |

## Volgorde van mergen

1. **P0** (de plannen).
2. **F1**, **A1** en **S1** in willekeurige volgorde; ze raken elkaar niet. S1 toont tot F2 alleen de schermen
   die er al zijn.
3. **F2** (kop, bouwstenen, W2).
4. Daarna los van elkaar, in de volgorde waarin ze klaar zijn: **V2**, **T1**, **C1**, **D1**.
5. **A2** en direct daarna **V3**: A2 is pas bewezen als V3 de scenario's 1–4 in de browser draait. Wil je ze
   liever samen zien, dan zet ik V3 bovenop A2 en review je ze na elkaar.
6. **V4**. Daarna pas jij de kopregel van `verslag-en-correctie.feature` aan.
7. **D2** zodra jij de concept-specificatie hebt verplaatst.
8. **T2/T3** na jouw akkoord op het plan.
9. **Afronden**: documentatie en demoscript.

Een agent merget `main` in zijn branch na elke merge van jou, niet rebasen op een PR in review.

## Beslissingen die ik zelf neem (met de reden in de PR)

- De open punten van het plan voor W2 en W4: "van jou" via `/api/ik`, het formulier na het delen, de schema's
  in de werkplek.
- Teamwerkvoorraad: wat de lijst toont, volgt T4 (negen velden). Een scenario dat een auditregel eist van een
  poging die het scherm niet aanbiedt, blijft in `ALLEEN_VIA_DE_API`, met een reden voor jou.
- Documenten: het scherm staat op `/meldingen/:id/documenten`, met een link vanaf de zaak. Geen werkaantekeningen
  (GC-069).
- Contactmoment: een BSN gaat alleen in de body, nooit in een URL, log of schermafdruk; na het opslaan staat het
  niet meer op het scherm. Het schermenboek gebruikt alleen officiële test-BSN's.

## Wat op Matthijs wacht

**Nu:** akkoord op dit plan, en op deze vier keuzes:

1. **Branches per agent,** met de namen uit de tabel. De harnas staat mij alleen
   `claude/werkplek-acht-schermen-dkyd4k` toe zonder jouw toestemming; je akkoord op dit plan geldt als die
   toestemming voor de genoemde branches.
2. **React als peerDependency** van `packages/design-system/` [P], of alleen CSS (zie Bouwstenen).
3. **Het schermenboek in de repo:** de PNG's in `docs/ontwerp/schermen/`, één bestand per scherm per toestand,
   bijgewerkt in de PR van dat scherm. Dat laat de repo groeien met binaire bestanden, bij elke wijziging van een
   scherm opnieuw [A]. Alternatief: alleen als artefact van CI en in de PR. Voorstel: in de repo, zoals je
   voorstelde.
4. **W8 heeft geen specificatie.** Voorstel: net als bij W5 een concept-specificatie (C0), zodat het
   contactmoment ook door de browser gaat. Zonder specificatie alleen componenttests en axe.

**Onderweg:**

- Elke PR beoordelen en mergen (ongeveer 14 PR's: P0, F1, F2, S1, A1, A2, V2, V3, V4, T1, D1, D2, C1 en de
  afronding, plus T2/T3).
- De concept-specificatie voor documenten (D0), en voor het contactmoment als je ja zegt op punt 4: goedkeuren en
  verplaatsen naar `tests/specificaties/`.
- De nieuwe redenen in `ALLEEN_VIA_DE_API` (scenario 9 van het verslag, en wat bij T1 achterblijft).
- De kopregel van `verslag-en-correctie.feature`, na V4.
- De aanvulling op ADR-0028 (A1): je besluit 1 is het akkoord op de inhoud; de tekst lees je in de PR.
- Het plan voor de route met de leden van een team (T2, T3).

## Nieuwe [Q]'s

- [Q] W8 zonder specificatie: concept-specificatie of niet (punt 4 hierboven)?
- [Q] Bij beide rollen (teamleider en consulent): welke lijst is het startscherm? Voorstel [A]: de eigen
  werkvoorraad, met de teamwerkvoorraad in de kop.
