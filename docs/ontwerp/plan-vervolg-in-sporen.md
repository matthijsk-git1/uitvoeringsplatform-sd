# Plan: verder bouwen in tien sporen

Stand 2026-12-05, op `main` na #348. Status: [F] akkoord van Matthijs op 2026-12-05, op het plan en op de
voorstellen bij de besluiten 1 tot en met 15. Twee vragen daarin staan nog open: besluit 14 (bestaat GC-025 nog) en
bij besluit 15 wie de juridische toets doet. Op 2026-12-05 besloot Matthijs bij besluit 15 ook optie b te bouwen.

Het vorige plan (`plan-achterstand-in-sporen.md`) is uitgevoerd. Dit plan gaat over wat daarna komt: het platform
verder bouwen. Het verdeelt dat werk over tien sporen. Elk spoor is werk voor één agent in een eigen sessie, met een
eigen branch en eigen pull requests.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Stand 2026-12-05: wat al klaarstaat

Wat geen besluit vraagt en geen ADR raakt, is in de sessie van dit plan al voorbereid, met vijf subagents. Het staat
in dezelfde pull request als dit plan.

- Spoor 4, stap 1: `docs/context/wmo-melding/wetswijzigingen-2027-01-01.md`. [F] Eén wijziging raakt gebouwde code:
  per 2027-01-01 geldt Awb art. 2:10 lid 2 (Stb. 2023, 183; Stb. 2024, 321, punt 4). De kennisgeving moet dan het
  bericht ontsluiten, of zeggen wat voor bericht het is en wat de rechtsgevolgen zijn, en zo nodig de termijn voor
  een handeling noemen. De mail zegt nu alleen dat er een bericht klaarstaat, met een link naar de lijst. Zie
  besluit 15; dat moet vóór 1 januari beslist zijn.
- Spoor 4, stap 2 en 3: `docs/context/wmo-aanvraag/` met de bronnen en de vragen voor stap 8 (elf vragen) en voor
  stap 9 (negen vragen). De wetteksten zijn gelezen in de officiële repository.
- Spoor 5, stap 1 en 2: acht nieuwe concept-specificaties in `docs/ontwerp/concept-specificaties/`, samen 44
  scenario's, en `overdragen.feature` is bijgewerkt. Zie de README daar voor de vragen.

Nog niet gedaan van spoor 4 en 5: de bronnen voor stap 10 (spoor 4, stap 4), de concept-cases (spoor 5, stap 3) en
alles wat op goedkeuring wacht.

## Waar het op rust

Drie inventarissen van 2026-12-05, alleen gelezen en niets gewijzigd: wat functioneel ontbreekt, wat er open staat
op platform en beveiliging, en de gaten in specificaties, tests en schermen. Vier bevindingen zijn nieuw en in de
code nagekeken:

- [F] De taak `mogelijke dubbele persoon` ontstaat bij het koppelen (`persoon-koppelen.ts`), maar niemand ziet haar:
  `TAAKSOORTEN` in `domain/taak.ts` kent alleen `overdracht` en `correctieverzoek`.
- [F] Een taak `overdracht` kan niet worden afgehandeld. Alleen de afhandeling van een correctie schrijft
  `taakafhandeling`. Elke overdrachtstaak blijft dus open ([Q] in R-010).
- [F] Een melding namens een ander loopt dood: verstrekken vraagt instemming van de cliënt zelf, en verstrekken per
  post is er niet (R-014).
- [F] De zaakopslag vertaalt `55P03` niet. Bij een lock geven het contactmoment en het melden een 500 zonder
  auditregel in plaats van een 503 (ADR-0033).

## Wat erin zit en wat niet

In het plan:

- wat een agent nu kan bouwen met wat in de repo staat;
- wat bouwbaar is na een besluit dat Matthijs zelf kan nemen (onder "Besluiten vooraf");
- de voorbereiding van de grote stap: briefing E voor stap 8 en 9 van de walking skeleton, en concept-specificaties
  voor wat gebouwd is zonder specificatie.

Niet in het plan:

- Stap 8 en 9 bouwen (besluit, conceptbeschikking, ketenbericht). Dat komt na de besluiten op briefing E, met een
  eigen plan en nieuwe ADR's.
- Koppeling beoordelen (W3): [Q] V7, V8 en V9 in R-006.
- Melden namens een ander in het portaal: [Q] V1 (privacy officer) en actie P1 in `dreigingsmodel/portaal.md`, en het
  loopt dood zolang post of instemming niet is besloten.
- Tellers en pagina's in de werkvoorraad (W1 en T1 groot): vraagt het klantpanel en een besluit over M8.
- Een contactmoment later registreren (CM12, CA4) en eerdere zaken op de zaak (een eigen handeling met een eigen
  besluit, R-011).
- Wat de documenten uitstellen tot vóór echte gegevens of na de PoC: virusscan (DOC5, DOC9), back-up van de
  objectopslag (DOC8), de back-up versleutelen (VS3), TLS tussen BFF en API (M5), Keycloak in productiemodus, GitOps
  vanaf een gedeelde Git-server en Haven. Zie besluit 1.
- Werk voor een mens: #270, #271, #277, en de vragen aan de privacy officer en de archiefcollega (V1, VS2, CA2, CA3,
  GC-069, bewaartermijnen).
- De open issues afmelden of sluiten: dat liet Matthijs op 2026-12-05 liggen.
- De uitzonderingen op de images: daarvoor staan controles gepland op 16 en 30 december.

## Spelregels voor elke agent

De zeven spelregels uit `plan-achterstand-in-sporen.md` gelden ook hier. Erbij:

8. Een concept-specificatie komt in `docs/ontwerp/concept-specificaties/`, een concept-case in
   `docs/context/<context>/wacht-op-plan/`. Alleen Matthijs keurt goed en verplaatst.
9. Een bron telt als gelezen als je de tekst zelf hebt geopend op de officiële plek, met de datum erbij. Anders staat
   er "niet gelezen". Niets uit het hoofd. [F] Getoetst op 2026-12-05: `wetten.overheid.nl` antwoordt niet vanuit de
   cloudomgeving; dezelfde teksten staan in `repository.officiele-overheidspublicaties.nl/bwb/<BWB-ID>/` en die werkt.
   Rechtspraak.nl, iStandaarden en Officiële Bekendmakingen zijn bereikbaar.
10. Een nieuw scherm krijgt een eigen bestand in het schermenboek en in de axe-run. De `README.md` van het
    schermenboek is gegenereerd: bij een conflict opnieuw genereren, niet met de hand samenvoegen.

## Gedeelde bestanden

| Bestand of nummer | Afspraak |
| --- | --- |
| Migraties | Spoor 8 krijgt `0024` (optie b van de kennisgeving, besluit 15). `0025` is het bericht bij het verslag (voorstel van 2026-12-06, eerst op `main`); spoor 9 heeft `0026` (de geschiedenis van teams, ADR-0035); spoor 10 kwam daarna eerder op `main` dan de tweede migratie van spoor 9 en heeft `0027` (de index op de audit, ADR-0036); de tweede migratie van spoor 9 wordt daarom `0028`. Geen ander spoor maakt er een. De Migrator van Kysely weigert een migratie met een lagere naam dan de laatst uitgevoerde: wat het eerst op `main` komt, krijgt het eerstvolgende nummer |
| ADR-nummers | `0035` beheer (spoor 9), `0036` wie zag mijn gegevens (spoor 10). De rest zijn aanvullingen |
| Regelnummers | Geen nieuwe R-nummers verwacht; wijzigingen in bestaande regels. Toch nodig: R-023 voor spoor 9 |
| Lesnummers | Het volgende vrije nummer op het moment van de PR (nu LES-0018), en melden |
| `tests/scenarios.ts`, `tests/dsl/`, `tests/stappen/`, de drivers voor API en browser | Alleen spoor 5 |
| `tests/drivers/database/` | Spoor 6 in golf 2, spoor 5 in golf 3. Een ander spoor voegt alleen onderaan toe |
| `tests/toegankelijkheid/` en `tests/schermenboek/` | Spoor 6 vult bestaande bestanden aan. Een spoor met een nieuw scherm maakt een eigen bestand |
| Alle schermen van het portaal opnieuw vastleggen | Alleen spoor 7 |
| `packages/design-system/` en `apps/portaal/src/App.test.tsx` | Alleen spoor 7 |
| `apps/werkplek/src/App.tsx` en de kop | Spoor 3 in golf 1, spoor 9 in golf 3 |
| `application/contactmoment.ts` | Spoor 2 in golf 1, spoor 8 in golf 2 |
| `docs/context/wmo-melding/regels.md` | Een regel is één blok. Wijzig alleen de regels van je eigen spoor |
| `docs/dreigingsmodel/*.md` | Wijzig alleen de rijen van je eigen spoor; `cluster.md` is van spoor 1, `beheer.md` van spoor 9 |
| `CLAUDE.md` | Alleen de regel van het eigen commando of de eigen route |

## De sporen

| Spoor | Onderwerp | Soort | Golf | PR's |
| --- | --- | --- | --- | --- |
| 1 | Drift en het dreigingsmodel van het cluster | Documentatie | 2 | 3 |
| 2 | Fouten en bedrijfsvoering van de API | Bouwen | 1 | 4 |
| 3 | Taken in de werkplek (W7) | Bouwen | 1 | 3 of 4 |
| 4 | Briefing E en de bronnen voor stap 8, 9 en 10 | Voorbereiding | 1 | 4 |
| 5 | Concept-specificaties, daarna de acceptatielaag | Voorbereiding, dan bouwen | 1 en 3 | 3, dan 1 per goedgekeurd bestand |
| 6 | Toegankelijkheid en schermenboek aanvullen | Tests | 2 | 4 |
| 7 | Design system en het portaal op de bouwstenen | Bouwen | 2 | 4 |
| 8 | Kleine productregels en de kennisgeving per 2027 | Bouwen, na besluit | 1 en 2 | 4 |
| 9 | Beheer van teams en medewerkers | Plan, dan bouwen | 2 en 3 | 1, dan 4 tot 6 |
| 10 | Wie zag mijn gegevens (P5) | Voorstel, dan bouwen | 3 | 1, dan 3 |

### Spoor 1: drift en het dreigingsmodel van het cluster

Alleen documentatie.

1. Drift rechtzetten, in één PR:
   - ADR-0026 noemt twee statussen; ADR-0022 noemt een einddatum die voorbij is;
   - `documenten.md` heeft twee rijen DOC10; `verslag.md` noemt T4 nog als open (gebouwd in #345);
   - `regels.md`: R-008 zegt dat GC-051 in `wacht-op-plan/` staat (staat in `golden-cases/`); R-007 verwijst naar
     GC-025, dat nergens staat (besluit 14);
   - ADR-0016 noemt de browserdriver nog als [Q]; ADR-0006 noemt bij axe alleen de werkplek;
   - wat de voorbereiding van 2026-12-05 vond: in `bronnen-` en `twijfels-briefing-d.md` is de uitspraak over melding
     en aanvraag ECLI:NL:CRVB:2023:247 (B-013), niet 2023:259; het bronregister noemt bij B-007 een oudere versie
     van de Awb, bij B-029 "alleen de samenvatting" en bij art. 10:1 "niet zelf nagelezen" (alle drie nu gelezen);
     "op elk bericht volgt binnen drie werkdagen een retourbericht" is te ruim (bronregister, scan en flows); de
     flows noemen een doel "toewijzing aan aanbieder" dat niet in de lijst staat; R-014 noemt de kennisgeving nog als
     open vraag; R-016 zegt "met de reden", maar het portaal toont die niet.
2. `docs/dreigingsmodel/cluster.md`: het cluster met STRIDE (K uit week 4). Registry, CA's en certificaten, Fulcio en
   TSA, Flux, de policy-controller, de NetworkPolicies, Keycloak in dev-modus, de objectopslag, Mailpit en de
   kennisgever. Loop de [A]'s uit de andere modellen na (LES-0008). Elke actie krijgt een moment: nu, vóór echte
   gegevens of na de PoC.
3. Aan het eind van de ronde: `docs/demo/werkplek-en-portaal.md` bijwerken met wat er sinds 2026-11-14 bij kwam, en
   de demo doorlopen met `pnpm lokaal`.

### Spoor 2: fouten en bedrijfsvoering van de API

Bestanden: `adapters/database/zaak-opslag.ts`, `application/contactmoment.ts`, `application/melding-indienen.ts`,
`apps/api/src/gezondheid/`, `infra/k8s/base/platform/`, `scripts/ci/`.

1. De zaakopslag vertaalt `55P03` naar `MeldingBezet`, op die ene plek. Registreren als melding, contactmoment
   vastleggen en melden in het portaal geven dan 503 met `Retry-After`, met een auditregel (besluit 2). De
   geheugenopslag kan "bezet" nabootsen. Een integratietest met twee echte transacties en `pg_blocking_pids`
   (LES-0015). Aanvulling op ADR-0033.
2. Gereedheid: de API meldt pas gereed als de database van elke gemeente antwoordt; de kennisgever krijgt een eigen
   probe (besluit 3). Label `cluster` op de PR.
3. Een controle op de Node-versie in het distroless-image, die Trivy niet ziet (H uit week 4), met een geval in
   `test-controles.sh`.
4. `cluster-nodig.sh`: ook `tests/drivers/*`, `tests/stappen/*` en `tests/dsl/*`, met gevallen in
   `test-cluster-nodig.sh`.
- `pnpm controle:omgeving` bij stap 1 en 2.

### Spoor 3: taken in de werkplek (W7)

Bestanden: `domain/taak.ts`, `application/melding-inzien.ts`, `adapters/database/melding-opslag.ts`, een nieuwe use
case en route voor taken, en in de werkplek een nieuw scherm, `App.tsx` en de kop.

1. De taak `mogelijke dubbele persoon` staat bij de taken van de zaak (besluit 4).
2. `GET /taken` voor de consulent: de open taken van de meldingen die nu aan jou zijn toegewezen, met soort, melding
   en aanleiding. Audit volgens besluit 5. Aanvulling op ADR-0029.
3. Het scherm "Mijn taken" met een link in de kop en een vaste tekst in de doelbalk; een eigen bestand in het
   schermenboek en de axe-run.
4. Na besluit 6: de taak `overdracht` afhandelen.
- `pnpm controle:omgeving` bij elke stap.

### Spoor 4: briefing E en de bronnen voor stap 8, 9 en 10

Alleen documentatie, in de vorm van briefing B, C en D (`bronnen-`, `twijfels-` en later `besluiten-briefing-e.md`).
Waar de bestanden komen: besluit 7.

1. Wat verandert er per 2027-01-01? Het bronregister en de twijfels noemen wijzigingen in de Wmo (art. 5.1.1), de Awb
   (art. 2:10 en 2:13) en de Archiefwet. Nalezen wat er verandert en welke regel het raakt. Dit gaat eerst: het is
   over vier weken.
2. `bronnen-briefing-e.md`: de openbare bronnen voor de aanvraag, de beslistermijn, het besluit, de beschikking, het
   mandaat en het ketenbericht, gelezen en in eigen woorden. Het begin staat al in het register (B-001 art. 2.3.5,
   B-002, B-007). Wat het register "niet zelf nagelezen" of "review nodig" noemt, eerst nalezen.
3. `twijfels-briefing-e.md` en `vragen-briefing-e.md`: de vragen die Matthijs moet beslissen, per vraag de opties en
   een [P]. De inventaris noemt er elf, van "wat is een aanvraag en hoe ontstaat ze" tot "wat telt als werkdag bij
   het retourbericht". Wat alleen een `I-`bron of het klantpanel kan beantwoorden, staat apart.
4. De bronnen voor stap 10: B-019 en B-020 (voor "wie zag mijn gegevens") en B-023 (Archiefregeling) nalezen; en de
   feestdagen van 2028 (R-001 rekent nu tot en met 2027).
- Geen domeinregel, geen golden case, geen code. De cases komen na de besluiten.

### Spoor 5: concept-specificaties, daarna de acceptatielaag

Eerst alleen documenten (golf 1). Bouwen pas als Matthijs een bestand heeft goedgekeurd en verplaatst (golf 3).

1. `overdragen.feature` bijwerken (de [Q] over het team-ID is opgelost door #339) en in de README de testgebruikers
   van nu (Kees, Marieke, Anita).
2. Concepten voor wat gebouwd is zonder specificatie, per scenario met de regel en de golden case, en een [Q] waar
   die ontbreekt:
   - reageren op het verslag en "aanvragen mogelijk" (R-015, R-016);
   - de verschillen tussen versies en "concept veranderd" (R-014, R-017);
   - de zaak voorbereiden en "onderzoek uitgevoerd" (R-011, R-013);
   - toewijzen en verdelen (R-009, R-010), en de aanvulling op herverdelen (GC-049);
   - berichten en de kennisgeving (R-021);
   - melden namens een ander en wat de melder ziet (R-007, GC-024, GC-026);
   - mijn teams (R-022).
3. Concept-cases in `wacht-op-plan/` voor de [Q]'s zonder golden case (documenten, overdragen, R-021, de
   verschillen).
4. In golf 3, per goedgekeurd bestand één PR: DSL, drivers, stappen en `tests/scenarios.ts`, naar het model van #292
   en #303. Overdragen als eerste.
- Geen specificatie voor de 503 "even bezet" (besluit 8).

### Spoor 6: toegankelijkheid en schermenboek aanvullen

Alleen tests. Bestanden: `tests/toegankelijkheid/`, `tests/schermenboek/werkplek/`, `tests/veiligheid/`.

1. Axe in de werkplek: het blok met de verschillen (een tweede versie als testgegeven), een gedeeld en een verwerkt
   verslag, een lege werkvoorraad, registreren als melding, en "niets overgedragen".
2. Axe in het portaal: lege lijsten, de bevestigingen, een verwerkte en een niet overgenomen correctie, en stap 1
   als de BRP de inwoner niet kent.
3. Schermenboek: de toestanden met 503 en "kon niet worden opgehaald" van werkvoorraad, zaak, documenten,
   herverdelen, contactmoment en de verschillen.
4. Een test op de vraag bij wegklikken in het verslag (`beforeunload`, #272).
- `pnpm controle:omgeving` bij stap 1, 2 en 4.

### Spoor 7: design system en het portaal op de bouwstenen

Bestanden: `packages/design-system/`, `apps/portaal/src/`, `tests/schermenboek/portaal/`.

1. `App.test.tsx` van het portaal per scherm opsplitsen, zodat latere sporen minder botsen. Geen test erbij of eraf.
2. Een overzicht van de bouwstenen: een README in `packages/design-system/` (ADR-0007 noemt documentatie daar) en
   een overzichtsscherm in het schermenboek. Geen nieuwe dependency.
3. Het portaal gebruikt `Mededeling` en `Kop` uit het design system in plaats van eigen opmaak.
4. `Kaart` en `Tabel` in het portaal waar ze passen; daarna alle schermen van het portaal opnieuw vastleggen.
   [F] Besluit Matthijs 2026-12-06 (#380): geen `Tabel` in het portaal. "Mijn zaken" en de gedeelde documenten
   blijven een lijst; de browserdriver en de axe-run zoeken daar een lijst. `Kaart` is gebouwd in #380.
- `pnpm controle:omgeving` bij stap 3 en 4.

### Spoor 8: kleine productregels en de kennisgeving per 2027

Elke stap wacht op zijn besluit. Per stap: eerst een concept-case in `wacht-op-plan/`, dan de regel in `regels.md`,
dan de code.

1. De termijnstatus na een uitgevoerd onderzoek (besluit 9; `besluiten-briefing-d.md` punt 19; R-002, R-013).
2. #274: een bericht met de ontvangstbevestiging na registreren als melding (besluit 10; R-019, R-021).
3. Herverdelen als de melding intussen bij een ander ligt (besluit 11; W7 in `verdelen.md`; R-010). Aanvulling op
   ADR-0027.
4. De kennisgeving vanaf 2027-01-01 (besluit 15; Awb art. 2:10 lid 2; R-021, ADR-0031). Deze stap gaat als eerste,
   vóór 1 januari.
- Faalt een bestaande specificatie: stop en leg het voor.
- `pnpm controle:omgeving` bij elke stap. Alleen de eigen schermen opnieuw vastleggen.

### Spoor 9: beheer van teams en medewerkers

[F] Besluit B1 van 2026-11-14: teams, medewerkers en lidmaatschappen blijven voorlopig testgegevens; een
beheerfunctie moet later elke wijziging auditen (`verdelen.md` T5 en W8, ADR-0034).

1. Golf 2, alleen documenten: een plan, ADR-0035 als voorstel en `docs/dreigingsmodel/beheer.md`. Daarin: een rol
   voor beheer in de realms, een doel voor beheer in R-005 (nu een [Q] in `regels.md`), welke gegevens te wijzigen
   zijn en hoe de geschiedenis blijft, de auditregel per wijziging, en wat `scripts/lokaal.sh` en de testdrivers
   blijven doen.
2. Golf 3, na akkoord op de ADR: migratie, routes, scherm in de werkplek, specificatie als concept.

### Spoor 10: wie zag mijn gegevens (P5)

[F] Stap 10 in de flows heeft status "voorstel". [P] P8 in `besluiten-personen-en-doelen.md`: datum, rol en doel,
geen naam. [F] De audittabel kent geen rol of team, en verwijst bij een verslag, document of correctieverzoek niet
naar de persoon.

1. Golf 3, na stap 4 van spoor 4: een voorstel met een concept-case. Wat ziet de inwoner (naam of rol), ook de
   geweigerde pogingen, ook de eigen raadplegingen, en hoe gaat het met oude auditregels? Wachten op akkoord.
2. Daarna: ADR-0036 als de audit een kolom krijgt, de route in de API en het scherm in het portaal.

## Volgorde

| Golf | Sporen | Waarom |
| --- | --- | --- |
| 1 | 2, 3, 4, 5 (concepten) en stap 4 van spoor 8 | 4 en 5 vragen de meeste leestijd van Matthijs en gaan daarom eerst; hun eerste stappen staan al klaar. 2 en 3 raken elkaar niet. De kennisgeving moet vóór 1 januari klaar zijn |
| 2 | 1, 6, 7, 8 (stap 1 tot en met 3) en 9 (plan) | 8 komt na stap 1 van spoor 2 (`contactmoment.ts`). 6 komt na het nieuwe scherm van spoor 3. 7 raakt alleen het portaal |
| 3 | 5 (bouwen), 9 (bouwen), 10, en stap 3 van spoor 1 | Elk wacht op een goedkeuring of besluit uit golf 1 of 2 |

- [A] De rem zit bij het nakijken en mergen: samen 35 tot 50 pull requests, waarvan ruim tien met alleen
  documenten die een besluit vragen. Daarom hoogstens vijf sporen tegelijk.
- [P] Een spoor wacht op de merge van zijn vorige PR voordat het de volgende opent.
- [P] Na golf 3 een stand in `docs/reviews/`, en dan het plan voor stap 8 en 9.

## Besluiten vooraf

`CLAUDE.md` zegt: bij alles wat een ADR raakt eerst een plan, en wachten op akkoord. [F] Matthijs gaf op 2026-12-05
akkoord op de voorstellen hieronder. Dat geldt als het akkoord voor die stap; de aanvulling op de ADR staat in
dezelfde PR. Bij besluit 6 geldt het eerste voorstel (de consulent handelt de taak af). Besluit 13 is geen besluit:
daar komt eerst een voorstel. Besluit 14 is een vraag aan Matthijs en nog niet beantwoord. Bij besluit 15 gelden
optie a en, sinds 2026-12-05, ook optie b; wie de toets doet, is nog open.

| # | Spoor | Vraag | Besluit (akkoord 2026-12-05) |
| --- | --- | --- | --- |
| 1 | alle | Halen we iets naar voren van wat de documenten uitstellen (virusscan, back-up van de objectopslag, TLS tussen BFF en API, Keycloak in productiemodus, GitOps, Haven)? | Nee. Alleen het dreigingsmodel van het cluster, in spoor 1 |
| 2 | 2 | Waar komt de 503 bij een lock, en met welke auditregel? | Bij registreren als melding, contactmoment vastleggen en melden in het portaal. Een regel `<handeling> bezet` in de vorm van de bestaande `... geweigerd` bij die handeling |
| 3 | 2 | Mag er een tweede route zonder token komen, voor gereedheid (ADR-0014)? | Ja: ze zegt alleen gereed of niet, zonder gegevens. `GET /health` blijft zoals hij is |
| 4 | 3 | Wat ziet de consulent van de taak `mogelijke dubbele persoon`? | Alleen dat de taak er is. Niets van de kandidaat tot V7 is besloten |
| 5 | 3 | Welke auditregel schrijft "Mijn taken"? | Per getoonde melding `raadplegen` met doel `onderzoek`, zoals de werkvoorraad (ADR-0015) |
| 6 | 3 | Wie handelt de taak `overdracht` af, en hoe ([Q] in R-010)? | De consulent die de melding nu heeft, met één handeling en een auditregel. Anders: niet bouwen, en de taken blijven open |
| 7 | 4 | Waar komt briefing E? | In een nieuw contextpakket `docs/context/wmo-aanvraag/`. `wmo-melding` sluit aanvraag, besluit en beschikking uit |
| 8 | 5 | Krijgt de 503 "even bezet" een specificatie? | Nee: techniek, geborgd in de `*-gelijktijdig`-tests |
| 9 | 8 | Hoe toont de werkvoorraad een melding waarvan het onderzoek is uitgevoerd? | Een eigen status "onderzoek uitgevoerd"; de melding blijft staan zolang `afgerond` niet bestaat. De sortering legt het spoor voor met een concept-case |
| 10 | 8 | #274: komt er een bericht na registreren als melding? | Ja, als de cliënt al instemde met berichten via het portaal. Anders niets; post blijft een [Q] |
| 11 | 8 | Herverdelen als de melding intussen bij een ander ligt? | Het verzoek noemt de consulent zoals het scherm hem toonde; wijkt die af, dan 409 met een auditregel, zoals bij het verslag (B5) |
| 12 | 9 | Komt er een beheerfunctie? | Ja, eerst als plan en ADR-0035. Bouwen pas na akkoord daarop |
| 13 | 10 | Wat ziet de inwoner bij "wie zag mijn gegevens"? | Geen besluit vooraf: eerst de bron en een voorstel |
| 14 | 1 | GC-025 staat nergens in de repo. Bestaat het bestand nog? | [Q] aan Matthijs. Zo niet, dan noemt R-007 het als nog te schrijven |
| 15 | 8 | Wat staat er vanaf 2027-01-01 in de mail van de kennisgever (Awb art. 2:10 lid 2)? | Twee opties. (a) De link gaat naar het bericht zelf; er komt geen inhoud in de mail en het dreigingsmodel blijft gelijk. (b) De mail noemt per soort bericht wat het is, wat het betekent en de datum als er een termijn is; dat vraagt een aanvulling op ADR-0031 en `kennisgeving.md`. Voorstel: (a) als een jurist bevestigt dat dat "ontsluiten" is, anders (b). [F] Optie a staat sinds #353 op `main`. [F] Matthijs besloot op 2026-12-05 optie b erbij te bouwen, zonder op de toets te wachten: de link blijft, en de mail noemt vanaf 2027-01-01 per soort wat het is, wat het betekent en de datum (spoor 8, stap A, migratie `0024`; ADR-0031, aanvulling 2026-12-05). De teksten stelt Matthijs vast. [Q] Wie toetst de vragen 2, 3 en 4 uit ADR-0031? |

## Wat Matthijs zelf doet

- `overdragen.feature` nalezen, goedkeuren en verplaatsen; daarna de nieuwe concepten van spoor 5.
- De kopregels van `herverdelen.feature` en `verslag-en-correctie.feature`: daar staat nog dat de werkplek geen
  scherm heeft (#251).
- Concept-cases uit `wacht-op-plan/` beoordelen en naar `golden-cases/` zetten.
- De besluiten op briefing E, na spoor 4.
- De vragen aan de privacy officer, de archiefcollega en het klantpanel.

## Startopdracht per agent

[F] Elke sessie krijgt dezelfde opdracht (akkoord 2026-12-05), met alleen het spoor en de besluiten anders:

> Lees `docs/ontwerp/plan-vervolg-in-sporen.md` en voer spoor N uit, stap voor stap, volgens de spelregels in dat
> plan. Begin met nakijken wat op `main` nog open is; meld af wat al opgelost is, met bewijs. Open per stap een pull
> request en volg hem tot alle checks groen zijn; reageer ook op bevindingen van de review. Nooit mergen of
> goedkeuren. Wacht op de merge van de ene PR voor je de volgende opent. Stop en vraag bij een [Q] die niet onder
> "Besluiten vooraf" staat.
