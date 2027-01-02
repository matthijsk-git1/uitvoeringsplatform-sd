# ADR-0061: Werk: een plan met versies naast een reeks besluiten, en een evaluatie die terugkomt

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02). Dit ADR werkt WB3 uit `docs/ontwerp/plan-hulp-bij-werk.md` uit. Het is geen besluit om te bouwen.

## Context

Bij hulp bij werk begint het belangrijkste deel na het besluit: inwoner en consulent maken een plan, bekijken op een vaste dag hoe het gaat, en stellen het bij (R-135, R-136). Dat kent het platform nog niet.

- [F] Het plan bevat de uitwerking van de ondersteuning, de verplichtingen die op werk zijn gericht, en de gevolgen als iemand die niet nakomt. De gemeente evalueert het periodiek, samen met de inwoner
  (B-073 art. 44a).
- [F] Bij mensen van 18 tot 27 jaar is het plan een bijlage bij de toekenning van bijstand (B-073 art. 44 lid 4). Voor wie ouder is, zegt de wet niet waar het bij hoort.
- [F] Het toesnijden van plichten op iemands omstandigheden gaat bij besluit in de zin van de Awb (B-153 p. 153). Een vastgelegde afspraak die een plicht concreet maakt, was in een oudere zaak ook een besluit
  (B-150 r.o. 5.3).
- [F] De gemeente moet laten weten waaruit de hulp bestaat, waarom die past en welk tijdpad geldt (B-152 r.o. 4.4).
- [F] Inkomen kent al een reeks besluiten met een volgnummer, alleen toevoegen (ADR-0047). Het verslag van de Wmo kent verstrekte versies die nooit veranderen (ADR-0028).
- [Q] W1, jurist: welke delen van een plan een besluit zijn bij iemand van 27 jaar of ouder.

## Opties

### 1. Hoe verhouden plan en besluit zich?

#### Optie 1A: het plan is een bijlage bij het besluit
- Voor: één document, met een duidelijke status. [P]
- Tegen: elke kleine wijziging vraagt een nieuw besluit, of het plan loopt achter. [P]

#### Optie 1B: het plan staat apart, met versies; een plicht of andere hulp vraagt eerst een besluit
- Voor: eigen stappen zijn snel aan te passen, en een plicht krijgt altijd een brief en bezwaar. [P]
- Tegen: de consulent maakt per afspraak het onderscheid, en kan zich vergissen. [P]

#### Optie 1C: elke versie van het plan is een besluit
- Voor: geen twijfel over bezwaar. [P]
- Tegen: veel brieven, ook over wat de inwoner zelf wil doen. [P]

### 2. Wat zegt een later besluit over een eerder?

#### Optie 2A: een `wijziging` bevat de hele nieuwe stand: de hulp en alle verplichtingen
- Voor: wat er geldt, staat altijd in één besluit. De inwoner hoeft geen brieven naast elkaar te leggen. [P]
- Tegen: wat niet verandert, staat er opnieuw in, en daar kan dan weer discussie over ontstaan. [P]

#### Optie 2B: een later besluit bevat alleen het verschil, zoals bij Inkomen
- Voor: een korte brief, die alleen gaat over wat er verandert. [P]
- Tegen: wat er nu geldt, moet uit de hele reeks worden opgeteld. Bij één bedrag gaat dat, bij plichten in woorden niet. [P]

### 3. Hoe weet het systeem dat er een evaluatie moet komen?

#### Optie 3A: afleiden uit de laatste versie en de laatste evaluatie
- Voor: er is niets dat kan achterlopen, zoals bij de andere taken (ADR-0029). [P]
- Tegen: een bericht op de dag zelf vraagt later een ronde die ernaar kijkt. [P]

#### Optie 3B: taken vooruit aanmaken
- Voor: een gewone rij in een lijst. [P]
- Tegen: verschuift de dag, dan moet de taak mee. Gaat dat mis, dan staat er een verkeerde dag. [P]

## Besluit

**1B, 2A en 3A.** Akkoord van Matthijs op 2027-01-02.

### De besluiten

- `werkbesluit` volgt de vorm van ADR-0047: aanvraag, volgnummer, soort, motivering, kenmerk, vastgesteld door en op. Ook het concept en de aanbieding krijgen die vorm. Alleen toevoegen.
- Nummer 1 is een `toekenning`, `gedeeltelijke toekenning`, `afwijzing` of `niet behandelen`. Na een toekenning, geheel of gedeeltelijk, volgen alleen een of meer keren een `wijziging`, en zo nodig één `beëindiging`. Na een `beëindiging`, een `afwijzing` of `niet
  behandelen` volgt niets: de inwoner vraagt opnieuw aan.
- **`wijziging` is een soort die nog niet in R-134 stond.** Ze is nodig voor een nieuwe plicht en voor andere hulp. R-134 is hierop aangevuld.
- Een toekenning en een wijziging dragen de hulp (wat, waarom, begin en duur) en nul of meer verplichtingen, elk met een nummer, een tekst en een begindag.
- Een `beëindiging` laat de hulp en de verplichtingen van deze aanvraag vervallen. Plichten die de gemeente buiten het platform oplegde, blijven daarbuiten. Ze zegt dus nooit "u hoeft niets meer".
- De database weigert dat iemand vaststelt die een onderdeel voorbereidde (R-134, V-W12).

### Het plan

| Tabel | Een rij is |
| --- | --- |
| `werkplanversie` | Een vastgelegde versie: doel, evaluatiedag, door wie en wanneer |
| `werkafspraak` | Een afspraak in die versie: soort, tekst en dag, en bij een verplichting het besluit en het nummer daarin |
| `werkplanreactie` | Wat de inwoner van een versie vindt: eens of niet eens, met een toelichting |
| `werkplanantwoord` | Het antwoord van de consulent op een reactie |
| `werkevaluatie` | Een evaluatie: dag, wat lukte, wat niet, wat de inwoner vindt, de uitkomst en de volgende evaluatiedag |

- Een afspraak `verplichting` verwijst naar een verplichting uit het **laatste** besluit, en dat besluit is bekendgemaakt. De database dwingt dat af bij het vastleggen van een versie.
- Komt er daarna een besluit waardoor een verplichting vervalt, dan verandert de oude versie niet. Het portaal en de werkplek tonen er `vervallen` bij, en de consulent krijgt een taak om het plan bij te werken. Beide worden afgeleid.
- **Bij elke eigen stap staat voor de inwoner: "Dit hoeft niet. Het heeft geen gevolgen als het niet lukt."** Zo ziet de inwoner zelf of een afspraak anders bedoeld was. De precieze tekst volgt bij de bouw.
- Zonder reactie is de stand `nog niet gereageerd`. Die stand wordt afgeleid, en `akkoord` bestaat alleen als de inwoner dat zelf aangaf.

### De evaluatie

- De volgende evaluatiedag is die van de laatste rij, een planversie of een evaluatie. Bij de uitkomst `afronden` is er geen volgende dag.
- De standen `gepland`, `nadert` (veertien dagen vooraf) en `te laat` worden afgeleid uit die dag en vandaag.
- Bij `bijstellen` blijft er een taak tot er een nieuwe versie is.
- In de eerste versie gaat er geen bericht naar de inwoner over een naderende evaluatie. De consulent maakt de afspraak.

### Wat voor alles geldt

- Elke schrijfactie neemt de lock op de aanvraag (ADR-0033). Een consulent noemt de versie die hij las; is er een nieuwere, dan weigert het systeem.
- Elke raadpleging en wijziging schrijft een auditregel. De tekst van een plan, reactie of evaluatie staat er nooit in.

## Kleinste proef

V-W7 en V-W8 achter elkaar, tegen een echte database. Een plan met een verplichting zonder besluit wordt geweigerd, ook met SQL buiten de API om. Na de `wijziging` lukt het. Daarna verandert een eigen stap zonder besluit, en zijn versie 1 en besluit 1
nog te lezen zoals ze waren. Twee mensen die tegelijk een versie vastleggen, geven één versie en één weigering.

## Gevolgen

- Positief: een plicht kan niet ongemerkt via het plan ontstaan, en de inwoner ziet per afspraak wat moet en wat mag.
- Positief: oude versies en besluiten blijven staan. Later is te zien wat de inwoner op een dag wist.
- Negatief: de database ziet niet dat een tekst onder `eigen stap` eigenlijk een plicht is. Dat blijft mensenwerk.
- Negatief: één nieuwe plicht vraagt twee mensen en een brief. Dat is trager dan een afspraak in een gesprek.
- Negatief: de code krijgt een vierde vorm van besluit, naast Wmo, Jeugd en Inkomen.
- Negatief: een bericht op tijd over een evaluatie vraagt later een eigen ronde.
- Omkeerbaarheid: hoog zolang er geen gegevens zijn. Daarna is naar 1C gaan mogelijk voor nieuwe versies; terug naar 1A niet zonder geschiedenis te verliezen.

## Open punten

- [Q] W1, jurist: klopt de grens tussen `eigen stap` en `verplichting`? Is meer een besluit, dan verschuift alleen wat een besluit vraagt, en blijven de tabellen gelijk.
- [Q] W3, jurist: wat het betekent als de inwoner het niet eens is met het plan.
- [Q] W10, jurist: kan tegen een `wijziging` ook bezwaar over het deel dat gelijk bleef (optie 2A)? Tot dan: de brief zegt duidelijk wat er is veranderd.
