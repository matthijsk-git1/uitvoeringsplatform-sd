# ADR-0056: Inkomen: een aanvraag met een partner

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02 op het voorstel met acht keuzes; dat akkoord geldt ook voor het datamodel, de rechten en de audittrail)

## Context

Tot nu toe past alleen een alleenstaande in de route voor bijzondere bijstand (R-062). Wie met een partner woont, krijgt een medewerker buiten het systeem.

- [F] Echtgenoten hebben samen recht op bijstand, tenzij een van hen geen recht heeft (B-073 art. 11 lid 4). Wie samen een huishouding voert, telt als gehuwd (art. 3 lid 2 tot en met 4).
- [F] Ze vragen samen aan, of een van hen vraagt aan met schriftelijke toestemming van de ander (art. 43 lid 2). Stemt een van hen niet in, dan kan de gemeente het recht toch vaststellen als de
  belangen van de andere gezinsleden dat vragen (art. 43 lid 3).
- [F] De middelen van beiden tellen (art. 31, 32 en 34). Voor gehuwden geldt een eigen norm en een eigen vermogensgrens (art. 21 onder b en 34 lid 3 onder c; B-076).
- [F] Wat te veel is betaald, kan de gemeente van beiden terugvragen, en ieder is aansprakelijk voor het geheel (art. 59).
- [F] De rol van Inkomen leest en voegt toe, en wijzigt niets (ADR-0050). Een berekening verandert nooit (ADR-0048).

## Opties

### 1. Waar staat de partner?

#### Optie 1A: een eigen tabel met hoogstens één partner per aanvraag
- Voor: de aanvraag houdt één aanvrager, en alles wat daarop rust blijft werken. Zonder partner is er geen rij. [P]
- Tegen: elke vraag "van wie is deze aanvraag" moet op twee plekken kijken. [P]

#### Optie 1B: een lijst van personen bij de aanvraag, met een rol
- Voor: kinderen passen er later ook in. [P]
- Tegen: elke bestaande aanvraag moet over, en de aanvrager zelf wordt dan iets wat kan ontbreken. [P]

### 2. Hoe ligt de toestemming vast?

#### Optie 2A: als feit bij de aanvraag, zoals inkomen en vermogen
- Voor: een feit heeft al twee data en een herkomst, en verandert nooit (ADR-0047). Komt er een ander antwoord, dan zijn de berekening en een aangeboden besluit vanzelf verouderd. [P]
- Tegen: toestemming is een wilsuiting en geen feit over iemands situatie. De naam past minder goed. [P]

#### Optie 2B: een eigen tabel
- Voor: een zuiverder begrip. [P]
- Tegen: elke plek die nu op een nieuw feit let, moet ook op deze tabel letten. Wordt er één vergeten, dan staat er een besluit vast zonder toestemming. [P]

### 3. Hoe rekent het systeem voor een stel?

#### Optie 3A: eigen rekenregels naast die voor een alleenstaande, met eigen parameters
- Voor: de regels voor een alleenstaande en elke bewaarde berekening blijven precies gelijk (ADR-0048). [P]
- Tegen: de som staat twee keer in de code. [P]

#### Optie 3B: een nieuwe uitgave voor iedereen
- Tegen: elke lopende aanvraag van een alleenstaande zou opnieuw berekend moeten worden, terwijl er niets verandert. [P]

### 4. Van wie is de draagkracht?

#### Optie 4A: een periode hoort bij de aanvrager en de partner samen
- Voor: hetzelfde inkomen telt nooit twee keer, wie van de twee ook aanvraagt. [P]
- Tegen: verandert het stel, dan past de periode niet meer. Zo'n aanvraag gaat naar een medewerker. [P]

#### Optie 4B: een periode hoort alleen bij de aanvrager
- Voor: er verandert niets aan het datamodel. [P]
- Tegen: vraagt de partner zelf iets aan, dan telt hetzelfde inkomen nog een keer. [P]

## Besluit

**1A, 2A, 3A en 4A.**

### Datamodel

- `inkomenspartner`: de aanvraag, de persoon, en waar de koppeling op rust. Hoogstens één rij per aanvraag, nooit de aanvrager zelf. Alleen toevoegen.
- `inkomensfeit` krijgt de soort `toestemming partner`, met ja of nee. Uit het portaal is de herkomst `partner`. Het laatste antwoord geldt.
- `parameter` krijgt `norm gehuwden` en `vermogensgrens gehuwden`, landelijk. De naam volgt de wet; ook wie ongehuwd een huishouding deelt, valt eronder.
- `draagkrachtperiode` krijgt een partner. De database bewaakt dat twee perioden met dezelfde persoon elkaar nooit overlappen, in welke rol die er ook in staat, en dat een besluit alleen de periode gebruikt
  van precies de twee mensen van de aanvraag. Een besluit neemt de lock van beiden, altijd in dezelfde volgorde.
- De aanvraag bewaart meer redenen om buiten de route te vallen (R-098).

### Wie wat mag

- De partner is een `inwoner` die is ingelogd met DigiD. Die mag toestemming geven of weigeren bij een aanvraag waar die als partner bij staat, met het eigen doel `bijstand toestemming geven`. Elke andere
  inwoner krijgt hetzelfde antwoord als bij een aanvraag die niet bestaat.
- De aanvrager noemt het BSN en de geboortedatum van de partner. Kloppen die niet samen volgens de BRP, dan zegt het systeem alleen dat het niet klopt. Het toont nooit een naam, een adres of welk van de twee niet klopt.
- Is de zaak tussen de partners zelf, of wil de aanvrager eerst met een medewerker praten, dan koppelt het systeem de partner niet. Die ziet dan niets.

### Audittrail

- De gewone regels, zonder BSN of bedrag: opzoeken van de partner, koppelen, toestemming geven of weigeren, en elke weigering van het systeem.

## Gevolgen

- Positief: een stel wordt met de juiste norm gemeten. Voor een alleenstaande verandert er niets.
- Negatief: wie al een eigen draagkrachtperiode heeft, of binnen het jaar van situatie verandert, gaat naar een medewerker buiten het systeem.
- Negatief: gezinnen met kinderen passen nog steeds niet. Dat is een volgende stap, en dan is optie 1B misschien alsnog nodig.
- Negatief: de partner weet na de aanvraag dat er een advocaat is. De aanvrager leest dat vooraf en kan kiezen voor een gesprek.
- Omkeerbaarheid: zolang er geen aanvraag met een partner is, kan de migratie terug. Daarna niet meer.

## Open punten

- [Q] J22, jurist: telt bevestigen met DigiD als schriftelijke toestemming?
- [Q] J23, jurist: wat gebeurt er met een lopende draagkrachtperiode als een stel uit elkaar gaat of gaat samenwonen?
