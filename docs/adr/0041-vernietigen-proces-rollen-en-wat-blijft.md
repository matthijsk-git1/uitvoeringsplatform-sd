# ADR-0041: Vernietigen: het proces, de rollen en wat er blijft

- Status: besloten
- Datum: 2026-12-20
- Beslisser: Matthijs, 2026-12-20 ("Goedgekeurd!", op de voorstellen van ADR-0040 en ADR-0041). Het plan staat in `docs/ontwerp/plan-stap-10.md` (besloten 2026-12-20);
  dit ADR werkt ST5, ST6 en ST7 uit voor fase C. Akkoord op dit ADR is ook het moment om fase C uit te stellen (ST2); dat is niet gebeurd, fase C gaat door.

## Context

R-035 en R-036 (`docs/context/archief/regels.md`) zeggen wat er moet gelden: een afgeleide vernietigingslijst, een
controle door de teamleider, vernietigen als beheercommando met een verklaring, auditregels die blijven, en een
herstel dat vernietigde zaken niet terugbrengt. Dit ADR zegt hoe.

- [F] Vernietigen als de bewaartermijn voorbij is (B-022 art. 5.3), volgens een procesbeschrijving en met een
  verklaring (B-039 art. 4.1; B-038 art. 4.1 en 4.2).
- [F] Vernietigen is het enige in het platform dat niet terug te draaien is. Elke andere tabel van een zaak groeit
  alleen; geen databaserol behalve de eigenaar mag nu verwijderen (ADR-0012).
- [F] Documenten liggen in een bucket per gemeente met Object Lock in `GOVERNANCE`; alleen de sleutel beheer mag de
  lock omzeilen, en de API heeft die sleutel niet (ADR-0030).
- [F] Back-up en herstel draaien als beheercommando in een kortlevende pod met het image van de API, als de
  beheerrol, met een auditregel met het actortype `beheer` (`scripts/cluster/herstel.sh`, herstel-cli). Het herstel
  bewaart de auditregels van na de back-up (LES-0009).
- [F] Een schrijvende use case op een melding neemt eerst de lock (ADR-0033).
- [F] De teamleider ziet in de teamwerkvoorraad vaste velden zonder inhoud, alleen van de eigen teams (ADR-0020).
- [F] Elk doel hoort bij één rol (R-005, R-024).

## Opties

### 1. Hoe liggen de controle en de verklaring vast?

#### Optie 1A: drie tabellen waaraan alleen wordt toegevoegd
`vernietigingsoordeel` (de zaak, akkoord of uitzondering, de reden en de einddatum bij een uitzondering, door wie,
wanneer, en de laatste wijziging van de zaak op dat moment) en `vernietigingsverklaring` (R-036), en de lijst zelf
afgeleid. Het laatste oordeel telt; een akkoord geldt alleen zolang de laatste wijziging van de zaak gelijk is aan
die in het oordeel.
- Voor: afleiden in plaats van bijwerken (ADR-0029); "het akkoord vervalt" is geen handeling maar een vergelijking,
  dus het kan niet vergeten worden. [P]
- Voor: een oordeel verwijst naar de zaak met een ID zonder vreemde sleutel naar `melding`, zodat het na het
  vernietigen kan blijven staan als deel van het bewijs. [P]
- Tegen: het oordeel overleeft de zaak; het bevat het ID van de teamleider en een vrije reden. De reden mag geen
  persoonsgegevens van de inwoner bevatten; dat is niet af te dwingen. [Q] voor de privacy officer.

#### Optie 1B: een stand per zaak die wordt bijgewerkt
- Voor: eenvoudig te lezen. [P]
- Tegen: bijwerken; "vervalt bij een nieuwe vastlegging" moet dan in elke schrijvende use case. [F]

### 2. Met welk doel werkt de teamleider?

#### Optie 2A: een nieuw doel `bewaartermijn bewaken` bij de rol `teamleider`
- Voor: één doel per rol blijft gelden; de inwoner ziet in "wie zag mijn gegevens" waarvoor er gekeken is. [P]
- Tegen: een derde doel voor de teamleider. De grondslag is B-022 art. 5.3 en B-001 art. 5.3.4 [A, eigen lezing].

#### Optie 2B: `termijnen bewaken`
- Voor: geen nieuw doel. [P]
- Tegen: dat doel gaat over de onderzoeks- en de beslistermijn; de tekst in het portaal klopt dan niet. [F]

### 3. Als wie draait het beheercommando?

#### Optie 3A: een eigen databaserol `vernietiger_<gemeente>`
Mag verwijderen uit de tabellen van een zaak en toevoegen aan `vernietigingsverklaring` en `audit`; mag niets
lezen wat het daarvoor niet nodig heeft, en niets aan `audit` veranderen of verwijderen. Het wachtwoord staat
alleen in de pod van het commando.
- Voor: de minste rechten; de rol kan de audit niet aantasten, wat de eigenaar wel kan. [P]
- Voor: zoals `kennisgever_`, `teambeheer_` en `ketenverzender_` (ADR-0031, ADR-0035, ADR-0038). [F]
- Tegen: een vijfde rol per gemeente; een volume van daarvoor moet weg (`pnpm infra:down`), en het herstel moet de
  rol kennen. [F]

#### Optie 3B: de beheerrol, zoals het herstel
- Voor: geen nieuwe rol. [F]
- Tegen: de eigenaar mag alles, ook de audit wijzigen; een fout in het commando heeft geen tweede grens. [F]

### 4. In welke volgorde gaan database en objectopslag?

#### Optie 4A: eerst de database in één transactie per zaak, dan de objecten, met een rij die bijhoudt wat nog moet
De transactie neemt de lock op de melding, toetst opnieuw (op de lijst, akkoord, akkoord niet vervallen), schrijft
de verklaring en de auditregel, legt per document de objectsleutel vast in `te_vernietigen_object`, en verwijdert
de rijen. Daarna verwijdert het commando de objecten met alle versies en schrapt de rij. Een volgende run maakt af
wat bleef liggen.
- Voor: na de transactie is de zaak voor iedereen weg; een object dat blijft liggen, is onbereikbaar via de API en
  staat op een lijst die een controle kan lezen. [P]
- Tegen: tussen de twee stappen bestaat het object nog. De verklaring zegt dan "vernietigd" terwijl de inhoud er
  nog is. [P] De verklaring krijgt een tijdstip "objecten verwijderd"; pas dan is ze compleet.

#### Optie 4B: eerst de objecten, dan de database
- Voor: de verklaring ontstaat pas als alles weg is. [P]
- Tegen: valt het commando ertussen stil, dan wijst een document in de database naar niets, zonder verklaring. [P]

### 5. Wat doet het herstel?

#### Optie 5A: de verklaringen en de oordelen bewaren zoals de audit, en opnieuw vernietigen
Herstel-cli bewaart `vernietigingsverklaring`, `vernietigingsoordeel` en `te_vernietigen_object` van na de
back-up, en verwijdert in dezelfde transactie elke zaak die een verklaring heeft. `oefen-herstel.sh` toetst het met
een vernietigde zaak; `test-herstel-schema.sh` met een back-up van vóór de migratie.
- Voor: ST7; vernietigd blijft vernietigd, ook als het herstel slaagt en daarna niemand meer kijkt. [F]
- Tegen: het herstel krijgt een derde taak naast terugzetten en migreren, en heeft dan zelf verwijderrechten nodig
  op de tabellen van een zaak; het draait al als de eigenaar. [F]
- Tegen: de objecten zijn al weg; een teruggezet document zou naar niets wijzen. Omdat de zaak opnieuw weggaat,
  blijft dat niet staan. [F]

#### Optie 5B: alleen melden
- Tegen: zie ST7. Niet gekozen in het plan.

### 6. Wie start het commando, en hoe vaak?

#### Optie 6A: een mens, met `pnpm cluster:vernietig <gemeente>`
Zoals `cluster:herstel`: uitsluitend naar de context `kind-uitvoeringsplatform`, een kortlevende pod, de uitkomst
op het scherm (hoeveel vernietigd, hoeveel geweigerd en waarom, zonder persoonsgegevens). Zonder `--voer-uit` toont
het alleen wat het zou doen.
- Voor: vernietigen is een bewuste handeling; de sleutel en het wachtwoord bestaan alleen tijdens de run. [P]
- Tegen: het gebeurt alleen als iemand het doet; een akkoord kan blijven liggen. [P] De lijst toont de stand
  "akkoord, nog niet vernietigd".

#### Optie 6B: een CronJob
- Tegen: het systeem vernietigt dan uit zichzelf (aanname in het plan: nooit); de sleutel staat blijvend in het
  cluster. [F]

## Besluit

**1A, 2A, 3A, 4A, 5A en 6A** (besloten 2026-12-20, het voorstel).

- De auditregels van een vernietigde zaak blijven (ST6). De vernietiging schrijft per zaak één regel `vernietigen`
  met het actortype `beheer`; een overgeslagen zaak één regel `vernietigen geweigerd` met de reden.
- De verklaring bevat: het ID van de zaak, de categorie met nummer, termijn en grondslag zoals ze golden, de laatste
  wijziging, de vroegste dag, de aanleiding (nu alleen `termijn verstreken`), wie akkoord gaf en wanneer, het
  tijdstip, het systeem en de versie, de wijze, het aantal documenten, en het tijdstip waarop de objecten weg waren.
  Geen naam, geen BSN, geen adres, geen tekst uit de zaak.
- De persoon gaat mee als er daarna geen melding en geen contactmoment van hem is, in dezelfde transactie.
- [P] Een zaak zonder team (R-035, open vraag) staat bij geen enkele teamleider op de lijst. De uitvoer van het
  commando noemt haar als "geen team"; ze gaat niet weg tot een teamleider haar kan beoordelen.

- Aanvulling (2026-12-21, stap C4, het commando): `pnpm --filter @uitvoeringsplatform/api vernietig <gemeente>`
  draait voor één gemeente en leest alleen het wachtwoord van die gemeente. Zonder `--voer-uit` een proef, met
  `--zaak=<nummer>` alleen die zaken, hoogstens 500 zaken per run. De rechten van de rol staan in migratie 0039
  (ADR-0012, aanvulling 2026-12-21). De reden van een weigering staat in de uitvoer, niet in de audit [P]. De
  keuzes bij het bouwen staan bij R-036 in `docs/context/archief/regels.md`. De objectopslag, het herstel en het
  cluster volgen (C5 tot en met C7); tot dan staan de sleutels van de objecten in `te_vernietigen_object`.
- Aanvulling (2026-12-21, stap C5, de objectopslag): na de ronde in de database verwijdert het commando de
  objecten van elke verklaring zonder het tijdstip "objecten verwijderd", ook van een eerdere run, en zet dan dat
  tijdstip met een auditregel `objecten vernietigen` [P]. Eerst de opslag, dan de rij van de lijst. Een object waar
  nog een document naar wijst, blijft staan [P]. Mislukt er een, dan eindigt het commando met een fout en maakt
  een volgende run het af. Met `--voer-uit` moet de sleutel beheer er zijn vóór er iets in de database gebeurt; een
  proef vraagt de objectopslag niets (ADR-0030, aanvulling 2026-12-21).
- Aanvulling (2026-12-21, stap C6, het herstel): `herstel()` bewaart vóór het terugzetten de oordelen, de
  verklaringen en de lijst `te_vernietigen_object`, en zet ze daarna terug: wat de back-up niet heeft erbij, het
  tijdstip "objecten verwijderd" van vóór het herstel, en de lijst zoals ze was (het herstel zet de objectopslag
  niet terug). Daarna gaat elke zaak met een verklaring die de back-up terugbracht opnieuw weg, met de persoon waar
  niets meer naar wijst, en met een auditregel `opnieuw vernietigen na herstel` per zaak [P] (actortype `beheer`,
  doel `bewaartermijn bewaken`). Alles in de ene transactie van het herstel. De uitvoer noemt aantallen; `herstel.sh`
  meldt het. `test-herstel-schema.sh`, geval 7, toetst het, ook een tweede herstel uit dezelfde back-up; de
  gevallen 1 en 2 een back-up van vóór migratie 0038.
- Aanvulling (2026-12-21, stap C7, het cluster): `pnpm cluster:vernietig <gemeente> [--voer-uit] [--zaak=<nummer>]`
  (`scripts/cluster/vernietig.sh`) start het commando in een kortlevende pod met het image van de API op digest.
  De pod krijgt alleen het wachtwoord van de rol van die ene gemeente en, alleen met `--voer-uit`, de sleutel
  beheer van de objectopslag; het netwerkbeleid `vernietig` laat hem alleen bij postgres en de objectopslag.
  `controleer-afscherming.sh` toetst het beleid en welke geheimen de pod krijgt. De eerste echte vernietiging in
  het cluster is die van `oefen-herstel.sh`, op een zaak die de oefening zelf maakt; daarna toetst de oefening dat
  een herstel haar niet terugbrengt (GC-189).

## Gevolgen

- Positief: twee partijen en drie toetsen (de lijst, het akkoord, opnieuw bij het vernietigen); de API krijgt geen
  recht om te verwijderen en geen sleutel die de lock omzeilt.
- Positief: de harde regel over de audit verandert niet.
- Negatief: een vijfde databaserol per gemeente, een nieuw commando in het cluster met eigen netwerkbeleid (alleen
  naar postgres en de objectopslag), en een herstel dat meer doet.
- Negatief: na het vernietigen wijzen de auditregels van de zaak naar niets. "Wie zag mijn gegevens" toont ze dan
  niet meer, want de afleiding loopt via de zaak (ADR-0036). De inwoner ziet de zaak en haar raadplegingen
  tegelijk verdwijnen. [Q] Moet hij de vernietiging zelf kunnen zien? Privacy officer; R-024 in fase C8.
- Negatief: een back-up van vóór de vernietiging bevat de zaak nog (B-052 par. 1.4). Buiten stap 10.
- Omkeerbaarheid: het ontwerp is te veranderen; een uitgevoerde vernietiging niet. Daarom draait het commando
  standaard zonder iets te doen, en is de eerste echte run in het cluster die van `oefen-herstel.sh`, op een zaak
  die de test zelf maakt.

## Open punten

- [Q] Wie ondertekent de verklaring, en gaat ze naar de archivaris? Archiefcollega.
- [Q] Moet de procesbeschrijving van B-038 art. 4.1 een document van de gemeente zijn? [P] Een hoofdstuk in
  `infra/k8s/README.md` beschrijft wat het systeem doet; de gemeente stelt haar eigen beschrijving vast.
- [Q] Vernietigen op verzoek (B-001 art. 5.3.5): de aanleiding in de verklaring laat ruimte; de regels komen later.
- [Q] De geschiedenis van de toewijzingen en het team van een vernietigde zaak: gaat mee met de zaak; de
  geschiedenis van teams en medewerkers zelf niet (geen categorie, ST4).
- [Q] Het toewijzingsnummer en de berichtidentificatie gaan nooit terug (ADR-0038); vernietigen verandert de
  reeksen niet.

## Aanvulling 2026-12-21: de acceptatielaag (stap C8)

- [F] De specificatie `bewaren-en-vernietigen.feature` heeft vijftien scenario's; drie lopen ook via de browser (de
  kaart op de zaak, de zin in het portaal en het akkoord op de vernietigingslijst), twaalf alleen via de API, elk met
  reden in `tests/scenarios.ts`.
- [F] Een zaak "van zestien jaar geleden" is een testgegeven via de database, als de beheerrol, met auditregels van
  toen: het oordeel en het vernietigen rekenen met de echte klok (optie 1A en 6A). De cliënt is een synthetische
  persoon zonder BSN.
- [F] De stap "beheer het vernietigen uitvoert" start het gebouwde commando met `--voer-uit`, als de rol
  `vernietiger_<gemeente>`, en altijd met `--zaak` voor de zaken van het eigen scenario: de database van de
  specificaties is gedeeld, en zonder `--zaak` zou het commando elke zaak met akkoord vernietigen (LES-0011). Dat kan
  alleen in `pnpm controle:omgeving`; in het cluster vernietigt `pnpm cluster:oefen-herstel`.
- [F] Axe toetst de vernietigingslijst met een zaak erop en het formulier om uit te zonderen, leeg en met de fouten
  bij de velden. De check geeft geen akkoord.
- [Q] Bij het schrijven gevonden, niet opgelost: het portaal ("mijn zaken", één zaak en de aanvraag) en het scherm
  Besluit voorbereiden rekenen bij elke melding een termijn uit en geven een fout als een datum buiten de
  feestdagentabel valt (nu 2026 tot en met 2028); alleen de werkvoorraad en de zaak in de werkplek tonen dan
  "onbekend". Een zaak blijft vijftien jaar, de tabel niet: een inwoner met een oude zaak kan zijn zaken dan niet
  meer openen. [P] Het portaal en het besluitscherm tonen dan ook "onbekend", of bij een afgeronde zaak geen termijn.
  Vastgelegd in issue #505; niet in deze stap. Opgelost op 2026-12-22: overal "onbekend" (ADR-0015, aanvulling).
  Daarom hebben de zaken uit het verleden in de specificatie geen testinwoner als cliënt.
- [F] Gedaan op 2026-12-21, na deze stap: de concept-cases van deze stap zijn golden cases, GC-172 tot en met GC-191 in
  `docs/context/archief/golden-cases/`, goedgekeurd door Matthijs. Een script is daarvoor niet meer nodig (ADR-0006, aanvulling
  2026-12-22).

## Aanvulling 2026-12-24: het vernietigingsregister buiten de database (AUD-038)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Ja, nu het register"), op het voorstel om het register nu te bouwen en
  geplande back-ups te laten wachten op de keuze voor de hosting.
- [F] Optie 5A bewaart de verklaringen uit de database waarin het herstel draait. Is die database weg, dan zijn de verklaringen dat
  ook: een oudere back-up bracht een vernietigde zaak terug, met de persoon erbij, zonder dat het herstel iets zei. Nagespeeld in
  `scripts/ci/test-herstel-register.sh`, eerst rood.
- Besluit: elke run met `--voer-uit` schrijft **het vernietigingsregister** van die gemeente in de objectopslag: alle verklaringen,
  en de lijst van objecten die nog weg moeten. Geen naam, BSN of adres, en geen oordelen, want de reden van een uitzondering is
  vrije tekst.
- [P] Het register staat vóór de run op onvolledig en erna op volledig. Lukt het eerste schrijven niet, dan wordt er niets
  vernietigd. Lukt het laatste niet, dan eindigt het commando met een fout en schrijft de volgende run alles alsnog. Zo ziet een
  herstel ook dat een run begon en het register daarna niet bijkwam. Het voorstel noemde alleen het schrijven na de run.
- [P] Het commando weigert als het register zaken kent die de database niet kent: anders wist een nieuwe, lege database bij haar
  eerste run wat het register van de vorige wist.
- **De plek:** een eigen bucket `register-<gemeente>`, met hetzelfde versiebeheer en dezelfde lock als de documenten (ADR-0030).
  De app-sleutels komen er niet bij. Het commando schrijft met de sleutel beheer, die het al had. Het herstel leest met een nieuwe
  sleutel `register`, die nergens kan schrijven en geen documenten leest. De herstelpod krijgt dus niet de sleutel beheer.
- **Het herstel:** zie de aanvulling van dezelfde dag in ADR-0021.
- De ruil: twee buckets per gemeente, een sleutel erbij, en de herstelpod mag nu ook naar de objectopslag. Vernietigen kan niet meer
  als de objectopslag niet bereikbaar is; dat kon al niet afgerond worden (optie 4A).
- [A] Eén run tegelijk per gemeente. Twee runs schrijven om de beurt, dus het register mist na afloop niets. Gaat de database
  verloren terwijl de ene run al klaar is en de andere nog loopt, dan staat het register op volledig terwijl het een zaak mist.
- [A] Het register staat op een ander volume dan de database, maar in hetzelfde cluster. Met echte gegevens hoort het op een aparte
  plek. Dat gaat mee met de keuze voor de hosting (AUD-008).
- [Q] Hoe lang blijft het register zelf? De verklaringen blijven nu altijd (ST7). Archiefcollega.
- Omkeerbaarheid: hoog; er is geen migratie. De bucket blijft staan als het register vervalt.

## Aanvulling 2026-12-24: een toekenning die nog loopt (AUD-085, migratie 0069)

- Aanleiding: een zaak met een toekenning tot 2035 ging na een akkoord gewoon weg, en de teamleider zag op de lijst niet dat ze nog liep. De termijn
  telt vanaf de laatste wijziging (B-001 art. 5.3.4 lid 1 [F]), dus tegen die tekst is het niet. Jeugd vernietigt nog niet, maar laat de termijn daar
  al pas na de einddatum beginnen (R-046 van jeugd).
- Akkoord van Matthijs op 2026-12-24 ("Ja, alle zes"): de lijst toont de einddatum, en een lopende toekenning houdt de zaak van de lijst (R-035).
- Het commando toetst dat zelf ook, op het moment van vernietigen (R-036). Zo gaat er ook niets weg op een akkoord van vóór deze regel. Daarvoor leest de
  rol `vernietiger_<gemeente>` één kolom erbij: `toewijzing_aanbieder.einddatum` (migratie 0069).
- Verduidelijking 2026-12-26: dat blijft zo als de toekenning daarna afloopt. Een akkoord van tijdens de toekenning telt nooit; de teamleider oordeelt
  opnieuw (GC-252). Eerst herleefde zo'n akkoord op de dag na de einddatum, want het einde is geen wijziging bij de zaak.
- De einddatum komt uit de toewijzing aan de aanbieder: elke bekendgemaakte toekenning heeft er één (R-031 van wmo-aanvraag), en de vernietiger hoeft de
  tekst van de beschikking dan niet te lezen. Ligt er geen einddatum vast, dan staat de zaak op de lijst met "niet bekend" [P].
- [P] De vroegste dag van vernietigen verandert niet. Bij Jeugd wel; [Q] welke van de twee juist is, weet de archiefcollega.
- Niet gebouwd: vastleggen welke mens het commando startte. Dat hoort bij de vragen aan de archiefcollega.

## Aanvulling 2026-12-27: dossiers bijzondere bijstand

- Status: besloten. Akkoord van Matthijs op 2026-12-27 ("Akkoord op alle zes adviezen"), op het voorstel met zes keuzes en hun nadelen. De regel is R-073 van inkomen; de rechten staan in ADR-0050,
  aanvulling van dezelfde dag.
- Aanleiding: een dossier bijzondere bijstand sluit en heeft een bewaartermijn (R-071 van inkomen), maar kon niet weg. Dit ADR gold tot nu alleen voor de Wmo.
- Besluit: **dezelfde route als bij de Wmo** (1A, 3A, 4A, 5A en 6A). Een afgeleide lijst, een teamleider die akkoord geeft, en een commando dat een beheerder start en dat onder een lock alles opnieuw toetst.
  Eerst de database, dan de objecten. Een herstel brengt een vernietigd dossier niet terug.

| Keuze | Besluit | Nadeel |
| --- | --- | --- |
| 1. Wie geeft akkoord | De inkomensteamleider van het team, per dossier, met een eigen doel `bewaartermijn inkomen bewaken` | De teamleider ziet de inhoud niet |
| 2. Loopt er bezwaar | De teamleider verklaart van niet; zonder die verklaring is er geen akkoord | Het systeem kan het niet nagaan ([Q] A4 van inkomen) |
| 3. Er is teruggevorderd | Zo'n dossier is voorlopig niet te vernietigen | Het blijft misschien te lang ([Q] A2) |
| 4. Een ander dossier gebruikt dezelfde draagkracht | Het dossier gaat weg. Alleen de bedragen en de periode van de draagkracht blijven, tot ook het andere dossier weg mag | Tijdelijk een klein spoor bij de inwoner ([Q] P4) |
| 5. Welke databaserol | De bestaande `vernietiger_<gemeente>` | Eén rol kan in twee domeinen verwijderen |
| 6. De betaling | Gaat mee, ook uit het betaaljournaal | Daarna is hier niet te zien dát er is betaald ([Q] A6) |

- **Het akkoord hoort bij één sluiting.** Bij de Wmo hoort het bij de laatste wijziging. Een inkomensdossier heeft een sluiting met een tijdstip, en gaat vanzelf open als er iets bij komt (ADR-0047). Is er een
  andere sluiting dan die de teamleider zag, dan geldt het akkoord niet.
- **De oordelen krijgen een eigen tabel**, `inkomensvernietigingsoordeel` (migratie 0113). De app-rol leest `vernietigingsoordeel`, en de Wmo mag niet zien dat er een dossier van Inkomen is. De verklaring
  blijft één tabel voor alle domeinen; die krijgt een domein, en een termijn in jaren of weken.
- Wat blijft: de auditregels, de verklaring, de oordelen met hun reden, en de persoon als een ander domein of een ander dossier die kent.
- Afgewezen: `vernietigingsoordeel` uitbreiden met een domein en de rijen per rol afschermen. Dan rust de scheiding op een filter in plaats van op een recht.
- Het bestaande commando doet beide domeinen in één run, elk in een eigen ronde. Een fout in het ene domein houdt het andere niet tegen; het commando eindigt dan met een fout.
- De draagkracht van keuze 4 verandert alleen via de databasefunctie `draagkracht_zonder_dossier` (migratie 0114). Die weigert zonder verklaring van vernietiging, en geeft geen bedrag terug.
- Gebouwd in vier stappen: de lijst en het akkoord in de API (2026-12-27); het commando (2026-12-27); het herstel, het register en het cluster (2026-12-27); het scherm (2026-12-28).
- Het scherm toont alleen vaste velden, zonder link naar het dossier: de teamleider ziet de inhoud niet (keuze 1). Bij een akkoord staat wat er weggaat, en het vakje over bezwaar en beroep staat nooit vooraf aan.
- De specificatie `bijzondere-bijstand-vernietigen.feature` heeft vier scenario's; het akkoord loopt ook via de browser en in het cluster. Ze gebruikt een afwijzing van zes jaar geleden. Een toekenning
  met een berekening en een betaling vernietigen de integratietests en `oefen-herstel.sh`.
- Het herstel (optie 5A) bewaart ook `inkomensvernietigingsoordeel` en vernietigt per domein opnieuw: eerst de Wmo, dan Inkomen, met dezelfde opdrachten als het commando. Een dossier van Inkomen gaat dus weer
  weg met zijn betaling, zijn persoon en zijn draagkracht. `test-herstel-schema.sh` (geval 7b), `test-herstel-register.sh` (deel 8) en `oefen-herstel.sh` toetsen het.
- **Overzicht van uitgezonderde dossiers** (2026-12-28; akkoord van Matthijs op die dag, "Akkoord op alle zes adviezen"). Een uitgezonderd dossier was tot de einddatum nergens te zien. Onder de lijst staat nu
  tot wanneer, waarom en wie het vastlegde, alleen van het eigen team en met een auditregel per dossier. Een andere einddatum is een nieuw oordeel met een eigen reden, dus geen nieuwe tabel. Het verzoek noemt
  de uitzondering die op het scherm stond; is er intussen een ander oordeel, dan gaat het niet door. Nadeel: de reden is vrije tekst en kan iets over de inwoner zeggen ([Q] P5 van inkomen). Voor de Wmo: de
  aanvulling van 2026-12-28 hieronder.
- Omkeerbaarheid: het ontwerp is te veranderen; een uitgevoerde vernietiging niet. Voor gebruik met echte gegevens bevestigen een archivaris (A1, A2, A5, A6), een jurist (A4) en een privacyfunctionaris (P4).
- Jeugd vernietigt nog niet.

## Aanvulling 2026-12-28: het overzicht van uitgezonderde zaken bij de Wmo

- Status: besloten. Akkoord van Matthijs op 2026-12-28: "Ja graag" op het voorstel voor het overzicht, en "Ja, net als bij bijzondere bijstand" op de vraag of de
  teamleider ook een andere laatste dag mag kiezen. De regel is R-035; GC-267 en GC-268.
- Aanleiding: een uitgezonderde zaak was tot de einddatum nergens te zien, en een verkeerde einddatum was pas na die dag te herstellen.
- Besluit: hetzelfde als bij bijzondere bijstand. Onder de lijst staat tot wanneer, waarom en wie het vastlegde, alleen van de eigen teams en met een auditregel per
  zaak. Een andere einddatum is een nieuw oordeel met een eigen reden (optie 1A), en gaat alleen door als de uitzondering die op het scherm stond nog geldt.
- Er is geen migratie en geen nieuw recht: de app-rol las `vernietigingsoordeel` en `medewerker` al.
- Het overzicht volgt ook een peildatum, zoals de lijst (ADR-0015), en is dan alleen om te lezen.
- Nadeel: de reden is vrije tekst en staat nu op een scherm. Wie eerder een reden schreef, kreeg niet de vraag om niets over de inwoner te schrijven; die staat er
  nu bij. [Q] Mag de reden daar staan? Zie R-035.
- Nadeel: met een latere einddatum blijft een zaak langer zonder dat ze eerst terugkomt op de lijst.
- Omkeerbaarheid: hoog.
