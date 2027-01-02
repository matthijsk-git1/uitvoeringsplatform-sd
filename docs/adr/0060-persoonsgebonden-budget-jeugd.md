# ADR-0060: Jeugd: een persoonsgebonden budget toekennen en melden bij de SVB

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02 op het voorstel "verwijzing door de huisarts, spoed en pgb", met alle tien de adviezen, de nieuwe ADR's,
  de rechten en het datamodel). Dit ADR werkt het deel over het pgb uit.

## Context

Een ouder kan jeugdhulp ook zelf inkopen met een persoonsgebonden budget (pgb). Het platform kent alleen hulp in natura: de wens voor een pgb kan nergens heen, en een
besluit heeft altijd een aanbieder en een toewijzing.

- [F] Het college verstrekt een pgb als de ouder dat wenst en aan drie voorwaarden is voldaan: de taken aankunnen, motiveren waarom natura niet past, en kwaliteit
  die gewaarborgd is (B-024 art. 8.1.1 lid 1 en 2). Het licht de ouder vooraf volledig voor (art. 8.1.6).
- [F] Of de hulp van iemand uit het eigen netwerk mag komen, en onder welke voorwaarden, kan de verordening regelen (art. 8.1.1 lid 3). Die regelt ook de hoogte
  (art. 2.9 onder c).
- [F] Het bedrag moet toereikend zijn. Een tarief op het minimumloon voor het eigen netwerk mag (B-137).
- [F] De SVB betaalt en beheert het budget namens het college (art. 8.1.8 lid 1). De gemeente maakt niets over aan de ouder.
- [F] De gemeente meldt de toekenning met een JW501 uit iPgb 2.3, en krijgt een JW502 terug (B-131). Een functiebudget geldt hoogstens één kalenderjaar (OP533).
- [F] Een verwijzing door een arts geeft geen aanspraak op een budget (B-130).

## Opties

### 1. Waar staat het pgb in het besluit?

#### Optie 1A: het bestaande besluit krijgt een leveringsvorm, `natura` of `pgb`
- Voor: beoordelen, aanbieden, terugsturen, vaststellen en bekendmaken blijven één route, en er blijft één besluit per aanvraag. [P]
- Tegen: wat bij natura verplicht is, zoals een aanbieder, mag bij een pgb niet gevuld zijn. De database bewaakt dat per vorm, zoals bij de uitkomst (ADR-0055). [P]

#### Optie 1B: een eigen zaak voor het pgb
- Tegen: dan kan het systeem niet een pgb weigeren en natura toekennen in hetzelfde besluit. [P]

### 2. Wie bepaalt het bedrag?

#### Optie 2A: het systeem rekent, met tarieven uit de inrichting
- Voor: dezelfde invoer geeft altijd hetzelfde bedrag, en de berekening is te laten zien in het besluit. [P]
- Tegen: een gemeente met een andere rekenwijze kan dat niet kwijt. Dan is eerst een wijziging nodig. [P]

#### Optie 2B: de consulent vult een bedrag in
- Voor: elke rekenwijze past. [P]
- Tegen: een rekenfout staat dan in een besluit, en niemand ziet hoe het bedrag ontstond. [P]

### 3. Hoe gaat de toekenning naar de SVB?

#### Optie 3A: het gedeelde verzendproces, met iPgb als nieuw berichtenformaat en een eigen wachtrij
- Voor: pogingen, retour, termijn en taken bestaan al en zijn getoetst (ADR-0044). [P]
- Tegen: dezelfde databaserol leest dan ook de wachtrij voor de SVB. [P]

#### Optie 3B: een lijst die de consulent zelf overtypt bij de SVB
- Tegen: fouten in bedragen en BSN's, en geen antwoord in het systeem. [P]

### 4. Hoe ver gaan we?

#### Optie 4A: tot en met de toekenning en de melding bij de SVB
- Voor: een afgeronde stap die je kunt laten zien. [P]
- Tegen: het college moet ook periodiek nagaan of het pgb nog klopt (B-024 art. 8.1.3 [F]). Dat kan dan nog niet. [P]

#### Optie 4B: ook heronderzoek, herzien en terugvorderen
- Tegen: een besluit wijzigen bestaat nog nergens bij de Wmo en Jeugd, en art. 8.1.4 is per 2027-01-01 veranderd (B-024 [F]). Dat vraagt een eigen ontwerp. [P]

## Besluit

**1A, 2A, 3A en 4A.** Akkoord van Matthijs op 2027-01-02 op keuze 10 van het voorstel; 1A, 2A en 3A zijn bij het uitwerken gekozen, binnen dat akkoord [P].

- **De ouder kiest, na uitleg.** Hij krijgt eerst de uitleg te zien, geeft dan de wens aan en vult een budgetplan in. Zonder wens begint de gemeente er niet over.
- **Drie voorwaarden, elk met een oordeel en een motivering** van de consulent. Het systeem stelt geen oordeel voor.
- **Weigeren is geen afwijzing van de hulp.** Wordt het pgb geweigerd, dan kent hetzelfde besluit hulp in natura toe, en staat erin waarom het pgb niet kan.
- **Twee soorten hulpverlener, elk met een eigen tarief:** een professional en iemand uit het eigen netwerk. De tweede kan alleen als de gemeente het artikel uit haar
  verordening heeft ingevuld, zoals bij R-093.
- **Hoogstens één jaar per toekenning.** Zo staat er nooit een langlopend pgb zonder heronderzoek in het systeem.
- **Alleen na een aanvraag in het portaal.** Niet na een verwijzing en niet bij spoed.
- **Na een toekenning als pgb gaat er geen toewijzing naar een aanbieder** (B-061 OP043 [F]), maar een JW501 naar een nagebootste SVB. Er gaat geen geld ergens heen.

Het datamodel (stap 5, één pull request):

| Wat | Hoe |
| --- | --- |
| De wens en het budgetplan | Eigen tabel bij de aanvraag, met versies, alleen toevoegen |
| Het oordeel over de drie voorwaarden | Hoort bij het concept en het besluit |
| De leveringsvorm en het bedrag, met de onderdelen van de berekening | Kolommen op het concept en het besluit. Wat er al staat, is `natura` |
| De tarieven en het artikel over het eigen netwerk | Instellingen van de gemeente, met een ingangsdag en een geschiedenis (ADR-0051, ADR-0052). Bedragen in centen |
| De melding aan de SVB | Eigen wachtrij met pogingen, retourberichten en taken, naast die van de toewijzingen |

De XSD's van iPgb haalt een script op met een vaste checksum (B-132), zoals bij iJw (ADR-0044, optie 3A). Er komt geen nieuwe dependency bij. De regels zijn R-120
tot en met R-124 in `docs/context/jeugd/regels.md`.

## Gevolgen

- Positief: de ouder krijgt een besluit over zijn wens, met een bedrag dat hij kan narekenen, of met de reden waarom het niet kan.
- Negatief: **het heronderzoek ontbreekt.** Dat moet er zijn voordat een gemeente ermee werkt.
- Negatief: geen zorgovereenkomst, declaraties, wijziging of terugvordering. Stopt de hulp eerder, dan regelt de consulent dat buiten het platform met de SVB.
- Negatief: het budgetplan is een nieuw formulier voor de ouder. Wie het niet invult, krijgt geen pgb.
- Bewaren: een pgb is een verstrekte voorziening en volgt R-046. De berichten aan de SVB horen bij de zaak.
- Omkeerbaarheid: hoog zolang er geen pgb is toegekend.

Niet in dit besluit: het pgb bij de Wmo, een eenmalig pgb en de tegemoetkoming voor het eigen netwerk (B-060 art. 8ab).

Open, en te beantwoorden vóór productie:

- [Q] SVB: wat is er nodig voor een echte aansluiting op iPgb, en hoe meldt de gemeente een fout in een toekenning?
- [Q] Jurist: volstaat een verwijzing naar het artikel in de verordening in het besluit, of moet het tarief daar zelf ook staan?
- [Q] Archivaris: telt voor een pgb hetzelfde resultaat van de selectielijst als voor hulp in natura?
