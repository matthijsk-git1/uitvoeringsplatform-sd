# ADR-0045: Een aanvraag intrekken

- Status: besloten
- Datum: 2026-12-23
- Beslisser: Matthijs (akkoord op 2026-12-23 op het plan "alsnog instemmen en intrekken", deel 2). Dit ADR werkt dat plan uit voor de
  Wmo. Voor Jeugd volgt een aanvulling in een eigen pull request.

## Context

Een aanvraag kent tot nu toe één einde: een besluit. Wil de aanvrager niet verder, dan blijft de zaak open en loopt de beslistermijn door
(AUD-003).

- [F] Een aanvraag is een verzoek van een belanghebbende om een besluit te nemen (B-007 art. 1:3 lid 3). De beslistermijn hoort bij dat
  verzoek (B-001 art. 2.3.5 lid 2; B-007 art. 4:13).
- [F] De selectielijst kent een eigen resultaat voor een afgebroken voorziening in het sociaal domein, 8.4.1, met zes weken (B-052). De
  Wmo noemt vijftien jaar (B-001 art. 5.3.4).
- [F] Een melding heeft hoogstens één aanvraag, en de aanvraag verandert nooit (R-025). Eén aanvraag heeft hoogstens één beschikking (ADR-0037).
- [F] Elektronisch berichten mag alleen als de geadresseerde dat liet weten (B-007 art. 2:8).

## Opties

### 1. Wie legt de intrekking vast?

#### Optie 1A: de consulent van de zaak, nadat de aanvrager het liet weten
- Voor: werkt langs elke weg, ook voor wie geen portaal gebruikt. Bij twijfel spreekt de consulent de aanvrager eerst. [P]
- Tegen: het systeem heeft alleen het woord van de consulent. Daarom staan de manier, de dag en de consulent vast, en krijgt de aanvrager
  altijd een bevestiging. [P]

#### Optie 1B: de aanvrager zelf, met een knop in het portaal
- Voor: de verklaring komt van de aanvrager zelf. [P]
- Tegen: één klik beëindigt de vraag om hulp, zonder gesprek. En wie het portaal niet gebruikt, heeft er niets aan. [P]

### 2. Hoe eindigt de zaak?

#### Optie 2A: een eigen uitkomst zonder besluit
- Voor: zonder verzoek is er niets om over te beslissen. Er is dan ook geen bezwaar. [P]
- Tegen: een nieuwe stand die elk scherm moet kennen. [F]

#### Optie 2B: een besluit "aanvraag buiten behandeling" of "afgewezen"
- Tegen: dat zijn andere uitkomsten, met een eigen grondslag en met bezwaar. Die wachten op de jurist. [Q]

### 3. Waar staat de intrekking?

#### Optie 3A: een eigen tabel, hoogstens één rij per aanvraag, alleen toevoegen
- Voor: de aanvraag blijft onveranderlijk, en de stand blijft afgeleid (ADR-0029, ADR-0037 optie 2A). [F]

#### Optie 3B: een kolom of status op de aanvraag
- Tegen: de app-rol zou aanvragen mogen wijzigen. Dat verbiedt de database nu (BS-T1). [F]

## Besluit

**1A, 2A en 3A.** Akkoord van Matthijs op 2026-12-23.

- De consulent van de melding legt de dag vast en de manier: `brief`, `e-mail`, `telefoon` of `balie`. Geen reden en geen vrije tekst.
  Hij doet dat met het bestaande doel `besluit voorbereiden`; er komt geen nieuwe rol.
- Het kan tot het besluit is vastgesteld. Intrekken en vaststellen nemen dezelfde lock op de melding (ADR-0033), dus een zaak heeft nooit
  een besluit én een intrekking.
- In dezelfde transactie gaat de melding naar `afgerond`. Er gaat niets naar een aanbieder.
- De bevestiging is een bericht `aanvraag ingetrokken` voor wie instemde met het portaal, en anders een brief die de consulent afdrukt.
  De mail bij het bericht zegt niet dat er is ingetrokken.
- Elke poging schrijft een auditregel `aanvraag intrekken`, ook een geweigerde. Het openen van de brief ook.
- Een intrekking is niet terug te draaien. Het scherm vraagt eerst om een bevestiging en noemt dit gevolg.

Bij het bouwen gekozen, binnen het akkoord [P]:

- **Taken.** De taak `besluit teruggestuurd` vervalt, want die gaat over het besluit. Een open correctieverzoek, een mogelijke dubbele
  persoon en een overdracht blijven staan. Die gaan niet over de aanvraag, en een correctieverzoek zou anders zonder antwoord verdwijnen.
  Zo werkt het ook na een besluit (ADR-0038, optie 6A).
- **Opnieuw aanvragen** begint bij de Wmo met een nieuwe melding, omdat een melding hoogstens één aanvraag heeft.
- De dag van intrekken ligt niet in de toekomst en niet vóór de aanvraagdatum.

## Gevolgen

- Positief: een zaak waarin de aanvrager niet verder wil, is klaar, met een spoor en een bevestiging.
- Negatief: een vergissing kost de aanvrager een nieuwe melding en een nieuwe termijn.
- Bewaren: een ingetrokken zaak krijgt geen categorie, dus er wordt niets vernietigd tot de archivaris antwoordt (R-034).
- Omkeerbaarheid: hoog zolang er niets is ingetrokken. Daarna weigert het terugdraaien van migratie 0061.

Open:

- [Q] Jurist: is een telefoontje genoeg, of moet intrekken schriftelijk?
- [Q] Archivaris: geldt voor een ingetrokken aanvraag zes weken (8.4.1) of de vijftien jaar van de Wmo?
- [Q] Een cliënt die na het onderzoek geen aanvraag doet, valt hierbuiten: er is niets om in te trekken (R-030, "ziet af").
