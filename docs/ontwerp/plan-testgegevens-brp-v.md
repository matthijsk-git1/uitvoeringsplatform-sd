# Plan: test-BSN's en testgegevens uit de proefomgeving BRP-V

- Datum: 2026-12-01
- **Status: besloten** (Matthijs, 2026-12-02; zie de aanvullingen onderaan). Stap B1 tot en met B5 zijn gebouwd.
- Aanleiding: [Q] V11 (`docs/context/wmo-melding/regels.md`, R-006) en het voorstel van Matthijs van 2026-12-01: de
  test-BSN's en testgegevens uit de officiële proefomgeving BRP-V halen.
- Onderzochte commit: `8283032` (`main`), met de bronnen B-030 tot en met B-032 uit #306.
- Raakt ADR-0025 (gesimuleerde DigiD en BRP) en het dreigingsmodel van het portaal (actie P5).

## Waarom

- [F] De harde regel is: alleen synthetische data en officiële test-BSN's (`CLAUDE.md`). Die officiële nummers stonden
  niet in het bronregister. Tot nu gebruiken we daarom nummers die de elfproef niet halen en dus geen uitgegeven BSN
  kunnen zijn [A] (V11).
- [F] Dat houdt twee dingen tegen: de elfproef in `parseBsn` (dreigingsmodel portaal, P5) en testgegevens die op de
  werkelijkheid lijken (namen, adressen, gezinnen, opschorting, geheimhouding).
- [P] Met de officiële testset vervalt de aanname: de nummers zijn bij RvIG gereserveerd, en de personen bestaan in de
  proefomgeving. Een latere koppeling met die proefomgeving geeft dan dezelfde personen als onze tests.

## Wat de bronnen zeggen

Gelezen op 2026-12-01. Van de twee bestanden zijn bladen en kolommen geteld; niet elke persoonslijst is gelezen.

- [F] **De testset** (B-030, versie van 2026-11-01): gefingeerde personen, volgens RvIG in lijn met de AVG. De adressen
  bestaan in de BAG en zijn bedrijfsadressen. RvIG wijzigt de set in de regel hoogstens één keer per maand.
- [F] De set heeft 1035 persoonslijsten met 298 kolommen in zeventien categorieën (persoon, ouders, nationaliteit,
  huwelijk, overlijden, inschrijving, verblijfplaats, kinderen, gezag en meer). Van de personen zijn er 150 opgeschort,
  67 overleden en 33 met een aanduiding geheimhouding.
- [F] De meeste personen staan ingeschreven in vijf codes: 0518 (428), 0363 (183), 0599 (168), 1999 (85) en 0344 (71).
  [A] Dat zijn vier grote gemeenten en de registratie niet-ingezetenen.
- [F] **De lijst met testnummers** (B-031, bestand van 2023-05): RvIG heeft een reeks BSN's in de Beheervoorziening BSN
  gemarkeerd, zodat ze nooit in productie gebruikt kunnen worden. De lijst noemt 1841 test-BSN's: 908 beginnen met
  0000 en 907 met 9999. Bij 758 staat dat ze in de proefomgeving in gebruik zijn; bij 933 staat geen gebruik. Eén
  nummer haalt de elfproef niet, en dat staat erbij.
- [F] **De twee bestanden lopen niet gelijk.** Van de 1025 BSN's in de testset staan er 799 in de lijst met
  testnummers en 226 niet. De lijst is van 2023, de testset van 2026. [Q] Of die 226 ook gereserveerd zijn, zegt geen
  van beide bestanden.
- [F] In de testset halen vier BSN's de elfproef niet.
- [F] 610 personen zijn volwassen, niet overleden, niet opgeschort, zonder geheimhouding en met een adres. Van 499
  daarvan staat het BSN ook in de lijst met testnummers. Er is dus ruime keuze.
- [F] **Hergebruik** (B-032): op de inhoud van rvig.nl geldt CC0, tenzij bij een onderdeel een uitzondering staat. Bij
  de twee bestanden staat geen uitzondering.
- [F] De documenteigenschappen van beide bestanden noemen medewerkers van RvIG. Dat zijn echte persoonsgegevens.

## Wat er nu ligt

- [F] De synthetische BSN's staan letterlijk in 28 bestanden: 22 in `apps/api` (bijna allemaal tests), de twee realms,
  de componenttest en het schermenboek van het contactmoment, `scripts/ci/test-controles.sh`, het demoscript en een
  review.
- [F] De gesimuleerde BRP (`apps/api/src/personen/adapters/gesimuleerde-brp.ts`) heeft per gemeente een vaste set:
  voornamen, achternaam, geboortedatum, straat, huisnummer, postcode en woonplaats. Vlietdorp kent twee personen,
  Heuvelstad één.
- [F] De testinwoners `sam`, `noor` en `lotte` staan in de realms met een synthetische naam en het BSN als attribuut.
- [F] `scripts/ci/controleer-realms.mjs` weigert een BSN dat de elfproef haalt ("kan een echt BSN zijn"), en
  `test-controles.sh` toetst die weigering. `parseBsn` toetst alleen negen cijfers.
- [F] De golden cases gebruiken plaatshouders (`BSN-A`, `BSN-B`) en geen nummers. Ze hoeven niet te veranderen.
- [F] De specificaties noemen Sam, Noor en Lotte 76 keer, in vier bestanden. Die zijn alleen door Matthijs te wijzigen.
- [F] In de testset heet niemand Sam. Er is één Noor (geboren in 2023) en één persoon met Lotte als tweede voornaam
  (geboren in 2008). Geen van beide past bij een inwoner die zelf een Wmo-melding doet.

## Voorstel

Zeven keuzes, elk met een voorstel. De eerste drie bepalen de rest.

| # | Keuze | Voorstel [P] | Waarom |
| --- | --- | --- | --- |
| 1 | Welke nummers | Alleen BSN's die in de testset én in de lijst met testnummers staan (799) | Voor die nummers staat zwart op wit dat ze nooit in productie komen. De andere 226 pas na bevestiging van RvIG |
| 2 | Hele personen of alleen nummers | Hele personen: BSN, naam, geboortedatum en adres uit één persoonslijst | Een nummer uit de set met een verzonnen naam is een persoon die in geen van beide werelden bestaat, en klopt niet meer met de proefomgeving |
| 3 | De namen in de specificaties | De accounts en de namen in de specificaties blijven (`sam`, "Sam"); de persoon erachter komt uit de testset. Eén tabel legt vast wie wie is | De specificaties hoeven niet te veranderen. Nadeel: Sam logt in en ziet de naam van de testpersoon. Het alternatief staat onder "Open vragen" |
| 4 | Gemeenten | We kiezen personen en delen ze in bij Vlietdorp of Heuvelstad; hun adres blijft zoals in de testset | Een adres aanpassen breekt keuze 2. Het adres ligt dan in een andere plaats dan de gemeente; dat leggen we vast als bekende afwijking |
| 5 | Hoeveel in de repo | Alleen de gekozen personen (zes tot tien), als bestand met per persoon het nummer van de persoonslijst en de versie van de testset. De .ods-bestanden zelf niet | Klein en na te lopen. De bestanden zijn groot en hun documenteigenschappen noemen echte personen |
| 6 | De elfproef | `parseBsn` toetst de elfproef. `controleer-realms.mjs` keert om: een BSN in een realm moet een van de gekozen testnummers zijn | Strenger dan nu: niet "kan geen echt BSN zijn", maar "is een bekend testnummer" |
| 7 | Het onbekende BSN | Een testnummer uit de lijst dat in geen persoonslijst staat | Met de elfproef in `parseBsn` is 999999999 geen geldige invoer meer, en dan toetst het scenario de vorm in plaats van "de gemeente kent deze persoon niet" |

Bij keuze 7: de lijst heeft 123 testnummers die met 9999 beginnen en in geen persoonslijst van de testset staan. Tot
keuze 6 is gebouwd, blijft 999999999 het juiste nummer.

Verder:

- [P] **Eén plek voor testpersonen.** De nummers staan nu los in 28 bestanden. Een gedeelde testhulp in `apps/api` en
  `tests/drivers/bsn.ts` als enige plekken maakt van elke volgende wijziging een wijziging op één plek. Dat is de eerste
  stap, nog zonder nieuwe nummers.
- [P] **Een vaste versie.** De gekozen personen horen bij de testset van 2026-11-01. Een nieuwere versie nemen we
  bewust over, in een eigen pull request, niet automatisch.
- [F] De regels voor het BSN blijven gelden: nooit in een adres, log, foutmelding of auditregel (ADR-0024 P4, CM5). Een
  testnummer behandelen we als een echt BSN.

## Wat erbuiten blijft

| Wat | Waarom nu niet |
| --- | --- |
| Koppelen met de proefomgeving BRP-V zelf | Vraagt een aansluiting bij RvIG; de gesimuleerde adapter blijft (ADR-0025, optie 2A) |
| Gezinnen, gezag, opschorting en geheimhouding gebruiken | Nog geen regel die het vraagt; de testset heeft ze als het zover is |
| A-nummers | Het platform gebruikt ze niet |
| De hele testset laden | Zes tot tien personen zijn genoeg voor wat er nu getest wordt |
| De golden cases | Ze gebruiken plaatshouders en veranderen niet |

## Stappen

Elke stap is een eigen pull request, met `pnpm controle` en `pnpm controle:omgeving` groen.

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| B0 | De besluiten hieronder en een aanvulling op ADR-0025. De bronnen B-030 tot en met B-032 staan al in het register | Matthijs heeft besloten; V11 is in `regels.md` beantwoord |
| B1 | Eén plek voor testpersonen in `apps/api` en in de drivers; nog dezelfde nummers | Geen los BSN meer in een testbestand; gedrag ongewijzigd |
| B2 | De gekozen personen uit de testset: het bestand met herkomst, de gesimuleerde BRP, de realms, `controleer-realms.mjs` met de lijst van toegestane nummers, `test-controles.sh`, het schermenboek en het demoscript | Elke testinwoner is een persoon uit de testset; een realm met een ander nummer faalt de controle |
| B3 | De elfproef in `parseBsn`; het onbekende BSN wordt een testnummer zonder persoonslijst; dreigingsmodel portaal P5 | Een nummer dat de elfproef niet haalt, geeft een invoerfout; het scenario met het onbekende BSN blijft de weigering van de gemeente toetsen |

Na B2 moet elke lokale omgeving één keer opnieuw worden opgebouwd (`pnpm infra:down`): Keycloak importeert een bestaande
realm niet opnieuw, en de personen in de gemeentedatabases horen nog bij de oude nummers.

## Open vragen

Voor Matthijs:

1. [Q] Akkoord met keuze 1 tot en met 7?
2. [Q] De namen (keuze 3). Het alternatief is dat de testinwoners de voornaam van hun testpersoon krijgen. Dan
   veranderen de vier specificaties, en dat kan alleen jij. Wil je dat, nu of later?
3. [Q] De indeling bij gemeenten (keuze 4): mag een inwoner van Vlietdorp een adres in een bestaande plaats hebben?
4. [Q] De gesimuleerde BRP is per gemeente gevuld: een BSN dat de BRP "van de gemeente" niet kent, wordt bij melden
   geweigerd. De echte BRP is landelijk. Blijft dit zo [A], of hoort dat bij een latere stap?

Voor RvIG (info@rvig.nl), als we meer dan de 799 nummers willen gebruiken:

5. [Q] Zijn de 226 BSN's die wel in de testset maar niet in de lijst met testnummers staan, ook gereserveerd?

## Aanvulling 2026-12-02: besluiten van Matthijs

De tekst hierboven blijft staan. Matthijs heeft de zeven keuzes en de open vragen 1 tot en met 4 beantwoord.

| # | Keuze | Besluit |
| --- | --- | --- |
| 1 | Welke nummers | Alleen de 799 BSN's die in de testset én in de lijst met testnummers staan |
| 2 | Hele personen of alleen nummers | Hele personen |
| 3 | De namen in de specificaties | **Anders dan het voorstel:** de testinwoners krijgen de voornaam van hun testpersoon, ook als account. Matthijs past de vier specificaties aan |
| 4 | Gemeenten | Een vaste gemeentecode per gemeente; het adres blijft dat uit de testset |
| 5 | Hoeveel in de repo | Alleen de gekozen personen, als bestand met herkomst. De .ods-bestanden niet |
| 6 | De elfproef | `parseBsn` toetst de elfproef; `controleer-realms.mjs` laat alleen de gekozen testnummers toe |
| 7 | Het onbekende BSN | Een gereserveerd testnummer dat in geen persoonslijst staat |

### De koppeling van gemeenten

| Gemeente | Gemeentecode in de testset | Plaats van de adressen |
| --- | --- | --- |
| Vlietdorp | 0518 | 's-Gravenhage |
| Heuvelstad | 0363 | Amsterdam |

- [F] Vlietdorp en Heuvelstad blijven fictieve gemeenten. De code zegt alleen uit welk deel van de testset hun inwoners
  komen. Een inwoner van Vlietdorp heeft dus een adres in 's-Gravenhage; dat is een bekende afwijking.
- [F] De gesimuleerde BRP van een gemeente kent alleen de gekozen personen met de eigen gemeentecode. Melden met een
  BSN dat die BRP niet kent, wordt geweigerd, zoals nu (open vraag 4).
- [P] Waar het vastligt: het besluit in ADR-0025 (aanvulling 2026-12-02). In de code komt in stap B2 één tabel bij de
  gesimuleerde BRP: per gemeente de gemeentecode, per testinwoner de persoonslijst. `controleer-realms.mjs` toetst de
  realms tegen die tabel.

### De testinwoners

| Nu | Wordt | Persoonslijst | Gemeente |
| --- | --- | --- | --- |
| Sam (`sam`) | Kees de Hoop (`kees`) | Lg01_538 | Vlietdorp (0518) |
| Noor (`noor`) | Marieke Zaal (`marieke`) | Lg01_566 | Vlietdorp (0518) |
| Lotte (`lotte`) | Anita van Buren (`anita`) | Lg01_288 | Heuvelstad (0363) |

- [F] Alle drie zijn volwassen, niet opgeschort en zonder geheimhouding. Hun BSN staat in beide bestanden, in de lijst
  met de aantekening dat het in de proefomgeving in gebruik is.
- [F] De omvang van de hernoeming: 78 keer in de vier specificaties (Matthijs), en ongeveer 65 bestanden daarbuiten,
  waarvan 36 in `apps/api`. Reviews, voortgang en lessen beschrijven wat er toen was en blijven zoals ze zijn.

### Gevolgen voor de stappen

- [F] Stap B0 is hiermee gedaan: de besluiten staan hier, in ADR-0025 en bij V11 in `regels.md`.
- [P] De hernoeming hoort bij stap B2 en gaat in één pull request met de specificaties. De drivers leiden het account
  af van de naam in de specificatie ("Kees" wordt `kees`); zonder de aangepaste specificaties is die pull request rood.
  Ik zet in de beschrijving de precieze vervangingen (Sam wordt Kees, Noor wordt Marieke, Lotte wordt Anita); Matthijs
  past de vier bestanden aan op dezelfde branch.
- [P] Het onbekende BSN kiezen we in stap B3, uit de 123 testnummers zonder persoonslijst.
- [F] Open vraag 5 (aan RvIG) is voor nu niet nodig: keuze 1 gebruikt alleen de 799 nummers.
- [Q] Drie personen zijn genoeg voor wat er nu getest wordt. Vraagt een test er meer (bijvoorbeeld melden namens een
  ander), dan kiezen we die erbij uit dezelfde gemeentecode.

## Aanvulling 2026-12-02: stap B1, één plek voor testpersonen

Nog dezelfde nummers; het gedrag is niet veranderd.

- [F] **De tabel:** `apps/api/src/personen/adapters/testinwoners.ts`. Per account de testinwoner (gemeente, BSN, naam,
  geboortedatum, adres) en het BSN dat geen gemeente kan kennen. Het bestand heeft geen imports, zodat ook `tests/`
  het leest. Hier komen in stap B2 de personen uit de testset en de gemeentecodes.
- [F] **De gesimuleerde BRP** leidt haar vaste set af van de tabel.
- [F] **De tests van de API** (22 bestanden) gebruiken namen uit `testhulp/bsn.testhulp.ts`: `TESTBSN_A` en `TESTBSN_B`
  (de plaatshouders `BSN-A` en `BSN-B` van de golden cases), `TESTBSN_ANDERE_GEMEENTE` en `TESTBSN_ONBEKEND`. De namen
  hangen niet aan een account: in stap B2 hoeven deze tests niet te veranderen.
- [F] **Buiten de API** lezen de drivers (`tests/drivers/bsn.ts`), de toegankelijkheidscheck, het schermenboek en de
  componenttest van het contactmoment dezelfde tabel. De drivers lazen het BSN eerst uit de realm-export.
- [F] **De bewaking:** `testinwoners.test.ts` toetst dat de realms precies de accounts uit de tabel noemen, in dezelfde
  gemeente en met hetzelfde BSN; dat geen twee testinwoners een BSN delen; dat geen nummer de elfproef haalt (de
  aanname tot stap B2); en dat de gesimuleerde BRP elke testinwoner alleen in de eigen gemeente kent.
- [F] **Twee nummers die de eerste telling miste**, gevonden met een tweede, bredere zoekopdracht: een synthetisch
  nummer in `portaal.controller.test.ts`, en in `mijn-teams.controller.test.ts` een nummer dat de elfproef haalt en in
  de testset van RvIG staat (B-030), zoals het nummer van 2026-12-01. Beide zijn vervangen door een naam uit de
  testhulp. De typecheck vindt zo'n los nummer niet: het is gewoon tekst. Tot de controle uit stap B3 er is, vindt
  alleen zoeken ze.
- [F] **Wat blijft staan:** de nummers in de realms (JSON, bewaakt door de test hierboven), in de fixture van
  `scripts/ci/test-controles.sh` (die de controle op de realms toetst en in stap B2 met die controle verandert) en in
  documentatie (het demoscript, reviews).
- [P] **Voor stap B3:** `synthetischNummer()` in de testhulp maakt willekeurige nummers die de elfproef niet halen;
  zeven testbestanden gebruiken het. Met de elfproef in `parseBsn` hebben die een andere bron nodig.
- [Q] De fixture van `test-controles.sh` gebruikt het bekende voorbeeldnummer dat de elfproef haalt, om te toetsen dat
  de controle zo'n nummer weigert. Of dat een uitgegeven BSN is, is niet nagegaan. In stap B2 wordt het een
  gereserveerd testnummer dat niet in de tabel staat.

## Aanvulling 2026-12-02: stap B2, de testinwoners uit de testset

- [F] **De tabel** (`apps/api/src/personen/adapters/testinwoners.ts`) noemt nu de versie van de testset, per gemeente
  de gemeentecode en per account de persoon met het nummer van zijn persoonslijst:

| Account | Persoon | Persoonslijst | Gemeente (code) |
| --- | --- | --- | --- |
| `kees` | Kees de Hoop | Lg01_538 | Vlietdorp (0518) |
| `marieke` | Marieke Zaal | Lg01_566 | Vlietdorp (0518) |
| `anita` | Anita van Buren | Lg01_288 | Heuvelstad (0363) |

- [F] **De gesimuleerde BRP** kent per gemeente de personen met de gemeentecode van die gemeente.
- [F] **De realms** noemen de drie accounts met de naam en het BSN van de testpersoon.
- [F] **`controleer-realms.mjs`** toetst elke inwoner in een realm tegen de tabel (account, gemeente, nummer).
  `test-controles.sh` toetst vijf nieuwe weigeringen: een nummer dat niet in de tabel staat, het nummer van een
  andere testinwoner, een account dat niet in de tabel staat, een testinwoner van een andere gemeente en een tabel die
  ontbreekt. De fixture heeft een eigen kleine tabel met synthetische nummers; het voorbeeldnummer dat de elfproef
  haalt (de [Q] uit stap B1) staat er niet meer in.
- [F] **`testinwoners.test.ts`** toetst: de realms gelijk aan de tabel; elk BSN haalt de elfproef en ligt in de reeks
  9999; de gemeentecode van elke testinwoner is die van zijn gemeente; het account is de voornaam in kleine letters.
- [F] **De hernoeming** buiten de specificaties: de integratietests van API en BFF, de drivers, axe op het portaal,
  Terug na uitloggen, het schermenboek en de componenttest van het portaal, de scripts (`lokaal.sh`, de rooktest in
  `cluster/op.sh`), het demoscript, `CLAUDE.md` en `.claude/rules/testen.md`. Waar een test de naam of het adres
  toont, komt die uit de tabel.
- [F] **Anders dan de telling van 2026-12-02** ("ongeveer 65 bestanden, waarvan 36 in `apps/api`"): de unittests bij
  de golden cases zijn niet hernoemd. De golden cases houden hun eigen, verzonnen personen (Sam Jansen, Noor Meijer),
  en GC-021 en GC-022 kunnen niet met een hele persoon uit de testset. Die personen houden in de tests een synthetisch
  nummer uit `testhulp/bsn.testhulp.ts`; in stap B1 hingen `TESTBSN_A` en `TESTBSN_B` nog aan de tabel. Zo staat een
  nummer uit de testset alleen bij de persoon uit de testset (keuze 2).
- [Q] Voor Matthijs: is dat goed, of moeten ook de golden cases en hun unittests de testpersonen noemen? Zie ADR-0025
  (aanvulling over stap B2).
- [A] De huisletter van Marieke Zaal staat achter het huisnummer, aaneen (`219B`): het contract heeft één veld.
- [F] **Wat blijft staan:** ADR's, reviews, voortgang, lessen en eerdere plannen beschrijven wat er toen was.

### De specificaties (Matthijs)

De vier bestanden in `tests/specificaties/` noemen de testinwoners 83 keer, op 78 regels (de telling van 2026-12-02
telde regels). Drie vervangingen, als heel woord en hoofdlettergevoelig, in `contactmoment.feature`,
`documenten.feature`, `melden-in-het-portaal.feature` en `verslag-en-correctie.feature`:

| Was | Wordt | Keer |
| --- | --- | --- |
| Sam | Kees | 63 |
| Noor | Marieke | 17 |
| Lotte | Anita | 3 |

- [F] De namen staan alleen in stappen en in twee regels commentaar, niet in de titel van een scenario.
  `tests/scenarios.ts` verandert dus niet.
- [F] "zijn melding" bij Sam blijft kloppen: Kees is een man.
- [F] Tot de specificaties zijn aangepast, falen de specificaties in `pnpm controle:omgeving` en in de job `cluster`:
  de drivers leiden het account af van de naam ("Sam" wordt `sam`, en dat account bestaat niet meer).

## Aanvulling 2026-12-02: stap B3, de elfproef en het onbekende BSN

- [F] **De bron:** de elfproef had nog geen bron in het register. Nu wel: B-033 (elk BSN heeft negen cijfers en haalt
  de 11-proef; anders is het geen BSN) en B-034 (de formule). Beide van RvIG, gelezen op 2026-12-02.
- [F] **`parseBsn`** toetst negen cijfers en de elfproef (R-006). Een nummer dat de elfproef niet haalt, geeft in de
  body een invoerfout (400) en in een token geen inwoner (401). De werkplek toont bij het contactmoment een vaste zin
  over het BSN.
- [F] **Het onbekende BSN** is een gereserveerd testnummer zonder gebruik, dat nergens in de testset staat (keuze 7).
  Het scenario met het onbekende BSN toetst zo de weigering van de gemeente (422), niet de vorm.
- [F] **Correctie op "Bij keuze 7":** de 123 nummers zijn die waar in de lijst "Gereserveerd voor RNI Proefomgeving"
  bij staat. Nergens in de testset, over alle kolommen geteld, staan 53 nummers die met 9999 beginnen. Bij twee
  daarvan staat geen gebruik.
- [F] **Verzonnen personen** (de golden cases: `BSN-A`, `BSN-B`) krijgen een gereserveerd testnummer uit de reeks die
  met 0000 begint: 453 nummers zonder gebruik en buiten de testset (B-031, geteld op 2026-12-02).
- [F] **`synthetischNummer()`** (het voorstel uit stap B1): van de zeven testbestanden gaan er drie over op een
  gereserveerd testnummer, omdat hun nummer door `parseBsn` gaat (`koppelen`, `actortype-inlog` en `portaal`, alle
  drie integratietests). De andere vier houden een willekeurig nummer dat de elfproef niet haalt: het staat alleen in
  een tekst of gaat rechtstreeks de database in.
- [F] **De tests:** de domeintest rekent de elfproef na op het nummer van een testinwoner; de controllertest en de
  integratietests toetsen 400 en 401; `testinwoners.test.ts` bewaakt de reeksen van de vaste nummers.
- [F] **Dreigingsmodel portaal, P5:** gedaan.
- [Q] Open: een check op de elfproef in de database; het nummer met negen nullen; en de vraag uit stap B2 over de
  personen van de golden cases. Zie ADR-0025 (aanvulling over stap B3).

## Aanvulling 2026-12-02: besluiten na stap B3, stap B4 en het voorstel voor stap B5

Besluiten van Matthijs (2026-12-02):

| Vraag | Besluit |
| --- | --- |
| Een check op de elfproef in de database, als tweede slot? | Ja; de migratie weigert op rijen die de elfproef niet halen (stap B5) |
| Negen nullen halen de elfproef; uitsluiten? | Voor nu niet |
| Houden de golden cases hun eigen, verzonnen personen? | Nee: ook de golden cases gebruiken personen uit de testset (stap B4) |
| Wie is in GC-020 de persoon met `BSN-B`? | Marieke Zaal |
| Mogen GC-021 en GC-022 het paar Paula Prins gebruiken? | Ja |

### Stap B4: de golden cases met personen uit de testset

- [F] 22 golden cases noemen Sam of Noor, op 28 regels. Sam Jansen wordt Kees de Hoop en Noor Meijer wordt Marieke
  Zaal, zoals in de specificaties.
- [F] GC-021 en GC-022 vragen iemand met dezelfde naam en geboortedatum als P-1 en een ander adres, in GC-022 ook met
  een ander BSN. De testset heeft in gemeentecode 0518 zo'n paar: twee keer Paula Prins (Lg01_475 en Lg01_763). In
  die twee cases is P-1 Paula Prins van Lg01_475; de invoer zonder BSN (GC-021) en de persoon met `BSN-B` (GC-022)
  hebben het adres van Lg01_763.
- [F] Het paar staat in de tabel met testinwoners als `NAAMGENOTEN`: in de gesimuleerde BRP, zonder account.

De vervangingen in `docs/context/wmo-melding/golden-cases/` (alleen Matthijs kan ze doen), in deze volgorde:

| Waar | Was | Wordt |
| --- | --- | --- |
| GC-021, P-1 | achternaam Jansen, voornamen Sam, geboortedatum 1985-02-14, postcode 0000 ZZ en huisnummer 7 | achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2512CK en huisnummer 13 |
| GC-021, de invoer en P-2 | achternaam Jansen, voornamen Sam, geboortedatum 1985-02-14, postcode 0000 YY en huisnummer 19 | achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2516BA en huisnummer 7B |
| GC-022, P-1 | Sam Jansen, geboortedatum 1985-02-14 en adres Voorbeeldstraat 7, 0000 ZZ Vlietdorp | Paula Prins, geboortedatum 1962-05-28 en adres Looijerstraat 13, 2512CK 's-Gravenhage |
| GC-022, de BRP en P-2 | Sam Jansen, geboortedatum 1985-02-14 (, of en) adres Voorbeeldstraat 19, 0000 YY Vlietdorp | Paula Prins, geboortedatum 1962-05-28 (, of en) adres Binckhorstlaan 7B, 2516BA 's-Gravenhage |
| GC-019 | geboortedatum 1985-02-14 en adres Voorbeeldstraat 7, 0000 ZZ Vlietdorp | geboortedatum 1967-04-19 en adres Groenewegje 135, 2515LR 's-Gravenhage |
| GC-020, twee keer | geboortedatum 1988-04-12 (, of en) adres Voorbeeldstraat 12, 0000 ZZ Vlietdorp | geboortedatum 1962-05-20 (, of en) adres Javastraat 219B, 2585AK 's-Gravenhage |
| Alle 22, als heel woord | Sam; Noor; Jansen; Meijer | Kees; Marieke; de Hoop; Zaal |

- [F] De verwijswoorden blijven kloppen: Kees is een man, Marieke een vrouw; GC-021 en GC-022 gebruiken er geen.
- [F] De unittests bij de golden cases gebruiken dezelfde personen. Tot de golden cases zijn aangepast, falen drie
  tests in `voorbeeldcasussen-dekking.test.ts` (GC-020, GC-021 en GC-022): die test eist de datums uit de golden case
  letterlijk in de test.
- [F] Getoetst met een kopie van de golden cases buiten de repo, waarin deze vervangingen zaten: alle unittests groen.
- [F] Matthijs voerde de vervangingen uit met een eenmalig script; dat is daarna weer weggehaald. GC-051 noemde ook
  het e-mailadres `sam.jansen@example.org`, dat het script niet ving (kleine letter); dat werd
  `kees.dehoop@example.org`, zoals in de tests van GC-051.

### Stap B5: de elfproef als check in de database

- [F] Gebouwd (2026-12-03): migratie `0022-bsn-elfproef`, getoetst in `migratie-0022.integratie.test.ts`.
- [F] Een migratie zet een functie in de database die de elfproef uitrekent, en een check op `persoon.bsn` die haar
  gebruikt, naast de check op negen cijfers. Dezelfde formule als `haaltElfproef` (B-034); een test houdt de twee
  gelijk met dezelfde voorbeelden.
- [F] Besluit: de migratie weigert op een database met rijen die de elfproef niet halen, met een melding die zegt
  wat te doen (`pnpm infra:down`), zoals migratie 0017. Een herstel uit een back-up van vóór stap B2 verandert dan
  niets en meldt waarom.
- [F] `gemeente-scheiding.integratie.test.ts` schrijft nu nummers zonder elfproef rechtstreeks in de database. Die
  gaan over op een gereserveerd testnummer dat de database nog niet kent. De reeks heeft 363 nummers; een database
  die blijft staan, is na enkele tientallen runs op. Dan `pnpm infra:down`; de melding zegt dat.
- [F] De migratie raakt `apps/api/src/database/migraties/`: de job `cluster` draait dan op de pull request, met de
  hersteloefening.

### Stap B5, gebouwd (2026-12-03)

- [F] De functie heet `bsn_haalt_elfproef`; de check `persoon_bsn_elfproef` staat naast `persoon_bsn_negen_cijfers`.
  Een persoon zonder BSN blijft mogelijk. De functie gebruikt alleen wat in pg_catalog staat, omdat een herstel de
  back-up met een lege search_path terugzet, en haar body staat als tekst, zodat ze na een back-up en herstel
  letterlijk gelijk is.
- [F] `migratie-0022.integratie.test.ts` vergelijkt de functie met `haaltElfproef` op de vaste nummers uit de tests,
  de randen en ruim 2000 willekeurige nummers, en toetst de weigering: de melding noemt het aantal rijen en
  `pnpm infra:down`, niet de nummers, en na de weigering is er niets veranderd. Up mag twee keer (LES-0014).
- [F] `gemeente-scheiding.integratie.test.ts` kiest uit `vrijeTestnummers()` (`bsn.testhulp.ts`) een nummer dat in
  geen van beide gemeenten bij een persoon staat; zijn er geen meer, dan zegt de fout `pnpm infra:down`. De test
  toetst ook dat de database een nummer zonder elfproef weigert.
- [F] Een lokale database met personen van vóór stap B3 moet weg: `pnpm infra:down`. Dat staat in CLAUDE.md, naast
  migratie 0017.
