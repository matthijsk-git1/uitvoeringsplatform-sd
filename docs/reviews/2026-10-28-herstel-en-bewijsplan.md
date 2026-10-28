# Herstel- en bewijsplan testaanpak

- Datum: 2026-10-28
- Status: voorstel, ter beoordeling door Matthijs
- Basis: [2026-10-28-audit-testaanpak.md](2026-10-28-audit-testaanpak.md). De bevindingen zijn T-01 t/m T-25,
  de rijen uit de vergelijking I-01 t/m I-23.
- Onderzochte commit: `54a21c8` (`main`)

## Spelregels

- **Wie doet wat.** Elke stap heeft één eigenaar.
  - **CC** (Claude Code): bouwen, controles, analyses, concepten.
  - **M** (Matthijs): inhoudelijke besluiten en beoordelingen, verwacht gedrag, instellingen buiten de
    repository.
  - CC neemt nooit een besluit dat bij M ligt. Wacht een stap op M, dan zegt het plan dat.
- **Geen functionele wijzigingen in deze ronde.** Dit plan en de audit zijn alleen documentatie. Elke stap
  hieronder is een eigen PR in een volgende ronde.
- **Bewijs eerst rood.** Een nieuwe test of controle laat eerst zien dat hij faalt op de fout die hij moet vangen.
  Dat kan met een tijdelijke, niet gecommitte mutatie of een geval in `scripts/ci/test-controles.sh`. Zet die
  rode uitvoer in de beschrijving van de PR (LES-0003, LES-0007).
- **Klaar is klaar.** Klaar betekent `pnpm controle` groen. Raakt een stap `scripts/ci/test-omgeving.sh` of
  `infra/compose/`, dan ook `pnpm controle:omgeving` en een groene job `omgeving` op de PR.
- **Niet opnieuw draaien tot het groen is.** Een fout die zonder codewijziging terugkomt, wordt gemeld
  (`testen.md`).
- **Een ADR waar CLAUDE.md dat eist.** Dat geldt bij een nieuwe dependency of tool en bij een wijziging aan de
  teststrategie. Eerst een plan en het akkoord van M.
- **Datums zijn streefdatums [A].** Het is één bouwer naast een baan. Een fase mag uitlopen, maar niet worden
  overgeslagen (PoC-plan, risico's).

## Waar het bewijs komt

| Soort bewijs | Plek |
| --- | --- |
| Uitkomst van een uitvoerronde of steekproef | `docs/reviews/<datum>-<onderwerp>.md`, met commit, commando, uitkomst en duur |
| Een nieuwe test of controle | De PR: de rode uitvoer vóór de fix, de groene na de fix, en de link naar de CI-run |
| Een besluit van M | Een ADR, de statusregel van het document zelf, of `docs/context/wmo-melding/besluiten-*.md` |
| Status van dit plan | De checklist hieronder, bijgewerkt in de PR die een stap afrondt |

---

## Fase 1: bestaande controles uitvoeren en de branchbescherming vaststellen

Streefdatum 2026-10-30. Bevindingen T-18 en T-07; rijen I-18 en I-19.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 1.1 | CC | De uitvoerronde uit audit §F, stap 0 t/m 6, op de dan geldende `main`. Stap 7 (cluster) alleen als Docker en kind er zijn. Logs buiten de repository | Verslag `docs/reviews/<datum>-uitvoerronde.md`: per stap het commando, de commit, ok of fout, de duur, en bij een fout het stuk log dat ertoe doet. Wat niet kon draaien, staat erin met de reden |
| 1.2 | CC | In de log van de job `omgeving` van CI-run 40593673673 nagaan of de controle van de kennisgever echt draaide (T-07: de regels "kennisgever rondt een ronde af") en of een stap stil werd overgeslagen | Bevinding in het verslag van 1.1, met een verwijzing naar de logregel |
| 1.3 | M | De ruleset van `main` vastleggen in GitHub, onder Settings, Rules: de verplichte checks, de bypass-lijst, of een PR en een goedkeuring verplicht zijn, en of de branch bij moet zijn met `main`. Een JSON-export of een beschrijving | `docs/reviews/<datum>-branchbescherming.md` met datum en de instellingen. Geen geheimen of tokens |
| 1.4 | CC | Steekproef op de werking: van de laatste 20 gemergde PR's de checks op de head-commit naast de lijst uit 1.3 leggen, alleen lezend via GitHub. Is er gemerged met een rode of ontbrekende verplichte check? | Uitkomst in het document van 1.3: per PR de checks; afwijkingen met nummer |
| 1.5 | M | Besluit als 1.3 of 1.4 een gat laat zien: bypass weg of met reden, en de lijst gelijk aan de zeven jobs | Instelling aangepast en opnieuw vastgelegd, of de reden voor de afwijking genoteerd |

Fase 1 is af als de verslagen van 1.1, 1.3 en 1.4 er zijn en elk gat uit 1.4 een besluit (1.5) heeft. De
controle die de jobnamen bewaakt, komt in fase 4 (4.8).

---

## Fase 2: de keten melden → verdelen → werkvoorraad, voor beide gemeenten

Streefdatum 2026-11-04. Bevinding T-02 (met de aanvulling); rijen I-05 en I-06.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 2.1 | CC | Een korte analyse, zonder code. Hoe krijgt een portaalmelding in de testomgeving een verdeelregel, per gemeente, zonder de gedeelde toestand voor andere tests te veranderen (LES-0011)? De opties: (a) een regel op het standaardteam die alleen de wijk van een eigen testinwoner raakt; (b) een eigen team voor portaalmeldingen in de testomgeving; (c) de testopzet van de andere integratietests aanpassen. Per optie: wat er verandert (realm, gesimuleerde BRP, configuratie, demo) en of het een ADR raakt | Notitie in `docs/reviews/<datum>-ketentest-verdelen.md` met een advies |
| 2.2 | M | Kiezen uit 2.1. Ook beslissen of de demo (`pnpm lokaal`, het cluster) verdeelregels krijgt, zodat stap 3 van de flow te zien is | Besluit in die notitie of in `besluiten-briefing-c.md` |
| 2.3 | CC | Integratietest(s) in de job `omgeving`, volgens 2.2. Vlietdorp op wijk en Heuvelstad op caseload, elk via `POST /portaal/meldingen`. Toets: de toewijzing volgens de regel van die gemeente, de melding in `GET /werkvoorraad` van die consulent, de auditregel `toewijzen` van de systeemactor. Zonder geschikte consulent ontstaat een signaal (GC-042) | Groen in CI. De PR laat zien dat de test rood wordt als `verdeelNaOntvangst` is losgekoppeld (tijdelijke mutatie) |
| 2.4 | CC | Een voorstel voor een scenario in `docs/ontwerp/concept-specificaties/melden-in-het-portaal.feature`: de melding komt bij de consulent die de regel van de gemeente aanwijst | Het scenario staat in het concept. M beoordeelt het in fase 3 (3.2) |

---

## Fase 3: de inhoudelijke reviewachterstand en de herkomst

Streefdatum 2026-11-11, vooral werk van M. Bevindingen T-01, T-03, T-13, T-17 en T-25; rijen I-01, I-02,
I-03, I-16, I-21 en I-23.

Volgorde: eerst wat andere stappen tegenhoudt.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 3.1 | M | De flows vaststellen, eventueel per stap; daar volgen de concept-specificaties uit. Kiezen of de lo-fi schermen als bestand in de repository komen (het basisdocument: Claude Design "nooit de enige plek") | De statusregel van `flows-walking-skeleton.md` is "besloten" (of per stap), met datum. Het besluit over het canvas is genoteerd in `lofi-walking-skeleton.md` |
| 3.2 | M | De drie concept-specificaties beoordelen, aanpassen en verplaatsen naar `tests/specificaties/`, in de volgorde van ADR-0006: melden, verslag en correctie, herverdelen. Ook het scenario uit 2.4. Beslissen over de [Q] testklok (de README bij de concepten adviseert optie B) | Elk bestand staat in `tests/specificaties/` met "Goedgekeurd door Matthijs, <datum>" |
| 3.3 | CC | Na elk verplaatst bestand: `tests/scenarios.ts`, de DSL, de drivers (een browserdriver voor het portaal) en de stappen. Wat nog niet via de browser kan, met reden in `ALLEEN_VIA_DE_API` | Job `omgeving` groen; `controleer-scenarios.ts` meldt het nieuwe aantal |
| 3.4 | M | "Opgesteld door / datum" invullen in de 58 golden cases waar het leeg is. Eerst GC-001 t/m GC-018 (de wettelijke termijn). Een case die nog niet is beoordeeld, krijgt "voorstel, nog niet beoordeeld" | Geen leeg veld meer. Het is te tellen met `grep -L` op een ingevuld veld |
| 3.5 | CC | De controle in `voorbeeldcasussen-dekking.test.ts`: het veld "Opgesteld door / datum" mag niet leeg zijn. Alleen samen met of na 3.4, anders wordt `main` rood | Rood op een tijdelijke lege case, groen op `main` |
| 3.6 | M | De opmerking "Niet goedkeuren zonder dat besluit" in `teamwerkvoorraad.feature:163-166` bijwerken (T-13). Bevestigen of ADR-0023 "besloten" is | De opmerking is weg of aangepast; de status van ADR-0023 is bevestigd |
| 3.7 | CC | Na 3.6: `docs/adr/README.md` gelijk maken aan de bestanden | De index en de bestanden zijn gelijk (de controle volgt in 4.7) |
| 3.8 | M | Besluiten die later mogen, maar wel een datum krijgen: een bron voor de officiële test-BSN's (I-21), wie en wanneer de toegankelijkheid met de hand toetst (I-16), en of logs per gemeente gescheiden moeten zijn (I-08) | Per punt een besluit met datum, of "later" met een datum om het opnieuw te bekijken |

---

## Fase 4: drivers, controles en diagnose betrouwbaarder maken

Streefdatum 2026-11-11, vooral werk van CC. Bevindingen T-04, T-05, T-07, T-09, T-15, T-16, T-17, T-18, T-19
en T-23.

Elke controle krijgt een geval in `scripts/ci/test-controles.sh` dat moet falen (LES-0003).

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 4.1 | CC | T-07: bij een fout de logs van de API en de BFF tonen (na een controle dat er geen persoonsgegevens in staan). `[ -f …kennisgever/main.js ]` wordt een `nok` als het bestand ontbreekt | Een omgevingsrun met een expres kapotte API toont de serverlog; zonder `main.js` geeft de job een fout. Daarna `pnpm controle:omgeving` groen |
| 4.2 | CC | T-04: de drivers onderscheiden een weigering van een algemene fout; bij iets onverwachts gooien ze een fout. Bij oppakken 404 en 409 los | Een scenario "wordt dat geweigerd" faalt als de API een 500 geeft (tijdelijk nagebootst); groen op `main` via de API en de browser |
| 4.3 | CC | T-05: elke test in `herverdelen.integratie.test.ts` krijgt eigen meldingen of een eigen filter op de audit. Ook de andere integratiebestanden nalopen | Elke test slaagt als hij alleen draait (`vitest -t`) |
| 4.4 | CC | T-15: de browserdriver zoekt kolommen op hun kop, niet op positie | Geen `nth()` meer op de inhoud van een cel; de browserrun groen |
| 4.5 | CC | T-09: een tabelgedreven negatieve matrix. Routes uit de Nest-metadata, vier gevallen per route of "n.v.t." met reden | Een nieuwe route zonder invulling laat de test falen; groen op `main` |
| 4.6 | CC | T-19: een controle tegen gemeentenamen in `apps/*/src` buiten de simulators en de tests | Faalt op een planted `if (gemeente === 'heuvelstad')`; groen op `main` |
| 4.7 | CC | T-17: een controle die de ADR-index vergelijkt met de statusregel van elk ADR | Faalt op een afwijkende status; groen op `main` |
| 4.8 | CC | T-18: een controle die de jobnamen in `ci.yml` vergelijkt met de lijst uit 1.3 | Faalt op een hernoemde job; groen op `main` |
| 4.9 | CC | T-23: een vroege waarschuwing voor de feestdagentabel. Faalt als vandaag plus acht weken buiten `GEDEKTE_JAREN` valt; leest de klok in een controle, niet in een domeintest | Een geval met een nagebootste datum faalt; groen op `main` |
| 4.10 | M, daarna CC | T-16: besluit over een controle in CI op beschermde paden. Voorstel: falen als een commit met de trailer `Co-Authored-By: Claude` iets wijzigt in `tests/specificaties/` of `golden-cases/` | Besluit genoteerd; bij "ja" faalt de controle op zo'n commit en meldt hij elke wijziging aan beschermde paden in de samenvatting van de job |

---

## Fase 5: gedeelde schema's, mutatietests, DAST en de rest, op risico en afspraak

Besluiten van M uiterlijk 2026-11-18, het bouwwerk daarna. De volgorde volgt het risico en of er al iets is
afgesproken.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 5.1 | CC | T-20 en T-11, afspraak I-09 (de voorwaarde is gehaald). Een handmatige mutatieproef op `apps/api/src/wmo-melding/domain/`, zonder dependency: tien tot twintig gerichte mutaties (grenzen in R-001 en R-002, de volgorde in R-003, statusovergangen in R-004). Daarna een concept-ADR voor een tool | Verslag `docs/reviews/<datum>-mutatieproef.md` met de gedode en de overlevende mutanten; het concept-ADR staat klaar |
| 5.2 | M | Besluit over mutatietests: tool, scope, drempel en wanneer ze draaien, of uitstel met een datum | ADR besloten, of uitstel genoteerd |
| 5.3 | M, daarna CC | T-06, afspraak I-04: gedeelde Zod-schema's in een pakket in `packages/`, ja of nee. Bij ja: CC maakt een plan voor de pakketgrenzen en bouwt het | Besluit genoteerd. Bij ja: de API-integratietests en beide frontends gebruiken dezelfde schema's; een expres hernoemd veld laat `pnpm test` falen |
| 5.4 | M, daarna CC | T-08: de productvraag over dubbel melden (blokkeren in de UI of een idempotentiesleutel). CC voegt intussen integratietests toe voor gelijktijdig oppakken, herverdelen en vrijgeven tegen de echte database | Besluit over dubbel melden; tests voor gelijktijdigheid groen, en rood bij een tijdelijk weggehaalde voorwaarde |
| 5.5 | CC, daarna M | T-22, afspraak I-11: een lijst eigenschappen per regel (R-001, R-002); M keurt goed; daarna een uitputtende test over `GEDEKTE_JAREN` | Lijst goedgekeurd; de test over 730 meldingsdatums groen in `pnpm test` |
| 5.6 | CC | T-10, afspraak I-22: een migratietest van N-1 naar N met gegevens, te beginnen bij de laatste migraties | Groen in `omgeving` |
| 5.7 | M, daarna CC | T-21, afspraak I-10: het moment en de scope voor DAST. Bij "nu": een concept-ADR voor een baselinescan tegen het kind-cluster | Besluit met datum. Bij "nu": een script in de job `cluster` dat faalt op hoog |
| 5.8 | M, daarna CC | T-24, afspraken I-13 en I-14: is een rapport per eis het formaat voor het bewijs, en welke metrics per week? CC bouwt de generator en de tabel | Rapport als artefact van een CI-run; de metrictabel in de volgende weekreview |
| 5.9 | CC | T-12 (een meting op volume) en T-14 (één build doorgeven) | Pas als M er tijd voor geeft. T-14 pas bij een echte uitrolstap |

---

## Wat M moet beslissen, op een rij

| # | Besluit | Stap | Houdt tegen |
| --- | --- | --- | --- |
| B-1 | De ruleset vastleggen; de bypass weg of met reden | 1.3, 1.5 | 4.8 |
| B-2 | Hoe de ketentest een verdeelregel krijgt; verdeelregels in de demo | 2.2 | 2.3 |
| B-3 | De flows vaststellen; de plek van de lo-fi schermen | 3.1 | 3.2 |
| B-4 | De concept-specificaties goedkeuren; de testklok | 3.2 | 3.3 |
| B-5 | De herkomst van de golden cases | 3.4 | 3.5 |
| B-6 | De status van ADR-0023; de opmerking in de feature | 3.6 | 3.7 |
| B-7 | Test-BSN's, handmatige toegankelijkheidstoets, logs per gemeente | 3.8 | — |
| B-8 | Een CI-controle op beschermde paden | 4.10 | — |
| B-9 | Mutatietests | 5.2 | — |
| B-10 | Gedeelde schema's | 5.3 | het bouwdeel van 5.3 |
| B-11 | Dubbel melden | 5.4 | een deel van 5.4 |
| B-12 | Eigenschappen van R-001 en R-002 | 5.5 | de test van 5.5 |
| B-13 | DAST | 5.7 | het bouwdeel van 5.7 |
| B-14 | Evidence as code en metrics | 5.8 | het bouwdeel van 5.8 |

## Checklist

- [ ] Fase 1: 1.1 · 1.2 · 1.3 · 1.4 · 1.5
- [ ] Fase 2: 2.1 · 2.2 · 2.3 · 2.4
- [ ] Fase 3: 3.1 · 3.2 · 3.3 · 3.4 · 3.5 · 3.6 · 3.7 · 3.8
- [ ] Fase 4: 4.1 · 4.2 · 4.3 · 4.4 · 4.5 · 4.6 · 4.7 · 4.8 · 4.9 · 4.10
- [ ] Fase 5: 5.1 t/m 5.9

## Buiten dit plan

- Functionele uitbreidingen: de werkplek voor het verslag en voor de teamleider, procesfase en brieftekst per
  gemeente. Die volgen hun eigen plan. Dit plan toetst alleen of het bewijs ervoor klopt zodra ze er zijn.
- De soevereiniteitstest op twee hostingprofielen en de onafhankelijke securityreview. Het basisdocument zet
  die bewust later.
