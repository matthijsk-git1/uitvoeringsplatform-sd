# Plan: beheer van teams en medewerkers (spoor 9)

- Datum: 2026-12-05
- **Status: besloten** (2026-12-07). Matthijs gaf akkoord op alle voorstellen ("alle voorstellen akkoord", in de
  hoofdsessie), gelezen als het voorstel [P] bij elke vraag en als akkoord op ADR-0035. Het antwoord per vraag staat
  hieronder onder "Besluit van 2026-12-07". Gebouwd in golf 3 (`plan-vervolg-in-sporen.md`, spoor 9, stap 2), één
  pull request per stap uit "Stappen voor de bouw in golf 3".
- Onderzochte commit: `68dacf7` (`main`); nagelopen op `922a3ba` op 2026-12-07 (zie "Wat er al ligt")
- Hoort bij `plan-vervolg-in-sporen.md`, spoor 9, stap 1 (besluit 12: er komt een beheerfunctie, eerst als plan en
  ADR-0035). Met ADR-0035 (voorgesteld) en `docs/dreigingsmodel/beheer.md`.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Waarom

[F] Besluit B1 van 2026-11-14 (`docs/dreigingsmodel/verdelen.md`, T5 en W8): teams, medewerkers en lidmaatschappen
blijven voorlopig testgegevens. Ze worden gezet door `scripts/lokaal.sh`, de database-driver van de acceptatietests
en de integratietests, als beheerrol, buiten de API om, en dus zonder audit. Een beheerfunctie moet later elke
wijziging auditen.

[F] Wie in een team zit, bepaalt wat een teamleider ziet (de teamwerkvoorraad, R-022), naar wie hij kan herverdelen
en overdragen (R-010), en aan wie de verdeelregel een nieuwe melding geeft (R-009). Een lidmaatschap is dus een
toegangsgegeven: het verschuift wie een melding te zien krijgt. Zolang er geen beheerfunctie is, kan een gemeente
haar teams niet zelf inrichten, en staat een wijziging nergens in de audit.

## Besluit van 2026-12-07

[F] Akkoord van Matthijs op 2026-12-07: "alle voorstellen akkoord". Per vraag:

| Vraag | Antwoord |
| --- | --- |
| BH1 | A: een rol `beheerder` in de realm van elke gemeente, met de testgebruikers `bram` (Vlietdorp) en `lotte` (Heuvelstad) |
| BH2 | A: een token met `beheerder` en `consulent`, `teamleider` of `inwoner` is ongeldig |
| BH3 | A: teams, medewerkers en lidmaatschappen. Niet: een team opheffen, afwezigheid, verdeelregels, accounts en rollen in Keycloak |
| BH4 | A: de beheerder voert het ID van het account in met een weergavenaam; de API toetst de vorm |
| BH5 | B: de stand blijft in de tabellen, met per tabel een geschiedenis waaraan alleen wordt toegevoegd; toegang volgt altijd de stand van nu |
| BH6 | B: een trigger schrijft de geschiedenis en de auditregel, voor elk pad |
| BH7 | B: twee doelen, `toegang inrichten` en `gegevens veiligstellen`. De grondslag van beide blijft een voorstel met een [Q] voor de privacy officer |
| BH8 | A: weigeren met 422 en een auditregel |
| BH9 | A: `GET /beheer/teams` en `GET /beheer/medewerkers` |
| BH10 | De tekst van R-023 zoals hieronder; staat sinds stap 1 in `regels.md` |

## Wat er al ligt

Alles [F], nagelezen op `main` in de genoemde bestanden. Niets van dit plan is al gebouwd: geen route, rol of scherm
voor beheer (gezocht op `beheerder` en `beheerfunctie` in `apps/` en `docs/`).

[F] Nagelopen op `922a3ba` (2026-12-07): wat hieronder staat over de tabellen, de rechten, wie schrijft, de realms,
de audit, het doel en de peildatum klopt nog. Wat er sinds `68dacf7` bij kwam en dit plan raakt:

- Migraties `0024` (de kennisgeving per soort, #371) en `0025` (het bericht bij het verslag, #391). Dit plan krijgt
  daarom `0026` en `0027` (rij "Migraties" in `plan-vervolg-in-sporen.md`); de nummers hieronder zijn bijgewerkt.
  `migratie-0025.integratie.test.ts` bestaat al, voor het bericht bij het verslag.
- De berichtsoort `verslag` (#391), de 409 bij herverdelen als de melding intussen bij een ander ligt (#385), de
  termijnstatus "onderzoek uitgevoerd" (#382) en `GET /gereed` (#361). Geen daarvan raakt `team`, `teamlid` of
  `medewerker`. De 409 bij herverdelen leest de toewijzing, niet het lidmaatschap.
- `tests/drivers/database/testgegevens-via-de-database.ts` kreeg `meldingenToegewezenAan`; aan teams en leden
  veranderde er niets.

- **Tabellen** in de database van elke gemeente:
  - `team` (`id`, `naam`), migratie 0004; het ID past sinds migratie 0023 bij `^[A-Za-z0-9-]{1,64}$`.
  - `teamlid` (`team`, `medewerker`, `rol`), migratie 0004; de rol is `consulent` of `teamleider`, beide in één
    team mag (R-022). De sleutel is de drie kolommen samen.
  - `medewerker` (`id`, `weergavenaam`), migratie 0020 (ADR-0034); de naam is 1 tot 200 tekens.
  - `verdeelregel`, `verdeelregel_wijk` (met een versie per team) en `afwezigheid` (`van`, `tot_en_met`), migratie
    0008 (ADR-0027).
  - Geen van deze tabellen heeft een geschiedenis. Een lidmaatschap dat wordt weggehaald, is weg.
- **Rechten:** de app-rol mag al deze tabellen alleen lezen (migratie 0004, 0008 en 0020). Dat is de maatregel
  in T1 en T5 van `verdelen.md`. Getest in `gemeente-scheiding.integratie.test.ts`.
- **Wie nu schrijft**, als beheerrol en zonder audit:
  - `scripts/lokaal.sh`: per start het demoteam `demo-noord`, het standaardteam met een teamleider, consulenten en
    een verdeelregel, en de namen van de testmedewerkers uit de realm (`medewerkers()`, `standaardteam()`,
    `laad_demogegevens()`).
  - `tests/drivers/database/testgegevens-via-de-database.ts`: `teamBestaat`, `wordtLid`, `verlaatTeam`,
    `geefMedewerkerEenNaamAlsTestgegeven`, en het opruimen na een scenario.
  - De integratietests van de API (onder meer `mijn-teams`, `herverdelen`, `verdelen`, `teamwerkvoorraad`).
- **Realms:** `infra/keycloak/realms/vlietdorp.json` en `heuvelstad.json` kennen de rollen `consulent`,
  `teamleider` en `inwoner`. `controleer-realms.mjs` bewaakt de realms in `pnpm controle`; `token-controle.ts`
  weigert een token met `inwoner` en een rol van een medewerker (`MEDEWERKERSROLLEN`, ADR-0025).
- **Audit:** een rij heeft `actor`, `actortype` (`medewerker`, `persoon`, `systeem`, `inlog` of `beheer`),
  `handeling`, `objecttype`, `object_id` en `doel`, met alleen interne ID's (`audittrail.ts`). De app-rol mag alleen
  lezen en toevoegen (ADR-0012).
- **Doel:** R-005 kent geen doel voor beheer. De [Q] daar gaat over de beheerscripts: `back-up.sh` en `herstel.ts`
  schrijven een eigen doel buiten de lijst (`back-up naar …`, `herstel uit …`).
- **Peildatum** (ADR-0015): een optionele parameter van een verzoek, alleen voor de termijnen. Wie toegang heeft,
  hangt nu altijd af van de stand van nu (toewijzing, lidmaatschap).

## Wat de bronnen zeggen

Gelezen op 2026-12-05, in de officiële tekst. Wat hier niet staat, is niet gelezen.

- [F] De Wmo regelt niet hoe een gemeente het werk in teams organiseert (R-022, ADR-0027). Art. 5.1.1 (B-001,
  versie `2026-07-01_0`, lid 1 tot en met 8 gelezen in de officiële repository) geeft het college de bevoegdheid
  om gegevens van de cliënt, zijn huisgenoten, zijn mantelzorger en zijn netwerk te verwerken voor het onderzoek
  en de voorzieningen. Over gegevens van medewerkers, of over wie bij welke gegevens mag, zegt het artikel niets.
- [F] AVG (B-020, EUR-Lex), art. 5 lid 2: de verwerkingsverantwoordelijke moet kunnen aantonen dat hij de
  beginselen naleeft ("verantwoordingsplicht"). Art. 24 lid 1: passende maatregelen om dat te waarborgen en te
  kunnen aantonen.
- [F] AVG art. 32 lid 1: passende technische en organisatorische maatregelen, waar passend onder meer (b) het
  vermogen om de vertrouwelijkheid, integriteit, beschikbaarheid en veerkracht van de systemen te garanderen, en
  (c) het vermogen om na een incident de beschikbaarheid van en de toegang tot de gegevens tijdig te herstellen.
  Lid 4: wie onder het gezag van de verwerkingsverantwoordelijke toegang heeft tot persoonsgegevens, verwerkt ze
  alleen in diens opdracht.
- [F] AVG art. 6 lid 1: een verwerking is alleen rechtmatig op een van de zes gronden; grond f geldt niet voor een
  overheid bij de uitoefening van haar taken. Lid 3: de rechtsgrond voor c en e ligt in het Unierecht of het recht
  van de lidstaat.
- [A] Teams en lidmaatschappen inrichten is een manier om lid 4 van art. 32 waar te maken: het bepaalt wie welke
  melding te zien krijgt. Of art. 32 daarmee ook de grondslag is van het verwerken van de namen van medewerkers,
  is een juridische vraag. Die beantwoordt dit plan niet; zie BH7.
- [F] Dat elke wijziging in de audit komt, is een harde regel van dit project (`CLAUDE.md`, LES-0009: voor elk pad
  naar de gegevens). Het plan rust daar niet op een wetsartikel.

## Wat er komt (samengevat)

[P] Bij de voorstellen hieronder:

- Een rol `beheerder` in de realm van elke gemeente, met een synthetische testgebruiker per gemeente.
- In de werkplek een scherm Beheer (`/beheer`), alleen voor die rol: teams aanmaken en hernoemen, medewerkers
  toevoegen en hun naam wijzigen, lidmaatschappen toevoegen en beëindigen.
- Routes onder `/beheer/` in de API; zonder de rol 403, elke andere weigering met een auditregel.
- De huidige stand blijft in `team`, `teamlid` en `medewerker`. Elke wijziging krijgt een rij in een geschiedenis
  waaraan alleen wordt toegevoegd, en een auditregel. Een trigger in de database schrijft beide, voor elk pad: de
  beheerroutes, `lokaal.sh`, de testdrivers en de beheerrol.
- Een eigen databaserol `teambeheer_<gemeente>` voor de beheerroutes; de app-rol blijft deze tabellen alleen
  lezen.
- Een nieuwe regel R-023 en een of twee doelen in R-005 (BH7).

ADR-0035 legt de keuzes vast. `docs/dreigingsmodel/beheer.md` loopt de dreigingen na.

## Vragen aan Matthijs

Per vraag de opties en een voorstel [P]. Antwoorden kan per nummer, bijvoorbeeld "BH4: B".

### BH1: wie beheert?

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | Een nieuwe rol `beheerder` in de realm van elke gemeente; per gemeente een testgebruiker (Vlietdorp `bram`, Heuvelstad `lotte`, synthetisch, met "Synthetisch" als achternaam zoals de anderen) | Eén taak, één rol; de rol staat in het token zoals de andere (ADR-0004, ADR-0014); per gemeente gescheiden | Een realmwijziging: `pnpm infra:down` lokaal, en de controle op de realms groeit |
| B | De teamleider beheert zijn eigen team (leden toevoegen en weghalen) | Geen nieuwe rol | De teamleider geeft zichzelf of een ander toegang tot meldingen (E1 in `verdelen.md` wordt groter); een nieuw team kan niemand maken |
| C | Geen beheer in de werkplek: teams blijven in scripts van de beheerrol, die wel elke wijziging auditen | Klein | De gemeente kan haar teams niet zelf inrichten; de beheerrol kan alles (M6 in `werkvoorraad.md`) |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**.

### BH2: mag een beheerder ook consulent of teamleider zijn?

Wie beheert, bepaalt wie welke melding ziet. Wie ook consulent of teamleider is, kan zichzelf zo toegang geven,
bijvoorbeeld door zichzelf consulent te maken in een team met een verdeelregel.

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | Nee: een token met `beheerder` en `consulent` of `teamleider` is ongeldig (401), zoals een token met `inwoner` en een rol van een medewerker (ADR-0025); `controleer-realms.mjs` weigert zo'n testgebruiker | Scheiding van functies op één plek; niemand geeft zichzelf toegang | Een kleine gemeente die één persoon beide taken geeft, moet twee accounts maken |
| B | Ja, maar de API weigert een wijziging aan het eigen ID (eigen lidmaatschap, eigen naam) | Eén account kan beide | Een tweede beheerder kan het alsnog voor je doen; de toets moet bij elke route |
| C | Ja, zonder beperking; de audit laat het zien | Geen extra regel | Alleen achteraf te zien |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**.

### BH3: wat is te wijzigen in golf 3?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Teams (aanmaken, hernoemen), medewerkers (toevoegen met ID en naam, naam wijzigen) en lidmaatschappen (toevoegen, beëindigen) | Precies wat B1 noemt; klein genoeg voor vier tot zes pull requests | Verdeelregels en afwezigheid blijven testgegevens |
| B | A, plus afwezigheid invoeren | Overdragen bij afwezigheid krijgt een bron in de werkplek | Afwezigheid is een gegeven over een medewerker dat ook de teamleider raakt: eigen vragen (wie voert in, wat ziet de teamleider) |
| C | A, plus verdeelregels | De gemeente kan ook de verdeling inrichten | Een regel met een versie en wijken is een eigen scherm en een eigen dreigingsmodel; GC-038 tot en met GC-042 lopen erop |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**. Niet in golf 3, met elk een eigen stap later: een team opheffen, afwezigheid, verdeelregels,
en accounts en rollen in Keycloak (die blijven bij wie Keycloak beheert).

### BH4: waar komt een nieuwe medewerker vandaan?

Een lidmaatschap noemt het interne ID uit het token (`sub`). De beheerder moet dat ID ergens vandaan halen.

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | De beheerder voert het ID van het account in Keycloak in, met een weergavenaam; de API toetst de vorm | Geen nieuwe koppeling met Keycloak; de tabel `medewerker` blijft de enige plek in de database | Overtypen kan fout gaan: een verkeerd ID geeft een lid zonder account, dat niets ziet en nergens bij kan |
| B | Een beheerscript leest de gebruikers van de realm (admin-API, zoals `lokaal.sh` nu) en zet ID en naam in `medewerker`; in de werkplek alleen kiezen | Keycloak blijft de bron; niets overtypen | Een script met een sleutel voor de admin-API naast de werkplek; een nieuwe medewerker is pas te kiezen nadat het script draaide |
| C | De API vraagt de gebruikers op bij Keycloak | Altijd actueel | Een sleutel met beheerrechten in de API; verworpen in ADR-0034 (optie C) |
| D | De API zet de naam bij het inloggen | Geen beheer | Een schrijfactie bij elk verzoek; wie nooit inlogde, is niet te kiezen; verworpen in ADR-0034 (optie B) |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**, met de vorm van het ID getoetst. [A] Keycloak maakt van elk account-ID een UUID; een andere
OIDC-provider (ADR-0004) kan een andere vorm geven, en dan verandert alleen die toets. B is een goede tweede stap
na de PoC.

### BH5: hoe blijft de geschiedenis, en wat doet de peildatum?

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | Alleen de audit: de stand wordt bijgewerkt, de audit zegt wie wat wanneer deed | Geen nieuwe tabel | De audit noemt alleen ID's (geen naam, geen oude waarde): wie op een datum lid was, of hoe een team toen heette, is niet terug te vinden (I7 in `verdelen.md`) |
| B | De stand blijft in `team`, `teamlid` en `medewerker`; daarnaast per tabel een geschiedenis waaraan alleen wordt toegevoegd, met tijdstip, actor, soort wijziging en de waarde erna | Zoals `toewijzing` naast `melding.toegewezen_aan` (ADR-0027); de bestaande code leest de stand zoals nu | Twee plekken die samen moeten wijzigen (zie BH6) |
| C | Alleen de geschiedenis; de stand wordt afgeleid, zoals de status van een taak (ADR-0029) | De database dwingt af dat niets ongemerkt verandert | Elke bestaande query op teams en leden verandert (verdelen, de teamwerkvoorraad, herverdelen, `GET /mijn-teams`), en het herstel moet ermee om (LES-0014) |

**Voorstel: B** [P]. **Besloten 2026-12-07: B.**. Wie op een datum lid was, volgt dan uit de laatste rij van de geschiedenis op of vóór die
datum. Toegang blijft altijd uit de stand van nu volgen: een peildatum in een verzoek geeft nooit toegang via een
lidmaatschap van vroeger (ADR-0015). De rijen van vóór migratie 0026 krijgen één rij `beginstand`, zonder
tijdstip van ontstaan [A]: wanneer die rijen ontstonden, weet niemand meer.

### BH6: wie schrijft de geschiedenis en de auditregel?

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | De use case, in dezelfde transactie als de wijziging, zoals overal in de API | Bekend patroon; alles in TypeScript, met unittests | Alleen de API audit; `lokaal.sh`, de testdrivers en de beheerrol schrijven nog steeds zonder audit (T5 blijft voor die paden open) |
| B | Een trigger op `team`, `teamlid` en `medewerker` schrijft bij elke wijziging een rij in de geschiedenis en een auditregel. De actor en het doel komen uit een instelling van de transactie (`set_config(..., true)`), die de beheerroutes zetten. Zonder die instelling: voor de beheerrol `current_user` met actortype `beheer`, voor elke andere rol een fout | Elk pad laat een spoor na, ook `lokaal.sh` en de testdrivers (LES-0009); vergeten kan niet | Logica in SQL, met een eigen integratietest; een herstel moet de trigger overslaan, anders schrijft het terugzetten zelf geschiedenis en audit (zie stap 2); de audit groeit bij elke start van `lokaal.sh` en elk scenario |

**Voorstel: B** [P]. **Besloten 2026-12-07: B.**. De weigeringen (`... geweigerd`) en het raadplegen schrijft de use case, zoals elders.

### BH7: welk doel krijgt beheer in R-005?

[F] R-005 eist een doel uit een gesloten lijst, met een grondslag: een bron uit het register of uitdrukkelijk een
eigen productregel. [F] Wat de bronnen zeggen: zie "Wat de bronnen zeggen" hierboven. Geen van de gelezen bronnen
noemt een doel voor het beheer van teams of voor back-up en herstel. Dit plan verzint er geen grondslag bij: elke
optie hieronder zet de grondslag als voorstel met een [Q] voor de privacy officer, zoals bij `werk verdelen`.

| Optie | Doelen | Voor | Tegen |
| --- | --- | --- | --- |
| A | Eén doel `beheer`, voor de beheerfunctie en de beheerscripts; voorgestelde grondslag B-020 art. 32 lid 1 en lid 4 | Eén code; de [Q] van de scripts is meteen weg | Twee verschillende redenen onder één code; een doel hoort te zeggen waarvoor (R-005) |
| B | Twee doelen: `toegang inrichten` (teams, lidmaatschappen en namen; voorgesteld B-020 art. 32 lid 1 onder b en lid 4) en `gegevens veiligstellen` (back-up en herstel; voorgesteld B-020 art. 32 lid 1 onder c) | Elk doel zegt waarvoor; de [Q] van de scripts is weg | De scripts veranderen: de naam van de back-up en de stand staan nu in het doel en moeten naar `handeling` of `object_id`; `oefen-herstel.sh` en `herstel.ts` toetsen op de tekst van nu |
| C | Eén doel `toegang inrichten` voor de beheerfunctie; de scripts houden hun [Q] | Klein; raakt de scripts niet | De [Q] in R-005 blijft open |

**Voorstel: B** [P]. **Besloten 2026-12-07: B.**, met de grondslag van beide doelen als [Q] tot de toetsing door de privacy officer. Bij B en C
past `toegang inrichten` alleen bij de rol `beheerder` en bij de actor `beheer` (de beheerrol); `gegevens
veiligstellen` alleen bij `beheer`. [Q] Ook voor de privacy officer: de namen van medewerkers zijn gegevens over
medewerkers, niet over cliënten. Valt dat onder dezelfde grondslag, of onder een andere (B-020 art. 6 lid 1)?

### BH8: wat als een lid weggaat terwijl er werk ligt, of als een team zonder teamleider komt?

[F] Toegang tot een melding volgt de toewijzing, niet het lidmaatschap (I3 in `verdelen.md`). Een consulent die
het team verlaat, houdt dus zijn meldingen, en de teamleider ziet ze nog in de teamwerkvoorraad.

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | Weigeren met 422 en een auditregel: een consulent met meldingen die niet `afgerond` zijn in dat team (eerst overdragen, R-010), en de laatste teamleider van een team | Geen werk zonder eigenaar; de teamwerkvoorraad blijft voor iemand zichtbaar | De beheerder moet wachten op de teamleider |
| B | Toestaan; de teamleider ziet de meldingen als "niet aan een consulent van jouw teams" (I9 in `verdelen.md`) | Geen volgorde nodig | Werk kan blijven liggen; een team zonder teamleider ziet niemand |
| C | Toestaan en het werk vanzelf terug naar het team (toewijzing leeg) | Niets blijft hangen | Een tweede manier van herverdelen, zonder teamleider en zonder reden (R-010) |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**. Hetzelfde voor een medewerker: alleen een lidmaatschap eindigt; de rij in `medewerker` blijft,
want zijn ID staat in de geschiedenis van toewijzingen en in de audit.

### BH9: hoe ziet de beheerder de teams?

| Optie | Route | Voor | Tegen |
| --- | --- | --- | --- |
| A | `GET /beheer/teams`: alle teams van de gemeente, met per team de leden (ID, naam, rol); `GET /beheer/medewerkers` voor de keuzelijst | Eén scherm, één aanroep; een gemeente heeft weinig teams [A] | Elke aanroep een auditregel per team en per medewerker |
| B | Per team een route `GET /beheer/teams/:team` | Kleinere antwoorden | Meer aanroepen; een 404 per onbekend team |

**Voorstel: A** [P]. **Besloten 2026-12-07: A.**. Het team-ID mag hier wel in de URL van de wijzigingen (`/beheer/teams/:team/...`): de
beheerder ziet alle teams van de gemeente, dus een 404 verraadt niets wat hij niet al mag zien.

### BH10: R-023, de nieuwe regel

[F] Akkoord 2026-12-07. De tekst hieronder staat sinds stap 1 in `regels.md`.

> **R-023 Beheer van teams en medewerkers (voorlopig)**
> - Bron: eigen productregel [P], geen wettelijke regel (R-022). Doel: R-005 na BH7. ADR-0035.
> - Een beheerder (rol `beheerder` in het token) maakt teams, hernoemt ze, voegt medewerkers toe met een
>   weergavenaam, wijzigt die naam, en voegt lidmaatschappen toe of beëindigt ze, alleen in de eigen gemeente.
> - Een team-ID maakt het systeem; een teamnaam is 1 tot 200 tekens.
> - Een lidmaatschap eindigt niet als de consulent in dat team meldingen heeft die niet zijn afgerond, en niet als
>   het team dan geen teamleider meer heeft (BH8).
> - Elke wijziging komt in de geschiedenis en in de audit; de stand van nu bepaalt de toegang (BH5, BH6).

**Besloten 2026-12-07:** de tekst zoals hierboven.

## Wat `scripts/lokaal.sh` en de testdrivers blijven doen

- [P] Ze blijven teams, lidmaatschappen en namen als beheerrol schrijven, buiten de API om. Het zijn testgegevens
  (B1); de scenario's en de demo hebben ze nodig voordat er een beheerder is.
- [P] Bij BH6 B laat elk van die wijzigingen voortaan een rij in de geschiedenis en een auditregel achter, met
  actortype `beheer` en de databaserol als actor. Aan hun code verandert niets.
- [A] Tests die het aantal auditregels over een team tellen (zoals in `mijn-teams.integratie.test.ts`), filteren op
  handeling en doel en blijven dus kloppen. Nalopen in stap 2.
- [P] `lokaal.sh` krijgt de testbeheerders `bram` en `lotte` in zijn lijst (een vers wachtwoord per start) en in de
  uitleg aan het eind. Een demomelding raakt niet aan beheer.
- [F] De testdrivers zijn van spoor 5 (`plan-vervolg-in-sporen.md`, "Gedeelde bestanden"). Dit spoor verandert ze
  niet; een nieuw scenario over beheer komt als concept in `docs/ontwerp/concept-specificaties/beheer.feature`
  (stap 6), en spoor 5 bouwt de laag eronder na goedkeuring.
  [F] Goedgekeurd op 2026-12-07 en verplaatst op 2026-12-08; spoor 5 bouwde de DSL, de drivers en de stappen op
  2026-12-08 (`tests/dsl/beheer.ts`, `tests/stappen/beheer.stappen.ts`).

## Stappen voor de bouw in golf 3

Na akkoord op dit plan en ADR-0035 (besloten 2026-12-07). Eén pull request per stap, in deze volgorde; `pnpm controle`
groen bij elke stap, en `pnpm controle:omgeving` bij stap 1 tot en met 5. Nummers: ADR-0035, R-023, migraties
`0026` en `0027` (rij "Migraties" in `plan-vervolg-in-sporen.md`: `0024` ging naar spoor 8, `0025` naar het bericht bij
het verslag).

1. **Regels, doelen, rol en realms.**
   - `docs/context/wmo-melding/regels.md`: R-005 (BH7) en R-023 (BH10).
   - `apps/api/src/wmo-melding/domain/doel.ts`, `rol-doel.ts` en `rol-doel.test.ts`: de nieuwe doelen, de rol
     `beheerder`.
   - `apps/api/src/authenticatie/token-controle.ts` en de test: `beheerder` met een rol van een medewerker of met
     `inwoner` is ongeldig (BH2 A).
   - `infra/keycloak/realms/vlietdorp.json` en `heuvelstad.json`: de rol en `bram` en `lotte`.
   - `scripts/ci/controleer-realms.mjs` en een geval in `scripts/ci/test-controles.sh`.
   - `scripts/lokaal.sh` (de testbeheerders) en de regel over de testgebruikers in `CLAUDE.md`.
2. **Migratie 0026: geschiedenis en trigger.**
   - `apps/api/src/database/migraties/0026-geschiedenis-teams.ts`, `migraties/index.ts`, `schema.ts`: per tabel een
     geschiedenis (BH5 B), de trigger (BH6 B; een functie van de beheerrol met `SECURITY DEFINER`, zodat geen andere
     rol de geschiedenis zelf schrijft), en een rij `beginstand` per bestaande rij. Up slaagt ook op een
     database die net uit een back-up is teruggezet, en neemt geen eigen transactie (LES-0014).
   - `apps/api/src/database/migratie-0026.integratie.test.ts`: elk pad schrijft geschiedenis en audit; de app-rol
     kan de geschiedenis niet wijzigen; een andere rol zonder actor faalt.
   - `apps/api/src/database/herstel.ts`, `scripts/ci/test-herstel-schema.sh`, `scripts/cluster/oefen-herstel.sh`:
     het terugzetten slaat de trigger over, en de audit groeit alleen (LES-0009, LES-0014); ook een back-up van vóór
     0026.
   - `docs/dreigingsmodel/verdelen.md`: T5, I7 en W8 bijgewerkt.
3. **Migratie 0027 en de rol `teambeheer_<gemeente>`.**
   - `apps/api/src/database/migraties/0027-rol-teambeheer.ts`: de grants (lezen, en schrijven op `team`, `teamlid`,
     `medewerker`; toevoegen aan `audit`); weigert als de rol ontbreekt, zoals 0017.
   - `infra/compose/init/01-gemeenten.sh`, `infra/k8s/base/basis/postgres.yaml`, `infra/k8s/base/platform/api.yaml`,
     `scripts/cluster/op.sh`: de rol en het wachtwoord (`TEAMBEHEER_<NAAM>_PASSWORD`).
   - `apps/api/src/gemeente/configuratie.ts`: een tweede verbinding per gemeente, alleen voor de beheerroutes.
   - `scripts/lokaal.sh` (`.env` aanvullen), `scripts/ci/test-omgeving.sh` (de rol komt niet bij een andere
     gemeente), `gemeente-scheiding.integratie.test.ts`.
   - ADR-0012: een aanvulling, zoals bij `kennisgever_<naam>`. Label `cluster` op de PR.
4. **De routes in de API.**
   - Een module `apps/api/src/beheer/` met `domain/` (de regels van R-023, zonder framework), `application/` (de use
     cases), `adapters/database/` en `adapters/http/`; registreren in `apps/api/src/app.module.ts`.
   - Routes (BH9 A): `GET /beheer/teams`, `GET /beheer/medewerkers`, `POST /beheer/teams`,
     `PUT /beheer/teams/:team/naam`, `POST /beheer/teams/:team/leden`, `POST /beheer/teams/:team/leden/beeindigen`,
     `POST /beheer/medewerkers` en `PUT /beheer/medewerkers/:medewerker/naam`.
   - Eerst de lock op het team (ADR-0033), dan de toetsen (BH8), dan de wijziging; de trigger schrijft geschiedenis
     en audit.
   - Tests: unittests per regel; controllertests met de echte guards (zonder token 401, een consulent, teamleider of
     inwoner 403 zonder auditregel); integratietests met een andere gemeente, twee transacties tegelijk
     (`pg_blocking_pids`, LES-0015), en de weigeringen met hun auditregel.
   - `apps/bff/src/app-soort.test.ts`: het portaal zet `/api/beheer/*` niet door.
   - `CLAUDE.md`: de regel met de routes.
5. **Het scherm in de werkplek.**
   - `apps/werkplek/src/BeheerScherm.tsx` met een componenttest, `App.tsx` (de route `/beheer`), `Kop.tsx` (de link
     Beheer bij de rol), `Doelbalk.tsx` (het doel van BH7), `apps/werkplek/src/voorbeelden/beheer.ts`.
   - `tests/schermenboek/werkplek/90-beheer.ts` en `tests/toegankelijkheid/werkplek/90-beheer.ts` (eigen bestanden,
     spelregel 10); de schermen in `docs/ontwerp/schermen/werkplek/`.
   - [F] `App.tsx` en de kop zijn in golf 3 van spoor 9 ("Gedeelde bestanden").
6. **Concept-specificatie en, bij BH7 B, de beheerscripts.**
   - `docs/ontwerp/concept-specificaties/beheer.feature` met een regel in de README daar; alleen Matthijs keurt goed
     en verplaatst (spelregel 8).
   - Bij BH7 B: `scripts/cluster/back-up.sh`, `apps/api/src/database/herstel.ts` en `scripts/cluster/oefen-herstel.sh`
     schrijven het doel `gegevens veiligstellen`; de naam en de stand gaan naar `handeling` of `object_id`.

## Buiten dit plan

- Accounts en rollen in Keycloak. [A] Wie die beheert, doet dat in Keycloak; Keycloak legt dat vast in zijn eigen
  gebeurtenissen, niet in de audit van de gemeente (`beheer.md`, BE-E2).
- Afwezigheid, verdeelregels en een team opheffen (BH3).
- De geschiedenis tonen aan een teamleider of beheerder (W3 in `verdelen.md`).
- Integriteit van de audit tegen de beheerrol (M6 in `werkvoorraad.md`): na de PoC.
