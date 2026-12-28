# ADR-0025: Inwoner inloggen met een gesimuleerde DigiD, een gesimuleerde BRP en de actor in de audit

- Status: besloten
- Datum: 2026-10-21
- Beslisser: Matthijs (besloten 2026-10-21)

## Context

Stap 1 en 2 van de walking skeleton zijn melden en koppelen (`docs/ontwerp/flows-walking-skeleton.md`).
ADR-0024 legde het model vast: één persoon per gemeentedatabase, een betrokkenheid per zaak, koppelen
alleen op het BSN en het doel als gesloten lijst. De golden cases GC-016 tot en met GC-026 en hun
besluiten (`docs/context/wmo-melding/besluiten-golden-cases-personen.md`, Q1 tot en met Q6 en K1 tot en
met K5) vragen vier dingen die er nog niet zijn:

- een inwoner die inlogt en meldt; het token "verwijst via DIGID-1 naar P-1" (GC-023, GC-024, GC-026);
- een BSN en persoonsgegevens met een herkomst uit DigiD of de BRP (P2, P4; GC-019 tot en met GC-022);
- een systeemactor die koppelt, zonder gebruikerstoken (K1);
- een actor in de audit die ook een persoon of het systeem kan zijn (GC-023: actor P-1).

Wat vastligt:

- [F] Een realm per gemeente; de API leidt de gemeente af uit de issuer en leest de rollen uit
  `realm_access.roles` (ADR-0014). Tokens leven alleen in de BFF (ADR-0018).
- [F] Het college stelt het BSN vast bij het eerste contact; een BSN uit de BRP volstaat (B-001,
  art. 5.2.9 lid 3 en 5). Overheidsorganen mogen het BSN gebruiken voor hun taak (B-028, art. 10).
- [F] Het BSN nooit in een URL, een log of een auditregel (ADR-0024, P4). Alleen officiële
  test-BSN's (CLAUDE.md).
- [F] De audit is append-only; de app-rol heeft alleen SELECT en INSERT (ADR-0012). De kolom `actor`
  bevat nu de `sub` uit het token van een medewerker; de beheerscripts schrijven er een eigen waarde in
  (`scripts/cluster/back-up.sh`).
- [A] De echte DigiD geeft na het inloggen het BSN van de inwoner aan de dienst waar die inlogt.
  [Q] Nog geen `B-`bron in het register; vastleggen vóór de bouw, anders blijft dit een aanname.
- [Q] Hoe een melder aantoont namens een ander te mogen melden (DigiD Machtigen) blijft open
  (ADR-0024, P3); niet in dit ADR.

## Opties

### 1. De gesimuleerde DigiD

#### Optie 1A: een inwoner in de realm van de gemeente, met het BSN in een claim

Testinwoners staan in de realm van hun gemeente, met de realm-rol `inwoner` en een test-BSN als
gebruikersattribuut. Een mapper zet het BSN in het access-token (claim `bsn`). De API neemt het BSN
alleen aan uit een token met de rol `inwoner`, en weigert een token met `inwoner` naast een rol van een
medewerker.

- Voor: past op ADR-0014; de gemeente blijft de issuer, de scheiding tussen gemeenten blijft gelijk. [F]
- Voor: geen nieuw onderdeel en geen dependency; dezelfde testclient en API-driver. [F]
- Voor: de koppelstap krijgt echt een BSN met herkomst DigiD, zoals de golden cases vragen. [P]
- Tegen: inwoners en medewerkers in één realm; in werkelijkheid zijn het verschillende
  inlogmiddelen. Een fout in de rollen van een gebruiker kan een inwoner een rol van een medewerker
  geven. Afgedekt door de weigering van gemengde tokens en een controle op de realm-export. [P]
- Tegen: het BSN staat in het token, dus in de sessie van de BFF en in de header naar de API. Het
  token wordt niet gelogd en komt niet in een URL. [F]

#### Optie 1B: een eigen realm `digid`, met identity brokering naar elke gemeente

Een gedeelde realm `digid` speelt de landelijke DigiD. De realm van elke gemeente laat de inwoner
daar inloggen en maakt een eigen token met de rol `inwoner` en het BSN.

- Voor: lijkt meer op de werkelijkheid: één landelijk inlogmiddel, een eigen gebruiker per gemeente. [A]
- Voor: inwoners en medewerkers zijn gescheiden ingelogd. [A]
- Tegen: veel meer configuratie: brokering, first-broker-login en mappers per gemeente; testen met de
  wachtwoordgrant werkt niet door een broker heen, dus de API-driver vraagt een andere route. [A]
- Tegen: een realm die geen gemeente is, naast de lijst uit ADR-0014. [F]

#### Optie 1C: geen BSN in het token; de API koppelt `sub` aan een persoon

- Voor: geen BSN in het token. [F]
- Tegen: zo werkt DigiD niet, en de koppelstap op het BSN wordt dan niet geoefend. [A]
- Tegen: een tabel van `sub` naar persoon moet ergens vandaan komen; in de PoC alleen uit testdata. [F]

### 2. De gesimuleerde BRP

#### Optie 2A: een adapter in de API, achter een poort, met synthetische gegevens

Een poort `Brp` met één vraag: geef naam, geboortedatum en adres bij een BSN. De gesimuleerde
adapter heeft een vaste set synthetische personen bij test-BSN's; tests geven hun eigen set mee.

- Voor: geen dependency, geen container; snel en voorspelbaar in tests. [F]
- Voor: een echte koppeling vervangt later alleen de adapter (ADR-0001). [P]
- Tegen: het contract is ons eigen contract, niet dat van de echte BRP-bevraging. [F]

#### Optie 2B: een mock van de landelijke BRP-API als container

- Voor: het contract van de echte bevraging. [A] Niet nagegaan welke mock er is en onder welke licentie.
- Tegen: een nieuw image in compose en het cluster, met scan, SBOM en handtekening (ADR-0022). [F]
- Tegen: meer dan stap 1 en 2 nodig hebben: alleen naam, geboortedatum en adres. [P]

### 3. De actor in de audit

#### Optie 3A: een kolom `actortype` naast `actor`

`actortype` is `medewerker`, `persoon`, `systeem` of `beheer`, met een check in de database. Bij een
persoon is `actor` het interne ID van de persoon, nooit het BSN.

- Voor: eenduidig en te bevragen; nodig voor het scherm waarop de inwoner de raadplegingen ziet (P8). [P]
- Voor: de bestaande regels krijgen bij de migratie `medewerker`; de beheerscripts schrijven voortaan
  `beheer`. [P]
- Tegen: een schemawijziging aan de audittabel; de migratie draait als beheerrol (ADR-0012). [F]
- Tegen: bestaande auditregels van de beheerscripts krijgen ook `medewerker`; hun `actor` en `doel`
  laten wel zien dat het beheer was. [F]

#### Optie 3B: een voorvoegsel in `actor` (`persoon:…`, `systeem:…`)

- Voor: geen schemawijziging. [F]
- Tegen: betekenis in een tekst; elke lezer moet hem ontleden, en een `sub` die toevallig zo begint,
  is niet te onderscheiden. [P]

### 4. De systeemactor

Er is één echte optie [P]: een vaste actor `koppelen` met actortype `systeem` en een eigen rol
`systeem` in de toets van rol en doel, die alleen `persoon koppelen` mag (K1). Geen route en geen
token: de use case wordt in de API aangeroepen door de use case die hem nodig heeft, zoals melding
indienen. Een systeemactor met een eigen client in Keycloak (client credentials) is pas nodig als het
koppelen een eigen proces wordt.

## Besluit

Gekozen (Matthijs, 2026-10-21): 1A, 2A, 3A en de systeemactor uit 4.

- De inwoner logt in bij de realm van de eigen gemeente, met de rol `inwoner` en het BSN in de claim
  `bsn`. Herkomst: gesimuleerde DigiD. De API neemt `bsn` alleen aan bij de rol `inwoner` en weigert
  een token met `inwoner` en een rol van een medewerker. `scripts/ci/controleer-realms.mjs` weigert
  een realm-export met zo'n gebruiker, en een realm-export met een BSN dat geen test-BSN is.
- Bij elk verzoek uit het portaal zoekt de API de persoon bij het BSN uit het token. Bestaat die nog
  niet, dan koppelt de systeemactor eerst (R-006), met DigiD als herkomst van het BSN en de BRP als
  herkomst van naam, geboortedatum en adres. [P] Het opzoeken van de eigen persoon om de actor te
  bepalen is geen raadpleging en krijgt geen auditregel; het koppelen wel (K4). [Q] Laten toetsen.
- De BRP is een poort met een gesimuleerde adapter met synthetische gegevens bij test-BSN's.
- De audit krijgt `actortype`. Bij een persoon is `actor` het interne ID van de persoon.
  Uitwerking (migratie 0006): de standaardwaarde is `beheer`. De API geeft het actortype altijd mee;
  de beheerscripts noemen de kolom niet, zodat `herstel.sh` ook een back-up van vóór de migratie kan
  terugzetten.
  Uitwerking (guards): een inwoner krijgt op de routes van de werkplek 403, ook op de twee
  meldingroutes met `@ToegangInUseCase`. Daar schrijft de use case een medewerker als actor, en een
  inwoner is nooit medewerker.
- De systeemactor `koppelen` (actortype `systeem`, rol `systeem`) mag alleen `persoon koppelen`.
- Persoon, BSN en herkomst komen in een eigen module `apps/api/src/personen/` (geen domein, P1). Het
  koppelen van de cliënt aan een melding blijft een use case van `wmo-melding`.
- Routes van het portaal komen onder `/portaal/` en vragen de rol `inwoner`. Een client `portaal` voor
  de schermen van de inwoner volgt met het plan voor die schermen.

## Gevolgen

- Positief: melden en koppelen draaien van inloggen tot audit, zonder nieuwe dependency of container.
- Positief: het BSN komt alleen uit het token of de gesimuleerde BRP, en staat alleen in de tabel
  `persoon`. Een test bewaakt dat het niet in een URL, log of auditregel komt (V10).
- Negatief: het BSN staat in het access-token. Wie het token in handen krijgt, ziet het BSN. Het
  dreigingsmodel krijgt hiervoor een eigen regel.
- Negatief: inwoners en medewerkers in één realm; de scheiding rust op de rollen en op twee controles.
- Negatief: ons eigen BRP-contract kan afwijken van het echte; bij een echte koppeling verandert de
  adapter.
- Omkeerbaarheid: 1A naar 1B kost configuratie in Keycloak en een andere testroute, geen wijziging
  in de API zolang de claim `bsn` en de rol `inwoner` hetzelfde blijven. 2A naar een echte BRP kost
  één adapter. 3A terugdraaien kan niet zonder de audit te herschrijven, en dat mag niet (ADR-0012):
  de kolom blijft.

## Aanvulling (2026-10-27, Matthijs): de tabellen van personen

Aanleiding: de drift-check van 2026-10-27 (#134, punt 1). De module `personen` had alleen het type `Bsn`,
de koppelregel (R-006) en de BRP; de adapters van `wmo-melding` lazen en schreven de tabellen `persoon` en
`herkomst` zelf. Dat botst met ADR-0001 (modules praten via interfaces, niet via elkaars tabellen) en met
ADR-0024 P1 (een persoon heeft geen domein).

- [F] "Geen domein" in het besluit hierboven betekent: een persoon hoort bij geen vakdomein (ADR-0024 P1).
  De module `personen` heeft wel een eigen domeinlaag, met de koppelregel R-006.
- [P] De tabellen `persoon` en `herkomst` zijn van `personen`. Alleen de adapter
  `personen/adapters/database/personen-opslag.ts` leest en schrijft ze; andere modules gaan via de poort
  `Personenopslag`. Een lintregel weigert `persoon` en `herkomst` in een query buiten die adapter en de
  migraties, met een test in `scripts/ci/test-lintregel.mjs`. Tests mogen de tabel lezen om de toestand
  te toetsen.
- [P] De poort werkt binnen de transactie van de aanroeper: koppelen en melden slagen of falen samen
  (R-006, R-007), en een gelijktijdig aangemaakte persoon met hetzelfde BSN blijft `BsnBestaatAl` (RG2).
- [P] Een foreign key op `persoon.id` vanuit een tabel van een andere module mag, zoals `betrokkenheid`,
  `bericht` en `verslag`: dat is een verwijzing op ID, geen lezen of schrijven van de tabel. Splitst
  `personen` ooit af als eigen service (ADR-0001), dan vervallen die foreign keys.
- Geen wijziging in gedrag, schema of rechten.

## Aanvulling (2026-11-12): de rol `systeem` in een token, en de eis van het doel

Aanleiding: een open vraag in #107 en punt 5 van #133. De toets van rol en doel (R-005,
`apps/api/src/wmo-melding/domain/rol-doel.ts`) telt `systeem` mee als hij in de rollen staat, en de rollen
van een gebruiker komen uit `realm_access.roles` van het token. Geen realm kent de rol `systeem`, maar niets
hield een token met die rol tegen.

- [F] De systeemactoren `koppelen`, `verdelen` (ADR-0027) en `kennisgever` (ADR-0031) hebben geen token:
  de API of de kennisgever roept ze zelf aan, met de vaste rol `systeem`.
- [P] De tokencontrole (`apps/api/src/authenticatie/token-controle.ts`) weigert een token met de rol
  `systeem`, alleen of naast een andere rol, met 401. Dat volgt de weigering van een token met `inwoner` en
  een rol van een medewerker: een token dat niet kan kloppen, weigeren we heel, en we laten niet stil een
  rol weg. Zo krijgt niemand met een token de rechten van een systeemactor, ook niet als een beheerder de
  rol per ongeluk in een realm zet.
- [P] Elke systeemactor eist bij het opstarten zijn doel met `eisDoel` (R-005): zonder dat doel start hij
  niet. Dat gold al voor `koppelen` en `verdelen`; nu ook voor `kennisgever`.
- Getest in `token-controle.test.ts` (de rol `systeem` alleen, naast `consulent` en naast `inwoner`), in
  `rol-doel.test.ts` en per systeemactor in de test van zijn use case.
- [A] Krijgt een systeemactor ooit een eigen client in Keycloak (client credentials, zie optie 4), dan
  is een nieuw besluit nodig over hoe de API dat token herkent; deze weigering blijft dan voor tokens van
  gebruikers.

## Aanvulling (2026-11-12): het actortype `inlog`, voor een inwoner zonder persoon

Aanleiding: punt 6 van #133. Het besluit zegt: "Bij een persoon is `actor` het interne ID van de persoon."
Maar is een inwoner (nog) geen persoon in de gemeente, dan is er geen persoons-ID. Zes use cases van het
portaal schreven dan het interne ID van de inlog (`sub` uit het token) als actor, met actortype `persoon`.
`eigen-gegevens-inzien.ts` noemde dat zelf een [Q]. Zo'n regel zegt `persoon`, terwijl `actor` geen persoon
is: wie de audit leest, zoekt dat ID tevergeefs in de tabel `persoon`.

- [F] Besluit van de eigenaar (2026-11-12): een nieuw actortype `inlog` voor een auditregel waarbij `actor`
  het interne ID van de inlog is. Alleen voor nieuwe regels.
- [F] Migratie 0019 maakt alleen de check `audit_actortype_geldig` wijder met `inlog`. Geen UPDATE of DELETE
  op de audit, ook niet om oudere regels recht te zetten (append-only, `.claude/rules/security.md`, ADR-0012,
  LES-0009). Down zet de check van migratie 0006 terug met `not valid`, zodat regels met `inlog` blijven
  staan. Up slaagt ook als de check `inlog` al kent.
- [F] Regels van vóór migratie 0019 zijn daarom gemengd: bij actortype `persoon` kan `actor` het ID van een
  inlog zijn. Wie de audit van vóór 0019 leest, kan een ID dat niet in `persoon` staat als een inlog lezen.
  Vanaf 0019 betekent `persoon` altijd het interne ID van een persoon.
- [P] Eén hulpfunctie bepaalt actor en actortype samen: `actorVanInwoner` in
  `apps/api/src/wmo-melding/application/actor-van-inwoner.ts`. Met een persoon: het persoons-ID en
  `persoon`; zonder: het ID van de inlog en `inlog`. Nooit het BSN. Die gebruiken eigen gegevens, eigen zaak,
  eigen verslag, reageren, berichten en `alsCliënt` (correctie vragen, documenten en het persoonlijk plan).
  Ook als de persoon wel bestaat maar niet is opgezocht (de inwoner mag het doel niet), staat het ID van de
  inlog er, en dus `inlog`: het actortype zegt wat voor ID in `actor` staat.
- [P] `scripts/cluster/herstel.sh` zet na het terugzetten de check van vóór het herstel terug als de
  back-up een andere had. Anders weigert postgres bij een back-up van vóór 0019 de auditregels met `inlog`
  van na de back-up, en lukt het herstel niet. Migratie 0019 draait daarna nog eens. De hersteloefening
  schrijft na de back-up een regel met `inlog` en controleert dat die blijft (LES-0010).
- Getest per use case in de unittests, in `apps/api/src/database/migratie-0019.integratie.test.ts` (vóór
  0019 geweigerd, erna aangenomen, bestaande regels precies gelijk) en in
  `apps/api/src/wmo-melding/actortype-inlog.integratie.test.ts` (de echte adapters als app-rol).

## Aanvulling (2026-11-13): het objecttype `inlog`, als de inwoner zelf het object is

Aanleiding: de aanvulling van 2026-11-12 gaf de actor het actortype `inlog`, maar bij de eigen gegevens
(`eigen-gegevens-inzien.ts`) is de inwoner ook het object van de auditregel. Zonder persoon in de gemeente
bleef dat objecttype `persoon`, met als object-ID het ID van de inlog. Het object zei dus "persoon", terwijl
het ID een inlog was.

- [F] Besluit van de eigenaar (2026-11-13): een nieuwe auditregel krijgt objecttype `inlog` als het
  object-ID het interne ID van een inlog is. Met een persoon blijft het `persoon`, met het persoons-ID. Geen
  persoon aanmaken bij de eerste raadpleging: dat is domeingedrag zonder bron.
- [F] Geen migratie: `audit.objecttype` is `text not null` zonder check (migratie 0001), en in de code een
  `string` (`AuditRegel` in `apps/api/src/audit/audittrail.ts`). Geen code of script zoekt in de audit op
  objecttype `persoon`.
- [F] Geen UPDATE of DELETE op de audit, ook niet om oudere regels recht te zetten (append-only,
  `.claude/rules/security.md`, ADR-0012, LES-0009). Regels van vóór deze wijziging blijven gemengd: bij
  objecttype `persoon` kan `object_id` het ID van een inlog zijn.
- [P] Eén hulpfunctie naast `actorVanInwoner`: `inwonerAlsObject` in
  `apps/api/src/wmo-melding/application/actor-van-inwoner.ts`. Met een persoon: `persoon` en het persoons-ID;
  zonder: `inlog` en het ID van de inlog. Nooit het BSN. Alleen de eigen gegevens gebruiken hem: elders is
  het object een melding, verslag, document, bericht, correctieverzoek of kennisgeving, en dat blijft zo.
- [A] Een latere inzage in de audit voor een persoon moet beide objecttypes lezen: `persoon` met het
  persoons-ID, en `inlog` (en bij oudere regels `persoon`) met het ID van de inlog die bij dat BSN hoorde.
  Dat geldt ook voor de actor (aanvulling 2026-11-12).
- [Q] Waar zo'n inzage het ID van de inlog bij een BSN vandaan haalt, is nog niet besloten; de audit noemt
  het BSN niet.
- Getest in `actor-van-inwoner.test.ts`, in de unittests van de eigen gegevens (`melden.test.ts`) en in
  `apps/api/src/wmo-melding/actortype-inlog.integratie.test.ts` (de echte adapters als app-rol).

## Aanvulling (2026-12-02): test-BSN's en testgegevens uit de proefomgeving BRP-V

Aanleiding: [Q] V11. Het besluit hierboven zegt "synthetische gegevens bij test-BSN's", maar de officiële test-BSN's
stonden niet in het bronregister. Tot nu zijn het daarom nummers die de elfproef niet halen [A]. Het plan met de
bronnen en de afwegingen staat in `docs/ontwerp/plan-testgegevens-brp-v.md`. Er is nog niets gebouwd.

- [F] De bronnen: de testset met persoonslijsten van de proefomgeving BRP-V (B-030, versie van 2026-11-01), de lijst
  met testnummers (B-031) en het hergebruik onder CC0 (B-032). RvIG heeft de test-BSN's in de Beheervoorziening BSN
  gemarkeerd, zodat ze nooit in productie komen (B-031).
- [F] Besluit van de eigenaar (Matthijs, 2026-12-02):
  - De testinwoners zijn hele personen uit de testset: BSN, naam, geboortedatum en adres uit één persoonslijst. Alleen
    personen van wie het BSN ook in de lijst met testnummers staat.
  - De testinwoners krijgen de voornaam van hun testpersoon, ook als account. De specificaties past Matthijs aan.
  - Elke gemeente heeft een vaste gemeentecode in de testset. De gesimuleerde BRP van een gemeente kent alleen de
    gekozen personen met die code; het gedrag bij melden verandert niet.
  - In de repository staan alleen de gekozen personen, met het nummer van hun persoonslijst en de versie van de
    testset. De bestanden van RvIG zelf niet: hun documenteigenschappen noemen medewerkers van RvIG.
  - `parseBsn` toetst de elfproef. `scripts/ci/controleer-realms.mjs` keert om: een BSN in een realm-export moet een
    van de gekozen testnummers zijn. Nu weigert die controle juist elk nummer dat de elfproef haalt.
  - Het "BSN dat de gemeente niet kent" in de tests wordt een gereserveerd testnummer dat in geen persoonslijst staat.

| Gemeente | Gemeentecode in de testset | Testinwoner (was) | Wordt | Persoonslijst |
| --- | --- | --- | --- | --- |
| Vlietdorp | 0518 | `sam` | `kees`, Kees de Hoop | Lg01_538 |
| Vlietdorp | 0518 | `noor` | `marieke`, Marieke Zaal | Lg01_566 |
| Heuvelstad | 0363 | `lotte` | `anita`, Anita van Buren | Lg01_288 |

- [F] Vlietdorp en Heuvelstad blijven fictieve gemeenten. De code zegt alleen uit welk deel van de testset hun
  inwoners komen; hun adres ligt daardoor in een bestaande plaats. Dat is een bekende afwijking.
- [F] De regels voor het BSN veranderen niet: nooit in een adres, log, foutmelding of auditregel (ADR-0024, P4). Een
  testnummer behandelen we als een echt BSN.
- [P] In de code komt één tabel bij de gesimuleerde BRP, met per gemeente de gemeentecode en per testinwoner de
  persoonslijst. De realms worden daartegen getoetst.
- Omkeerbaarheid: de keuze voor optie 2A blijft. Een latere koppeling met de proefomgeving BRP-V geeft dezelfde
  personen als de gesimuleerde adapter.

## Aanvulling (2026-12-02): de testinwoners uit de testset zijn gebouwd (stap B2)

Stap B2 van `docs/ontwerp/plan-testgegevens-brp-v.md`. De besluiten staan in de aanvulling hierboven; hier staat wat
er nu is.

- [F] **De tabel:** `apps/api/src/personen/adapters/testinwoners.ts`. Ze noemt de versie van de testset (`TESTSET`,
  B-030, 2026-11-01), per gemeente de gemeentecode (`GEMEENTECODES`) en per account de testinwoner met het nummer van
  zijn persoonslijst (`TESTINWONERS`). De accounts zijn `kees` en `marieke` (Vlietdorp) en `anita` (Heuvelstad).
- [F] **De gesimuleerde BRP** kent per gemeente de personen uit de tabel die in de testset onder de gemeentecode van
  die gemeente staan ingeschreven. Ze geeft naam, geboortedatum en adres, niet de herkomst.
- [F] **De realms** noemen dezelfde drie accounts, met de naam en het BSN van de testpersoon.
  `scripts/ci/controleer-realms.mjs` toetst elke inwoner in een realm tegen de tabel: een account dat er niet in
  staat, een andere gemeente of een ander nummer faalt. De melding noemt het nummer niet. De controle weigerde eerst
  elk nummer dat de elfproef haalt; dat is omgekeerd.
- [F] **Het adres blijft dat uit de testset.** De postcode staat er zonder spatie. [A] Een huisletter staat achter het
  huisnummer, aaneen: ons contract (`BrpPersoon`) heeft één veld voor het huisnummer.
- [F] **Verzonnen personen in tests houden een eigen nummer.** De golden cases hebben hun eigen personen (Sam Jansen
  met `BSN-A`, Noor Meijer met `BSN-B`) en GC-021 en GC-022 vragen een persoon zonder BSN en twee personen met dezelfde
  naam; dat kan niet met een hele persoon uit de testset. De unittests bij de golden cases houden daarom die personen,
  met de synthetische nummers uit `apps/api/src/testhulp/bsn.testhulp.ts`. Een nummer uit de testset staat alleen bij
  de persoon uit de testset.
- [Q] Is dat de bedoeling van "de testinwoners krijgen de voornaam van hun testpersoon"? Het alternatief is dat ook
  de golden cases en hun unittests de testpersonen noemen. Dan veranderen 21 golden cases (alleen Matthijs kan dat)
  en houden GC-021 en GC-022 toch een verzonnen persoon.
- [F] **Nog niet gebouwd (stap B3):** de elfproef in `parseBsn`, en een gereserveerd testnummer voor het BSN dat geen
  gemeente kent. [Q] De synthetische nummers van de verzonnen personen hebben dan ook een andere bron nodig.
- [F] Na deze stap moet elke lokale omgeving één keer opnieuw worden opgebouwd (`pnpm infra:down`): Keycloak importeert
  een bestaande realm niet opnieuw, en de personen in de gemeentedatabases horen nog bij de oude nummers.

## Aanvulling (2026-12-02): de elfproef in `parseBsn` en het onbekende BSN (stap B3)

Stap B3 van `docs/ontwerp/plan-testgegevens-brp-v.md`: keuze 6 en 7 uit de aanvulling over de testgegevens.

- [F] **De bron van de elfproef** ontbrak nog in het bronregister. Ze staat er nu in: elk BSN heeft negen cijfers en
  voldoet aan de 11-proef, en een nummer dat er niet aan voldoet is geen BSN (B-033, RvIG, Beheervoorziening BSN); de
  formule staat in B-034 (RvIG, Logisch ontwerp BRPk): met de cijfers s0 tot en met s8 is
  9×s0 + 8×s1 + 7×s2 + 6×s3 + 5×s4 + 4×s5 + 3×s6 + 2×s7 − 1×s8 deelbaar door 11.
- [F] **`parseBsn` toetst de elfproef** (`apps/api/src/personen/domain/koppelen.ts`, R-006): een BSN is negen cijfers
  die de elfproef halen. De fout noemt het nummer niet.
- [P] B-034 kent ook acht cijfers, met een voorloopnul in de proef. Ons contract blijft negen cijfers, met de
  voorloopnul erbij: zo stond het al in de API en in de database.
- [F] **Wat een nummer zonder elfproef geeft:**

| Waar | Uitkomst |
| --- | --- |
| In de body: `POST /contactmomenten` en `POST /portaal/meldingen` (namens een ander) | 400 met de vaste melding van de route. De use case wordt niet bereikt: geen auditregel, niets opgeslagen |
| In de claim `bsn` van een token | 401: geen inwoner |
| In de werkplek, bij het contactmoment | De vaste zin "de invoer klopt niet. Controleer het BSN en typ het opnieuw."; het veld is leeg |

- [F] De vorm zegt niets over de persoon. Een BSN dat de elfproef haalt maar dat de gemeente of de BRP niet kent, geeft
  nog steeds 422. Het onderscheid lekt niets: iedereen kan de elfproef zelf uitrekenen.
- [P] De werkplek toetst zelf alleen negen cijfers en laat de elfproef aan de API. Zo staat de regel op één plek. Het
  alternatief is dezelfde proef in de werkplek, als fout bij het veld en zonder verzoek.
- [F] **Het onbekende BSN** (`ONBEKEND_BSN`) is nu een gereserveerd testnummer uit de lijst van RvIG (B-031): daar
  zonder aantekening van gebruik, en nergens in de testset (B-030). De specificatie met het onbekende BSN toetst zo de
  weigering van de gemeente, niet de vorm.
- [F] Anders dan het plan zei: van de testnummers die met 9999 beginnen, staan er 53 nergens in de testset, als je
  elke kolom meetelt en niet alleen de kolom met het eigen BSN (het plan noemde er 123). Bij twee daarvan staat in de
  lijst geen gebruik; een daarvan is gekozen.
- [F] **Verzonnen personen in tests** (de personen van de golden cases) hebben nu ook een nummer dat de elfproef haalt:
  een gereserveerd testnummer uit de reeks die met 0000 begint. Elk nummer van 000000012 tot en met 000004999 dat de
  elfproef haalt, staat in de lijst van RvIG, zonder gebruik, en geen ervan staat in de testset (453 nummers, geteld op
  2026-12-02; B-031). De vaste nummers staan in `apps/api/src/testhulp/bsn.testhulp.ts`. Een nummer uit de testset
  staat zo nog steeds alleen bij de persoon uit de testset.
- [F] Een test die door `parseBsn` gaat en een vers nummer nodig heeft, kiest een willekeurig nummer uit dezelfde reeks
  (363 nummers vanaf 000001000) en vraagt na of de database het al kent.
- [F] **Wat een synthetisch nummer blijft:** een test die een nummer alleen in een tekst zet (lekt het in een log?) of
  rechtstreeks in de database schrijft, houdt een willekeurig nummer dat de elfproef niet haalt. Dat is geen BSN, en
  de reeks testnummers is te klein voor een vers nummer per run.
- [F] Voor een ongeldig nummer gebruiken de tests het nummer dat RvIG in de lijst aanwijst voor een foutsituatie.
- [F] De database toetst de elfproef niet; de check op negen cijfers blijft. Elk BSN komt binnen via `parseBsn` (de
  body of het token). [F] Besluit van de eigenaar (Matthijs, 2026-12-02): er komt ook een check in de database, als
  tweede slot; de migratie weigert op rijen die de elfproef niet halen. Dat is stap B5 van het plan; gebouwd op
  2026-12-03, zie de aanvulling daarover hieronder.
- [F] Negen nullen halen de elfproef (de som is 0). Geen bron sluit dat nummer uit; de gesimuleerde BRP kent het niet.
  Besluit van de eigenaar (Matthijs, 2026-12-02): voor nu niet uitsluiten.
- [F] De vraag uit stap B2 (houden de golden cases hun eigen, verzonnen personen?): besluit van de eigenaar (Matthijs,
  2026-12-02): nee. Zie de aanvulling over stap B4 hieronder.
- Omkeerbaarheid: de elfproef staat op één plek (`haaltElfproef`). De testnummers staan op twee plekken: de tabel met
  testinwoners en de testhulp.

## Aanvulling (2026-12-02): de golden cases met personen uit de testset (stap B4)

- [F] Besluit van de eigenaar (Matthijs, 2026-12-02): ook de golden cases sluiten aan op personen uit de testset. Sam
  Jansen wordt Kees de Hoop, Noor Meijer wordt Marieke Zaal; in GC-020 is Marieke Zaal de persoon met `BSN-B`. GC-021
  en GC-022 gebruiken een paar uit de testset met dezelfde naam en geboortedatum.
- [F] **Het paar:** twee keer Paula Prins, geboren op 1962-05-28, elk met een eigen BSN en een eigen adres (Lg01_475 en
  Lg01_763, gemeentecode 0518; B-030). Beide BSN's staan in de lijst met testnummers (B-031). Ze staan in de tabel als
  `NAAMGENOTEN`: de gesimuleerde BRP kent ze, maar ze hebben geen account in een realm.
- [F] **De tests bij de golden cases** noemen dezelfde personen, met de gegevens uit de tabel. `BSN-A` en `BSN-B`
  blijven plaatshouders in de tekst van een golden case; in de tests is elk BSN dat van de hele persoon. Wie `BSN-A`
  heeft, verschilt per case: in GC-023 Kees, in GC-024 en GC-026 Marieke (de melder), in GC-021 en GC-022 Paula Prins.
- [F] De test die de golden cases met de tests vergelijkt (`voorbeeldcasussen-dekking.test.ts`), eist de datums uit de
  regel "Verwacht" letterlijk in de test. De tests en de golden cases veranderen daarom in dezelfde pull request.
- [F] **Wat een verzonnen persoon blijft:** een integratietest die per run een nieuwe persoon maakt of een persoon
  nodig heeft die niemand kent (`koppelen`, `actortype-inlog`, `gemeente-scheiding`). Die houden een verzonnen naam
  met een gereserveerd testnummer zonder persoon, of een nummer dat de elfproef niet haalt (zie stap B3).

## Aanvulling (2026-12-03): de elfproef in de database (stap B5)

- [F] Migratie `0022-bsn-elfproef` zet de functie `bsn_haalt_elfproef` in elke gemeentedatabase en de check
  `persoon_bsn_elfproef` op `persoon.bsn`: hetzelfde slot als `parseBsn`, met dezelfde formule (B-034). Een test
  vergelijkt de twee (`migratie-0022.integratie.test.ts`).
- [F] Staan er al personen met een BSN dat de elfproef niet haalt, dan weigert de migratie, met het aantal rijen en
  wat te doen (`pnpm infra:down`), zonder de nummers. Een herstel uit een back-up van vóór stap B3 verandert daardoor
  niets en meldt waarom.
- [F] Daarmee verandert wat hierboven bij stap B4 staat over `gemeente-scheiding`: die test schrijft rechtstreeks in
  de database en neemt nu een gereserveerd testnummer dat de database nog niet kent (`vrijeTestnummers()`), niet
  langer een nummer dat de elfproef niet haalt. Zo'n nummer blijft alleen voor een test die het in een tekst zet of
  aan `parseBsn` aanbiedt.

## Aanvulling (2026-12-04): het herstel leest de tabel `persoon` (besluit B7)

- [F] Sinds #245 leest `apps/api/src/database/herstel.ts` de tabel `persoon` met een rauwe query (`sql`): het
  bericht aan wie de voorkeur voor de kennisgeving opnieuw moet instellen, krijgt alleen een persoon die er na het
  terugzetten nog is (KG9). De lintregel uit de aanvulling van 2026-10-27 zag dat niet: die keek alleen naar de
  querybouwer van Kysely (`selectFrom`, `innerJoin`, ...), niet naar `sql`-templates (drift-check #279, punt 1).
- [F] Besluit van Matthijs (B7, 2026-12-03): het herstel is een uitzondering, zoals de migraties. Het zet de hele
  database terug, ook de tabellen van `personen`; via de poort kan dat niet.
- [F] De lintregel sluit `database/herstel.ts` nu expliciet uit, naast de adapter van `personen` en de migraties.
  Hij weigert nu ook een `sql`-template die `persoon` of `herkomst` als tabel noemt (na `from`, `join`, `into`,
  `update` of `table`, ook met `public.` ervoor, en ook direct gevolgd door `(` of `,`). Een kolom die `persoon` heet, in een andere tabel, mag. De
  gevallen staan in `scripts/ci/test-lintregel.mjs`, ook dat het herstel mag en dat een ander bestand in
  `database/` het niet mag.
- [A] `sql.raw` met een tekst die de regel niet kan lezen, blijft buiten de lintregel. Semgrep weigert zo'n tekst
  al buiten een uitzondering met reden (`kysely-sql-zonder-parameters`).

## Aanvulling (2026-12-12): geslacht, voorvoegsel en huisletter los (stap C3 van stap 9)

- [F] Het toewijzingsbericht voor de aanbieder (WMO301, R-031) vraagt het geslacht, het voorvoegsel los van de
  geslachtsnaam, en het huisnummer als getal met een losse huisletter (B-056). Het contract `BrpPersoon` gaf die niet.
- [P] Het contract krijgt ze erbij, additief: `geslacht` (man, vrouw of onbekend), `voorvoegsel` (als er een is),
  `geslachtsnaam`, `huisnummerGetal` en `huisletter` (als er een is). `achternaam` en `huisnummer` blijven zoals ze
  waren, voor wie de naam en het adres alleen toont; een test bewaakt dat de losse delen samen hetzelfde zeggen. De
  [A] van 2026-12-02 over de huisletter ("ons contract heeft één veld") vervalt daarmee.
- [F] De waarden komen uit dezelfde persoonslijsten van de testset (B-030, versie 2026-11-01; de elementen 02.30,
  02.40, 04.10, 11.20 en 11.30): Kees de Hoop (man, voorvoegsel "de"), Marieke Zaal (vrouw, huisletter B), Anita van
  Buren (vrouw, voorvoegsel "van") en de twee keer Paula Prins (vrouw; de tweede met huisletter B).
- [A] Het naamgebruik (element 61.10) nemen we niet over: het bericht schrijft altijd "eigen naam". De testset kent
  bij Marieke Zaal en beide keren Paula Prins een ander naamgebruik; dat volgen vraagt ook de naam van de partner in
  het contract. Voorgelegd aan Matthijs als keuze (2026-12-12).
- [A] De gesimuleerde BRP geeft deze gegevens aan elke use case die haar bevraagt. Alleen het bekendmaken (R-031)
  gebruikt de nieuwe velden; "mijn gegevens" in het portaal en het koppelen tonen en bewaren ze niet.

## Aanvulling (2026-12-22): een gezin voor Jeugd (stap J3)

- [F] Twee testinwoners erbij in Vlietdorp, `karolien` en `karel`, en hun kind Kyona in `TESTKINDEREN` (B-030, versie 2026-11-01:
  Lg01_063, Lg01_055 en Lg01_064). Kyona heeft geen account: een ouder handelt voor haar (R-039 van jeugd, ADR-0043).
- [F] De gesimuleerde BRP geeft het gezag niet. Dat doet de nagebootste gezagsbron, met dezelfde tabel als bron.
- [F] De realm van Vlietdorp noemt de twee accounts. Een lokale omgeving van daarvoor vraagt één keer `pnpm infra:down`.
- [F] Bij stap J5 een tweede gezin, met gezamenlijk gezag: `edwina` en `ewald`, en hun kind Esmee in `TESTKINDEREN` (B-030, versie
  2026-11-01: Lg01_126, Lg01_125 en Lg01_129). Hun nummers staan in de lijst van B-031. Ook dit vraagt één keer `pnpm infra:down`.
