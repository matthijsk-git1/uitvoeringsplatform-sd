# ADR-0048: Inkomen: normen als gegevens, rekenregels als code met een versie

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord op 2026-12-24). Dit ADR werkt IB6 uit `docs/ontwerp/plan-bijzondere-bijstand.md` uit. Het is geen besluit
  om te bouwen.

## Context

Bijzondere bijstand is noodzakelijke kosten min draagkracht (R-065, R-067). De som is klein. Lastig is dat bedragen en regels veranderen, en dat een
besluit van drie jaar oud nog steeds uit te leggen moet zijn.

- [F] De norm, de vermogensgrens en het drempelbedrag zijn landelijk, met een ingangsdatum (B-076). Een gemeente kiest wel zelf wat ze als draagkracht telt
  (B-073 art. 35 lid 1, B-080), en of ze het drempelbedrag toepast (B-073 art. 35 lid 2, B-087 art. 8).
- [F] Elke gemeente heeft een eigen database (ADR-0003). Een landelijk bedrag staat dus in elke database apart.
- [F] De feestdagen staan in de code, per jaar, en buiten de gedekte jaren wordt niet gegokt (`kalender/domain/feestdagen.ts`).
- [F] De instellingen van een gemeente hebben geen ingangsdatum (`gemeente_instelling`).
- [F] Bedragen zijn bij ons hele centen, nooit een drijvendekommagetal (`.claude/rules/domein.md`). Er is nog geen kolom met geld.
- [Q] U5: er is geen bron gevonden die een afronding voorschrijft.

## Opties

### 1. Waar staan bedragen en regels?

#### Optie 1A: bedragen en percentages als gegevens, de som als code met een versie
- Voor: een nieuw bedrag is geen nieuwe versie van de software. Een nieuwe rekenregel is getest voordat ze telt. [P]
- Tegen: oude versies van de som blijven in de code staan zolang er besluiten op rusten. [F]

#### Optie 1B: een regelmotor
- Voor: regels aanpassen zonder ontwikkelaar. [P]
- Tegen: een zware dependency voor één formule, en moeilijker te testen. [P]

#### Optie 1C: alles in de code
- Voor: eenvoudig, en elke wijziging gaat langs een review. [P]
- Tegen: elke indexering is een nieuwe versie van de software, en verschillen per gemeente komen dan in de code. [P]

### 2. Hoe komt een landelijk bedrag in elke database?

#### Optie 2A: één bestand in de repository, en een beheercommando dat het in elke database zet
- Voor: een mens controleert het bedrag één keer, naast de bron, in een pull request. Elke gemeente krijgt hetzelfde. [P]
- Voor: het commando is te herhalen, en kan tonen welke gemeente achterloopt. [P]
- Tegen: het bijwerken hoort bij beheer van het platform. Een gemeente kan niet vooruitlopen. [P]

#### Optie 2B: elke gemeente voert het zelf in
- Tegen: dezelfde typefout kan bij elke gemeente apart ontstaan. [P]

#### Optie 2C: één gedeelde database met landelijke bedragen
- Tegen: dat is een verbinding die alle gemeenten delen, tegen ADR-0003 in. [F]

### 3. Wat als er voor een dag geen bedrag is?

#### Optie 3A: elke rij heeft een begin en een einde, en zonder rij wordt er niet gerekend
- Voor: vergeet iemand een indexering, dan stopt het rekenen met een duidelijke melding. Zo werken de feestdagen ook. [P]
- Tegen: verandert een bedrag niet, dan moet er toch een nieuwe rij komen. [P]

#### Optie 3B: een bedrag geldt tot er een nieuw is
- Voor: minder rijen. [P]
- Tegen: een vergeten indexering geeft stil een verkeerd besluit, en bij geld merkt niemand dat. [P]

### 4. Wat wordt er van een berekening bewaard?

#### Optie 4A: invoer, gebruikte rijen, versie, stappen en uitkomst
- Voor: uit te leggen zonder opnieuw te rekenen, en na te rekenen om het te bewijzen. [P]
- Tegen: de uitkomst staat er dubbel: bewaard en te berekenen. Een controle legt ze naast elkaar. [P]

#### Optie 4B: alleen de uitkomst
- Tegen: niet uit te leggen. Een besluit moet een deugdelijke motivering hebben (B-007 art. 3:46 [F]). [P]

## Besluit

**1A, 2A, 3A en 4A.** Akkoord van Matthijs op 2026-12-24.

### Geld

- Eén type voor geld in de domeinlaag: hele centen. In de database `integer`, met een check dat het niet negatief is.
- Een percentage is een geheel getal in honderdsten van een procent: 120% is 12000.
- De som vermenigvuldigt eerst alles en deelt één keer, aan het eind, naar beneden (R-067). De tussenstappen gebruiken `bigint`, want met een hoog inkomen
  past het product niet meer precies in een gewoon getal. Een `bigint` zit in de taal; er is geen dependency nodig.

### Parameters

- `parameter`: naam, niveau (`landelijk` of `gemeente`), waarde, eenheid (`centen`, `honderdste procent`, `maanden` of `ja of nee`), geldt van en tot en met, bron,
  geregistreerd op. Alleen de beheerrol schrijft, en ook die voegt alleen toe.
- Elke naam hoort bij precies één niveau. De database dwingt dat af. Een gemeente kan de norm dus niet overschrijven.

| Niveau | Namen |
| --- | --- |
| Landelijk (B-076) | norm alleenstaande, vermogensgrens alleenstaande, drempelbedrag |
| Gemeente [A] | vrijgesteld percentage, draagkrachtpercentage, draagkrachtperiode, drempelbedrag toepassen |

- **Een correctie** is een nieuwe rij voor dezelfde periode met een latere registratie. De laatst geregistreerde telt voor nieuwe berekeningen; de oude blijft staan.
- Verandert een gebruikte rij tussen aanbieden en vaststellen, dan weigert het vaststellen en gaat het voorstel terug naar de consulent. Niemand stelt ongemerkt
  iets anders vast dan er is aangeboden (dezelfde gedachte als AUD-016).
- Elke wijziging schrijft een auditregel, op de manier die AUD-015 voor de andere instellingen kiest.
- Welke rij geldt, volgt uit de eerste dag van de maand van aanvraag (R-065), en niet uit de datum van vandaag.
- Het beleid van een gemeente komt in de PoC uit een migratie, net als nu de instellingen. Een scherm voor beheer is een later besluit.

### De rekenregels

- Elke versie is een eigen, zuivere functie in `domain/`, met een naam zoals `2027-01-01, uitgave 1`: de ingangsdatum en een volgnummer.
- **Een versie verandert nooit meer zodra er een besluit op rust.** Een gevonden fout geeft een nieuwe uitgave met dezelfde ingangsdatum. Elke versie houdt haar
  eigen tests.
- Een versie gaat pas uit de code als er geen berekening meer is die haar gebruikt.
- Voor een terugvordering geldt de versie van het eerste besluit, met dezelfde parameterrijen (R-070). Anders vermengt het verschil twee oorzaken.

### De berekening

- `berekening`: aanvraag, volgnummer, versie van de regels, de stappen en de uitkomst, wie en wanneer. Twee koppeltabellen wijzen naar de gebruikte feiten (ADR-0047) en
  de gebruikte parameterrijen. Alleen toevoegen.
- Zo is na een correctie te vragen welke besluiten op die ene rij rusten. Er verandert dan niets vanzelf: de consulent krijgt een taak, en een mens beslist (V-I7).
- Proberen zonder opslaan mag, en heet op het scherm een proefberekening. Alleen een opgeslagen berekening kan bij een besluit horen.
- Een controlecommando rekent elke bewaarde berekening van een gemeente opnieuw uit en vergelijkt alles. Het toont alleen aantallen, en bij een verschil het ID van de
  berekening, met een auditregel per getoond ID. De pipeline draait het op de testgegevens, zodat een wijziging die een oude uitkomst verandert niet te mergen is.

## Kleinste proef

- V-I3, V-I6, V-I7 en V-I17: de som zelf, met de afronding op één plek.
- V-I19: ontbreekt de norm voor de maand van aanvraag, dan komt er geen berekening.
- Het controlecommando op bewaarde berekeningen, en dezelfde test nadat iemand met opzet een oude versie van de regels wijzigt. Die moet falen.

## Gevolgen

- Positief: de inwoner, de rechter en de accountant zien dezelfde stappen, ook jaren later.
- Positief: een indexering is één kleine pull request met een bron, en daarna één commando.
- Negatief: vergeten bij te werken betekent dat er geen besluiten genomen kunnen worden. Daarom toont het beheercommando dertig dagen vooruit wat er afloopt [P].
- Negatief: oude versies van de som blijven in de code. Een dossier wordt tien jaar bewaard (R-071), dus dat kan lang zijn.
- Negatief: een fout in de afronding werkt door in elk besluit. U5 moet beantwoord zijn voordat dit ooit echte bedragen geeft.
- Omkeerbaarheid: hoog. Een parameter kan later in een regelmotor terechtkomen; de bewaarde berekeningen blijven leesbaar.

## Open punten

- [Q] U5, uitkeringsadministrateur: hoe wordt er afgerond, en waarop berust dat?
- [Q] J6, jurist: telt de norm van de maand van aanvraag voor de hele draagkrachtperiode?
- [Q] U3, uitkeringsadministrateur: welk inkomen telt, met of zonder vakantietoeslag?
- [Q] U4, uitkeringsadministrateur: hoe telt draagkracht die al voor andere kosten is gebruikt? De tabellen staan het toe; er is nog geen regel voor.

## Aanvulling 2026-12-26: een eigen drempelbedrag, en verbruikte draagkracht

Besloten door Matthijs op 2026-12-26 (vragen J7 en U4). Geen besluit om te bouwen.

### Een eigen, lager drempelbedrag

- [F] Het landelijke bedrag is een grens tot waar de gemeente **kan** weigeren (B-073 art. 35 lid 2). In B-081 paste een gemeente een lager bedrag toe.
- [P] Er komt een parameter `eigen drempelbedrag` op het niveau `gemeente`. Ontbreekt die, dan telt het landelijke bedrag. Het `drempelbedrag` zelf blijft landelijk, dus elke naam hoort
  nog steeds bij precies één niveau.
- [P] Een eigen bedrag boven het landelijke van dezelfde periode wordt geweigerd: bij het invoeren en, omdat het landelijke bedrag later kan dalen, nog eens bij het rekenen.
- [Q] J7, jurist: of een gemeente het bedrag ook als eigen risico van de kosten mag aftrekken. Dit ADR voegt daar niets voor toe.

### Eén draagkracht per inwoner per periode

- [F] Een gemeente kan de draagkracht voor een periode vaststellen en haar in één keer van de kosten aftrekken; een aanvraag binnen die periode opent dan geen nieuwe periode
  (voorbeeld: B-098 art. 8). Wie de draagkracht bij elke aanvraag opnieuw aftrekt, laat de inwoner hetzelfde geld twee keer uitgeven.
- [P] `draagkrachtperiode`: inwoner, begin en einde. Twee perioden van dezelfde inwoner overlappen niet; de database dwingt dat af.
- [P] `draagkrachtvaststelling`: periode, volgnummer, bedrag, de berekening waar het uit komt, en vastgelegd door en op. Een lager bedrag op verzoek is een nieuwe vaststelling bij dezelfde
  periode, met een reden. Hoger wordt het nooit (R-065). Wat over is, is de laatste vaststelling min het verbruik, en nooit minder dan nul.
- [P] `draagkrachtverbruik`: periode, aanvraag, volgnummer van het besluit, bedrag en herkomst. Een rij ontstaat in dezelfde transactie als het vaststellen van het besluit, ook bij een
  afwijzing wegens draagkracht. Een concept verbruikt niets.
- [P] Het systeem kent alleen deze ene kostensoort. Verbruik voor andere bijzondere kosten legt de consulent daarom zelf vast, met de herkomst erbij.
- [P] Deze tabellen: alleen toevoegen, alleen voor de rol van dit domein (ADR-0050), en met een auditregel zonder bedrag (R-072).

### Twee aanvragen tegelijk

- [F] De lock van ADR-0033 en ADR-0047 geldt per aanvraag. Twee aanvragen van dezelfde inwoner houden elkaar daarmee niet tegen.
- [P] Vaststellen, en alles wat de draagkracht of het verbruik wijzigt, neemt eerst een lock op de inwoner en dan op de aanvraag, altijd in die volgorde. Pas daarna worden de rest en de
  toegang gelezen.
- [P] Is de rest anders dan in de aangeboden berekening, dan weigert het vaststellen en gaat het voorstel terug naar de consulent, net als bij een gewijzigde parameter. De inwoner krijgt dus nooit
  een bedrag dat niemand heeft bekeken.
- [P] Verlaagt de Raad later een eigen bijdrage, dan was er bij de eerste aanvraag minder verbruik nodig. Het vastgelegde verbruik verandert dan **niet**, en een latere toekenning ook niet. De
  consulent krijgt een melding. [Q] J15, jurist: of dat mag of moet.
- [P] Een melding of scherm over draagkracht toont alleen dat de rest is veranderd en hoeveel er over is. Door welke andere aanvraag dat komt, staat er alleen bij als de medewerker die zaak zelf
  mag zien (R-072). De server bepaalt dat, en dat geldt ook voor de herkomst van een verbruik.

### Kleinste proef

Concept-case V-I22, tegen een echte database: twee aanvragen in één periode, en daarna dezelfde twee gelijktijdig vastgesteld. Er is samen nooit meer draagkracht verbruikt dan er is.

### Gevolg

- Negatief: het vaststellen raakt nu ook andere aanvragen van dezelfde inwoner. Een medewerker kan daardoor stuiten op verbruik uit een zaak die niet aan hem is toegewezen.

## Aanvulling 2026-12-26 (tweede): het beleid van een gemeente staat in haar inrichtingsbestand (stap I3, migratie 0088)

- [F] Dit ADR liet het beleid van een gemeente uit een migratie komen, "net als nu de instellingen". Sinds de aanvulling van 2026-12-25 op ADR-0051 (AUD-050) komen de instellingen uit een bestand per
  gemeente, met het commando `inrichten`, en noemt een nieuwe migratie geen gemeente meer bij naam.
- Het beleid volgt daarom de instellingen: `instelling.inkomen.beleid` in het inrichtingsbestand. Een gemeente met Inkomen vult elke verplichte naam in, anders is het bestand niet compleet.
- De landelijke bedragen staan in `infra/normen/inkomen.json`. Het commando `normen <bestand> [--voer-uit]` zet ze in elke gemeente, en toont dertig dagen vooruit wat er afloopt.
- Beide commando's voegen aan `parameter` alleen toe. Staat er voor een periode al precies dit bedrag, met dezelfde bron, dan gebeurt er niets; anders komt er een correctie bij. De proef toont bij een landelijk
  bedrag ook wat er tot dan toe gold.
- Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051), met de naam en de begindatum en zonder het bedrag.
- [P] De drie landelijke bedragen gelden in het bestand tot en met 2027-06-30. B-076 noemt geen einddatum. Ook wat dan niet verandert, krijgt een nieuwe rij (optie 3A).
- De bedragen en het beleid staan sinds stap I10 (deel 10a, migratie 0111) op het scherm Inrichting van de beheerder, alleen om te lezen. `teambeheer_<gemeente>` mag daarvoor `parameter` lezen, en geen andere tabel van
  Inkomen. Er staat niets van een inwoner in.
- Sinds 2026-12-29 (migratie 0124) wijzigt de gemeente haar beleid zelf, met een voorstel en een goedkeurder (R-080 van wmo-melding; ADR-0052, aanvulling 2026-12-29, deel 5). `inrichten` vult het beleid
  dan alleen nog bij een nieuwe gemeente.

## Aanvulling 2026-12-26 (derde): wie de berekeningen narekent (stap I6)

- Besloten door Matthijs op 2026-12-26 (kaart: "Ja, allebei").
- Het controlecommando uit "De berekening" heet `narekenen`. Het draait als systeemactor `narekenaar`, met een eigen doel `berekeningen narekenen`. Geen medewerker en geen beheerder heeft dat doel, en de
  systeemactor heeft geen ander doel van Inkomen.
- [P] Het gebruikt de databaserol `inkomen_<gemeente>` en niet de beheerrol: die rol kan een berekening lezen en een auditregel toevoegen, en een berekening niet wijzigen (ADR-0050).
- [P] Elke ronde schrijft één auditregel met de naam van de gemeente, omdat het commando alles leest. Elke berekening die op het scherm komt, krijgt er een eigen regel bij. Er staat nergens een bedrag.
- [P] Een berekening waarvan de regelversie niet meer in de code staat, telt als verschil.
- [P] Het commando meldt alleen. Wat er met een verschil moet gebeuren, beslist een mens.
- In de pipeline toetsen `nareken-opdracht.test.ts` en `inkomenswerk.integratie.test.ts` het op testgegevens, ook met een oude versie die met opzet is veranderd.
