# ADR-0042: Jeugd als eigen context, met eigen rollen, doelen en teams

- Status: besloten
- Datum: 2026-12-22
- Beslisser: Matthijs (akkoord op 2026-12-22). Dit ADR werkt JB2 en JB3 uit `docs/ontwerp/plan-jeugd-als-tweede-domein.md`
  uit tot wat er in de code en de database verandert.

## Context

Jeugd wordt het tweede domein. De vraag is waar de grens loopt, en wat er in het gedeelde deel moet veranderen zodat twee
domeinen naast elkaar kunnen bestaan zonder elkaar te zien (R-041, R-046).

- [F] De zaak ís nu een `melding`. `taak`, `document`, `aanvraag` en `toewijzing_aanbieder` verwijzen er verplicht naar
  (`apps/api/src/database/schema.ts`).
- [F] Rollen en doelen staan in `wmo-melding/domain/rol-doel.ts` en `doel.ts`, en `audit/audittrail.ts` leest de doelen
  daar. `toetser` en `besluitvormer` gelden voor de hele gemeente, los van een team.
- [F] Een rol staat op meer plekken dan de routes: de realms, `MEDEWERKERSROLLEN` in `authenticatie/token-controle.ts`,
  `scripts/ci/controleer-realms.mjs` en `GET /ik`, waar de BFF bij het inloggen op toetst (LES-0019).
- [F] `team` heeft geen domein. De beheerder kan een lid niet verwijderen als hij nog werk heeft, maar die telling kent
  alleen meldingen (`beheer/adapters/database/beheer-opslag.ts`).
- [F] Het vernietigen van een Wmo-zaak verwijdert een persoon als geen Wmo-tabel meer naar hem wijst
  (`verwijderPersoonZonderZaak` in `archief/adapters/database/vernietig-opslag.ts`). Wijst een Jeugdtabel met een
  verwijzende sleutel naar die persoon, dan mislukt de hele vernietiging.
- [F] P6 en P7 (`docs/context/wmo-melding/besluiten-personen-en-doelen.md`): rollen splitsen per domein zodra er een tweede is,
  en over de grens standaard niets.

## Opties

### 1. Waar staat een Jeugdzaak?

#### Optie 1A: een eigen module `apps/api/src/jeugd/` met eigen tabellen
- Voor: een vergeten filter in een Wmo-query kan geen Jeugdzaak tonen, want die staat er niet. [F]
- Voor: eigen termijn, betrokkenen, stand en eindpunt, zonder uitzonderingen in de Wmo-code. [P]
- Tegen: wat hetzelfde lijkt (taken, oppakken, versies) wordt eerst dubbel geschreven. [F]

#### Optie 1B: `melding` met een kolom `domein`
- Voor: taken, documenten en berichten werken meteen. [P]
- Tegen: elke bestaande query moet erop filteren, en één vergeten filter is een lek. Checks en verplichte kolommen van de Wmo
  gelden dan ook voor Jeugd. [F]

#### Optie 1C: een gemeenschappelijke tabel `zaak` boven beide
- Voor: taken en documenten wijzen naar één plek. [P]
- Tegen: verbouwt de hele Wmo voordat er een tweede werkend domein is; de opdracht vraagt juist dat niet te doen. [F]

### 2. Hoe scheiden we de medewerkers?

#### Optie 2A: eigen rollen, `jeugdconsulent`, `jeugdteamleider` en `jeugdbesluitvormer`
- Voor: dicht vanaf het begin; geen bestaande route laat een Jeugdrol toe. [F]
- Tegen: drie rollen erbij op alle plekken die rollen kennen; bij een derde domein weer. [F]

#### Optie 2B: dezelfde rollen, met het domein uit het team
- Voor: geen nieuwe rollen in Keycloak. [P]
- Tegen: `besluitvormer` hangt niet aan een team, dus die ziet dan beide tot elke query is aangepast. [F]

### 3. Waar staan de doelen?

#### Optie 3A: elk domein zijn eigen lijst; het gedeelde deel telt ze op
Een nieuwe map `apps/api/src/autorisatie/` met het type `Doel` en de toets rol en doel. Elk domein levert zijn doelen met
grondslag, en welke rol ze mag gebruiken. Het domein volgt uit het doel.
- Voor: `audit` hangt niet meer aan de Wmo, en Jeugd evenmin. [P]
- Tegen: verplaatst code die elke use case gebruikt; de namen blijven gelijk, zodat alleen imports veranderen. [P]

#### Optie 3B: de Jeugddoelen toevoegen aan de lijst van `wmo-melding`
- Voor: het kleinst. [F]
- Tegen: Jeugd importeert dan Wmo-domeincode, en dat mag niet. [F]

### 4. Hoe weet het gedeelde deel van een ander domein?

#### Optie 4A: een poort per vraag, waarvoor elk domein een adapter levert
Twee vragen in J2: "wijst er bij jou nog iets naar deze persoon?" (voor het vernietigen, binnen dezelfde transactie) en
"heeft deze medewerker nog werk in dit team?" (voor beheer).
- Voor: het gedeelde deel noemt geen tabellen van een domein. Een nieuw domein levert een adapter. [P]
- Voor: het antwoord is ja of nee; wie het vraagt, leert niet welk domein het is. [P]
- Tegen: een vergeten adapter telt niet mee. Een test eist dat elke tabel met een verwijzing naar `persoon` in een adapter
  staat. [P]

#### Optie 4B: de Jeugdtabellen toevoegen aan de bestaande SQL
- Voor: twee regels per plek. [F]
- Tegen: `archief` en `beheer` groeien met elk domein mee, en zonder test vergeet je er een. [F]

## Besluit

**Besloten: 1A, 2A, 3A en 4A.**

- Jeugd krijgt een eigen module, eigen tabellen met het voorvoegsel `jeugd`, en eigen routes onder `/jeugd` en
  `/portaal/jeugd`. Een test bewaakt dat `jeugd` niets uit `wmo-*` importeert en geen Wmo-tabel in SQL noemt, en andersom.
- Wat nu in `wmo-melding` staat maar niet van de Wmo is, verhuist als Jeugd het nodig heeft: de kalender, de feestdagen, de
  doelen, de toets rol en doel, en het wachten op een lock. Zonder ander gedrag, in een eigen commit.
- `team` krijgt een kolom `domein` met de standaard `wmo`. Een lid van een Jeugdteam kan alleen een Jeugdrol in dat team hebben.
- Er komt geen tabel `zaak`. Na J6 leggen we de use cases van beide domeinen naast elkaar en meten we wat echt gelijk is.

## Gevolgen

- Positief: de scheiding rust op tabellen, rollen en modules en niet op een filter per query.
- Positief: `audit` en `beheer` worden los van de Wmo. Voor `archief` geldt dat alleen voor de termijn en voor de vraag of een persoon nog in gebruik is. De
  vernietigingslijst en het vernietigen kennen nog alleen Wmo-zaken (J9 hieronder). Tot 2026-12-24 stond hier dat ook `archief` los van de Wmo werd (AUD-037).
- Negatief: dubbele code voor taken, oppakken en versies. Het bewijsrapport telt hoeveel.
- Negatief: J2 raakt veel Wmo-bestanden (imports). De Wmo-tests veranderen niet in verwachting; dat is de toets.
- Negatief: de uitvoer van het vernietigen telt verwijderde personen. Bij een run van één zaak is dus te zien dat iemand bleef,
  niet waarom. [P] Dat accepteren we: een tweede Wmo-zaak of een contactmoment geeft hetzelfde beeld.
- Omkeerbaarheid: goed tot J3 (geen gegevens). Daarna is 1A naar 1C een migratie van echte rijen.

## Uitgewerkt in J2 (2026-12-22)

- Optie 3A: `apps/api/src/autorisatie/domain/` telt de gedeelde doelen en die van elk domein op; die van de Wmo staan in
  `wmo-melding/domain/wmo-doelen.ts`. De lijst en de rollen zijn gelijk gebleven.
- Optie 4A: `archief/adapters/database/persoon-in-gebruik.ts` vraagt elk domein of het de persoon nog kent, en
  `beheer-opslag.ts` telt het open werk per domein. Een integratietest legt de kolommen naast elke verwijzing naar `persoon`.
- `team.domein` in migratie 0044. [P] Een trigger weigert elke wijziging van het domein, voor elke rol. De geschiedenis van teams
  legt het domein daarom niet apart vast.
- De grens tussen de domeinen: `apps/api/src/domeingrenzen.test.ts`, op imports en op namen van tabellen.
  Sinds 2026-12-24 (AUD-052) moet elke map onder `src` en elke tabel zijn ingedeeld, telt elke tabelnaam in een `sql`-template,
  en gelden de lagen voor elke module. Een nieuw domein dat niet is ingedeeld, laat de test falen.
- [P] De kalender, de feestdagen en het wachten op een lock verhuizen pas in J3, als Jeugd ze gebruikt.
- [P] Dat een lid van een Jeugdteam alleen een Jeugdrol heeft, komt in J4 met de rollen zelf. Tot dan kan alleen de beheerrol
  een Jeugdteam maken.

## Uitgewerkt in J3 (2026-12-22)

- Optie 1A: `apps/api/src/jeugd/` met de tabellen `jeugdaanvraag`, `jeugdbetrokkenheid` en `jeugdbevoegdheid` (migratie 0045) en
  de routes onder `/portaal/jeugd`. Het Jeugdteam van een gemeente staat in `gemeente_instelling.jeugdteam`.
- Verhuisd zonder een Wmo-test aan te passen: de kalender en de feestdagen naar `kalender/`, het wachten op een lock naar
  `database/`, en de inwoner en het koppelen op BSN naar `personen/`.
- Wmo en Jeugd delen één `persoon` per BSN. `apps/api/src/wmo-en-jeugd.integratie.test.ts` toetst dat op een echte database, ook als
  beide domeinen dezelfde persoon tegelijk aanmaken.
- Dat een Jeugdteam het domein `jeugd` heeft, toetst nu alleen de adapter. [P] J4 dwingt het af waar een mens het kan instellen.
- In het cluster is nog geen Jeugdteam ingesteld: aanvragen geeft daar 422, tot een test of een demo het instelt.

## Uitgewerkt in J4 (2026-12-22)

- Optie 2A: de rollen `jeugdconsulent`, `jeugdteamleider` en `jeugdbesluitvormer` staan in de realms, de tokencontrole en
  `GET /ik`. Elke Jeugdrol heeft alleen doelen van Jeugd. Een Wmo-rol kreeg er niets bij.
- Een rol past bij het domein van het team. Het beheer weigert een andere (422 `rol past niet bij het team`), en migratie 0046 doet dat
  ook in de database, voor elke rol. Een aanvraag kan alleen bij een Jeugdteam liggen.
- [P] De beheerder kiest het domein bij het aanmaken van een team; zonder keuze is het de Wmo. Daarna verandert het niet.
- De routes `GET /jeugd/werkvoorraad`, `GET /jeugd/teams` en die onder `/jeugd/aanvragen/:id`. Op één aanvraag geeft elke weigering
  dezelfde 404 met een auditregel.
- [P] Geen gezamenlijke lijst. Wie in beide domeinen werkt, wisselt in de kop van de werkplek; het doel erboven wisselt mee.
- Gedeeld met de Wmo: het formulier om te herverdelen, de berichten na afloop, de redenen (R-010), het wachten op een lock en de toets
  "de lijst was verouderd" (409). Niet gedeeld: de tabellen, de routes, de use cases en de stand.
- [P] Een heel team overdragen (R-010) en afwezigheid zijn voor Jeugd niet gebouwd; R-041 vraagt er niet om. Sinds 2026-12-25 kan het werk van
  één consulent wel in één keer over (AUD-069; ADR-0027).

## Uitgewerkt in J6 (2026-12-22)

- Optie 2A: `jeugdbesluitvormer` ziet alleen wat is aangeboden, op `GET /jeugd/besluiten`. Een `besluitvormer` van de Wmo ziet dat niet, en andersom.
- [P] Besloten door Matthijs op 2026-12-23: de jeugdbesluitvormer werkt op rol en doel, zonder toewijzing, zoals de besluitvormer van de Wmo
  (ADR-0037, optie 3A). Hij ziet wat nu ter vaststelling ligt, van de hele gemeente, en verder niets. Elke inzage en elke weigering op een
  nummer schrijft een auditregel. Niet gekozen: alleen besluiten van het eigen team. Zo werkte het al sinds J6; het stond er niet (#545,
  punt 6).
- Gedeeld gemaakt; van de Wmo-tests veranderde de opzet, geen verwachting: de kennisgever (`kennisgeving/`), de lijst met berichten in het portaal
  (`berichten/`) en de weergave van een besluittekst in het portaal. Elk domein levert de bron.
- Use cases naast elkaar gelegd (O6 in het plan): de opzet is gelijk, letterlijk gelijk zijn 9 van 139, 12 van 203 en 30 van 204 regels. [P] Er komt
  dus geen gedeelde besluitvorming en geen tabel `zaak`.
- De functie en het mandaatbesluit voor de ondertekening waren hier nog gedeeld met de Wmo. Sinds 2026-12-24 heeft Jeugd eigen velden (aanvulling
  onderaan).

## Uitgewerkt in J9 (2026-12-22)

- `bewaarcategorie` heeft een kolom `domein` en is uniek per domein en resultaat (migratie 0053). Archief kent de categorieën per domein; Jeugd leest
  alleen de eigen. De rekenregel van R-034 is gedeeld en niet veranderd.
- Jeugd voegt één ding toe: de termijn begint nooit eerder dan de einddatum van de toekenning (R-046). Dat staat in Jeugd, niet in archief.
- [P] De Wmo sluit een zaak door bekend te maken, Jeugd met een eigen handeling. Er komt geen gedeeld "sluiten".
- De vernietigingslijst en het commando dat vernietigt lezen alleen Wmo-zaken (R-035, R-036). Dat blijft zo. Een dossier van Jeugd is dus niet te
  vernietigen. [Q] Vóór er echte gegevens van Jeugd in komen, is daar een ontwerp voor nodig: elk domein levert dan zelf wat er weg moet (AUD-037, met AUD-036).

## Open punten

- [Q] Het portaal heet nu "Mijn Wmo". De nieuwe naam stelt Matthijs vast; J3 heeft hem niet veranderd.
- [Q] "Wie zag mijn gegevens" (R-024) kent alleen Wmo-objecten. [P] Het scherm zei sinds J3 dat jeugdhulp er nog niet volledig in staat; sinds
  2026-12-24 zegt het dat wie een aanvraag voor jeugdhulp bekeek of behandelde, er niet in staat (AUD-035). Jeugd erbij is een eigen besluit (vraag 7 in
  het plan): ook een ouder leest dan mee, en wat die ziet over het kind is een vraag aan de privacy officer.
  Sinds 2026-12-30 staat jeugdhulp er wel in, voor de ouder die zelf aanvroeg (ADR-0036 en ADR-0043, aanvullingen van die dag).

## Aanvulling 2026-12-24 • Jeugd ondertekent met een eigen functie en mandaatbesluit (AUD-030, migratie 0068)

- Aanleiding: onder een besluit over jeugdhulp stond de functie van de Wmo, omdat beide domeinen dezelfde twee velden lazen. [F] Wie namens het college
  besluit, doet dat op grond van een mandaat (B-007 art. 10:3), en het besluit noemt namens wie het is genomen (art. 10:10). Of één mandaat voor beide
  wetten geldt, verschilt per gemeente [A].
- Besloten door Matthijs op 2026-12-24: elk domein heeft een eigen functie en een eigen mandaatbesluit. `gemeente_instelling` krijgt `jeugd_functie` en
  `jeugd_mandaatbesluit`; `functie` en `mandaatbesluit` blijven die van de Wmo.
- Zonder allebei kan Jeugd niet aanbieden en niet vaststellen (`422`, `gemeente niet ingesteld`). De migratie neemt niets over van de Wmo: of dat
  mandaat ook voor Jeugd geldt, weet alleen de gemeente.
- Een jeugdbesluit dat al was aangeboden toen de ondertekening nog die van de Wmo was, moet één keer opnieuw worden aangeboden. Dat volgt uit de regel
  dat een aanbieding geldt voor de ondertekening van toen (R-043; ADR-0037, aanvulling 2026-12-24; AUD-016).
- [P] Kolommen met `jeugd_` ervoor, en geen aparte tabel per domein. Komt er een derde domein bij, dan is een tabel per domein de volgende stap; die
  keuze hoort bij dat domein.

## Aanvulling 2026-12-25 • Een jeugdbesluit terugsturen (AUD-066, migratie 0073)

- Aanleiding: de jeugdbesluitvormer kon een besluit alleen vaststellen of laten liggen. Klopte er iets niet, dan moest hij de consulent buiten
  het systeem om vinden, en bleef het besluit op zijn lijst staan.
- Akkoord van Matthijs op 2026-12-24: terugsturen zoals de toetser bij de Wmo doet, met een verplichte reden, een taak voor de consulent en opnieuw
  aanbieden met een nieuwe versie. De regel staat in R-043.
- Eén nieuwe tabel, `jeugdterugsturing`: alleen toevoegen, met de versies van het concept en de beoordeling die zijn gelezen. Ze telt zolang er
  daarna niet opnieuw is aangeboden. Er is geen kolom die een stand bijhoudt: de stand volgt uit de rijen, zoals bij het aanbieden.
- [P] De tabel is van Jeugd, los van die van de Wmo (optie 2A). Geen gedeelde code: de Wmo kent ook een toets vooraf, Jeugd niet.
- [P] Terugsturen kan ook als vaststellen nu niet kan, bijvoorbeeld door een bezwaar. Wie zelf voorbereidde, stuurt niet terug.

## Aanvulling 2026-12-25 • Elke rol en elke tabel hoort uitdrukkelijk bij een domein (AUD-054, migratie 0079)

- Aanleiding: [F] op een paar plekken betekende "niet Jeugd" vanzelf "de Wmo". De trigger op `teamlid` telde elke rol die niet met `jeugd` begint als een
  rol van de Wmo. Voor de rollen van nu klopte de uitkomst. Een rol van een derde domein zou in een Wmo-team kunnen, en juist niet in een team van
  het eigen domein.
- Akkoord van Matthijs op 2026-12-24: elke rol en elke tabel hoort uitdrukkelijk bij een domein, en wat onbekend is, wordt geweigerd, ook door de
  database. Er komt geen rol bij, en voor de Wmo en Jeugd verandert er niets.
- **Database.** De trigger noemt elke rol met haar domein. Een rol die er niet staat, kan in geen enkel team; een bekende rol ook niet in een
  team van een ander of onbekend domein. Een integratietest houdt de trigger gelijk aan `TEAMROLLEN_PER_DOMEIN` in de code.
- **Code.** Wat per domein verschilt, staat in een tabel met elk domein als sleutel: de rollen in een team, het ontvangende team, het open werk en de
  kolommen die naar een persoon wijzen. Een domein dat ontbreekt, compileert niet. `domeingrenzen.test.ts` deelt elke map, elke tabel en nu ook
  elke rol in, en faalt als er een ontbreekt.
- **Werkplek.** Elke link in de kop noemt haar domein, en elk pad hoort bij een domein. Een nieuw scherm dat nergens bij hoort, laat een test falen.
  Alleen op een adres dat niet bestaat is er verschil: wie geen rol heeft, ziet daar nu "Werkplek" en niet "Werkplek Wmo".
- Wat blijft: een team zonder opgegeven domein is een team van de Wmo, zoals hierboven besloten (de standaard van `team.domein`). De API vraagt
  het domein altijd; alleen een script dat zelf in de database schrijft, kan het weglaten.
- [Q] Meer dan één behandelrol per domein (AUD-104) komt bij de start van Werk en Inkomen.

## Aanvulling 2026-12-25 • De versie van het programma en de rol staan bij het jeugdbesluit (AUD-073, migratie 0084)

- Akkoord van Matthijs op 2026-12-25. De opties, het besluit en de gevolgen staan in ADR-0037, aanvulling van dezelfde dag. De regel staat in R-043.
- `jeugdbesluit` krijgt dezelfde twee velden als `beschikking`. De rol is hier altijd `jeugdbesluitvormer`; de database weigert een rol van de Wmo.

## Aanvulling 2026-12-26 • Inkomen als derde domein: vier rollen, twee daarvan in een team (AUD-104, migratie 0087)

- Aanleiding: een domein had één rol die behandelt en één die leidt. Inkomen heeft ook iemand die betalingen vrijgeeft: de uitkeringsadministrateur (R-069 van inkomen).
- Akkoord van Matthijs op 2026-12-26 op deze vier rollen. Ze geven geen toegang tot de Wmo of Jeugd, en andersom ook niet.

| Rol | In een team | Doel | Ziet en doet |
| --- | --- | --- | --- |
| `inkomensconsulent` | ja, behandelt | `bijstand beoordelen` | alleen de eigen, toegewezen aanvragen |
| `inkomensteamleider` | ja, leidt | `inkomen werk verdelen` | de aanvragen van het eigen team, zonder de inhoud |
| `inkomensbesluitvormer` | nee | `inkomensbesluit nemen` | alleen aangeboden besluiten |
| `uitkeringsadministrateur` | nee | `bijstand betalen` | alleen betaalopdrachten, en niet waarvoor ze zijn |

- **Een team houdt één behandelrol en één leidrol.** De twee andere rollen gelden voor de hele gemeente, zoals de besluitvormers van de Wmo en Jeugd. Zo verandert er niets aan de regels van het beheer.
- Afgewezen: de uitkeringsadministrateur in een team. Iemand geeft dan alleen betalingen van het eigen team vrij, maar elk team moet meer behandelrollen aankunnen, ook in het beheer.
- Een team van Inkomen kan nieuwe aanvragen krijgen (`gemeente_instelling.inkomensteam`). Leeg betekent: de gemeente gebruikt het domein niet.
- Daarmee is de [Q] over AUD-104 in de aanvulling van 2026-12-25 beantwoord.
- [Q] Ziet de besluitvormer of de uitkeringsadministrateur straks te veel, omdat die rol voor de hele gemeente geldt? De audit laat zien wie wat opende. Bij een grote gemeente kan een verdeling nodig zijn.

## Aanvulling 2027-01-02 • Een rol voor spoedhulp, en drie doelen erbij

- Status: besloten. Akkoord van Matthijs op 2027-01-02 (ADR-0058, ADR-0059 en ADR-0060).
- **De rol `jeugdspoed`** geldt voor de hele gemeente en staat los van een team, zoals `jeugdbesluitvormer`. Ze werkt alleen samen met `jeugdconsulent`: wie haar zonder
  die rol heeft, kan er niets mee. Ze geeft één doel, `spoedhulp inzetten`: een kind opzoeken op BSN en spoedhulp starten (R-117 van jeugd).
- Een team houdt dus één rol die behandelt en één die leidt. Een Wmo-rol geeft er geen toegang toe, en `jeugdspoed` geeft geen toegang tot de Wmo of Inkomen.
- **Twee doelen voor het systeem:** `verzoek om jeugdhulp ontvangen` voor het verwerken van een verzoek van een aanbieder (R-110), en `pgb laten uitvoeren` voor de melding aan
  de SVB (R-124). Het verstrekken aan de aanbieder houdt het doel `jeugdhulp laten leveren`.
- Nadeel: weer een rol erbij op alle plekken die rollen kennen. Een rol vergeten op één plek gaf eerder een fout (LES-0019); dezelfde tests bewaken dat nu.
- De rol en de doelen komen er met de bouw: stap 2 van ADR-0058, stap 4 van ADR-0059 en stap 5 van ADR-0060. Tot dan verandert er niets.
