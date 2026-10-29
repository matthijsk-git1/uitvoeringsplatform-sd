# Herstel- en bewijsplan testaanpak

- Datum: 2026-10-28 (na de review van dezelfde dag bijgewerkt)
- **Status: voorstel.** Matthijs moet het nog beoordelen. Dat het plan in de repository staat, betekent niet dat
  de besluiten, de volgorde of de streefdatums zijn goedgekeurd.
- Basis: [2026-10-28-audit-testaanpak.md](2026-10-28-audit-testaanpak.md). Bevindingen T-01 t/m T-25; de rijen
  van de vergelijking zijn I-01 t/m I-23.
- Onderzochte commit: `54a21c8` (`main`)

## Spelregels

- **Wie doet wat.** Elke stap heeft één eigenaar.
  - **CC** (Claude Code): bouwen, controles, analyses en concepten.
  - **M** (Matthijs): inhoudelijke besluiten en beoordelingen, verwacht gedrag, en instellingen buiten de
    repository.
- **Bestaande uitgangspunten zijn geen nieuwe besluiten.** CC voert die uit zonder nieuwe goedkeuringsronde.
  Het gaat om besloten ADR's, de regels in `CLAUDE.md` en `.claude/rules/`, en de ontwerpprincipes uit het
  basisdocument en het PoC-plan die de repository al volgt. Raakt de uitvoering een ADR, dan schrijft CC eerst
  een plan, en het akkoord daarop is de gewone werkwijze (CLAUDE.md). CC escaleert naar M alleen bij:
  - nieuw productgedrag;
  - een afwijking van de architectuur;
  - een nieuwe dependency of tool (CLAUDE.md: ADR);
  - wijzigingen in de alleen-lezen paden.
- **Geen functionele wijzigingen in de ronde van 2026-10-28.** Elke stap hieronder is een eigen PR in een
  volgende ronde, behalve de uitvoerwerkzaamheden van fase 1.
- **Eerst rood bewijzen.** Een nieuwe test of controle laat eerst zien dat hij faalt op de fout die hij moet
  vangen. Dat kan met een tijdelijke, niet gecommitte mutatie of met een geval in
  `scripts/ci/test-controles.sh`. De rode uitvoer staat in de PR (LES-0003, LES-0007).
- **Klaar is klaar.** Dat betekent `pnpm controle` groen. Raakt een stap `scripts/ci/test-omgeving.sh` of
  `infra/compose/`, dan ook `pnpm controle:omgeving` en een groene job `omgeving` op de PR.
- **Niet opnieuw draaien tot het groen is.** Een fout die zonder codewijziging terugkomt, wordt gemeld
  (`testen.md`).
- **Datums zijn streefdatums [A].** Het is één bouwer naast een baan. Een fase mag uitlopen, maar wordt niet
  overgeslagen (PoC-plan van 15 oktober 2026, hoofdstuk Risico's van de PoC zelf).

## Waar het bewijs komt

| Soort bewijs | Plek |
| --- | --- |
| Uitkomst van een uitvoerronde of steekproef | `docs/reviews/<datum>-<onderwerp>.md`: per resultaat de volledige SHA, het commando, de exitcode en de duur |
| Een nieuwe test of controle | De PR: de rode uitvoer vóór de fix, de groene erna, en de link naar de CI-run |
| Een besluit van M | Een ADR, de statusregel van het document zelf, of `docs/context/wmo-melding/besluiten-*.md` |
| Status van dit plan | De checklist onderaan, bijgewerkt in de PR die een stap afrondt |

---

## Fase 1: bestaande controles uitvoeren en de branchbescherming vaststellen

Streefdatum 2026-10-30. Bevindingen T-18 en T-07; rijen I-18 en I-19.

### Eisen voor elk verslag van fase 1

1. **De oorspronkelijke exitcode blijft bewaard.**
   - Elk commando draait met `set -o pipefail`; de exitcode komt uit `${PIPESTATUS[0]}`.
   - Nooit `|| true`, `|| echo` of iets anders dat een fout wegwerkt.
   - Kan een stap niet starten (een tool ontbreekt, geen toestemming), dan heet hij "niet uitgevoerd", met de
     reden en zonder exitcode.
2. **Elk van de zeven CI-jobs wordt vergeleken.**
   - Het gaat om `controles`, `geheimen`, `kwetsbaarheden`, `sast`, `images`, `cluster` en `omgeving`.
   - Per job:
     - het lokale commando, of "niet lokaal" met de reden;
     - de lokale exitcode;
     - de uitkomst van de job in CI op dezelfde SHA, met de run-ID;
     - het verschil.
   - Een job die lokaal niet kan draaien, blijft in de tabel staan.
3. **De scenario's die alleen via de API draaien, worden apart gerapporteerd.**
   - Het gaat om de scenario's in `ALLEEN_VIA_DE_API` (`tests/scenarios.ts`).
   - Per run apart: hoeveel uitgevoerd via de API en met welke uitkomst, en hoeveel overgeslagen in de
     browserrun, met de reden uit `scenarios.ts`.
   - De aantallen komen uit de uitvoer van Cucumber, niet uit de lijst.
   - Een scenario dat in beide runs ontbreekt, is een bevinding.
4. **Bewijs hoort bij een commit.**
   - Elk resultaat noemt de volledige SHA.
   - Verschuift `main` tijdens de ronde, dan krijgt elke SHA een eigen blok.
   - Lokaal en CI worden alleen vergeleken op dezelfde SHA.

### Stappen

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 1.1 | CC | De uitvoerronde uit audit §F, stap 0 t/m 7, volgens de eisen hierboven. Logs buiten de repository; het verslag in de repository | `docs/reviews/<datum>-uitvoerronde.md` met de jobtabel (eis 2), de API-only-telling (eis 3) en per stap de SHA, de exitcode, de duur en bij een fout het stuk log dat ertoe doet |
| 1.2 | CC | De logs van de CI-run op dezelfde SHA nalezen. Per job de conclusie; in `omgeving` alle regels "ok" en "FOUT"; of de controle van de kennisgever echt draaide (T-07); de aantallen scenario's | In het verslag van 1.1, met een verwijzing naar de job en de logregel |
| 1.3 | M | De ruleset van `main` vastleggen: de verplichte checks, de bypass-lijst, of een PR en een goedkeuring verplicht zijn, en of de branch bij moet zijn met `main`. Als JSON-export of als beschrijving | `docs/reviews/<datum>-branchbescherming.md` met datum. Geen geheimen of tokens |
| 1.4 | CC | Steekproef op de werking, alleen lezend via GitHub. Van de laatste 20 gemergde PR's: welke checks liepen op de head-commit, met welke uitkomst? Eerst naast de zeven jobs uit `ci.yml`; na 1.3 ook naast de vastgelegde lijst. Hangt dus niet van 1.3 af | Per PR de checks en de uitkomst; afwijkingen met nummer, in het document van 1.3 of het verslag van 1.1 |
| 1.5 | M | Alleen als 1.3 of 1.4 een gat laat zien: de bypass weghalen of met reden laten staan, en de lijst gelijkzetten aan de zeven jobs | Instelling aangepast en opnieuw vastgelegd, of de reden genoteerd |

### Stand van fase 1 (2026-10-28)

- **1.1 en 1.2: afgerond.** Zie `2026-10-28-uitvoerronde.md`:
  - `controles` en `omgeving` zijn lokaal groen op `e5919531`, met dezelfde uitkomst als CI;
  - `geheimen`, `sast`, `kwetsbaarheden`, `images` en `cluster` zijn lokaal niet uitvoerbaar door de cloudproxy;
    voor die jobs geldt de bestaande CI.
- **1.3: afgerond.** De bron is een bevestiging van Matthijs op 2026-10-28, in twee delen op dezelfde dag. Er is
  geen export van de ruleset; de instellingen zijn niet zelf uitgelezen en niet in de praktijk getest.
  - de branchbescherming staat aan voor `main`;
  - alle zeven CI-jobs zijn verplicht voordat er gemerged kan worden;
  - dat geldt ook voor zijn beheerdersaccount;
  - een PR-branch moet bijgewerkt zijn met `main` voordat er gemerged kan worden.
- **1.4: afgerond.** Zelf uitgelezen, los van de bevestiging: 20 gemergde PR's, elk met de zeven groene checks.
  Een uitgebreidere historische controle is niet nodig (Matthijs, 2026-10-28).
- **1.5: niet nodig.** Volgens de bevestiging is er geen bypass, is de lijst gelijk aan de zeven jobs en moet de
  branch bij zijn met `main`. Er is dus geen gat om te dichten.

---

## Fase 2: de keten melden → verdelen → werkvoorraad, voor beide gemeenten

Streefdatum 2026-11-04. Bevinding T-02; rijen I-05 en I-06.

De technische testisolatie staat los van het besluit over de demo. De opzet staat in T-02 (aanvulling) en blijft
binnen de bestaande afspraken: echte `AppModule`, een tijdelijke verdeelregel en een tijdelijk lidmaatschap op het
standaardteam, en opruimen in `afterAll`.

**Stand 2026-10-28:**
- **2.1: afgerond.** De ketentest staat erin; het bewijs met de rode en de groene uitvoer per SHA staat in
  `2026-10-28-ketentest-verdelen.md`.
- **2.2: besloten (Matthijs, 2026-10-28): nu niet.** Een portaalmelding krijgt geen wijkcode; in Vlietdorp blijft het
  gedrag `wijk onbekend` met een signaal. Zijn inbreng voor later: de BRP kent geen los wijkgegeven, dus een postcode is
  een bruikbaarder basis. Zie `besluiten-briefing-c.md`, punt 13.
- **2.3: besloten (Matthijs, 2026-10-28).** De demo van `pnpm lokaal` krijgt per gemeente een teamleider en een
  verdeelregel op het standaardteam; het cluster niet. Zie `besluiten-briefing-c.md`, punt 14. Uitgevoerd in
  `scripts/lokaal.sh` (`91687e4`); het bewijs staat in `2026-10-28-ketentest-verdelen.md`, onder "Aanvulling: de demo".
- **2.4: afgerond (#145).** Twee conceptscenario's in `melden-in-het-portaal.feature`, voor Heuvelstad op caseload en
  voor Vlietdorp op wijk. Matthijs beoordeelt ze in 3.2. Het Vlietdorp-scenario noemt als [Q] dat het signaal lezen
  nog niet gebouwd is.
- **Fase 2 is af (2026-10-28).** 2.1 en 2.4 door CC, 2.2 en 2.3 besloten door Matthijs; 2.3 is ook uitgevoerd. Open voor
  later: de herkomst van de wijkcode (punt 13 van `besluiten-briefing-c.md`) en het signaal lezen (ADR-0027).

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 2.1 | CC | De ketentest bouwen volgens T-02. Heuvelstad (caseload) met Lotte; Vlietdorp (wijk) met Sam, op het gedrag dat nu geldt (`wijk onbekend`); één melding zonder regel | Groen in de job `omgeving`. Rood als `verdeelNaOntvangst` tijdelijk is losgekoppeld. Na de test staat er geen verdeelregel of lidmaatschap van de test meer in de database (de test controleert dat zelf) |
| 2.2 | M | Escalatie, nieuw productgedrag [Q]: krijgt een portaalmelding een wijkcode, bijvoorbeeld uit het adres in de gesimuleerde BRP? Houdt 2.1 niet tegen | Besluit in `besluiten-briefing-c.md`. Bij "ja" breidt CC de test uit met de toewijzing op wijk in Vlietdorp |
| 2.3 | M | Apart: krijgen de demo (`pnpm lokaal`) en het cluster verdeelregels, zodat stap 3 van de flow te zien is? Houdt 2.1 niet tegen | Besluit genoteerd; bij "ja" een eigen PR van CC voor `scripts/lokaal.sh` |
| 2.4 | CC | Een voorstel voor een scenario in `docs/ontwerp/concept-specificaties/melden-in-het-portaal.feature`: de melding komt bij de consulent die de regel van de gemeente aanwijst | Het scenario staat in het concept; M beoordeelt het in 3.2 |

---

## Fase 3: de inhoudelijke reviewachterstand en de herkomst

Streefdatum 2026-11-11, vooral werk van M. Bevindingen T-01, T-03, T-13, T-16, T-17 en T-25; rijen I-01, I-02,
I-03 en I-23. De volgorde begint bij wat andere stappen tegenhoudt.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 3.1 | M | De flows vaststellen, eventueel per stap; daar volgen de concept-specificaties uit. Kiezen of de lo-fi schermen als bestand in de repository komen. Volgens het basisdocument (werkdocument van 14 oktober 2026, hoofdstuk Ontwerp, design system) is de repository de bron van waarheid, ook voor ontwerpkennis | De statusregel van `flows-walking-skeleton.md` is "besloten" (of per stap), met datum; de keuze voor het canvas staat in `lofi-walking-skeleton.md` |
| 3.2 | M | De drie concept-specificaties beoordelen, aanpassen en verplaatsen naar `tests/specificaties/`, in de volgorde van ADR-0006: melden, verslag en correctie, herverdelen. Ook het scenario uit 2.4. Een keuze maken over de [Q] testklok (de README bij de concepten adviseert optie B) | Elk bestand staat in `tests/specificaties/` met "Goedgekeurd door Matthijs, <datum>" |
| 3.3 | CC | Na elk verplaatst bestand: `tests/scenarios.ts`, de DSL, de drivers (een browserdriver voor het portaal) en de stappen. Wat nog niet via de browser kan, krijgt een reden in `ALLEEN_VIA_DE_API` | Job `omgeving` groen; `controleer-scenarios.ts` meldt het nieuwe aantal |
| 3.4 | M | "Opgesteld door / datum" invullen in de 58 golden cases waar het leeg is. Eerst GC-001 t/m GC-018 (de wettelijke termijn). Een case die nog niet beoordeeld is, krijgt "voorstel, nog niet beoordeeld" | Geen leeg veld meer |
| 3.5 | CC | Een controle in `voorbeeldcasussen-dekking.test.ts` dat het veld niet leeg is. Samen met of na 3.4, anders wordt `main` rood | Rood op een tijdelijke lege case, groen op `main` |
| 3.6 | M | De opmerking "Niet goedkeuren zonder dat besluit" in `teamwerkvoorraad.feature:163-166` bijwerken (T-13). Een beschermd pad, dus werk van M | De opmerking is weg of aangepast |
| 3.7 | CC | `docs/adr/README.md` gelijkzetten aan de bestanden. ADR-0023 is besloten volgens commit `0e09807` (M, 2026-10-20); geen nieuw besluit nodig | Index en bestanden gelijk (bewaakt in 4.7) |
| 3.8 | M | De werkafspraak voor de goedkeuring bevestigen, eenmalig, zoals T-16 die beschrijft. Een specificatie keurt hij goed met de kopregel en een golden case met het veld "Opgesteld door". Bij een PR met beschermde paden leest hij de lijst uit de controle en zet hij een opmerking vóór de merge. Een technische vierogencontrole bestaat in de solowerkwijze niet | De afspraak staat in `CLAUDE.md` of in `.claude/rules/testen.md` (door M; `.claude/settings.json` en de hooks zijn alleen-lezen voor CC, deze bestanden niet) |
| 3.9 | M | Niet blokkerend, wel met een datum: een bron voor de officiële test-BSN's (I-21), de handmatige toegankelijkheidstoets (I-16), logs per gemeente (I-08), wanneer expand-and-contract een eis wordt (I-22), en quarantaine voor flaky tests, alleen als hij die wil (I-14) | Per punt een besluit, of "later" met een datum om het opnieuw te bekijken |

**Stand 2026-10-28:**
- **3.1: besloten (Matthijs, 2026-10-28).** Stap 1 t/m 7 van de flows zijn besloten, stap 8 t/m 10 blijven voorstel.
  Dat staat in de statusregel van `flows-walking-skeleton.md` en bij elke stap; de [Q]'s blijven open. De lo-fi
  schermen komen in de repository: `docs/ontwerp/lofi/`, overgenomen uit het canvas, met de herkomst in
  `lofi-walking-skeleton.md`. Voor 3.2 betekent dit: de concept-specificaties voor melden, verslag en correctie, en
  herverdelen bouwen op besloten stappen (1, 3 en 5).
- **3.2: afgerond (Matthijs, 2026-10-28).** Goedgekeurd en door hem verplaatst (`af9a227`). Per bestand doorgelopen met
  Claude Code. De keuzes:
  - de testklok: B. Het eerste melden-scenario meldt vandaag; de vaste datums blijven in de golden cases en de
    unittests. A (een testklok in de API, met ADR) pas als een scenario echt een vaste dag nodig heeft;
  - melden, Vlietdorp op wijk: de regel over het signaal eruit, want lezen is niet gebouwd. Het scenario toetst
    "aan niemand toegewezen" en de teamwerkvoorraad van Tara;
  - melden: geen scenario voor melden namens een ander of een onbekend BSN (dat staat in de integratietests);
  - verslag en correctie: een scenario erbij. Zonder instemming met het portaal wordt het verslag niet verstrekt
    (R-014, Awb art. 2:8), met Noor;
  - herverdelen: bij elke weigering ook de auditregel (R-010); overdragen (C-R06) nu niet.

  Matthijs verplaatst de drie bestanden naar `tests/specificaties/` en zet de kopregel "Goedgekeurd door Matthijs,
  2026-10-28" (het pad is alleen-lezen voor Claude Code). Dat gebeurt op dezelfde branch als deze stand. In dezelfde
  PR zet Claude Code de 25 nieuwe scenario's als uitgesteld in `tests/scenarios.ts`, met als reden "plan 3.3". Anders
  faalt `controleer-scenarios.ts` en wordt `main` rood. Cucumber voert uitgestelde scenario's niet uit. In 3.3 gaan ze
  per bestand naar uitgevoerd.
- **3.3, melden via de API: gebouwd.** De 10 scenario's van `melden-in-het-portaal.feature` zijn uitgevoerd via de
  API-driver; de browserdriver voor het portaal volgt in de volgende PR (tot dan staan ze met reden in
  `ALLEEN_VIA_DE_API`). Twee keuzes van Matthijs (2026-10-28):
  - **"Vandaag":** de stap leest de dag in Nederland vlak vóór en na het melden; de meldingsdatum moet een van die
    twee zijn. Dat is een beschreven uitzondering op "nooit de systeemklok" (`testen.md`). De uiterste datums toetst
    de stap zelfstandig en ruim: 42 en 7 dagen later, of hoogstens vier dagen daarna, nooit in het weekend. De
    exacte datums blijven in de golden cases.
  - **Volgorde:** eerst via de API, dan het portaal in de browser, elk in een eigen PR.
- **3.3, melden via het portaal in de browser: gebouwd.** Een browserdriver voor het portaal. `test-omgeving.sh` start
  het portaal nu vóór de specificaties via de browser. Zo draaien 9 van de 10 melden-scenario's ook in Chromium; het
  Vlietdorp-scenario blijft alleen via de API, want de teamleider heeft nog geen scherm (T7).
- **Onderscheidend vermogen van melden (2026-10-28), lokaal met `pnpm controle:omgeving`.** De run had vier
  tijdelijke mutaties in de API, niet gecommit en daarna teruggezet:
  1. de uiterste datum van het onderzoek in de bevestiging = de meldingsdatum;
  2. geen bericht bij instemming;
  3. de koppeling melden → verdelen los;
  4. een geweigerde raadpleging in het portaal komt als gewone raadpleging in de audit.
  
  Via de API (`be1a6e6`) en via de browser faalden precies de vijf verwachte scenario's (uiterste datums, instemming,
  eigen zaken, Heuvelstad, andere gemeente); de andere bleven groen. Het Vlietdorp-scenario vangt een losse
  koppeling niet: met en zonder verdeelregel komt de melding aan niemand toegewezen bij het team. Dat toetst de
  ketentest in de database, en die faalde in dezelfde run wel. Details staan in #150.
- **3.3, het verslag en een correctie via de API: gebouwd.** De 9 scenario's van `verslag-en-correctie.feature` zijn
  uitgevoerd via de API-drivers. Voor de browserrun staan ze met reden in `ALLEEN_VIA_DE_API`, want de werkplek
  heeft nog geen scherm voor het verslag. "De dag van verstrekken" vergelijkt de dag in het portaal met wat het
  verstrekken zelf teruggeeft; daar is geen klok voor nodig.
- **Onderscheidend vermogen van het verslag (2026-10-28), op `770d7be`:**
  - **Run 1, vijf mutaties.** V1 geen toets op lege onderwerpen, V2 geen toets op instemming, V3 geen taak bij een
    correctie, V4 een afgehandeld verzoek opnieuw verwerken, V5 elke inwoner leest het verslag. Uitkomst: 7 van de 9
    rood.
    - Om de verwachte reden: zonder instemming, alleen de cliënt, en de taak.
    - Leeg onderwerp: rood via een 500, want de database weigert het onderwerp alsnog.
    - Aanpassen, niet overnemen en "één keer": rood via een 500, omdat afhandelen zonder taak (V3) niet kan. V3
      maskeerde zo V4.
  - **Run 2, alleen V4.** Alleen "Een correctieverzoek wordt maar één keer afgehandeld" werd rood, ook via een 500
    (de database staat geen tweede afhandeling toe). De andere acht bleven groen.
  - **Niet gemuteerd:** de toegang van een andere consulent ("Een andere consulent …").
- **3.3, herverdelen via de API: gebouwd.** De 6 scenario's van `herverdelen.feature` zijn uitgevoerd via de API. Voor
  de browserrun staan ze met reden in `ALLEEN_VIA_DE_API`, want de teamleider heeft nog geen scherm (T7). De
  werkvoorraadregel kent nu de einddatum; zo ziet de teamleider dat herverdelen de termijn niet verandert.
  Daarmee is **geen scenario meer uitgesteld**: `controleer-scenarios.ts` meldt "48 uitgevoerd, 0 uitgesteld".
- **Onderscheidend vermogen van herverdelen (2026-10-28), op `1ef3cc9`.** De run had vijf tijdelijke mutaties:
  - H1: bij "anders" geen toelichting nodig;
  - H2: zonder reden toch geldig;
  - H3: de nieuwe consulent hoeft niet in het team;
  - H4: geen toets op teamleider van dát team;
  - H6: geen taak voor de overdracht.
  
  Rood werden er vijf, elk om de verwachte reden: de taak (H6), zonder reden (H2), "anders" (H1), buiten het team (H3)
  en een ander team (H3 en H4 samen; zonder H3 weigert de toets op het team van de nieuwe consulent al). "Een
  consulent kan niet herverdelen" bleef groen, zoals verwacht, want de toets op de rol teamleider was niet gemuteerd.

**Stand 2026-10-29:**
- **3.4: afgerond (Matthijs, 2026-10-29).** Alle 58 golden cases hebben een ingevuld "Opgesteld door / datum"
  (`5ecf633`, door hem aangebracht en gestaged).
  - **Toen al beoordeeld:** GC-001 t/m GC-035 en GC-052 t/m GC-068 krijgen `Matthijs` met de datum waarop de
    case erin kwam.
  - **Per case beoordeeld op 2026-10-29:** GC-038 t/m GC-049. Daarbij is ook tekst bijgewerkt:
    - GC-038: de zin over Q1 verwijst naar ADR-0027;
    - GC-042: Bron, Gegeven en Toelichting zijn herschreven, omdat hij niet logisch las; titel en Verwacht zijn
      gelijk gebleven;
    - GC-044, GC-045 en GC-047: een verwijzing naar "briefing", die niet in de repository staat, wijst nu naar
      `besluiten-briefing-c.md` en ADR-0027.
  - **Nog open, niet in deze stap:** de grondslag van `werk verdelen`, het lidnummer van art. 5.1.1 (GC-049) en
    de toegang tot een afgeronde melding na overdracht (GC-047). Alle drie staan als [Q] in
    `twijfels-briefing-c.md` of `besluiten-briefing-c.md`.
- **3.5: gebouwd.** `voorbeeldcasussen-dekking.test.ts` eist per golden case `Naam / JJJJ-MM-DD`, eventueel met een
  toelichting tussen haakjes (GC-051), of "voorstel, nog niet beoordeeld" (`cef9352`). De rode run is gedaan op een
  kopie buiten de repository, want de golden cases zijn alleen-lezen voor CC:

  | Toestand | Uitkomst |
  | --- | --- |
  | zoals op de branch | groen, 269 tests |
  | GC-001 leeg | rood, alleen GC-001 |
  | GC-001 met `TODO` | rood, alleen GC-001 |
  | GC-001 zonder het veld | rood, alleen GC-001 |
  | GC-001 als "voorstel, nog niet beoordeeld" | groen |
  | de cases van `main` vóór 3.4 | rood, 58 cases |

---

## Fase 4: drivers, controles en diagnose betrouwbaarder maken

Streefdatum 2026-11-11. Uitvoering door CC; geen van deze stappen vraagt een besluit. Bevindingen T-04, T-05,
T-07, T-09, T-15, T-16, T-17, T-18, T-19 en T-23. Elke nieuwe controle krijgt een geval in
`scripts/ci/test-controles.sh` dat moet falen (LES-0003).

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 4.1 | CC | T-07: bij een fout de logs van de API en de BFF tonen, nadat is nagegaan dat er geen persoonsgegevens in staan. `[ -f …kennisgever/main.js ]` wordt een `nok` als het bestand ontbreekt | Een omgevingsrun met een expres kapotte API toont de serverlog; zonder `main.js` faalt de job; `pnpm controle:omgeving` groen |
| 4.2 | CC | T-04: de drivers onderscheiden een weigering van een algemene fout en gooien een fout bij iets onverwachts. Bij oppakken komen 404 en 409 apart | "Wordt dat geweigerd" faalt bij een nagebootste 500; groen op `main`, via de API en via de browser |
| 4.3 | CC | T-05: elke test in `herverdelen.integratie.test.ts` krijgt eigen meldingen of een eigen auditfilter. De andere integratiebestanden ook nalopen | Elke test slaagt ook als hij alleen draait (`vitest -t`) |
| 4.4 | CC | T-15: kolommen zoeken op hun kop, niet op hun positie | Geen `nth()` meer op de inhoud van een cel; de browserrun groen |
| 4.5 | CC | T-09: een tabelgedreven negatieve matrix. De routes komen uit de Nest-metadata; per route vier gevallen, of "n.v.t." met reden | Een nieuwe route zonder invulling laat de test falen |
| 4.6 | CC | T-19: een controle tegen gemeentenamen in `apps/*/src` buiten de simulators en de tests (uitvoering van ADR-0027) | Faalt op een tijdelijke `if (gemeente === 'heuvelstad')`; groen op `main` |
| 4.7 | CC | T-17: een controle die de ADR-index vergelijkt met de statusregel van elk ADR | Faalt op een afwijkende status; groen op `main` |
| 4.8 | CC | T-18: een controle die de jobnamen in `ci.yml` vergelijkt met de zeven verplichte jobs uit 1.3 (bevestigd door Matthijs op 2026-10-28) | Faalt op een hernoemde job; groen op `main` |
| 4.9 | CC | T-23: een vroege waarschuwing voor de feestdagentabel. Hij maakt onderscheid tussen het ondersteunde bereik en de verwachte afwijzing, en faalt als vandaag plus acht weken buiten `GEDEKTE_JAREN` valt. De klok wordt alleen in deze controle gelezen, niet in een domeintest | Een geval met een nagebootste datum faalt; groen op `main` |
| 4.10 | CC | T-16: een stap in `pnpm controle` die bij een PR elke wijziging aan de beschermde paden noemt in de samenvatting van de job, wie de wijziging ook maakte. Hij beslist niet op `Co-Authored-By` of andere tekst in het commitbericht. Hij laat zien en houdt niets tegen; de goedkeuring is de afspraak uit 3.8 | Een PR met een gewijzigde `.feature` toont die in de samenvatting; een PR zonder zo'n wijziging toont "geen beschermde paden gewijzigd" |

---

## Fase 5: gedeelde schema's, mutatietests, DAST en de rest, op risico en afspraak

Besluiten van M uiterlijk 2026-11-18; het bouwen daarna. De volgorde volgt het risico en of er al iets is
afgesproken.

| Stap | Eigenaar | Wat | Afgerond als |
| --- | --- | --- | --- |
| 5.1 | CC | T-20 en T-11, afspraak I-09 (de voorwaarde is gehaald). Een handmatige mutatieproef op `apps/api/src/wmo-melding/domain/`, zonder dependency: tien tot twintig gerichte mutaties, op de grenzen in R-001 en R-002, de volgorde in R-003 en de statusovergangen in R-004. Daarna een concept-ADR voor een tool | `docs/reviews/<datum>-mutatieproef.md` met de gedode en de overlevende mutanten; een concept-ADR |
| 5.2 | M | Besluit over de tool voor mutatietests (een nieuwe dependency, dus een ADR): de scope, de drempel en wanneer ze draaien. Of uitstel met een datum | ADR besloten, of uitstel genoteerd |
| 5.3 | CC | T-06, afspraak I-04: gedeelde Zod-schema's in een pakket in `packages/`, als uitvoering van ADR-0002. Eerst een plan voor de pakketgrenzen, met het gewone akkoord. Daarna bouwen | De API-integratietests, beide frontends en hun fakes gebruiken dezelfde schema's; een expres hernoemd veld laat `pnpm test` falen |
| 5.4 | CC | T-08: dubbel versturen. De knop blokkeren tijdens het versturen én idempotentie in de API, met een sleutel per verzending van het formulier. Die twee vullen elkaar aan: blokkeren helpt niet na een time-out of in een tweede tabblad. Eerst een plan, omdat het contract van de API verandert (ADR-0026). Daarnaast tests voor gelijktijdig oppakken, herverdelen en vrijgeven tegen de echte database. Escaleren alleen als de inwoner iets anders ziet dan de eerste bevestiging | Twee keer dezelfde verzending geeft één melding en dezelfde bevestiging; de tests voor gelijktijdigheid zijn groen, en rood als de voorwaarde tijdelijk weg is |
| 5.5 | CC | T-22, afspraak I-11: een uitputtende test voor R-001 in twee delen. Het ondersteunde deel loopt elke meldingsdatum af waarvoor alles binnen `GEDEKTE_JAREN` valt en toetst de eigenschappen uit de regel. Het afwijzingsdeel toetst dat elke meldingsdatum waarvoor de regel een dag buiten de tabel moet beoordelen `BuitenFeestdagentabel` geeft. Afgeleid van de goedgekeurde regel, dus geen nieuwe goedkeuring; een eigenschap die niet direct uit R-001 volgt, wordt een [Q] | Beide delen groen in `pnpm test`; elke eigenschap noemt het stuk van R-001 waar ze uit volgt |
| 5.6 | CC | T-10, afspraak I-22: een migratietest van N-1 naar N met gegevens, te beginnen bij de laatste migraties | Groen in `omgeving` |
| 5.7 | M, daarna CC | T-21, afspraak I-10: het moment en de scope voor DAST (een nieuw image of een nieuwe dependency, dus een ADR). CC levert een concept-ADR met een baselinescan tegen het kind-cluster | Besluit met datum; bij "nu" een script in de job `cluster` dat faalt op hoog |
| 5.8 | CC | T-24, afspraken I-13 en I-14: een generator die per eis de keten van bron tot test laat zien, en een metrictabel per week. De metrics zijn de set die het basisdocument al noemt (werkdocument van 14 oktober 2026, hoofdstuk Engineering met Claude Code, onderhoud en monitoring van tests). Of het rapport het officiële bewijs wordt, beslist M; het bouwen wacht daar niet op | Het rapport als artefact van een CI-run; de metrictabel in de volgende weekreview |
| 5.9 | M, daarna CC | T-23: een B-bron voor de feestdagen van 2028. CC breidt daarna de tabel, `feestdagen.md` en de gelijkheidstest uit. Escalatie over het gedrag bij melden buiten het bereik alleen als dat niet op tijd lukt | De tabel voor 2028 met bron, vóór 2027-10-01 |
| 5.10 | CC | T-12 (een meting op volume) en T-14 (één build door de omgevingen) | T-12 als er tijd is; T-14 pas bij een echte uitrolstap |

---

## Wat M moet beslissen of beoordelen

Echte besluiten en beoordelingen. Wat uitvoering is van een bestaand uitgangspunt, staat hier niet in.

| # | Wat | Waarom het bij M ligt | Stap | Houdt tegen |
| --- | --- | --- | --- | --- |
| B-1 | De ruleset vastleggen; de bypass weg of met reden. **Afgerond** (bevestiging van Matthijs op 2026-10-28): de zeven jobs zijn verplicht, ook voor het beheerdersaccount, en een PR-branch moet bijgewerkt zijn met `main` | Een instelling buiten de repository | 1.3, 1.5 | niets meer (4.8 kan met de zeven bevestigde jobs) |
| B-2 | Krijgt een portaalmelding een wijkcode? **Besloten 2026-10-28: nu niet**; het signaal blijft. Een wijkcode uit het adres is later nieuw productgedrag, vermoedelijk via de postcode (`besluiten-briefing-c.md`, punt 13) | Nieuw productgedrag | 2.2 | — |
| B-3 | Verdeelregels in de demo, en een teamleider voor het team dat portaalmeldingen krijgt (T-26). **Besloten 2026-10-28:** teamleider en regel op het standaardteam, alleen in `pnpm lokaal` (`besluiten-briefing-c.md`, punt 14) | Wat de demo laat zien | 2.3 | — |
| B-4 | De flows vaststellen; de plek van de lo-fi schermen | Goedkeuring van een voorstel | 3.1 | 3.2 |
| B-5 | De concept-specificaties goedkeuren; de testklok | Acceptatiescenario's | 3.2 | 3.3 |
| B-6 | De herkomst van de golden cases | Verwacht gedrag | 3.4 | 3.5 |
| B-7 | De opmerking in `teamwerkvoorraad.feature` | Een beschermd pad | 3.6 | — |
| B-8 | De werkafspraak voor de goedkeuring, eenmalig | De eigen werkwijze | 3.8 | — |
| B-9 | Test-BSN's, de handmatige toegankelijkheidstoets, logs per gemeente, expand-and-contract, quarantaine | Productscope of een bron | 3.9 | — |
| B-10 | De tool voor mutatietests | Een nieuwe dependency | 5.2 | het vervolg van 5.1 |
| B-11 | DAST | Een nieuwe tool | 5.7 | het bouwdeel van 5.7 |
| B-12 | Een bron voor de feestdagen van 2028 | Een B-bron in het bronregister | 5.9 | het bouwdeel van 5.9 |

Het gewone akkoord op een plan, omdat een ADR geraakt wordt: stap 5.3 (ADR-0002) en 5.4 (ADR-0026). Dat is
geen nieuw besluit.

## Checklist

- [x] Fase 1 (zie Stand van fase 1):
  - [x] 1.1, met de blokkades van de cloudproxy; daarvoor geldt de bestaande CI
  - [x] 1.2
  - [x] 1.3, volgens de bevestiging van Matthijs op 2026-10-28 (niet zelf uitgelezen of getest)
  - [x] 1.4
  - [x] 1.5 niet nodig
- [x] Fase 2:
  - [x] 2.1 de ketentest, voor beide gemeenten
  - [x] 2.2 de wijkcode van een portaalmelding: besloten, nu niet (M, 2026-10-28)
  - [x] 2.3 de demo: besloten (M, 2026-10-28) en uitgevoerd in `scripts/lokaal.sh` (`91687e4`)
  - [x] 2.4 het conceptscenario (#145)
- [ ] Fase 3:
  - [x] 3.1 de flows: stap 1 t/m 7 besloten, stap 8 t/m 10 voorstel; de schermen in `docs/ontwerp/lofi/` (M, 2026-10-28)
  - [x] 3.2 drie specificaties goedgekeurd en verplaatst (M, 2026-10-28); 25 scenario's uitgesteld tot 3.3
  - [x] 3.3 alle 25 scenario's uitgevoerd: melden via de API en de browser, verslag en herverdelen via de API
    (de werkplek heeft daar nog geen scherm voor); elk bestand met een rode run
  - [x] 3.4 "Opgesteld door" in alle 58 golden cases; GC-038 t/m GC-049 per case beoordeeld (M, 2026-10-29)
  - [x] 3.5 de controle in `voorbeeldcasussen-dekking.test.ts`, met een rode run
  - [ ] 3.6 · 3.7 · 3.8 · 3.9
- [ ] Fase 4: 4.1 · 4.2 · 4.3 · 4.4 · 4.5 · 4.6 · 4.7 · 4.8 · 4.9 · 4.10
- [ ] Fase 5: 5.1 t/m 5.10

## Buiten dit plan

- **Functionele uitbreidingen.** De werkplek voor het verslag en voor de teamleider, en procesfase en
  brieftekst per gemeente. Die volgen hun eigen plan. Dit plan toetst alleen of het bewijs ervoor klopt zodra
  ze er zijn.
- **Soevereiniteit en een onafhankelijke review.** De test op twee hostingprofielen en de onafhankelijke
  securityreview. Het basisdocument (hoofdstuk Aanpak en beslismomenten, de eerste vier weken) zet die bewust
  later.
