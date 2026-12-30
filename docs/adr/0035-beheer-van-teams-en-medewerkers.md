# ADR-0035: Beheer van teams en medewerkers: een rol beheerder, een geschiedenis en een trigger die elke wijziging audit

- Status: besloten
- Datum: 2026-12-05 (voorstel); besloten 2026-12-07
- Beslisser: Matthijs (besluit 12 in `docs/ontwerp/plan-vervolg-in-sporen.md`, 2026-12-05: er komt een
  beheerfunctie, eerst als plan en ADR). Op 2026-12-07 "alle voorstellen akkoord": het voorstel bij elke vraag BH1 tot
  en met BH10 in `docs/ontwerp/plan-beheer-teams-en-medewerkers.md` (BH1 A, BH2 A, BH3 A, BH4 A, BH5 B, BH6 B, BH7 B,
  BH8 A, BH9 A, BH10 de tekst van R-023 uit het plan), en dit besluit

## Context

Teams, lidmaatschappen en de namen van medewerkers staan in de database van de gemeente (ADR-0020, ADR-0034). De
app-rol mag ze alleen lezen. Vullen doen `scripts/lokaal.sh`, de database-driver van de acceptatietests en de
integratietests, als beheerrol, buiten de API om en zonder audit. [F]

Besluit B1 van 2026-11-14 (`docs/dreigingsmodel/verdelen.md`, T5 en W8): zo blijft het voorlopig, omdat het alleen
synthetische testgebruikers zijn; een beheerfunctie moet later elke wijziging auditen. Besluit 12 van 2026-12-05:
die beheerfunctie komt er. [F]

Een lidmaatschap is een toegangsgegeven. Het bepaalt wat een teamleider ziet (R-022), naar wie hij herverdeelt
(R-010) en aan wie de verdeelregel een melding geeft (R-009). Wie lidmaatschappen wijzigt, verschuift dus wie
meldingen te zien krijgt. [F]

Geen van de tabellen heeft een geschiedenis: wie op een datum lid was, of hoe een medewerker toen heette, is
niet terug te vinden (I7 in `verdelen.md`). De audit noemt alleen interne ID's. [F]

De Wmo regelt niet hoe een gemeente haar werk in teams organiseert (R-022, ADR-0027); art. 5.1.1 Wmo gaat over
gegevens van de cliënt en zijn omgeving, niet over medewerkers (B-001, gelezen 2026-12-05). De AVG eist dat de
verwerkingsverantwoordelijke kan aantonen dat hij de beginselen naleeft (B-020 art. 5 lid 2, art. 24 lid 1), en
dat wie onder zijn gezag toegang heeft, alleen in zijn opdracht verwerkt (art. 32 lid 4). Hoe dat in een systeem
moet, zegt de AVG niet. Dat elke wijziging in de audit komt, is een harde regel van dit project (`CLAUDE.md`,
LES-0009). [F]

## Opties

### Wie beheert

#### Optie A: een rol `beheerder` in de realm van elke gemeente

- Voor: één taak, één rol in het token, per gemeente gescheiden (ADR-0004, ADR-0014). [P]
- Tegen: een realmwijziging en een testgebruiker per gemeente erbij. [F]

#### Optie B: de teamleider beheert zijn eigen team

- Voor: geen nieuwe rol. [P]
- Tegen: de teamleider geeft zichzelf of een ander toegang (E1 in `verdelen.md` wordt groter); een nieuw team kan
  niemand maken. [P]

### Wie de geschiedenis en de auditregel schrijft

#### Optie A: de use case, in dezelfde transactie als de wijziging

- Voor: het patroon van de rest van de API; alles in TypeScript. [F]
- Tegen: alleen het pad via de API laat een spoor na. `lokaal.sh`, de testdrivers en de beheerrol schrijven nog
  steeds zonder audit; LES-0009 zegt dat de regel voor elk pad geldt. [F]

#### Optie B: een trigger in de database op `team`, `teamlid` en `medewerker`

- Voor: elk pad laat een rij in de geschiedenis en een auditregel na, ook de scripts en de testdrivers; vergeten
  kan niet. [P]
- Tegen: logica in SQL, met een eigen integratietest. Een herstel zet rijen terug en moet de trigger overslaan,
  anders schrijft het terugzetten zelf geschiedenis en audit (LES-0014). De audit groeit bij elke start van
  `lokaal.sh` en bij elk scenario dat een team maakt. [P]

### Hoe de geschiedenis blijft

#### Optie A: alleen de audit

- Voor: geen nieuwe tabel. [F]
- Tegen: de audit noemt geen namen en geen oude waarden; de stand op een datum is niet terug te vinden. [F]

#### Optie B: de stand blijft, met per tabel een geschiedenis waaraan alleen wordt toegevoegd

- Voor: zoals `toewijzing` naast `melding.toegewezen_aan` (ADR-0027); de bestaande code leest de stand zoals nu. [P]
- Tegen: stand en geschiedenis moeten samen wijzigen; dat dwingt de trigger af (hierboven, optie B). [P]

#### Optie C: alleen de geschiedenis, de stand afgeleid (zoals ADR-0029)

- Voor: niets verandert ongemerkt. [P]
- Tegen: elke query op teams en leden verandert (verdelen, de teamwerkvoorraad, herverdelen, `GET /mijn-teams`), en
  het herstel moet ermee om. [P]

### Met welke databaserol de beheerroutes schrijven

#### Optie A: de app-rol krijgt schrijfrechten op `team`, `teamlid` en `medewerker`

- Voor: geen nieuwe rol, geen wijziging aan compose, cluster of `.env`. [P]
- Tegen: elke use case met de app-rol kan dan teams wijzigen; de maatregel van T1 en T5 in `verdelen.md` ("de
  app-rol mag alleen lezen") vervalt. De trigger maakt het zichtbaar, niet onmogelijk. [P]

#### Optie B: een eigen rol `teambeheer_<gemeente>`, alleen voor de beheerroutes

- Voor: de app-rol blijft alleen lezen; minste rechten, zoals `kennisgever_<gemeente>` (ADR-0012, aanvulling
  2026-11-12). [P]
- Tegen: een wachtwoord per gemeente erbij (compose, cluster, `.env`), een tweede verbinding per gemeente in de
  API, en een lokaal volume van daarvoor moet weg (`pnpm infra:down`), zoals bij migratie 0017. [F]

#### Optie C: functies met `SECURITY DEFINER` van de beheerrol; de app-rol mag ze alleen aanroepen

- Voor: geen nieuwe rol; wijzigen kan alleen via de functie. [P]
- Tegen: de regels van R-023 komen in SQL in plaats van in `domain/`; zo'n functie draait met de rechten van de
  eigenaar, en een fout erin raakt alles. [P]

## Besluit

Besloten op 2026-12-07, met het voorstel bij elke vraag BH1 tot en met BH10 in het plan. De migratienummers zijn
bijgewerkt: `0025` ging naar het bericht bij het verslag (#391), dus dit besluit gebruikt `0026` en `0027`.

- **De rol** `beheerder` in de realm van elke gemeente (optie A; BH1). Een token met `beheerder` en `consulent`,
  `teamleider` of `inwoner` is ongeldig (401), zoals een token met `inwoner` en een rol van een medewerker
  (ADR-0025; BH2). `controleer-realms.mjs` bewaakt dat geen testgebruiker zo'n combinatie heeft.
- **Wat te wijzigen is** (BH3): teams aanmaken en hernoemen; medewerkers toevoegen met ID en weergavenaam, en hun
  naam wijzigen (BH4: het ID van het account, getoetst op de vorm); lidmaatschappen toevoegen en beëindigen. Niet:
  een team opheffen, afwezigheid, verdeelregels, accounts en rollen in Keycloak. Sinds 2026-12-25 legt de teamleider afwezigheid vast (ADR-0027).
- **De stand en de geschiedenis** (optie B; BH5): `team`, `teamlid` en `medewerker` blijven de stand van nu.
  Migratie 0026 maakt per tabel een geschiedenis waaraan alleen wordt toegevoegd, met tijdstip, actor, actortype,
  soort wijziging en de waarden erna, en één rij `beginstand` per bestaande rij. Toegang volgt altijd uit de stand
  van nu; een peildatum (ADR-0015) geeft nooit toegang via een lidmaatschap van vroeger.
- **De trigger** (optie B): bij elke insert, update of delete op die drie tabellen schrijft de database een rij in
  de geschiedenis en een auditregel. Actor en doel komen uit een instelling van de transactie, die de beheerroutes
  zetten. Zonder die instelling: voor de beheerrol `current_user` met actortype `beheer`; voor elke andere rol een
  fout, zodat niets ongemerkt verandert. De triggerfunctie is van de beheerrol en draait met haar rechten
  (`SECURITY DEFINER`); geen andere rol mag de geschiedenis zelf schrijven of wijzigen. Een herstel slaat de
  trigger over, en alleen de beheerrol kan dat. De weigeringen en het raadplegen schrijft de use case, zoals
  elders.
- **De databaserol** `teambeheer_<gemeente>` (optie B), met migratie 0027: lezen, schrijven op `team`, `teamlid` en
  `medewerker`, en toevoegen aan `audit`. Alleen de beheerroutes gebruiken die verbinding. De app-rol blijft deze
  tabellen alleen lezen.
- **Routes** (BH9): `GET /beheer/teams`, `GET /beheer/medewerkers`, `POST /beheer/teams`,
  `PUT /beheer/teams/:team/naam`, `POST /beheer/teams/:team/leden`, `POST /beheer/teams/:team/leden/beeindigen`,
  `POST /beheer/medewerkers` en `PUT /beheer/medewerkers/:medewerker/naam`.
  - Zonder de rol `beheerder`: 403 zonder auditregel, zoals de teamwerkvoorraad (T6). Een vormfout: 400 zonder
    auditregel (ADR-0020, aanvulling 2026-11-13). Een onbekend team of een onbekende medewerker: 404, een fout in
    de inhoud: 422, beide met een auditregel `<handeling> geweigerd`.
  - Een lidmaatschap eindigt niet als de consulent in dat team meldingen heeft die niet zijn afgerond, en niet als
    het team dan geen teamleider meer heeft: 422 met een vaste `reden` (BH8; ADR-0028, aanvulling 2026-12-04).
  - Eerst de lock op het team (ADR-0033), dan de toetsen, dan de wijziging.
  - Lezen: een auditregel `raadplegen` per team en per medewerker in het antwoord.
  - De BFF van de werkplek zet de routes door, die van het portaal niet.
- **Het doel** (BH7, R-005): `toegang inrichten` voor de beheerfunctie, en `gegevens veiligstellen` voor back-up en
  herstel; de grondslag van beide is een voorstel (B-020 art. 32) met een [Q] voor de privacy officer, zoals bij
  `werk verdelen`.
- **De regel** R-023 (BH10), in `regels.md` na het akkoord.
- **Testgegevens:** `lokaal.sh` en de testdrivers blijven als beheerrol schrijven; door de trigger laat elke
  wijziging nu een spoor na. Hun code verandert niet.

## Gevolgen

- Positief: een gemeente richt haar teams zelf in; elke wijziging, langs welk pad ook, staat in de geschiedenis en
  in de audit (T5 en W8 in `verdelen.md`). Wie op een datum lid was, is terug te vinden (I7).
- Positief: de app-rol blijft deze tabellen alleen lezen; een fout in een andere use case kan teams niet
  wijzigen.
- Positief: geen nieuwe dependency.
- Negatief: een tweede databaserol per gemeente, met een wachtwoord in compose, cluster en `.env`. Een lokaal volume
  van vóór migratie 0027 moet weg (`pnpm infra:down`). [F]
- Negatief: logica in een trigger, buiten TypeScript. Het herstel moet de trigger overslaan, en `oefen-herstel.sh`
  en `test-herstel-schema.sh` moeten dat toetsen, ook met een back-up van vóór 0026 (LES-0014). [P]
- Negatief: de audit groeit bij elke start van `lokaal.sh` en bij elk scenario dat een team maakt. [A] Tests die
  auditregels over een team tellen, filteren op handeling; na te lopen bij de bouw.
- Negatief: een beheerder die ook consulent of teamleider wil zijn, heeft twee accounts nodig (BH2). [P]
- Negatief: accounts en rollen in Keycloak blijven buiten de audit van de gemeente (`beheer.md`, BE-E2). [A]
- Omkeerbaarheid: gemiddeld. De rol, de routes en het scherm zijn nieuw en weg te halen. De geschiedenis groeit
  alleen; weggooien kan niet zonder verlies. De trigger weghalen kost een migratie, en dan schrijven de scripts weer
  zonder spoor.

## Uitwerking bij de bouw (2026-12-07, stap 2: migratie 0026)

Binnen het besluit; geen nieuwe keuze die het akkoord raakt, wel preciezer dan hierboven. [F] gebouwd in
`apps/api/src/database/migraties/0026-geschiedenis-teams.ts`, getest in `migratie-0026.integratie.test.ts`.

- **Twee functies in plaats van één.** In een functie met `SECURITY DEFINER` is `current_user` de eigenaar, niet de
  rol die wijzigt; dan kan de trigger "de beheerrol" en "een andere rol" niet uit elkaar houden. Daarom draait de
  trigger zelf (`teambeheer_vastleggen`) met de rechten van wie wijzigt en bepaalt hij actor, actortype en doel. Hij
  roept `teambeheer_schrijven` aan: van de beheerrol, met `SECURITY DEFINER`, de enige die de geschiedenis en de
  auditregel schrijft. Die werkt alleen binnen een trigger (`pg_trigger_depth`), toetst dat de stand klopt met wat ze
  vastlegt, en geen rol heeft `EXECUTE` (ook `PUBLIC` niet). De rol `teambeheer_<gemeente>` krijgt dat in migratie
  0027. [P]
- **De beheerrol** is de eigenaar van de tabel: `current_user` gelijk aan de eigenaar, zonder actor in de transactie.
- **De auditregel**: handeling `toevoegen`, `wijzigen` of `verwijderen`; objecttype `team`, `teamlid` of
  `medewerker`; object het ID van het team of de medewerker (bij `teamlid` het team; wie en met welke rol staat in de
  geschiedenis). Doel altijd `toegang inrichten`; een ander doel in de transactie is een fout. [P]
- **Een sleutel verandert niet** (`team.id`, `medewerker.id`, de drie kolommen van `teamlid`): verwijderen en
  toevoegen, zodat de geschiedenis per sleutel klopt. Een update zonder verschil legt niets vast. [P]
- **Legen** (`TRUNCATE`) van de drie tabellen weigert een trigger: dat zou geen rij-trigger afvuren. Op de
  geschiedenis weigert een trigger wijzigen, verwijderen en legen, ook voor de beheerrol. [P]
- **De beginstand** krijgt geen auditregel: het is geen wijziging, en binnen een herstel zou een auditregel van de
  migratie een ID kunnen nemen dat een bewaarde regel van na de back-up nodig heeft. [P]
- **Het herstel slaat de trigger over** zonder eigen code: `pg_dump` zet triggers na de gegevens, dus het terugzetten
  vuurt hem niet af. Getoetst in `test-herstel-schema.sh` (geval 6) en `oefen-herstel.sh`. [F]

## Uitwerking bij de bouw (2026-12-07, stap 4: de routes)

Binnen het besluit. [F] gebouwd in `apps/api/src/beheer/` (`domain/`, `application/`, `adapters/`), met een eigen
verbinding per gemeente als `teambeheer_<gemeente>` (`TEAMBEHEER_DATABASES` in `beheer.module.ts`).

- **Redenen van een 422** [P]: `naam ongeldig`, `al lid`, `geen lid`, `medewerker bestaat al`, `nog werk in dit team`
  en `laatste teamleider` (`BEHEERFOUTEN` in `domain/beheer.ts`), als vaste waarde `reden` naast de zin (ADR-0028,
  aanvulling 2026-12-04).
- **Handelingen in de audit** [P]: `raadplegen` (per team en per medewerker in een antwoord) en bij een weigering of
  "bezet" `<handeling> geweigerd` en `<handeling> bezet`, met als handeling `team aanmaken`, `team hernoemen`,
  `lid toevoegen`, `lidmaatschap beeindigen`, `medewerker toevoegen` en `naam wijzigen`. De wijziging zelf schrijft de
  trigger (`toevoegen`, `wijzigen`, `verwijderen`).
- **Locks**: op het team dezelfde advisory lock als verdelen, herverdelen en overdragen; bij een medewerker een lock op
  het ID, zodat twee keer tegelijk toevoegen 422 geeft en geen 500 (LES-0015). [F]
- **Vorm aan de grens** (400 zonder auditregel): een team-ID als in migratie 0023, een medewerker-ID als UUID in
  kleine letters (BH4), een rol `consulent` of `teamleider`, geen extra velden. Een lege naam is een fout in de inhoud
  (422 met een auditregel). [P]
- **Statuscodes** [P]: `POST /beheer/teams` en `POST /beheer/medewerkers` 201 met het nieuwe team of de nieuwe
  medewerker; de andere wijzigingen 200 met het team of de medewerker erna.

## Uitwerking bij de bouw (2026-12-07, stap 6: back-up en herstel)

Binnen het besluit (BH7 B). [F] `scripts/cluster/back-up.sh` en `apps/api/src/database/herstel.ts` schrijven het doel
`gegevens veiligstellen`. De naam van de back-up en de stand gaan naar de handeling (besloten door Matthijs,
2026-12-07): `back-up naar <naam>, stand
<migratie>` en `herstel uit <naam>, stand <migratie>[, daarna gemigreerd tot <migratie>]`, met objecttype `database` en
als object de database van de gemeente, zoals ervoor. Niet naar het object: dat blijft de database, zodat elke regel
over dezelfde database hetzelfde object heeft. De regels per bericht en per getoonde persoon (KG9) houden hun handeling
en krijgen hetzelfde doel.

- De back-up had de handeling `raadplegen` en het herstel `wijzigen`; die woorden staan nu niet meer los in de
  handeling. [A] Niemand zoekt op `raadplegen` bij objecttype `database`: wie zag mijn gegevens (R-024) toont een regel
  op de database niet (`isGetoond`), en de scripts zoeken op de handeling met de naam.
- Auditregels van vóór deze stap houden het oude doel; de audit groeit alleen. `tekstVoorDoel` (R-024) kent de oude
  teksten nog.
- Getest in `scripts/ci/test-herstel-schema.sh`, `scripts/ci/test-herstel-audit.sh` en `scripts/cluster/oefen-herstel.sh`.

## Aanvulling (2026-12-23, toegang na een herstel)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 (AUD-005; ADR-0021, aanvulling van dezelfde dag).
- Het terugzetten zelf slaat de trigger nog steeds over: de geschiedenis staat zoals in de back-up. Daarna beëindigt het herstel elk
  lidmaatschap dat er vlak vóór het herstel niet meer was. Dat gaat gewoon via de trigger: een rij `verwijderen` in de geschiedenis en
  een auditregel, met actortype `beheer` en het doel `toegang inrichten`. Wie het lidmaatschap de eerste keer beëindigde en wanneer,
  staat in de auditregel van toen, die blijft.
- Een lidmaatschap van na de back-up komt niet vanzelf terug. De uitvoer noemt team, medewerker en rol, zodat de beheerder het
  opnieuw toevoegt, en elk team dat door het herstel geen teamleider meer heeft. Per getoond team een auditregel `raadplegen`.
- [F] De regel "een team houdt een teamleider" (R-023) geldt voor de beheerroutes, niet voor het herstel: dat laat liever een team
  zonder teamleider achter dan een teamleider met toegang die was ingetrokken.

## Aanvulling (2026-12-24, ooit ingelogd)

- Status: besloten. Akkoord van Matthijs op 2026-12-24, "Ja, alle zes" (AUD-018).
- `GET /beheer/teams` en `GET /beheer/medewerkers` geven bij elk lid en elke medewerker één veld meer: `ingelogd`, of er ooit met het
  account is ingelogd. Zonder tijdstip: dat is voor het inrichten niet nodig. De rol `teambeheer_<gemeente>` mag de tabel
  `ooit_ingelogd` alleen lezen (migratie 0070; ADR-0027, aanvulling van dezelfde dag).
- Een typefout in een ID (BH4) valt zo op. Het blijft mogelijk om zo iemand lid te maken: een nieuwe collega heeft ook nog niet
  ingelogd.

## Aanvulling (2026-12-25): welk team nieuwe zaken krijgt (AUD-017)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- De beheerder kiest per domein één team dat nieuwe zaken krijgt: `POST /beheer/teams/:team/nieuwe-zaken`. Hij wijst het nieuwe team aan; er is
  dus altijd precies één. Zaken die er al zijn, blijven waar ze zijn. De lijst van teams zegt per team of het nieuwe zaken krijgt.
- **Waar het staat**: `gemeente_instelling.wmo_team` (nieuw, migratie 0075, begint bij het standaardteam) en `jeugdteam` (migratie 0045).
- **Alleen een team met een teamleider** [P]. Zonder teamleider ziet niemand wat er binnenkomt. De laatste teamleider kan niet weg (BH8), dus
  daarna blijft het kloppen.
- **Jeugd aanzetten kan niet via deze keuze** [P]. Een leeg `jeugdteam` betekent dat Jeugd uit staat; er hoort meer bij, zoals producten en een
  mandaat.
- **Het doel** is `inrichting beheren` en niet `toegang inrichten`: de keuze zegt waar zaken binnenkomen, niet wie bij welke zaak mag. De rol
  `beheerder` krijgt dat doel erbij, voor het team van nieuwe zaken en het bekijken van de inrichting (aanvulling 2026-12-25 hieronder). Sinds ADR-0052 ook voor
  wat de gemeente zelf wijzigt.
- **De rechten**: `teambeheer_<gemeente>` leest en wijzigt precies die twee kolommen van de instelling. De triggers van ADR-0051 leggen de
  wijziging vast; daarvoor mag de rol hun schrijffunctie uitvoeren, die alleen binnen een trigger werkt. De geschiedenis zelf blijft dicht.
- **Na een herstel uit een back-up**:
  - Een zaak ligt bij het team dat haar vlak ervoor had, net als bij de consulent (aanvulling 2026-12-23).
  - Bestond dat team nog niet in de back-up, dan komt het terug zonder leden. De beheerder krijgt het op de lijst.
  - Weet de database niet meer naar welk team een zaak ging, dan komt ze bij een nieuw team zonder leden: "Na herstel: team nagaan". Zo houdt het
    oude team geen toegang. De beheerder wijst een teamleider aan, en die draagt de zaak over. Heeft het team van een eerder herstel al leden, dan
    komt er een nieuw team met een volgnummer: wie de vorige zaken mag verdelen, krijgt er niet vanzelf andere bij.
  - Welk team nieuwe zaken krijgt, gaat terug naar de keuze in de back-up, zoals de rest van de inrichting.
- **Omkeerbaarheid**: hoog zolang niemand een ander team koos. Daarna weigert migratie 0075 terug te gaan, want de keuze zou verdwijnen. [F]

## Aanvulling (2026-12-25): een pagina per team, met de laatste wijzigingen (AUD-075)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- `/beheer` toont de teams als lijst met een zoekveld. Elk team heeft een eigen pagina, `/beheer/teams/:team`, met de leden, de formulieren en de
  laatste wijzigingen.
- **De route**: `GET /beheer/teams/:team` geeft het team en hoogstens twintig wijzigingen: wie, wanneer en wat. Het doel is `toegang inrichten`.
- **De audit**: twee regels op het team, `raadplegen` en `geschiedenis raadplegen`. De tweede zegt dat iemand zag wat collega's deden.
- **De rechten**: `teambeheer_<gemeente>` leest de view `teamwijziging` (migratie 0077) en niet de geschiedenis zelf. De view geeft uit de geschiedenis
  van de inrichting (ADR-0051) alleen de keuze welk team nieuwe zaken krijgt. De app-rol krijgt niets.
- **De volgorde**: de laatste wijziging eerst. Wat in één transactie veranderde, heeft hetzelfde tijdstip. Dan staat het team vóór zijn leden en vóór de
  keuze voor nieuwe zaken, en telt daarbinnen het nummer in de geschiedenis. [P]
- **Wat er niet in staat** [P]: wijzigingen van vóór de geschiedenis, en andere namen van een medewerker. Van een lid staat de naam van nu er, en
  zonder bekende naam het ID.
- De namen van collega's staan nu ook bij wat ze wijzigden. Dat is een gegeven over medewerkers (ADR-0034); de grondslag hoort bij BE-A2 in het
  dreigingsmodel en de bewaartermijn bij BE-A5. [Q]
- **Omkeerbaarheid**: hoog. Migratie 0077 terugdraaien haalt alleen de view weg. [F]

## Aanvulling (2026-12-25): de inrichting bekijken (AUD-014)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- De beheerder ziet op `/beheer/inrichting` hoe de eigen gemeente is ingericht: de toets, wie ondertekent, de voorzieningen, de producten, de
  aanbieders, de bewaartermijnen en de verdeelregels, met per onderdeel de datum van de laatste wijziging. Alleen om te lezen.
- **De route**: `GET /beheer/inrichting`, met het doel `inrichting beheren`. De rol `beheerder` had dat doel al voor de keuze van het team (AUD-017).
- **De audit**: één regel `raadplegen` op de inrichting, en één op elk team met een verdeelregel op wijk. Daar staat welke collega welke wijk heeft.
  De tweede verviel op 2026-12-29: een wijk hoort nu bij een team, en de namen staan niet meer op deze pagina (R-082; ADR-0027).
- **De rechten**: `teambeheer_<gemeente>` leest de acht tabellen met inrichting, en de view uit ADR-0051 (aanvulling van dezelfde dag). Wijzigen mag
  ze er nog steeds maar twee kolommen van (AUD-017). Het voorstel zei "Datamodel: Nee"; er komt geen tabel of kolom bij, maar wel migratie 0078
  voor de rechten en de view. [F]
- **Wat er niet op staat** [P]: welk team nieuwe zaken krijgt (dat staat bij de teams), en of Jeugd aan staat.
- **Zelf wijzigen** komt later. Dat vraagt eerst een besluit over wie een wijziging goedkeurt.
- **Omkeerbaarheid**: hoog. Migratie 0078 terugdraaien haalt de view en de leesrechten weg. [F]

## Aanvulling 2026-12-29: `beheerder` mag samen met `goedkeurder` (BH2)

BH2 A zei: wie de rol `beheerder` heeft, heeft geen andere rol. Sinds ADR-0052, aanvulling 2026-12-29, deel 4, is daar één uitzondering op: de rol `goedkeurder` (R-079 van
wmo-melding). Twee beheerders kunnen zo elkaars voorstellen beoordelen, en nooit het eigen. Met een rol van een medewerker of `inwoner` blijft een token met `beheerder` ongeldig, en
met `goedkeurder` ook. Akkoord van Matthijs op 2026-12-29 op het plan voor stap 4.

## Aanvulling 2026-12-29: beheer op rol en doel, zonder toewijzing (#416)

- `.claude/rules/security.md` eist "rol en toewijzing en doel", en zonder toewijzing alleen waar een ADR dat besluit. Dit ADR besloot het met BH9 A, maar noemde het
  niet als afwijking. Er verandert niets aan wie wat mag.
- [F] De routes onder `/beheer/` toetsen de rol (`beheerder`, of `goedkeurder` bij het beoordelen van een voorstel) en het doel (`eisBeheerder` in `beheerhandeling.ts`). Een
  toewijzing is er niet: beheer gaat over teams, medewerkers en de inrichting, en die wijst niemand toe. Het doel ligt vast per route, dus in de praktijk beslist de rol, zoals bij het
  contactmoment (ADR-0032).
- [F] De reikwijdte is de gemeente uit het token: een beheerder ziet en wijzigt alle teams van de eigen gemeente, en niets van een andere.
- Wat ertegenover staat: de rol geeft geen toegang tot zaken, gaat niet samen met een rol van een medewerker (BH2), en elke wijziging staat met de beheerder in de geschiedenis en in
  de audit.
- [Q] Hoort een beheerder alleen bij bepaalde teams of afdelingen zodra een gemeente er meer heeft? Nu niet [P]; de vraag staat als BE-A7 in `docs/dreigingsmodel/beheer.md`.
