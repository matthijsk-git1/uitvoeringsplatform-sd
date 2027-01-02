# ADR-0058: Jeugd: een verzoek van een aanbieder ontvangen, en een zaak zonder aanvrager

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02 op het voorstel "verwijzing door de huisarts, spoed en pgb", met alle tien de adviezen, de nieuwe ADR's,
  de rechten en het datamodel). Dit ADR werkt het deel over de verwijzing uit.

## Context

Jeugdhulp begint nu altijd met een ouder in het portaal. De wet kent nog een ingang: de verwijzing door een arts. Dan vraagt de aanbieder de gemeente om een
toewijzing, met een bericht. Het platform ontvangt nog geen berichten die het niet zelf uitlokte.

- [F] Jeugdhulp is ook toegankelijk na verwijzing door de huisarts, de medisch specialist en de jeugdarts (B-024 art. 2.6 lid 1 onder e). In 2025 begon ruim
  een derde van de trajecten bij de huisarts, ongeveer evenveel als via de gemeente (B-138).
- [F] De gemeente accepteert die verwijzing als toegang. De aanbieder bepaalt inhoud, frequentie en duur, binnen het contract en de verordening (B-130).
- [F] De aanbieder vraagt toewijzing met een JW315. De gemeente antwoordt per product binnen vijf werkdagen met een JW301 of een JW319 (B-061 OP274).
- [F] Gemeenten leggen de hulp na een verwijzing verschillend vast. Twee gelezen verordeningen eisen een beschikking (B-133 art. 3 lid 1, B-134 art. 2.1 lid 4),
  twee noemen die niet (B-135 art. 3, B-136 art. 6).
- [F] Een Jeugdzaak heeft nu precies één aanvrager, een hulpvraag in eigen woorden en de weg `portaal`, ook in de database (migratie 0045).
- [F] De verzender heeft de smalste rechten (ADR-0038, optie 3A): hij leest geen personen, behalve via twee views over wachtende berichten.

## Opties

### 1. Hoe komt de verwijzing binnen?

#### Optie 1A: als iJw-bericht van een nagebootste aanbieder
- Voor: zo werkt het in het echt, met de controles, de termijnen en het antwoord van de standaard. [F]
- Tegen: meer bouwwerk, en de echte aansluiting is er niet mee bewezen. [P]

#### Optie 1B: de consulent typt de verwijzing over
- Voor: klein. [P]
- Tegen: typefouten in een BSN, en het antwoord aan de aanbieder past er niet bij. [P]

### 2. Wie maakt van een bericht een zaak?

#### Optie 2A: in twee stappen: de verzender ontvangt, de API maakt de zaak
Het proces `ketenverzender` haalt het bericht op, toetst het tegen de standaard, bewaart het en zet het retourbericht klaar. Een ronde in het proces van de API
maakt er daarna een zaak van, zoals de verdeelronde van de Wmo (ADR-0027).
- Voor: de verzender krijgt één recht erbij, toevoegen aan de tabel met ontvangen berichten. Hij kan geen persoon opzoeken en geen zaak maken. [P]
- Voor: ligt de BRP stil, dan gaat het retourbericht toch op tijd weg en komt de zaak later. [P]
- Tegen: twee stappen kunnen uit elkaar lopen. Een bericht zonder zaak moet dus zichtbaar zijn. [P]

#### Optie 2B: de verzender doet alles
- Voor: één transactie. [P]
- Tegen: het proces dat met buiten praat, kan dan elke persoon opzoeken. [P]

#### Optie 2C: een eigen proces met een eigen databaserol
- Voor: de strengste scheiding. [P]
- Tegen: een Deployment, een rol en een wachtwoord per gemeente erbij, voor wat 2A met één recht oplost. [P]

### 3. Waar staat de zaak?

#### Optie 3A: dezelfde tabel `jeugdaanvraag`, met een andere weg en zonder aanvrager
- Voor: verdelen, behandelen, besluiten, toewijzen, sluiten en bewaren werken op dezelfde zaak. [P]
- Tegen: elke plek die een aanvrager verwacht, moet weten dat die kan ontbreken. Het type in de code dwingt dat af, en de database bewaakt per weg wat er hoort
  te zijn. [P]

#### Optie 3B: een eigen tabel voor verwijzingen
- Voor: de portaalroute verandert niet. [P]
- Tegen: elke lijst en elke handeling bestaat dan twee keer. [P]

### 4. Wie krijgt het besluit?

#### Optie 4A: iedereen die op dat moment het ouderlijk gezag heeft, elk met een eigen brief
- Voor: niemand hoort bij de verwijzing als "de" aanvrager, dus er is geen reden om één ouder te kiezen. [P]
- Tegen: een ouder die niets van de verwijzing wist, hoort het pas uit de brief. [P]

#### Optie 4B: alleen de ouder die met het kind naar de aanbieder ging
- Tegen: het bericht zegt niet wie dat was. [F]

#### Optie 4C: eerst beide ouders vragen of ze bezwaar hebben, zoals bij R-040
- Voor: gelijk aan de portaalroute. [P]
- Tegen: dat past niet in vijf werkdagen, en er is geen aanvraag van één ouder die de ander kan tegenspreken. [P]

## Besluit

**1A, 2A, 3A en 4A.** Akkoord van Matthijs op 2027-01-02 op de keuzes 2 tot en met 7 van het voorstel; 2A is bij het uitwerken gekozen, binnen dat akkoord [P].

- **Na een verwijzing volgt altijd een beschikking met bezwaar**, een toekenning of een afwijzing. Twee mensen beslissen, zoals bij elk Jeugdbesluit.
- **De gemeente beoordeelt de hulp niet inhoudelijk.** Ze toetst de woonplaats, de verwijzer, het contract en de verordening; de leeftijd rekent het
  systeem uit. Ze kan het verzoek één keer
  in onderzoek zetten. Ze wijst niet af op de zorginhoud: die reden uit de standaard biedt het systeem niet aan.
- **Alleen brieven.** Een verwijzing staat niet in het portaal. Niemand heeft ermee ingestemd (B-007 art. 2:8 [F]).
- **Wat buiten deze ronde valt, wordt nooit vanzelf afgewezen.** Een kind vanaf twaalf, een andere verwijzer dan de drie artsen, of gezag dat niet bij de ouders
  ligt: de consulent handelt het buiten het platform af en legt vast hoe.
- **Het gezag vraagt het systeem pas op als de consulent de zaak behandelt**, niet bij het ontvangen. Zo vraagt een verzoek dat nergens toe leidt, niets over het
  gezin.

Het datamodel:

| Wat | Hoe | Stap |
| --- | --- | --- |
| Ontvangen berichten | Eigen tabel, alleen toevoegen: afzender, identificatie, dagtekening, inhoud en de uitkomst van de controle. De verzender voegt toe en leest de inhoud niet terug | 2 |
| Het verzoek | Eigen tabel, één rij per gevraagd product: de referentie van de aanbieder, de verwijzer, product, periode, omvang en of de aanbieder de gezagsdrager kent | 2 |
| De zaak | `jeugdaanvraag` krijgt de weg `verwijzing`. Dan is er een verzoek, en geen aanvrager en geen hulpvraag uit het portaal | 2 |
| De toets van de verwijzing en wie de brief kreeg | Eigen tabellen, alleen toevoegen | 2 |
| Uitgaande berichten | De wachtrij van Jeugd kent ook JW316 en JW319, bij een ontvangen bericht of een verzoek in plaats van bij een toewijzing | 2 en 3 |
| Het antwoord aan de aanbieder, en afhandelen buiten het platform | Eigen tabellen, alleen toevoegen | 3 |

Stap 2 is gebouwd op 2027-01-02 (migratie 0137). Daarbij gekozen [P]: van een afgekeurd bericht blijft de inhoud niet bewaard, en klopt de geboortedatum niet met de BRP,
dan geldt het kind als onbekend. De ronde in de API loopt elke `JEUGDVERZOEKEN_INTERVAL_SECONDEN` (standaard 60).

De stappen zijn pull requests: 2 is ontvangen en toekennen, 3 is afwijzen, onderzoeken en buiten het platform afhandelen. De regels zijn R-110 tot en met R-116
in `docs/context/jeugd/regels.md`.

## Gevolgen

- Positief: de tweede grote ingang van de jeugdhulp werkt, met dezelfde scheiding van functies en dezelfde audit.
- Positief: het platform kan berichten ontvangen. Start- en stopberichten van de aanbieder kunnen later langs dezelfde weg.
- Negatief: meer werk per verwijzing dan in een gemeente die geen beschikking geeft.
- Negatief: twee mensen en een brief drukken op de vijf werkdagen. Lukt het niet, dan zet de consulent het verzoek in onderzoek. Dat geeft acht weken, maar het kind
  wacht dan ook langer.
- Negatief: een gemeente die soort, omvang en duur wil nagaan (B-136 art. 6a lid 6 [F]), kan dat nog niet vastleggen.
- Negatief: elke tekst, lijst en brief die nu "de ouder die aanvroeg" zegt, moet voor een zaak zonder aanvrager kloppen. De specificatie loopt ze na.
- Bewaren: toegekende hulp volgt R-046. Een afgewezen verzoek krijgt geen categorie en wordt niet vernietigd tot de archivaris antwoordt.
- Herstel uit een back-up: een bericht van na de back-up is weg, terwijl de aanbieder er al een retourbericht op kreeg. Het systeem meldt dat bij het herstel; de
  aanbieder moet het opnieuw sturen. [A]
- Omkeerbaarheid: hoog zolang er geen verzoek is ontvangen. Daarna weigert het terugdraaien van de migraties.

Niet in dit besluit: het verzoek om een wijziging (JW317), start- en stopberichten, kinderen vanaf twaalf, de gecertificeerde instelling en de rechter als verwijzer,
en een echte aansluiting.

Open, en te beantwoorden vóór productie:

- [Q] Jurist: moet de gemeente na een verwijzing altijd een beschikking geven? Er is geen uitspraak gevonden die dat beslist. Tot dan wel.
- [Q] Jurist: is een brief aan beide ouders met gezag genoeg, zonder vooraf te vragen of er bezwaar is? Tot dan wel, bij een toekenning.
- [Q] Privacyfunctionaris: mag de gemeente het gezag opvragen na een verzoek van een aanbieder? Tot dan pas als de consulent de zaak behandelt.
- [Q] Privacyfunctionaris en archivaris: hoelang bewaart de gemeente een verzoek dat is afgewezen of bij een andere gemeente hoort?
- [Q] Servicedesk iStandaarden: hoe herkent de gemeente een bericht dat na een storing nog eens komt?
