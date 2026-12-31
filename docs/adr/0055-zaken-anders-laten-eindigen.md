# ADR-0055: Een zaak anders laten eindigen dan met een toekenning

- Status: besloten
- Datum: 2026-12-31
- Beslisser: Matthijs (akkoord op 2026-12-31 op het voorstel "zaken anders laten eindigen", met alle vier de adviezen en de wijziging van het
  datamodel). Dit ADR werkt dat voorstel uit, voor de Wmo en voor Jeugd.

## Context

Een zaak bij de Wmo of Jeugd eindigt nu met een toekenning, of doordat de aanvrager zelf stopt (ADR-0045). Voor elk ander einde blijft de zaak
open, terwijl de termijn doorloopt (AUD-003). De consulent kan een inwoner dus geen nee geven waartegen hij bezwaar kan maken.

- [F] Het college beslist op een aanvraag (B-001 art. 2.3.5 lid 1). Afwijzen is ook een besluit, met een motivering en met bezwaar (B-007 art. 1:3
  lid 2, 3:45 en 3:46).
- [F] Steunt een afwijzing op gegevens die afwijken van wat de aanvrager zelf gaf, dan mag hij eerst reageren (B-007 art. 4:7).
- [F] Komen gevraagde gegevens niet binnen de gegeven termijn, dan mag het college besluiten de aanvraag niet te behandelen (B-007 art. 4:5).
- [F] Een bericht waarvoor kennelijk een ander bestuursorgaan bevoegd is, gaat onverwijld door, met bericht aan de afzender (B-007 art. 2:3).
- [F] De Wmo noemt geen termijn om na het onderzoek een aanvraag te doen (B-001 art. 2.3.2 lid 9). Wie "ziet af", blijft nu dus in de werkvoorraad.
- [F] Jeugdhulp afwijzen omdat het gezin het zelf kan, heeft geen wettelijke basis als de verordening niet uitwerkt hoe de gemeente dat weegt
  (B-065, r.o. 4.5 tot en met 4.8).
- [F] `afgerond` is definitief (R-004), en een melding heeft hoogstens één aanvraag (R-025).
- [F] Bijzondere bijstand kent al een afwijzing, een vraag om aanvulling en `niet behandelen` (R-061, R-063 en R-068; ADR-0047).

## Opties

### 1. Waar staat dat een besluit een afwijzing is?

#### Optie 1A: het bestaande concept en de bestaande beschikking krijgen een uitkomst
- Voor: voorbereiden, toetsen, terugsturen, vaststellen, per post versturen en de scheiding van functies gelden meteen ook voor een nee. [P]
- Voor: één aanvraag houdt hoogstens één besluit; de database bewaakt dat al (ADR-0037). [F]
- Tegen: velden die een toekenning nodig heeft, zoals de ingangsdatum, mogen bij een afwijzing niet gevuld zijn. De database moet dat per uitkomst
  bewaken. [P]

#### Optie 1B: een eigen tabel en een eigen route voor afwijzingen
- Voor: de tabellen van de toekenning veranderen niet. [P]
- Tegen: elke regel over toetsen, vaststellen en bekendmaken bestaat dan twee keer, en twee tabellen moeten samen bewaken dat er één besluit is. [P]

#### Optie 1C: een reeks besluiten, zoals bij Inkomen (ADR-0047)
- Voor: een later besluit, zoals een wijziging of een intrekking, past er ook in. [P]
- Tegen: dat is een grotere verbouwing van een route die werkt, voor iets dat nu niet wordt gebouwd. [P]

### 2. Hoe eindigt een zaak die is doorgestuurd of gesloten?

#### Optie 2A: een eigen tabel per einde, alleen toevoegen; sluiten is een afgeleide stand
- Voor: sluiten is terug te draaien zonder dat `afgerond` zijn betekenis verliest: de laatste rij telt, zoals bij de blokkade en de woonplaats. [P]
- Voor: wie het deed, wanneer en waarom blijft staan, ook na het heropenen. [P]
- Tegen: elke lijst en elke handeling moet weten dat een zaak gesloten kan zijn. Een vergeten lijst toont een gesloten zaak. Daarom komt er één
  plek die zegt of een zaak gesloten is, met een test per lijst. [P]

#### Optie 2B: een nieuwe status `gesloten` op de melding
- Voor: elke lijst filtert al op de status. [F]
- Tegen: heropenen is dan een stap terug in de status. Die bestaat niet (R-004), en Jeugd heeft geen melding. [F]

#### Optie 2C: alles naar `afgerond`
- Tegen: dan kan een cliënt die van gedachten verandert, niet meer aanvragen op zijn onderzoek, en is een vergissing niet te herstellen. [P]

### 3. Jeugdhulp afwijzen op eigen mogelijkheden

#### Optie 3A: alleen als de gemeente het artikel uit haar verordening heeft ingevuld
- Voor: zonder artikel mist zo'n besluit zijn basis (B-065). De brief kan het artikel noemen. [P]
- Tegen: het systeem ziet dat er een artikel staat, niet of het goed genoeg is. [P]

#### Optie 3B: de grond altijd aanbieden, met een waarschuwing
- Tegen: het systeem helpt dan aan een besluit waarvan al bekend is dat het bij de rechter geen stand houdt. [P]

#### Optie 3C: de grond bij Jeugd weglaten
- Tegen: een gemeente met een goede verordening kan dan een nee niet geven dat de wet toestaat (B-024 art. 2.3 lid 1). [P]

### 4. Een gesloten Wmo-zaak zonder aanvraag

#### Optie 4A: de zaak komt terug zodra de cliënt aanvraagt
- Voor: het onderzoek is gedaan, en de wet stelt geen termijn aan de aanvraag. [F]
- Tegen: na lange tijd kan het onderzoek verouderd zijn. De consulent beoordeelt dat. [P]

#### Optie 4B: de cliënt moet opnieuw melden
- Tegen: hij wacht dan opnieuw op een onderzoek dat er al is, zonder dat een regel dat vraagt. [P]

### 5. Wie stuurt door en wie sluit?

#### Optie 5A: de consulent alleen
- Voor: zo werkt intrekken ook (ADR-0045). De inwoner krijgt bericht met wat hij kan doen als het niet klopt, en sluiten is terug te draaien. [P]
- Tegen: één medewerker kan een open aanvraag onterecht als dubbel of overleden sluiten. [P]

#### Optie 5B: een tweede medewerker keurt het goed
- Voor: voorkomt die fout vooraf. [P]
- Tegen: kost bij elke zaak extra werk, ook bij "ziet af", waar niets op het spel staat. [P]

### 6. Iets anders of minder toekennen dan gevraagd

#### Optie 6A: niet in deze reeks, wel als eerste stap daarna
- Voor: het raakt ook het bericht aan de aanbieder. [P]
- Tegen: tot die tijd wijst de consulent af, en begint de inwoner voor iets anders opnieuw. [P]

#### Optie 6B: meteen meenemen
- Tegen: het volledige nee, het grootste gat, komt dan later. [P]

## Besluit

**1A, 2A, 3A, 4A, 5A en 6A.** Akkoord van Matthijs op 2026-12-31.

- **Vier einden.** Afwijzen en niet behandelen zijn besluiten: de consulent bereidt voor, een ander stelt vast, de inwoner kan bezwaar maken.
  Doorsturen en sluiten zijn geen besluit, en vervangen er dus nooit een dat de inwoner hoort te krijgen.
- **Het systeem stelt nooit een afwijzing voor.** De consulent kiest de grond uit een vaste lijst en schrijft de motivering. Het systeem zet het
  wetsartikel erbij.
- **Eerst laten reageren.** De consulent beantwoordt bij elke afwijzing of ze steunt op gegevens die afwijken van wat de aanvrager gaf. Zo ja, dan kan
  aanbieden pas na zijn reactie of na de termijn daarvoor.
- **De beslistermijn staat alleen stil als de wet dat zegt:** na een vraag om aanvulling, en bij uitstel waarmee de aanvrager schriftelijk instemde.
- **Sluiten** kent een vaste lijst redenen en geen "overig". Het is terug te draaien. **Doorsturen** niet, want de melding of aanvraag is dan al weg.
- Bij geen van de vier ontstaat een toewijzing of een bericht aan een aanbieder.
- Er komt geen nieuwe rol en geen nieuw doel bij.

Het datamodel:

| Wat | Hoe | Stap |
| --- | --- | --- |
| Uitkomst, gronden en wat bij een grond hoort | Kolommen op het concept en de beschikking van beide domeinen. Wat er al staat, is een toekenning | 2 en 3 |
| De gelegenheid om te reageren, met de reactie | Eigen tabel per domein, alleen toevoegen | 2 en 3 |
| Uitstel waarmee de aanvrager instemde | Eigen tabel per domein, alleen toevoegen | 2 en 3 |
| Het artikel uit de verordening | Een instelling van de gemeente voor Jeugd, met een geschiedenis (ADR-0051) | 3 |
| De vraag om aanvulling en wat er binnenkwam | Eigen tabellen per domein, alleen toevoegen | 4 |
| Doorsturen | Eigen tabel per domein, hoogstens één rij per zaak | 5 en 6 |
| Sluiten en heropenen | Eigen tabel per domein, alleen toevoegen; de laatste rij telt | 5 en 6 |

De regels staan in R-088 tot en met R-092 (`docs/context/wmo-aanvraag/regels.md`) en R-093 tot en met R-096 (`docs/context/jeugd/regels.md`).

Bij het uitwerken gekozen, binnen het akkoord [P]:

- **Reageren geldt altijd als de gegevens afwijken.** De wet laat uitzonderingen toe, bijvoorbeeld als de aanvrager al eerder kon reageren (B-007 art.
  4:7 lid 2 en 4:11). Het systeem biedt die niet aan. Nadeel: een cliënt die al op het verslag reageerde, krijgt de vraag nog eens, terwijl de
  twee weken doorlopen.
- **Doorsturen kan tot een besluit is aangeboden, sluiten tot het is vastgesteld.** Overlijdt een cliënt terwijl het besluit bij de besluitvormer
  ligt, dan hoeft de consulent het niet eerst terug te vragen.
- **Bezwaar van de andere ouder houdt een afwijzing niet tegen.** R-040 beschermt tegen hulp waar een ouder met gezag het niet mee eens is, en bij een
  nee komt er geen hulp.

## Gevolgen

- Positief: een inwoner krijgt een nee met een reden en met bezwaar, in plaats van een zaak die open blijft. De werkvoorraad bevat alleen nog zaken
  waar iemand iets aan moet doen.
- Negatief: het platform kan bezwaar niet behandelen, en dat gaat met afwijzingen vaker spelen. De brief verwijst naar het college.
- Negatief: beide domeinen krijgen dezelfde begrippen, elk in eigen tabellen. Alleen rekenregels zonder gegevens delen ze, zoals bij intrekken.
- Bewaren: geen van de vier einden krijgt een categorie, dus er wordt niets vernietigd tot de archivaris antwoordt (R-034, R-046).
- Omkeerbaarheid: hoog zolang er niets is afgewezen, doorgestuurd of gesloten. Daarna weigert het terugdraaien van de migraties.

Niet in dit besluit: bezwaar behandelen, een herhaalde aanvraag verkort afwijzen (B-007 art. 4:6), een toekenning later stoppen of wijzigen, en een
Jeugdzaak waarin de aanvrager het gezag kwijt is.

Open, en te beantwoorden vóór productie:

- [Q] Archivaris: vijf jaar na een afwijzing (B-052, 8.2) of vijftien (B-001 art. 5.3.4)? En welke termijn na niet behandelen, doorsturen en sluiten?
- [Q] Jurist: mag een open aanvraag bij overlijden zonder besluit dicht, of moeten de erfgenamen iets horen? Tot dan kan het, zonder brief.
- [Q] Jurist: mag de gemeente nog doorsturen als ze al weken met de zaak bezig is? Tot dan kan het, tot er een besluit is aangeboden.
- [Q] Jurist: moet bij gezamenlijk gezag de andere ouder een afwijzing ook krijgen, en telt zijn bezwaar bij een nee? Tot dan krijgt de consulent een
  taak om het bekendmaken aan hem te beoordelen, zoals bij een toekenning.
- [Q] Jurist: telt een e-mail als schriftelijk instemmen met uitstel? Tot dan wel.
