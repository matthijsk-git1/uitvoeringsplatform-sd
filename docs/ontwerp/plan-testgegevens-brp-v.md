# Plan: test-BSN's en testgegevens uit de proefomgeving BRP-V

- Datum: 2026-12-01
- **Status: voorstel.** Wacht op besluit van Matthijs. Er is nog niets gebouwd.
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
