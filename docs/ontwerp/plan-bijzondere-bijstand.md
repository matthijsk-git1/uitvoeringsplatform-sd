# Plan: een smalle route bijzondere bijstand

- Datum: 2026-12-24
- **Status: akkoord op hoofdlijnen (Matthijs, 2026-12-24, IB1 tot en met IB8).** De vier voorstellen zijn uitgewerkt en besloten in ADR-0047
  tot en met ADR-0050. Op 2026-12-26 zijn ADR-0047, ADR-0048 en ADR-0049 aangevuld, en besloot Matthijs te gaan bouwen. De stappen staan onder
  "Bouwstappen".
- Aanleiding: AUD-102 uit de platformaudit, met de ontwerpkant van AUD-099 tot en met AUD-101 en AUD-105.
- Onderzochte commit: `9dbd8d5` (`main` na #563). Er is niets gedraaid tegen een database, Keycloak of cluster.
- Peildatum van de bronnen: 2026-12-24. Het recht dat telt, is dat vanaf 2027-01-01.

Labels: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag. Dit plan is geen juridisch advies.

## In het kort

- **De kleinste route die iets bewijst** [P]: één alleenstaande, één kostensoort, één betaling, en later één tweede besluit. Dat raakt rekenen,
  betalen, besluiten in een reeks en bewaren, zonder maandelijkse uitkering.
- **De kostensoort** [P]: de eigen bijdrage bij een toevoeging voor rechtsbijstand. Er is een officieel besluit als bewijs, de noodzaak staat in
  beginsel vast (B-081 [F]), en de Raad kan het bedrag later verlagen (B-077 art. 34a en 34c [F]). Het tweede besluit is dus niet verzonnen.
- **Bijzondere bijstand is een recht, geen gunst** [F]: wie aan de voorwaarden voldoet, krijgt haar. De gemeente heeft alleen ruimte bij de vraag wat
  iemand zelf kan dragen, en niet om budgettaire redenen (B-080).
- **Rekenen is klein, uitleggen is het werk** [P]: de formule past op één regel. Bedragen, percentages en regels veranderen wel, en een oude berekening
  moet altijd hetzelfde blijven geven.
- **Het grootste risico is dubbel betalen** [P]: na een time-out of een herstel uit een back-up. Het huidige verzendproces biedt een bericht dan
  opnieuw aan. Dat is bij ketenberichten een bewuste keuze, en bij geld fout.

## De route

| Stap | Wat er gebeurt | Wie | Regels |
| --- | --- | --- | --- |
| 1 | Aanvragen in het portaal, met het besluit van de Raad. Ontvangstbevestiging met de uiterste beslisdatum | inwoner | R-060 tot en met R-062 |
| 2 | Vier vragen in vaste volgorde, zo nodig één keer om aanvulling vragen | inkomensconsulent | R-063, R-064 |
| 3 | De berekening, met alle stappen zichtbaar | systeem rekent, consulent controleert | R-065 tot en met R-067 |
| 4 | Vaststellen en bekendmaken | inkomensbesluitvormer | R-068 |
| 5 | Vrijgeven, aanbieden aan een nagebootst financieel systeem, terugmelding | uitkeringsadministrateur, systeem | R-069 |
| 6 | De Raad verlaagt de eigen bijdrage: opnieuw rekenen, wegen, tweede besluit | consulent, besluitvormer | R-070 |
| 7 | Sluiten, bewaren, en na de termijn vernietigen | consulent, vernietiger | R-071 |

```mermaid
sequenceDiagram
  actor I as Inwoner
  participant C as Consulent
  participant B as Besluitvormer
  participant U as Uitkeringsadministrateur
  participant F as Financieel systeem (nagebootst)
  I->>C: aanvraag met besluit van de Raad
  C->>B: beoordeling en berekening
  B->>I: besluit 1, toekenning
  B->>U: betaalopdracht klaargezet
  U->>F: vrijgegeven, met uniek kenmerk
  F-->>U: aangenomen, daarna uitgevoerd
  Note over F,U: geen antwoord is stand onbekend, eerst navragen
  I->>C: de Raad verlaagde de eigen bijdrage
  C->>B: zelfde berekening, nieuw feit, verschil
  B->>I: besluit 2, terugvordering of afzien
```

Wat niet in de route zit, staat in [`docs/context/inkomen/README.md`](../context/inkomen/README.md).

### Waarom niet een andere kostensoort

| Kostensoort | Voor | Tegen |
| --- | --- | --- |
| **Eigen bijdrage rechtsbijstand** | landelijk bedrag, officieel bewijs, echte reden voor een tweede besluit | het stuk kan iets zeggen over een rechtszaak |
| Kosten van bewindvoering | komt veel voor [A] | periodiek, en gemeenten rekenen de draagkracht soms anders (B-080, B-087 art. 6) |
| Duurzame gebruiksgoederen | herkenbaar | horen in beginsel uit het eigen inkomen (B-087, toelichting); mogen ook als lening (B-073 art. 51 [F]) |
| Woninginrichting | herkenbaar | bedragen per gemeente en veel beoordeling per geval [A] |

## Vier ontwerpvoorstellen, op hoofdlijnen

Elk voorstel is een eigen ADR, met een eigen akkoord: O1 is ADR-0047, O2 ADR-0048, O3 ADR-0049 en O4 ADR-0050. Wijkt een ADR af van de hoofdlijn
hieronder, dan geldt het ADR. Alle keuzes hieronder zijn [P].

### O1. Besluiten in een reeks, en twee data bij een feit

**Nu** [F]: een beschikking en een jeugdbesluit hebben de aanvraag als sleutel. Er kan er dus één per aanvraag zijn, en het is altijd een toekenning.

| Optie | Voor | Tegen |
| --- | --- | --- |
| **A. Eigen tabel met een reeks** | tweede besluit past, het eerste blijft staan, Wmo en Jeugd veranderen niet | een derde vorm van besluit in de code |
| B. Eén besluit per zaak, met correcties | lijkt op wat er is | een correctie overschrijft wat er gold |
| C. Alles met twee tijdassen | elke vraag over vroeger is te beantwoorden | elke query wordt moeilijker, ook waar het niets oplevert |

**Voorstel: A**, met uit C alleen wat nodig is.

- `inkomensbesluit`: aanvraag, volgnummer, soort, verwijzing naar het vorige besluit, berekening, bedrag, vastgesteld door en op. Alleen toevoegen (ADR-0029).
- Vier soorten feiten krijgen twee data, "geldt vanaf" en "bekend sinds": de eigen bijdrage, het inkomen, het vermogen en de leefvorm. De rest niet.
- Welk besluit geldt, wordt afgeleid uit de reeks en nergens apart bijgehouden.
- Rechten over een periode komen pas bij algemene bijstand. De vorm staat dat toe, met een begin en eind per besluit, maar we bouwen het niet vooruit.
- **Kleinste proef:** drie besluiten op één aanvraag, en voor elke dag klopt de vraag "wat gold er, en wat wisten we".

### O2. Geld, normen en regelversies

**Nu** [F]: geen kolom heeft een geldtype, en instellingen van een gemeente hebben geen geldigheid.

| Optie | Voor | Tegen |
| --- | --- | --- |
| **A. Normen als gegevens, rekenregels als code met een versie** | een bedrag wijzigen is geen release; een regel wijzigen is getest | oude regelversies blijven in de code staan |
| B. Een regelmotor | regels aanpassen zonder ontwikkelaar | zware afhankelijkheid, moeilijk te testen, te groot voor één formule |
| C. Bedragen in de code | eenvoudig | elke indexering is een release; per gemeente verschillen kan niet |

**Voorstel: A.**

- Bedragen zijn hele centen, met een eigen type in de domeinlaag en `integer` in de database. Nergens een drijvendekommagetal.
- `parameter`: naam, waarde, geldt vanaf, geregistreerd op, bron-ID, en landelijk of van de gemeente. Alleen toevoegen. Een correctie is een nieuwe rij met dezelfde
  ingangsdatum en een latere registratie.
- Een gemeente vult alleen in waar de wet ruimte laat: percentages, periode, drempel ja of nee. Een landelijk bedrag kan ze niet overschrijven.
- `berekening`: de invoer met herkomst, de gebruikte parameterrijen, de regelversie, de stappen en de uitkomst. Een nieuwe regelversie krijgt een ingangsdatum; welke geldt, volgt uit
  de datum waar het om gaat, en niet uit de datum van vandaag.
- Geen nieuwe dependency: vermenigvuldigen en één keer afronden kan met gehele getallen.
- **Kleinste proef:** V-I6 en V-I7, plus een test die elke bewaarde berekening opnieuw uitvoert en hetzelfde bedrag eist.

### O3. De grens met financiën, en herstel

**Nu** [F]: het verzendproces noemt een time-out een transportfout en biedt opnieuw aan (`apps/api/src/berichtenverkeer/application/verzendproces.ts`). Een herstel uit een back-up
zet alles terug, behalve onder meer de audit, de verklaringen van vernietiging en de reeksen met nummers (`apps/api/src/database/herstel.ts`).

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Zelf een betaalbestand voor de bank maken | geen ander systeem nodig | het platform wordt bank en grootboek |
| **B. Een betaalopdracht aan het financiële systeem, met een eigen klein proces** | betalen blijft waar het hoort, wij bewijzen opdracht en antwoord | een extra proces en databaserol |
| C. Het bestaande verzendproces gebruiken | minste code | opnieuw aanbieden na een time-out is hier een dubbele betaling |

**Voorstel: B**, in de PoC met een nagebootst financieel systeem dat zelf telt wat het ontving.

- Eén opdracht per toekenning, met een kenmerk dat nooit opnieuw wordt uitgegeven, ook niet na een herstel.
- De stand `onbekend` leidt tot navragen, nooit tot opnieuw aanbieden zonder uitsluitsel.
- Opdrachten, pogingen en standen vormen een journaal dat alleen groeit, ook bij een herstel, zoals de audit nu.
- Na een herstel staat het betalen van die gemeente stil. Pas als elke open opdracht met het financiële systeem is vergeleken, zet een mens het weer aan.
- Een fout bij één opdracht houdt de rest niet op. Dat rust op de oplossing voor AUD-043.
- **Kleinste proef:** V-I9 en V-I10, waarbij het nagebootste systeem op één opdracht uitkomt.

### O4. Databaserollen

**Nu** [F]: de rol `app_<gemeente>` leest de tabellen van Wmo en Jeugd. Vier processen of taken hebben al een eigen rol: kennisgever, teambeheer, ketenverzender en vernietiger.

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Alles onder de app-rol | niets nieuws in te richten | een vergeten filter in Wmo-code kan inkomensgegevens tonen |
| **B. Een eigen rol voor Inkomen, en een voor het betaalproces** | de database houdt de domeinen uit elkaar | twee rollen per gemeente erbij, met wachtwoorden en rechten |
| C. Een eigen database per domein | sterkste scheiding | persoon, audit en herstel over twee databases; ADR-0003 opnieuw bekijken |

**Voorstel: B.**

- `inkomen_<gemeente>` leest en schrijft de inkomenstabellen, en van de gedeelde tabellen alleen wat nodig is. `app_<gemeente>` krijgt er geen rechten op.
- `betaler_<gemeente>` leest vrijgegeven opdrachten en schrijft pogingen. Het proces ziet geen aanvraag, berekening of document.
- De database weigert een vrijgave door wie het besluit voorbereidde of vaststelde. Dat beschermt tegen een fout in de API, niet tegen een beheerder [P].
- Eerst een herhaalbaar commando dat een rol toevoegt aan een gevulde database (AUD-105). [F] Het inrichten gebeurt nu alleen op een leeg volume. De naam `ketenverzender`
  staat buiten `docs/` in 87 bestanden: dat is de prijs als elke rol weer met de hand door alles heen moet.
- Wmo en Jeugd blijven voorlopig samen onder de app-rol. Of dat moet veranderen, is AUD-087.
- **Kleinste proef:** V-I11 punt 2 en V-I14 punt 3, rechtstreeks tegen de database.

## Wat eerst af moet zijn

Nagekeken op 2026-12-26, op `main`.

| Punt | Waarom de route erop wacht | Stand |
| --- | --- | --- |
| AUD-043 | één opdracht die een fout geeft, mag de rest niet ophouden | klaar (#577) |
| AUD-052 | de test op de grenzen tussen modules moet een nieuw domein vanzelf zien | klaar (#582) |
| AUD-054 | een nieuw domein dat ergens vergeten is, mag niet stil als Wmo tellen | klaar (#603) |
| AUD-104 | dit domein heeft naast de consulent een uitkeringsadministrateur | gebouwd in stap I3 (ADR-0042, aanvulling 2026-12-26) |

AUD-103 (partner en huishouden) hoeft niet voor deze route: die is er alleen voor alleenstaanden.

## Bouwstappen

[P] Elke stap is een eigen pull request, met de tests eerst. De volgorde ligt vast, want de stappen raken dezelfde bestanden.

| Stap | Wat er daarna kan | Wat erbij hoort |
| --- | --- | --- |
| I1 | De draagkracht, het verbruik, het drempelbedrag en de bijstand zijn uit te rekenen, en een oude berekening blijft gelijk | alleen de domeinlaag (ADR-0048) |
| I2 | Een rol is toe te voegen aan een gevulde database, en Wmo en Jeugd zien in de audit niets van Inkomen | rollen, rechten en herstel (ADR-0050, AUD-105); volle run |
| I3 | Een medewerker heeft een rol en een team van Inkomen, en de normen staan in elke database | rollen en doelen (AUD-104, eerst akkoord), het dreigingsmodel, `parameter` met het beheercommando |
| I4 | Een inwoner vraagt aan in het portaal en krijgt een bevestiging | R-060 tot en met R-062, feiten met twee data (ADR-0047) |
| I5 | De consulent pakt op, beoordeelt, vraagt aan te vullen en rekent | R-063 tot en met R-067 |
| I6 | De besluitvormer stelt vast, en de inwoner ziet besluit en berekening | R-068, de reeks (ADR-0047) en het verbruik met de lock op de inwoner (ADR-0048) |
| I7 | Een toekenning wordt precies één keer betaald, ook na een time-out of een herstel | R-069, het proces `betaler` en het nagebootste financiële systeem (ADR-0049) |
| I8 | De Raad verlaagt de eigen bijdrage, en er komt een tweede besluit | R-070 |
| I9 | Het dossier sluit en krijgt een bewaartermijn | R-071 |
| I10 | De hele route is te zien en te toetsen | specificatie, toegankelijkheid, demo en bewijs |

I5 is te groot voor één pull request en gaat in vijf delen: 5a verdelen, oppakken en openen; 5b beoordelen en feiten vastleggen; 5c de berekening; 5d om aanvulling vragen;
5e de schermen in de werkplek, in twee pull requests: eerst de werkvoorraad, het team en de aanvraag, daarna beoordelen, rekenen en om stukken vragen. De vraag om stukken
van 5d staat al in het portaal. [P]
Twee dingen schuiven door [P]. Het scenario waarin de consulent rekent, kan pas vanaf 1 januari 2027: dan gaan de rekenregels in, en de API leest de echte klok (ADR-0015). Dat scenario is er sinds 2027-01-02:
`bijzondere-bijstand-toekennen.feature`. De bedragen
en het beleid op het beheerscherm Inrichting komen met I10 (deel 10a, gebouwd); ze staan ook bij elke berekening, met hun bron.

- I2 bestaat uit twee pull requests: eerst de lijst met rollen en het commando, zonder nieuwe rol; daarna de rol `inkomen_<gemeente>` en de audit per domein.
  De rol `betaler_<gemeente>` schuift naar I7 en de bucket naar I4, waar ze voor het eerst nodig zijn (ADR-0050).
- I3 ook: eerst de rollen, de teams en het dreigingsmodel; daarna de normen in de database, met het commando `normen`. Het beleid van een gemeente staat in haar inrichtingsbestand (ADR-0048, tweede aanvulling
  2026-12-26).
- I4 bestaat uit vier: eerst de tabellen en de API; daarna het besluit van de Raad als document; daarna de bevestiging in het postvak; daarna het scherm in het portaal, in de nieuwe stijl. Later alsnog instemmen
  met berichten via het portaal komt met I6: tot dan is er na de bevestiging geen bericht.
- De draagkrachtperiode, de vaststelling en het verbruik (ADR-0048, aanvulling 2026-12-26) staan in de database sinds I6 (deel 6c, migratie 0098): zonder besluit verbruikt er niets, en opent elke aanvraag
  haar eigen periode. Ook het commando dat elke bewaarde berekening narekent (ADR-0048) komt met I6 (deel 6g), want dan rust er voor het eerst een besluit op. [P]
- I6 bestaat uit meer delen, elk een pull request [P]: 6a het besluit voorbereiden en aanbieden, in de API; 6b vaststellen en terugsturen; 6c de draagkrachtperiode en het verbruik; 6d bekendmaken, met
  later alsnog instemmen met het portaal, eerst in de API en daarna in het portaal; 6e de schermen van de medewerker, eerst die van de consulent en daarna die van de besluitvormer, met het scenario van aanvraag tot besluit. Dat scenario eindigt in een
  afwijzing om de kosten, want daarvoor hoeft niemand te rekenen. De functie en het mandaatbesluit voor Inkomen komen met 6a in het inrichtingsbestand, en staan op het
  beheerscherm Inrichting. 6f: een aanvraag niet behandelen als gevraagde stukken uitbleven (ADR-0047, aanvulling 2026-12-26); 6g: het commando dat elke bewaarde berekening narekent.
- I7 bestaat ook uit delen [P]: 7a de betaalopdracht klaarzetten en vrijgeven, in de API; 7b het proces `betaler` met het nagebootste financiële systeem; 7c één vervangende opdracht na `teruggeboekt` of
  `geweigerd`, met een ander rekeningnummer; 7d de betaalstop na een herstel, in twee pull requests: eerst stilleggen, nagaan en weer
  aanzetten, dan de lijst van het financiële systeem als de hele database weg was (gebouwd); 7e de schermen. 7b komt in drie pull requests: eerst het journaal van poging, antwoord en beslissing, dan het
  proces met zijn databaserol en het nagebootste systeem, en daarna hetzelfde in het cluster.
- I8 bestaat uit delen [P]: 8a wat de gemeente na de toekenning hoort, het verschil en wat er te doen is, in de API; 8b het tweede besluit, `terugvordering` of `afzien van terugvordering`, met
  het scherm waarop de besluitvormer het vaststelt (gebouwd). De schermen van de consulent komen met 7e.
- I9 bestaat uit drie delen [P]: 9a het dossier sluiten, en vanzelf weer open bij iets nieuws, in de API (gebouwd); 9b de bewaartermijn van een gesloten dossier (gebouwd); 9c vastleggen dat een geweigerde betaling buiten het systeem is gedaan (gebouwd; F8). Het
  vernietigen zelf kwam er na I10 bij (gebouwd; ADR-0041, aanvulling 2026-12-27). De schermen kwamen met 7e.
- 7e bestaat uit vijf delen [P]: eerst de werkvoorraad en het team in de nieuwe stijl, met hoe dringend het besluit is en op wie een aanvraag wacht (gebouwd); daarna de kop met tabbladen op elk scherm
  van een aanvraag, met wat eerst nodig is (gebouwd); de schermen van de uitkeringsadministrateur: de betalingen en het nagaan na een herstel (gebouwd), en de aansluiting per dag (gebouwd); het rekeningnummer (gebouwd), en wat er na het besluit verandert met het besluit over terugvorderen (gebouwd); en het dossier sluiten en terugvinden (gebouwd).
- I10 bestaat uit twee delen [P]: 10a de bedragen en het beleid op het beheerscherm Inrichting (gebouwd); 10b de demo en het bewijs van de hele route (gebouwd).
- De bouw rust op de voorstellen in [`open-vragen.md`](../context/inkomen/open-vragen.md). Ze gelden als keuze voor het ontwerp. Een jurist en een uitkeringsadministrateur
  hebben ze nog niet bevestigd; dat moet vóór gebruik met echte gegevens.
- AUD-103 (huishouden) en AUD-106 (goedkeuren van de inrichting) zitten niet in deze stappen. De route kent alleen alleenstaanden, en de normen komen uit bestanden met een
  beheercommando (ADR-0048, tweede aanvulling 2026-12-26).

## Wanneer de route bewezen is

De stand per punt staat in het [bewijsrapport](../reviews/2026-12-27-bewijsrapport-bijzondere-bijstand.md).

1. Elke regel heeft een bron, en een jurist en een uitkeringsadministrateur hebben ze nagelezen.
2. De inwoner kan het bedrag zelf narekenen met wat op het scherm staat.
3. Een oude berekening geeft na een wijziging van normen hetzelfde bedrag (V-I7).
4. Voorbereider, besluitvormer en vrijgever zijn drie mensen, ook buiten de API om (V-I11).
5. Het tweede besluit laat het eerste staan, en het verschil is een eigen regel (V-I8).
6. Een time-out geeft geen tweede betaling (V-I9), en een herstel ook niet (V-I10).
7. Een Wmo-medewerker ziet niets van de zaak (V-I14).
8. Het dossier is na de termijn te vernietigen, en eerder niet (V-I15, V-I31 en V-I32).

## Beslissingen voor Matthijs

| # | Beslissing | Advies | Gevolg van een andere keuze |
| --- | --- | --- | --- |
| IB1 | De kostensoort | **Eigen bijdrage rechtsbijstand** | R-064, R-070 en de cases worden herschreven; de rest blijft bruikbaar |
| IB2 | De grenzen: één alleenstaande van 21 tot de pensioenleeftijd, zelf via het portaal, om niet, één betaling | **Ja** | Een partner erbij vraagt eerst AUD-103 |
| IB3 | Een eigen context `inkomen` met eigen rollen | **Ja**, zoals bij Jeugd | Samenvoegen maakt lekken tussen domeinen makkelijker |
| IB4 | Verzonnen beleid voor Vlietdorp en Heuvelstad, met verschillende percentages en drempel | **Ja** | Eén gemeente laat niet zien dat parameters per gemeente werken |
| IB5 | O1, besluitenreeks: optie A | **Ja, uitwerken tot ADR** | Bij B is het tweede besluit niet te bewijzen |
| IB6 | O2, normen als gegevens en regels als code: optie A | **Ja, uitwerken tot ADR** | B vraagt een grote dependency |
| IB7 | O3, betaalopdracht met een eigen proces: optie B | **Ja, uitwerken tot ADR** | C kan dubbel betalen |
| IB8 | O4, eigen databaserollen voor Inkomen en het betaalproces: optie B | **Ja, uitwerken tot ADR** | A leunt op code die geen filter vergeet |

De vragen kunnen nu naar de deskundigen: ze staan per persoon in
[`docs/context/inkomen/open-vragen.md`](../context/inkomen/open-vragen.md). De eerste voor een jurist zijn J1, J5, J7, J8, J12 en J15.

## Wat ik niet heb kunnen vaststellen

- De Participatiewet in de versie van 2027-01-01 stond op 2026-12-24 nog niet in de bron die ik gebruikte. Ik las de versie van 2026-07-01 met de wijzigingswetten ernaast. Op 2027-01-02 nagelezen in de versie van 2027-01-01; wat daarvan open is, staat bij B-073 in het bronregister.
- Van de wijzigingswetten zijn alleen de delen gelezen die deze route raken; de lijst staat in het bronregister.
- Eén gemeentelijke beleidsregel is te weinig om te zeggen wat gebruikelijk is. Hij laat alleen zien wat kan.
- Hoe een financieel systeem bij gemeenten antwoordt, is nog een vraag (F2 en F3). De standen in R-069 zijn een aanname.

## Beslislogboek

| Datum | Wat | Door |
| --- | --- | --- |
| 2026-12-24 | Bronnen, regels, concept-cases en dit plan opgesteld; wacht op IB1 tot en met IB8 | Claude Code |
| 2026-12-24 | Akkoord op alle adviezen, IB1 tot en met IB8. Geen besluit om te bouwen | Matthijs |
| 2026-12-24 | ADR-0047 tot en met ADR-0050 besloten, elk met een eigen akkoord. Geen besluit om te bouwen | Matthijs |
| 2026-12-24 | Twaalf lessen uit de praktijk goedgekeurd (`lessen-uit-de-praktijk.md`) | Matthijs |
| 2026-12-26 | Voorstel bij elke open vraag verwerkt, met aanvullingen op ADR-0047, ADR-0048 en ADR-0049. Geen besluit om te bouwen | Matthijs |
| 2026-12-26 | Alle voorstellen bij de open vragen gekozen als uitgangspunt, tot een deskundige ze bevestigt. Ook na een weigering om het rekeningnummer één vervangende betaling (ADR-0049). Geen besluit om te bouwen | Matthijs |
| 2026-12-26 | Bouwen: "Begin ook maar met bouwen!" Volgorde volgens "Bouwstappen" | Matthijs |
| 2026-12-26 | Akkoord op vier rollen voor stap I3: inkomensconsulent en inkomensteamleider in een team, inkomensbesluitvormer en uitkeringsadministrateur voor de hele gemeente en buiten de teams | Matthijs |
| 2026-12-26 | Akkoord op een besluit om een aanvraag niet te behandelen (ADR-0047) en op een eigen doel voor het systeem om berekeningen na te rekenen (ADR-0048) | Matthijs |
