# Regels: inkomen (bijzondere bijstand, één smalle route)

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één concept-case. De nummers R-050 tot en met R-059 zijn
vrijgelaten voor het lopende werk aan Wmo en Jeugd.

Stand 2027-01-02: **gebouwd, niet nagelezen door een jurist of uitkeringsadministrateur.** R-060 tot en met R-073, R-085 en R-097 werken in de API, het portaal en de werkplek. R-098 en R-099 (een partner) werken in de API en bij het behandelen in de werkplek; een scherm om een partner op te geven of toestemming te geven is er nog niet. Het financiële systeem is nagebootst: er gaat geen geld ergens heen. Wat bewezen is en wat niet, staat in het [bewijsrapport](../../reviews/2026-12-27-bewijsrapport-bijzondere-bijstand.md). De keuzes met [P]
zijn op hoofdlijnen akkoord (IB1 tot en met IB8 in `docs/ontwerp/plan-bijzondere-bijstand.md`, 2026-12-24); de uitwerking staat in ADR's met een eigen akkoord. De vragen staan met een nummer in
`open-vragen.md`; hieronder staat waar ze horen.

Bijgewerkt op 2026-12-26 met de antwoordvoorstellen op de open vragen. Matthijs koos ze dezelfde dag allemaal als uitgangspunt voor het ontwerp. Het zijn geen antwoorden van een deskundige: een vraag blijft
[Q] tot die haar bevestigt.

Geldigheid, voor alle regels hieronder: [P] aanvragen vanaf 2027-01-01. De wetten zijn op 2027-01-02 nagelezen in de
versie van 2027-01-01 (B-007, B-073, B-077 en B-078) [F]: alleen bedragen wijzigden, en die stonden al in B-076 en B-079. Geen regel hieronder verandert.
In de doorlopende tekst van de Participatiewet staan art. 17, 54, 58 en 60 nog in de oude versie. Voor die artikelen telt het Staatsblad (B-074 en B-075) [F], en
lezen we de doorlopende tekst opnieuw als zij is bijgewerkt. Welk recht geldt voor kosten of besluiten uit 2026, is vraag J13.

Labels: [F] feit met bron, [P] voorstel of eigen productregel, [A] aanname, [Q] open vraag.

## R-060 Bijzondere bijstand aanvragen

- Bron:
  - B-073 art. 41 lid 2 en 43 lid 1 [F]: de aanvraag gaat naar het college, en is schriftelijk.
  - B-073 art. 17, na B-074 [F]: de inwoner geeft de feiten die van belang zijn voor het recht. Vraagt hij aan met een elektronisch
    identificatiemiddel, dan geldt zijn identiteit als vastgesteld.
  - B-073 art. 53a [F]: wat de gemeente zelf al kan weten, vraagt ze niet opnieuw.
  - B-083 r.o. 4.2.5 [F]: van een advocaat vraagt de gemeente geen machtiging om aan te vragen.
  - B-073 art. 44 lid 1, 2 en 3 [F]: bijstand kan ingaan vanaf de dag van de melding; dient iemand daarna verwijtbaar laat in, dan kan de dag van aanvraag tellen.
  - B-090 r.o. 4.4.2 [F]: aanvragen vóór de toevoeging mag. Dat de eigen bijdrage dan nog niet bekend is, is geen beletsel.
  - B-020 art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig.
  - Eén kostensoort: eigen productregel [P] (IB1, IB2). Een aanvraag op papier staat in R-097.
  - B-103 art. 2 onder 15, art. 9 en de bijlage, en B-104 [F]: een rekening in euro's heeft een IBAN met een controlegetal, en wie betaalt, bepaalt niet in welk land van de EU de rekening is.
- Regel:
  - De inwoner vraagt zelf aan, ingelogd, voor één kostensoort: de eigen bijdrage bij één toevoeging. Woont die met een partner, dan geldt ook R-098. Hij voegt het besluit van de Raad
    voor Rechtsbijstand toe en vult inkomen, vermogen, leefvorm en rekeningnummer in.
  - **Is er nog geen besluit van de Raad, dan komt de aanvraag toch binnen.** De consulent vraagt het besluit als aanvulling (B-007 art. 4:5 en 4:15 [F]), en
    stelt de aanvraag niet buiten behandeling zolang de Raad nog niet besliste [P].
  - `gemeld op` staat naast `aangevraagd op`. In het portaal zijn die dagen gelijk; een medewerker kan een eerdere melding vastleggen, met de reden [P] (J1). Voor de vraag of
    iemand op tijd is (R-064), telt de vroegste dag. De beslistermijn (R-061) begint altijd bij de aanvraag.
  - Het formulier vraagt niets wat voor deze ene kostensoort niet nodig is. Bij vermogen vraagt het eerst alleen of het boven de grens ligt, en pas bij ja het bedrag [P] (P1).
  - Het inkomen is een bedrag over de kalendermaand vóór de aanvraag (R-065). Bij het vermogen bewaart het systeem ook welke grens op het scherm stond. Is die grens intussen veranderd, of
    is er een nieuwe maand begonnen, dan vraagt het formulier opnieuw [P].
  - Het rekeningnummer is een geldig IBAN: het controlegetal klopt, en een Nederlands nummer heeft de Nederlandse opbouw. Een nummer uit een ander land mag. Dat de rekening bestaat en van de
    inwoner is, toetst het systeem hier niet (R-069).
  - Heeft de gemeente geen team van Inkomen, of is er voor die dag geen vermogensgrens bekend, dan kan aanvragen in het portaal niet [P].
  - Het besluit van de Raad kan met de aanvraag mee of later komen, en meer dan een keer, bijvoorbeeld als de eerste foto niet leesbaar was [P]. Een PDF, JPEG of PNG tot 5 MB, zoals bij de
    andere domeinen. Het systeem bewaart geen bestandsnaam: die kan zeggen waar de rechtszaak over gaat.
  - Een ander stuk kan de inwoner alleen toevoegen als de consulent erom vroeg (R-063) [P]. Zo bewaart de gemeente niet meer dan nodig (B-020 art. 5 lid 1 onder c [F]). Wat er na het besluit
    nog bij kan, staat in R-070.
  - De consulent neemt vijf gegevens uit het besluit van de Raad over: de datum, het kenmerk, de soort toevoeging, de eigen bijdrage en of de verlaging is toegepast. Bij het
    uploaden staat dat de inwoner de omschrijving van de zaak mag weglakken [P] (P1).
  - De datum van ontvangst is de dag in Nederlandse tijd. De inwoner krijgt een ontvangstbevestiging met de uiterste beslisdatum (R-061).
    Stemde hij in met berichten via het portaal (B-007 art. 2:8 [F]), dan staat ze daar ook als bericht, en krijgt hij een e-mail als hij een adres opgaf (R-021 van wmo-melding).
  - Koos hij niet voor het portaal, dan kan hij later alsnog instemmen, voor deze ene aanvraag en tot het besluit is vastgesteld [P], zoals bij de Wmo en Jeugd (ADR-0031). Wat de gemeente
    daarvoor per post stuurde, komt niet alsnog als bericht. Een instemming intrekken kan nog niet, ook bij de andere domeinen.
  - Vraagt een advocaat aan, dan valt dat buiten het portaal: een medewerker neemt de aanvraag aan (R-097). Ontbreken van een machtiging is geen
    reden om haar niet te behandelen.
- Open vragen: J1 (vroeger melden dan aanvragen), P1 (welke gegevens mag het formulier vragen).
- Concept-cases: V-I1, V-I12, V-I24, V-I25.

## R-061 De beslistermijn

- Bron: B-007 art. 4:13, 4:14 lid 3 en 4:15 [F]: zonder wettelijke termijn een redelijke termijn, die in elk geval na acht weken voorbij
  is als er geen besluit en geen bericht van uitstel is. Vragen om aanvulling schort de termijn op. De Participatiewet heeft
  geen eigen termijn voor bijzondere bijstand, dus geldt die van acht weken; haast van de inwoner maakt haar niet korter (B-091 r.o. 4.3 en 4.4) [F]. B-006 art. 1 [F]: een termijn die op een zaterdag, zondag
  of erkende feestdag eindigt, loopt door tot de eerstvolgende gewone dag. B-105 r.o. 3.3 [F]: wat erbij komt, zijn de dagen van de vraag tot de aanvulling.
- Regel: de uiterste beslisdatum is acht weken na ontvangst, met de rekenregel van R-038. Een gemeente kan een kortere streeftermijn instellen;
  die verandert de wettelijke datum niet [P].
  - Vraagt de consulent om aanvulling (R-063), dan staat de termijn stil vanaf de dag na de vraag. Ze loopt weer op de dag waarop het laatste gevraagde stuk binnenkwam, of als de gegeven
    termijn voorbij is (B-007 art. 4:15 lid 1 onder a [F]). De dagen ertussen komen bij de acht weken, en daarna telt pas of het einde op een gewone dag valt.
  - De dag van binnenkomst telt, ook als de consulent het stuk later bekijkt of vastlegt [P]. Komt er later nog een stuk bij, dan verandert dat niets meer.
  - Vraagt de consulent pas op of na de laatste dag, dan komt er niets bij [P].
  - Zolang de termijn stilstaat, is de laatste dag niet bekend. De inwoner leest dat, en geen datum [P]. De werkvoorraad sorteert op het einde als alles vandaag binnenkwam [P].
  - Een lijst toont hoe dringend het besluit is [P], met de grenzen van R-038 van jeugd: `ruim` bij meer dan 14 dagen, `let op` vanaf 14 dagen, `vandaag` en `verstreken`. Staat de termijn stil, of is het
    besluit bekendgemaakt, dan is er geen aantal dagen. De 14 dagen gelden als de gemeente niets instelde; de beheerder kan een ander getal kiezen (R-077 van wmo-melding).
- J2 is beantwoord met B-091. Het voorschot dat die uitspraak noemt (B-073 art. 52 lid 3 [F]), zit niet in de route.
- Concept-cases: V-I1, V-I24, V-I25, V-I30.

## R-062 Wie in deze route past

- Bron:
  - B-073 art. 11, 13 en 40 [F]: rechthebbenden, uitsluitingen en de gemeente van de woonplaats.
  - B-073 art. 3, 4, 11 lid 4 en 43 lid 2 [F]: echtgenoten en wie een gezamenlijke huishouding voert, hebben samen recht en vragen samen aan.
  - Alleenstaanden vanaf 21 jaar tot de pensioenleeftijd, zonder kostendelende medebewoners: eigen productregel [P] (IB2). Sinds 2027-01-02 ook een stel van wie beiden in die leeftijd zijn, zonder kinderen of
    anderen in huis [P] (ADR-0056). Zo geldt er altijd één norm.
  - B-106, B-101 en B-102 [F]: de pensioenleeftijd is 67 jaar in 2026 en 2027, en 67 jaar en drie maanden in 2028.
- Regel:
  - Het formulier vraagt met wie de inwoner woont: alleen, met een partner, met een kind of met anderen. Alleen past. Met een partner past als die bij de aanvraag staat (R-098). Met een kind of met
    anderen past niet, en over hen vraagt het systeem niets [P].
  - Voor de partner gelden dezelfde grenzen aan de leeftijd. Heeft een van beiden al een draagkrachtperiode alleen of met een ander, dan past de aanvraag ook niet (R-099) [P].
  - De leeftijd komt uit de BRP, op de dag van aanvraag. Staat er geen geboortedatum, of is de pensioenleeftijd van dat jaar niet bekend in het systeem, dan is er twijfel.
  - Wil het kantoor van de advocaat het geld zelf krijgen, dan past de aanvraag ook niet in de route (R-097; V-I12) [P].
  - Past iemand niet in de route, of is er twijfel, dan wijst het systeem **niet** af. De aanvraag krijgt de stand `buiten de route` met de
    reden, en een medewerker behandelt haar buiten het systeem. De beslistermijn loopt door.
  - Een afwijzing omdat iemand geen recht heeft, is altijd een besluit van een mens, met motivering (R-068).
- Concept-cases: V-I12, V-I16, V-I40.

## R-063 De volgorde van de beoordeling

- Bron: B-080 r.o. 4.2 en 4.6 [F]; B-092 r.o. 4.7 tot en met 4.9 [F]: alleen de noodzaak staat met een toevoeging in beginsel vast; B-086 r.o. 4.2 [F]: de aanvrager maakt de feiten aannemelijk; B-007 art. 4:5 en 4:7 [F].
- Regel: de consulent beantwoordt vier vragen, in deze volgorde. Is het antwoord op vraag 1, 2 of 3 "nee", dan stopt de beoordeling en volgt
  een afwijzing met die reden. Vraag 4 komt pas daarna, en is een bedrag: de berekening (R-067) zegt welk deel de inwoner zelf draagt.
  1. Doen de kosten zich voor?
  2. Zijn ze in dit geval noodzakelijk, en tot welk bedrag (R-064)?
  3. Komen ze voort uit bijzondere omstandigheden?
  4. Welk deel kan de inwoner zelf dragen (R-065)? Niets of een deel: toekenning van de rest. Alles: afwijzing wegens draagkracht.
  - Wie aan de voorwaarden voldoet, heeft recht. Het systeem kent dus geen budgetplafond en geen reden "geen geld".
  - Staat er een partner bij de aanvraag die nog niet antwoordde, dan kan de consulent ook om de getekende toestemming vragen (R-098).
  - Ontbreekt er iets, dan vraagt de consulent één keer om aanvulling, met een termijn. Wijkt de gemeente af van wat de inwoner zelf opgaf en
    leidt dat tot een afwijzing, dan krijgt hij eerst gelegenheid te reageren.
  - De consulent kiest welke stukken en de laatste dag om ze te sturen: na vandaag en hoogstens acht weken weg, tegen een tikfout in het jaar [P]. Een vraag verandert daarna niet meer [P].
  - De inwoner krijgt een brief met wat er nodig is, tot en met wanneer, dat de termijn stilstaat en wat er kan gebeuren als een stuk niet komt. Stemde hij in met berichten via het portaal
    (B-007 art. 2:8 [F]), dan staat ze daar en krijgt hij een e-mail als hij een adres opgaf. Anders stuurt de consulent haar per post [P].
  - De inwoner stuurt een stuk via het portaal, of de consulent legt vast dat het per post of aan de balie kwam, met de dag. Een stuk van vóór de vraag telt niet als antwoord [P].
    - Eén uitzondering: had de gemeente het besluit van de Raad al toen ze erom vroeg, en legt de consulent dat daarna vast, dan telt het wel, en heeft de termijn daarvoor niet stilgestaan. De
      inwoner hoeft niet nog eens te sturen wat de gemeente al heeft [P].
  - Is een ander stuk dan het besluit van de Raad niet op tijd, dan kan de gemeente besluiten de aanvraag niet te behandelen (B-007 art. 4:5 lid 1 onder c [F]). Het hoeft niet: een mens kiest het, en het systeem stelt het
    niet voor [P].
    - Dat kan vanaf de dag na de laatste dag om de stukken te sturen, en niet meer als het laatste stuk alsnog binnen is, ook te laat [P].
    - Het besluit moet bekend zijn binnen vier weken nadat die termijn voorbij is (B-007 art. 4:5 lid 4 [F]). Het systeem telt 28 dagen, zonder verlenging voor een weekend of feestdag: dat is de
      strengste lezing [P] (J16). Daarna beslist de gemeente op de aanvraag zelf.
    - Dat de Raad nog niet besliste, is nooit een reden (V-I25).
  - Een nee vraagt altijd een toelichting. Elke keer opslaan is een nieuwe versie; onvolledig mag [P].
  - Is er te laat aangevraagd (R-064), dan komt er na vraag 3 een vraag bij: vragen de omstandigheden toch een uitzondering? Ook daar hoort altijd een toelichting bij [P].
  - Woont de inwoner toch niet alleen, dan legt de consulent dat vast, en valt de aanvraag alsnog buiten de route (R-062). Andersom kan ook [P].
  - Het systeem vult geen antwoord in. Het toont per vraag de bron en welk stuk erbij hoort [P]. Bij vraag 3 staat als toelichting "ja, tenzij iets daartegen pleit" [P] (J3).
  - De consulent vraagt standaard twee stukken: het besluit van de Raad en een bewijs van inkomen. De nota van de advocaat vraagt hij alleen bij twijfel [P] (U1).
- Open vragen: J3 (vraag 3 bij deze kostensoort), J16 (vier weken), U1.
- Concept-cases: V-I1, V-I4, V-I25, V-I28.

## R-064 De noodzakelijke kosten bij een toevoeging

- Bron:
  - B-073 art. 15 [F]; B-081 r.o. 4.2 en 4.6 [F]: de Wet op de rechtsbijstand gaat voor, maar voor de eigen bijdrage kan bijzondere bijstand worden
    verleend. Met een toevoeging staat de noodzaak in beginsel vast.
  - B-078 art. 2 lid 6, 7 en 8, B-079 art. 4 [F]: de verlaging na een diagnosedocument, € 72 in 2027; niet bij eenvoudig rechtskundig advies.
  - B-082 r.o. 4.5 en 4.7 [F]: wie de verlaging had kunnen krijgen, heeft voor dat deel geen noodzakelijke kosten. Die zaak is uit de tijd dat iemand eerst zelf naar het
    Juridisch Loket moest.
  - B-094 [F]: de Raad past de verlaging sinds maart 2020 zelf toe, zonder diagnosedocument. De tekst van B-078 en B-079 noemt dat document nog. [Q] J5: praktijk en tekst
    verschillen, en of het in 2027 zo blijft, staat nergens.
  - B-090 r.o. 4.4.2 [F]: de kosten ontstaan op de dag waarop de advocaat het besluit van de Raad ontvangt, en uiterlijk die dag moet er zijn aangevraagd.
  - B-077 art. 34c [F]: is het inkomen met minstens 15% gedaald sinds het peiljaar, dan kan de inwoner binnen zes weken een nieuw besluit vragen.
  - B-084 r.o. 4.1, B-085 [F]: in beginsel geen bijstand voor kosten van vóór de aanvraag. B-073 art. 44 lid 5 [F]: toekennen tot drie maanden vóór
    de melding kan, als individuele omstandigheden daartoe noodzaken. B-087 art. 23 [F]: een gemeente koos voor deze kosten een eigen termijn.
- Regel:
  - De noodzakelijke kosten zijn de eigen bijdrage uit het besluit van de Raad; een ander bedrag kan de consulent in deze route niet kiezen [P]. Het systeem rekent haar niet zelf na: het toont
    alleen een waarschuwing als het bedrag niet voorkomt in de bekendgemaakte bedragen van het jaar van dat besluit, of als die bedragen er niet zijn [P].
  - De gemeente trekt zelf geen verlaging af [P] (J5). Ontbreekt de verlaging bij een gewone toevoeging, dan krijgt de consulent een signaal en vraagt hij de inwoner dit bij de Raad na te
    gaan. Bij eenvoudig rechtskundig advies komt er geen signaal, want daar geldt ze niet. De gemeente wacht er niet op met beslissen; een lagere eigen bijdrage volgt R-070.
  - Kan een nieuw besluit van de Raad tot een lagere eigen bijdrage leiden, dan wijst de gemeente de inwoner daarop, met de datum waarop de zes
    weken voorbij zijn [P]. Ze wacht er niet op met beslissen. De consulent ziet die datum bij het overgenomen besluit.
  - De kosten ontstaan op de dag waarop de advocaat het besluit ontving. Is die dag niet bekend, dan telt de datum op het besluit [P] (J4).
  - Een aanvraag of eerdere melding (R-060) tot en met drie maanden na die dag telt als op tijd. Dit is beleid van de gemeente in het voordeel van de inwoner en geen uitleg van de
    wet. Het is een parameter per gemeente, `aanvraagtermijn` [P]. Later aanvragen beoordeelt een mens. Zonder die parameter zegt het systeem niets over op tijd, en beoordeelt de consulent het zelf.
    De gemeente wijzigt haar met een voorstel (R-080 van wmo-melding).
- Open vragen: J1, J4 (nalezen), J5 (blijft de verlaging in 2027 automatisch), U2.
- Concept-cases: V-I1, V-I2, V-I13, V-I24, V-I25.

## R-065 Draagkracht

- Bron:
  - B-073 art. 35 lid 1 [F]: vermogen, en inkomen boven de bijstandsnorm, tellen mee; het college bepaalt begin en duur van de periode. De gewone
    vrijlatingen van art. 31 lid 2 en 34 lid 2 gelden hier niet.
  - B-080 r.o. 4.2, 4.6.1 en 4.7.2 [F]: het college heeft ruimte in wat het als draagkracht telt, maar niet om budgettaire redenen.
  - B-076 [F]: norm alleenstaande € 1.448,05 per maand en vermogensgrens € 8.265,00 vanaf 2027-01-01. De bedragen voor een stel staan in R-099.
  - B-073 art. 19 lid 3 [F]: de bijstandsnorm is inclusief vakantietoeslag.
  - B-087 art. 5, 6 en 7, en B-098 art. 8 [F]: voorbeelden van zulk beleid.
  - De percentages van onze twee gemeenten zijn verzonnen [A] (IB4).
- Regel:
  - Draagkracht = draagkracht uit vermogen + draagkracht uit inkomen. **Elk van de twee is minstens nul, vóór het optellen.** Een laag inkomen maakt
    draagkracht uit vermogen dus niet kleiner, en andersom.
  - Uit vermogen: wat boven de vermogensgrens ligt, geheel; anders nul. Dat is een beleidskeuze; de wet laat hier strenger en ruimer toe.
  - Uit inkomen: (maandinkomen − vrijgesteld percentage × norm) × draagkrachtpercentage × aantal maanden; bij een inkomen onder het
    vrijgestelde bedrag nul.
  - Het maandinkomen is netto, met vakantietoeslag, over de kalendermaand vóór de aanvraag. Wisselt het sterk, dan telt het gemiddelde van de drie maanden ervoor. De consulent legt één
    bedrag vast, met de maand of maanden erbij [P] (U3).
  - De periode is twaalf maanden vanaf de eerste dag van de maand van aanvraag. De norm van die maand geldt voor de hele periode [P].
  - **De draagkracht staat één keer per periode vast, en elke aanvraag in die periode verbruikt er een deel van** [P] (U4; ADR-0048, aanvulling 2026-12-26):
    - Een aanvraag binnen de periode opent geen nieuwe periode. Alleen wat over is, gaat van de kosten af.
    - Een periode begint pas te bestaan als een besluit is vastgesteld; een concept verbruikt niets. Is eerder over een latere aanvraag besloten, dan telt die periode ook voor een aanvraag van vóór haar
      begin, als de twee perioden elkaar zouden overlappen. Dezelfde maanden tellen zo nooit twee keer [P].
    - Het verbruik is het deel van de noodzakelijke kosten dat de inwoner zelf draagt. Een afwijzing wegens draagkracht verbruikt dus ook. Zo ook, als eigen keuze van
      de bouw, een weigering wegens het drempelbedrag: de inwoner betaalt die kosten zelf [P] ([Q] U4). Het verbruik is nooit meer dan er over is.
    - Verbruik voor andere bijzondere kosten kent het systeem niet. De consulent legt dat vast, met de herkomst.
  - Daalt het inkomen, dan kan de draagkracht op verzoek omlaag voor aanvragen daarna. Ze gaat binnen een periode nooit omhoog [P] (J6). De consulent legt bij de volgende berekening vast waarom de
    inwoner het vraagt. De lagere draagkracht geldt vanaf het besluit dat daarop rust; wat al is verbruikt, blijft verbruikt.
  - De parameters staan per gemeente en per periode vast, met de bron erbij (ADR-0048). Ontbreekt er een voor de maand van aanvraag, dan wordt er niet gerekend.
  - Het beleid van de gemeente wijzigt als één geheel: een beheerder stelt het voor en een goedkeurder keurt het goed (R-080 van wmo-melding).
  - Een bedrag of percentage verandert nooit. Een correctie is een nieuwe rij, en de laatst vastgelegde telt voor nieuwe berekeningen. De landelijke bedragen zijn in elke gemeente gelijk; een
    gemeente kan ze niet wijzigen. De landelijke bedragen van 2027 staan erin tot en met 30 juni: daarna moet iemand nakijken of ze veranderd zijn [P].

| Parameter [A] | Vlietdorp | Heuvelstad |
| --- | --- | --- |
| Vrijgesteld percentage van de norm | 120% | 100% |
| Draagkrachtpercentage daarboven | 50% | 35% |
| Draagkrachtperiode | 12 maanden | 12 maanden |
| Drempelbedrag toepassen (R-066) | nee | ja |

  - De consulent kan gemotiveerd afwijken als het beleid voor deze inwoner onevenredig uitpakt (B-007 art. 4:84 [F]).
- Open vragen: J6 (verandert de norm binnen de periode), J15 (draagkracht die later vrijkomt), U3 (welk inkomen), U4 (eerder gebruikte draagkracht).
- Concept-cases: V-I3, V-I4, V-I6, V-I7, V-I17, V-I19, V-I22.

## R-066 Het drempelbedrag

- Bron: B-073 art. 35 lid 2 [F]; B-076 [F]: € 181,00 vanaf 2027-01-01; B-082 r.o. 4.7 [F]: eerst de noodzakelijke kosten, dan de drempel;
  B-081 r.o. 4.9 [F]: in die zaak ging het drempelbedrag van de kosten af; B-087 art. 8 [F]: een gemeente mag ervan afzien.
- Regel:
  - Weigeren kan alleen als de gemeente de drempel toepast, en de noodzakelijke kosten van twaalf maanden samen niet boven het drempelbedrag
    uitkomen. Precies op het drempelbedrag is dus nog weigeren.
  - Een gemeente kan een eigen bedrag kiezen dat lager is dan het landelijke, nooit hoger [P] (J7; ADR-0048, aanvulling 2026-12-26). Onze twee gemeenten doen dat niet.
    Ook dit gaat met een voorstel (R-080 van wmo-melding).
  - De twaalf maanden lopen terug vanaf de dag van aanvraag, met de kosten van nu erbij. Eerdere noodzakelijke kosten tellen mee, ook zonder aanvraag, als de inwoner ze aannemelijk
    maakt [P] (J8). De consulent vraagt er alleen naar als de gemeente de drempel toepast en de kosten van nu er niet boven uitkomen.
  - De drempel is een bevoegdheid: het systeem stelt voor, een mens besluit.
  - Boven de drempel telt het hele bedrag [P]. B-081 en B-082 laten zien dat beide vormen voorkomen; zie J7.
- Open vragen: J7 (drempel of eigen risico), J8 (wanneer beginnen de twaalf maanden).
- Concept-cases: V-I5.

## R-067 De berekening

- Bron: B-007 art. 3:46 [F]: een besluit rust op een deugdelijke motivering, en de berekening is daar een deel van. De rest is een eigen productregel [P] (O2).
- Regel:
  - Bijstand = noodzakelijke kosten − de draagkracht die in deze periode nog over is (R-065), en niet lager dan nul. Bij nul volgt een afwijzing wegens draagkracht.
  - Alle bedragen zijn hele centen. Tussenstappen worden niet afgerond. Alleen de draagkracht wordt aan het eind afgerond op hele centen, **naar
    beneden**, in het voordeel van de inwoner. De gemeente zet dat in haar beleid [P]. [Q] U5: er is geen bron gevonden die een afronding voorschrijft.
  - Een berekening legt vast: de invoer met herkomst, elke gebruikte parameter met ingangsdatum en bron, de regelversie, de stappen en de uitkomst.
    Ze verandert nooit meer. Opnieuw uitvoeren geeft hetzelfde bedrag, ook als er intussen nieuwe parameters zijn.
  - Het commando `narekenen` controleert dat voor elke bewaarde berekening van een gemeente, met doel `berekeningen narekenen`. Het toont aantallen, en bij een verschil welke berekening het is, zonder
    bedrag. Er verandert niets vanzelf: een mens zoekt het uit [P].
  - De consulent rekent pas als elke vraag van R-063 met ja is beantwoord. Hij rekent zo vaak op proef als hij wil; dat legt niets vast. Vastleggen kan alleen met het bedrag dat hij op het scherm zag [P].
  - Verandert daarna een feit, een antwoord of een parameter, dan blijft de vastgelegde berekening staan en toont het systeem dat ze verouderd is. Ook als het bedrag gelijk zou blijven [P].
  - Een andere toelichting bij hetzelfde antwoord maakt de berekening niet verouderd: er is mee gerekend dat elk antwoord ja is, niet met de tekst. Gaat een antwoord naar nee en daarna terug naar ja, dan
    klopt de berekening weer [P]. Elke versie van de beoordeling blijft bewaard.
  - Verbruikt een ander besluit van dezelfde inwoner intussen draagkracht, dan is de berekening ook verouderd, en is vaststellen niet mogelijk. Het systeem zegt hoeveel er nog over is. De consulent ziet
    waar het bleef alleen bij aanvragen die hij zelf mag zien; de besluitvormer ziet alleen het bedrag (R-072) [P].
  - Bij elk bedrag dat de consulent zelf opgeeft (ander verbruik, R-065; eerdere kosten, R-066) staat waar het uit blijkt [P].
  - De inwoner ziet de stappen in gewone taal bij het besluit.
- Concept-cases: V-I1 tot en met V-I7, V-I17, V-I22.

## R-068 Besluiten en bekendmaken

- Bron: B-073 art. 7 lid 4 en 48 lid 1 [F]; B-007 art. 2:8, 3:40, 3:41, 3:45, 3:46, 4:84, 4:86, 6:7, 6:8, 10:3 en 10:10 [F]; twee mensen: eigen productregel [P].
- Regel:
  - De soorten in deze route zijn `toekenning`, `afwijzing`, `terugvordering`, `afzien van terugvordering` en `niet behandelen` (ADR-0047). Een toekenning is om niet.
  - Een terugvordering komt naast de toekenning en vervangt haar niet. Per saldo geldt de toekenning min wat is teruggevorderd.
  - Elk besluit is een nieuwe rij in de reeks bij de aanvraag. Een later besluit verwijst naar het eerdere; het eerdere blijft leesbaar zoals het was.
  - De inkomensconsulent bereidt voor, de inkomensbesluitvormer stelt vast. Dat zijn nooit dezelfde persoon.
  - Het besluit noemt het bedrag, de berekening, waarvoor de bijstand bedoeld is, de termijn van betalen, en hoe en tot wanneer bezwaar kan.
  - Er is geen besluit zonder mens. Een voorstel van het systeem is geen besluit. Het systeem mag termijnen, volledigheid, de berekening en een concepttekst voorbereiden; elk oordeel is van een
    mens [P] (J9).
  - Een later besluit gaat dezelfde weg: voorbereiden, aanbieden, vaststellen door een ander, en bekendmaken via het portaal of per post. Het heeft een eigen kenmerk, brief en termijn voor bezwaar. Er loopt geen
    beslistermijn voor, want niemand vroeg erom [P].
  - Een besluitvormer stelt het besluit vast dat hij las. Met een oud scherm van het eerste besluit kan hij nooit over een later besluit beslissen [P].
  - Van afzien krijgt de inwoner een brief, met hoe en tot wanneer bezwaar kan. Deels afzien is een `terugvordering` met een lager bedrag [P] (J14).
- Voorbereiden en aanbieden:
  - Soort en bedrag volgen uit de beoordeling en de laatst vastgelegde berekening. De consulent typt geen bedrag over. Is een van de twee niet klaar of verouderd, dan is er nog geen besluit voor te
    bereiden [P].
  - `niet behandelen` (R-063) vraagt geen beoordeling en geen berekening. De consulent kiest het zelf. De brief noemt welke stukken ontbreken, wanneer de gemeente erom vroeg en dat de inwoner opnieuw kan
    aanvragen. Het verbruikt geen draagkracht en er volgt geen betaling [P]. Komt een stuk alsnog binnen of zijn de vier weken voorbij, dan vervalt de aanbieding.
    Een stuk toevoegen en vaststellen wachten op elkaar, zodat het besluit nooit langs een ontvangen stuk gaat. De lijst van de besluitvormer noemt de vroegste dag: het einde van de
    beslistermijn of van de vier weken [P].
  - Staat er een partner bij de aanvraag die nog niet antwoordde, dan is alleen `niet behandelen` aan te bieden, als het gevraagde antwoord uitbleef (R-098) [P].
  - De consulent schrijft altijd een motivering (B-007 art. 3:46 [F]). Ligt het totaal niet boven het drempelbedrag, dan kiest hij of de gemeente daarom weigert (R-066); het systeem kiest niet.
  - Afwijken van het eigen beleid kan, met de reden in de brief (B-007 art. 4:84 [F]). Hier is dat alleen een hoger bedrag dan berekend, tot en met de noodzakelijke kosten [P].
  - Elke keer opslaan is een nieuwe versie. Aanbieden geldt voor precies die versie. Komt er daarna een feit, een beoordeling, een berekening of een gecorrigeerd bedrag bij, dan vervalt de aanbieding en biedt
    de consulent opnieuw aan [P]. Hetzelfde geldt als de gemeente wijzigt wie er ondertekent.
  - De functie en het mandaatbesluit staan in de inrichting van de gemeente, zoals bij Jeugd (B-007 art. 10:3 en 10:10 [F]). Zonder die twee kan niemand een besluit aanbieden.
  - Vaststellen of terugsturen kan alleen de versie die de besluitvormer las. Is er intussen iets veranderd, dan hoort hij dat en gebeurt er niets.
  - Wie beoordeelde, rekende, een feit vastlegde, een versie opsloeg of haar aanbood, stelt niet vast en stuurt ook niet terug [P] (F1). De database weigert het ook.
  - Terugsturen vraagt een reden. De consulent leest haar en biedt daarna een nieuwe versie aan. De beslistermijn loopt door [P].
  - Een vastgesteld besluit krijgt een dagtekening en een kenmerk zoals `B-2027-000012`, uit een reeks die ook na een herstel niet teruggaat (ADR-0047). De tekst is daarna een momentopname. De
    beoordeling, de feiten, de berekening en een vraag om stukken staan dan vast, tot er een tweede besluit komt (R-070) [P].
  - De besluitvormer ziet de naam en de leeftijd van de inwoner, de brief, de beoordeling, de berekening en de stukken, zolang het besluit bij hem ligt. Geen BSN en geen rekeningnummer [P].
  - Rust een afwijzing op een inkomen of vermogen dat de gemeente zelf vastlegde, dan toont het systeem dat de inwoner misschien eerst mag reageren (R-063). De consulent beoordeelt dat [P].
- Bekendmaken:
  - Een besluit werkt pas als het is bekendgemaakt (B-007 art. 3:40 en 3:41 lid 1 [F]). De inwoner ziet het daarom pas dan, ook in het portaal.
  - Stemde de inwoner in met het portaal, dan maakt vaststellen het besluit meteen bekend, met een bericht en een e-mail (B-007 art. 2:8 [F]; ADR-0031).
  - Stemde hij niet in, dan verstuurt de consulent de brief en legt hij de dag vast waarop die op de post ging. Die dag is de bekendmaking [P]. Hij ligt niet vóór de dagtekening en niet in de
    toekomst. Ligt hij bij `niet behandelen` na de vier weken, dan legt het systeem hem toch vast: het is een feit. Het scherm noemt de
    laatste dag vooraf [P].
  - Klopte die dag niet, dan verbetert de consulent van de aanvraag haar, met waar de juiste dag uit blijkt [P] (V-I33). Bezwaar loopt vanaf de toezending, niet vanaf wat iemand intypte (B-007 art. 3:41
    lid 1 en 6:8 lid 1 [F]). De laatste verbetering geldt, met dezelfde eisen als aan de eerste dag, en elke eerdere dag blijft staan. De laatste dag voor bezwaar, de laatste dag om te betalen (R-069) en
    de vroegste dag van vernietigen (R-073) volgen eruit. Een betaling die al klaarstaat, verandert niet, en een gesloten dossier gaat er niet van open.
  - De inwoner ziet in het portaal de nieuwe en de oude dag, met de laatste dag voor bezwaar die erbij hoorde, en niet de reden. Hij krijgt er geen bericht van [P]. [Q] J20: mag hij afgaan op de eerste,
    latere laatste dag?
  - Een besluit via het portaal is bekend op de dag van vaststellen. Die dag is niet te verbeteren [P].
  - Het bezwaar loopt zes weken vanaf de dag na de bekendmaking (B-007 art. 6:7 en 6:8 lid 1 [F]). Het systeem noemt de laatste dag; valt die op een weekend of een feestdag, dan schuift hij door [A].
  - Ook een besluit dat per post kwam, staat daarna met de berekening bij de aanvraag in het portaal [P]. Het
    scherm vraagt dan geen stukken meer; wat de Raad later verandert, hoort bij het tweede besluit (R-070).
- Open vragen: J9, J14 (is afzien een besluit met bezwaar), J20 (afgaan op een te late laatste dag), F1 (is een tweede persoon bij elk bedrag nodig).
- Concept-cases: V-I1, V-I4, V-I11, V-I18, V-I28, V-I33.

## R-069 Betalen

- Bron:
  - B-007 art. 4:87 en 4:89 [F]: binnen zes weken na bekendmaking, op de rekening die de inwoner aanwijst; betaald is er pas als die rekening is bijgeschreven.
  - B-083 r.o. 4.2.7 [F]: betalen aan de advocaat vraagt instemming van de inwoner.
  - B-099 [F]: een overboeking kan na de afschrijving terugkomen, en het kenmerk is hoogstens 35 tekens.
  - B-100 [F]: eenmalige bijzondere bijstand is onbelast.
  - Vrijgeven, kenmerk en standen: eigen productregel [P] (O3).
- Regel:
  - Een bekendgemaakte toekenning geeft precies één betaalopdracht, met een uniek kenmerk van hoogstens 35 tekens. Een afwijzing geeft er geen.
  - Een derde persoon geeft de opdracht vrij: niet de voorbereider en niet de besluitvormer van dat besluit. Dat geldt bij elk bedrag. Vrijgeven kan voor
    een hele run tegelijk [P] (F1). De werkplek neemt daarin geen betaling mee van wie zelf aan het besluit werkte, en geen betaling naar een rekeningnummer waar na een herstel al een betaling zonder
    besluit naartoe ging: die geeft de administrateur los vrij, na het uitzoeken [P].
  - Standen: `klaargezet`, `vrijgegeven`, `aangenomen`, `uitgevoerd`, `geweigerd`, `onbekend` en `teruggeboekt`. `uitgevoerd` is er pas na een bevestigde
    afschrijving, niet na een ontvangstmelding [P] (F2). Een opdracht die is aangeboden en nog geen antwoord heeft, is `onbekend`: het systeem legt de poging vast vóór het aanbieden, en kan
    niet zien of het antwoord nog komt [P] (ADR-0049).
  - Komt een uitgevoerde betaling terug, dan is de stand `teruggeboekt` en krijgt de consulent een taak. Hij legt het juiste rekeningnummer vast en laat één vervangende opdracht
    klaarzetten, met een nieuw kenmerk. Wie dat deed, geeft haar niet vrij (ADR-0049, aanvulling 2026-12-26).
  - Weigert het financiële systeem een opdracht om het rekeningnummer, dan geldt hetzelfde: één vervangende opdracht, naar een ander rekeningnummer. Bij een andere reden of zonder reden komt er
    alleen een taak voor een mens, want dan kan er toch zijn betaald [P].
  - Doet de gemeente zo'n geweigerde betaling buiten het systeem, dan legt een uitkeringsadministrateur dat vast, met de dag en een toelichting. De stand is dan `buiten het systeem betaald`, en dat telt als
    betaald. Hij mag het besluit niet zelf hebben voorbereid of vastgesteld. Het kan één keer, en alleen als er geen vervangende opdracht kan komen [P] (F8, besloten door Matthijs op 2026-12-27; ADR-0049).
  - Komt er geen antwoord, dan is de stand `onbekend`. Het systeem biedt de opdracht dan niet opnieuw aan, maar vraagt de stand op bij het kenmerk. Geeft dat
    geen uitsluitsel, dan komt er een taak voor een mens.
  - Na `uitgevoerd` vraagt het systeem nog dertig dagen na of de betaling is teruggekomen [A] (F2).
  - Kent het financiële systeem de opdracht niet, dan kan de uitkeringsadministrateur besluiten haar nog één keer te laten aanbieden, met hetzelfde kenmerk. Dat kan vanaf de eerste werkdag na de poging [P],
    en hij mag het besluit niet zelf hebben voorbereid of vastgesteld. Een volgende poging vraagt een nieuwe beslissing (ADR-0049).
  - De laatste dag om te betalen is 42 dagen na de bekendmaking, zonder verlenging voor een weekend of feestdag [P]: dan is het geld nooit te laat. Een opdracht die een week ervoor nog niet is
    uitgevoerd, vraagt aandacht [P] (ADR-0049).
  - Na een herstel uit een back-up staat het betalen van die gemeente stil. Het betaaljournaal blijft. Het betaalproces vraagt elke open opdracht na, en de uitkeringsadministrateur gaat elke
    betaling zonder besluit na. Pas daarna kan hij het betalen weer aanzetten (ADR-0049).
  - Was de hele database weg, dan leest het betaalproces uit het financiële systeem wat er na de back-up is betaald. De uitkeringsadministrateur zegt van elke gevonden betaling bij welke aanvraag ze
    hoort, of dat die er niet meer is. Pas daarna kan het betalen weer aan (ADR-0049). Of een financieel systeem zo'n lijst kan geven, is niet bekend (F2).
  - Neemt de gemeente het besluit na een herstel opnieuw, dan komt er geen tweede opdracht als de eerste al is aangeboden (ADR-0049). Is er een ander bedrag toegekend, dan zoekt een mens het uit (F7).
  - De rekening staat op naam van de inwoner. Betalen aan de advocaat zit niet in deze route.
  - Wijzigt het rekeningnummer na de toekenning, dan vervalt een vrijgave die nog niet is aangeboden. De consulent van de aanvraag legt het nieuwe nummer vast. Na de eerste poging kan dat niet meer.
  - Een vervangende opdracht gaat nooit naar een nummer dat bij deze aanvraag al is geweigerd. Na een teruggave mag het hetzelfde nummer zijn [P] (ADR-0049).
  - De aansluiting toont aantal en totaal per dag, met een maandtotaal voor het grootboek: vrijgegeven, aangenomen, uitgevoerd, en teruggeboekt apart [P] (F4). Een run is er niet: het systeem biedt elke betaling los
    aan, dus de dag is de kleinste eenheid.
    - Een dag is de dag waarop dit systeem iets vastlegde of van het financiële systeem hoorde, niet de boekdatum van de bank [P].
    - Van wat in een maand is vrijgegeven en nu niet is uitgevoerd, staat per stand hoeveel het is. Dat is het verschil dat een mens moet kunnen uitleggen [P].
    - Wat buiten het systeem is betaald, staat apart en telt niet mee: daar is geen bewijs van uit het financiële systeem [P] (F8).
    - Was de hele database weg, dan telt een betaling die uit het financiële systeem terugkwam één keer mee, ook als haar aanvraag er niet meer is [P]. Haar dag is de dag waarop het betaalproces de
      lijst las.
- Open vragen: F2, F3, F4, F5 (de uitgave van 2027 nalezen), F6 en F7.
- Concept-cases: V-I1, V-I8, V-I9, V-I10, V-I11, V-I12, V-I20, V-I21, V-I23, V-I27, V-I29.

## R-070 De eigen bijdrage wordt later lager

- Bron:
  - B-077 art. 34a lid 1 en 2, 34c en 34d [F]: een nieuw besluit van de Raad vervangt het oude; wat te veel betaald is, kan de inwoner van het bestuur vorderen.
  - B-073 art. 58 lid 2 onder f 2° [F]: de gemeente **kan** terugvorderen als de inwoner bijstand voor een bepaalde bestemming kreeg en daarna een vergoeding
    voor die bestemming ontvangt.
  - B-093 r.o. 4.1 [F]: voor de grond onder f 1° is terugvorderen een zelfstandige grond. Over 2° zegt de uitspraak niets ([Q] J10).
  - B-095 [F]: de Raad betaalt het verschil terug of verrekent het met een schuld. Wie de eigen bijdrage nooit betaalde, krijgt niets terug.
  - B-077 art. 33, 34a en 34g [F]: wanneer een toevoeging wordt ingetrokken of vervalt, en wanneer de inwoner de eigen bijdrage dan kan terugvragen.
  - B-073 art. 58 lid 8, na B-075 [F]: bij dringende redenen, waaronder onevenredige gevolgen, kan de gemeente er geheel of deels van afzien.
  - B-073 art. 17 lid 1 [F]: de inwoner meldt uit eigen beweging en onverwijld wat van belang is voor het recht op bijstand.
  - B-007 art. 3:2 [F]: de gemeente verzamelt de nodige kennis voordat ze besluit.
  - B-073 art. 58 lid 1, 54 lid 3, na B-075 [F]: is het bedrag te hoog doordat de inwoner iets niet meldde, dan is terugvorderen verplicht, met een grens van
    vijf jaar (soms twintig) en twee verplichte uitzonderingen. Dat geval zit niet in deze route.
- Regel:
  - Een nieuw besluit van de Raad is een feit met twee data: vanaf wanneer het geldt, en wanneer de gemeente het wist. Beide worden vastgelegd [P] (O1).
  - Bij een teruggave staat ook wie betaalde, de Raad of de advocaat, en welk stuk dat laat zien. De toekenningsbrief vraagt de inwoner elke wijziging door de Raad te melden [P] (U2).
  - Het systeem rekent opnieuw met de nieuwe eigen bijdrage en verder **dezelfde** invoer, parameters en regelversie als toen. Het verschil is het meeste dat
    terug te vorderen is, en nooit meer dan de inwoner werkelijk terugkreeg [P]. Alle terugvorderingen samen zijn nooit hoger dan de toekenning.
  - Een besluit over terugvorderen kan pas als het vorige besluit is bekendgemaakt en de betaling van de toekenning is uitgevoerd. Kwam de betaling terug, dan heeft de inwoner het geld niet [P] (V-I23, punt 6).
  - De consulent kiest een bedrag tot en met het hoogste dat kan, of ziet er helemaal van af. Beide zijn een besluit met een motivering. Over alles wat toen hoogstens terug te vorderen was, is daarmee besloten:
    een volgend besluit gaat alleen over wat er later bij komt [P]. Komt er na het aanbieden een feit bij, of verandert dat bedrag, dan vervalt de aanbieding.
  - Een terugvordering betaalt niets uit en verandert het verbruik van de draagkracht niet [P] (J15).
  - Week de gemeente bij de toekenning af van haar beleid, dan blijft bij het opnieuw rekenen het deel dat de inwoner zelf betaalt in euro's gelijk [P] (J17).
  - Dit kan alleen na een vastgestelde toekenning, en alleen de consulent van de aanvraag legt het vast. Een correctie wijst een feit van na het besluit aan: waar het besluit op rust, verandert niet
    meer [P].
  - Pas als vaststaat dat de inwoner het geld terugkreeg, kan er een besluit `terugvordering` komen. De consulent weegt de gevolgen en motiveert die weging.
  - Het systeem noemt wat er te doen is, en volgt daarbij altijd de feiten [P]: `terugvordering beoordelen` (de inwoner kreeg geld terug), `teruggave nagaan` (de eigen bijdrage is lager, en van
    teruggekregen geld is nog niet alles bekend), `eigen bijdrage hoger`, `toevoeging ingetrokken` en `terugvordering te hoog` (de gemeente vorderde meer terug dan er nu terug te vorderen was; J19). De eerste gaat alleen weg met een besluit. De andere handelt de consulent af, met een toelichting die
    niemand later wijzigt. Dat kan alleen als er niets terug te vorderen is; anders komt er eerst een besluit, ook als de gemeente ervan afziet (akkoord van Matthijs op 2026-12-26). Komt er daarna een nieuw feit bij, dan kan er opnieuw iets te doen zijn.
  - Na een toekenning kan er een stuk bij: een nieuw `besluit van de Raad` of een `bewijs van teruggave`. De inwoner stuurt het via het portaal; komt het per post, dan voegt de consulent van de aanvraag het toe
    [P] (akkoord van Matthijs op 2026-12-28; V-I34). Na een afwijzing of niet behandelen kan het niet: stukken voor bezwaar horen niet in deze route.
  - Zo'n stuk is een taak voor de consulent: `stuk beoordelen`. Hij legt vast wat erin staat en wijst daarbij het stuk aan, of zegt waarom er niets verandert. Dat laatste kan ook als er iets terug te vorderen
    is. Zolang een stuk niet is beoordeeld, kan er geen later besluit worden aangeboden of vastgesteld. Er volgt nooit vanzelf een besluit [P].
  - Een stuk is niet te verwijderen zolang het dossier er is [P].
  - Het eerste besluit, zijn berekening en de betaling blijven ongewijzigd staan. Het verschil is een eigen regel.
  - Heeft de inwoner de eigen bijdrage nooit betaald, dan is er geen teruggave en past deze grond niet. Het systeem biedt dan geen terugvordering aan; er komt een taak voor een mens [P].
  - Wordt de toevoeging ingetrokken, dan is dat een feit met twee data en een reden, en een taak voor een mens. Er volgt nooit vanzelf een terugvordering [P] (J12; ADR-0047, aanvulling
    2026-12-26).
  - Innen, verrekenen en een betalingsregeling zitten niet in deze route. Verrekenen vraagt altijd een wettelijke grondslag (B-007 art. 4:93 [F]).
  - Wordt de eigen bijdrage hoger, dan is dat een nieuwe aanvraag [P]. Het bewijs is dan het besluit van de Raad na hercontrole (J11).
- Open vragen: J10 (terugvordering zonder herziening), J11 (hogere eigen bijdrage), J12 (intrekken van de toevoeging), J14, J15, J17, J18 (eerst reageren), J19 (te veel teruggevorderd), U2, U6, U7.
- Concept-cases: V-I8, V-I18, V-I26, V-I34.

## R-071 Sluiten en bewaren

- Bron: B-052, resultaten 8.1, 8.2, 8.4.1, 12.1.1 en 18.3 [F]; B-022 art. 12.2 [F]: de lijst van 2020 geldt vanaf 2027-01-01 als selectiebesluit; B-038 art. 2.5 [F]; B-097 [F]: een nieuw
  selectiebesluit wordt in het voorjaar van 2027 verwacht en werkt dan terug tot 2027-01-01.
- Regel:
  - Sluiten kan pas als er geen taak openstaat, en elke betaalopdracht `uitgevoerd` is, is vervangen of door een mens is afgehandeld.
  - Sluiten doet de consulent van de aanvraag. Het kan pas als elk besluit is bekendgemaakt en de mail erover is afgehandeld. Zo niet, dan zegt het antwoord wat er nog openstaat [P] (V-I15).
  - Een lopende termijn voor bezwaar houdt het sluiten niet tegen, zoals bij Jeugd. Het systeem noemt de laatste dag [P].
  - Heropenen is geen handeling (ADR-0047). Komt er na het sluiten een feit, een stuk (R-070) of een betaalopdracht bij, of komt de betaling terug, dan is het dossier vanzelf weer open. Het sluit opnieuw met een eigen rij.
  - Een gesloten dossier staat in geen enkele lijst met werk. De consulent bij wie het ligt en de teamleider van het team vinden het terug op zaaknummer [P]. De Raad kan de eigen bijdrage immers
    ook na het sluiten verlagen (R-070).
  - Weigert het financiële systeem een betaling om een andere reden dan het rekeningnummer, dan is ze niet te vervangen. Het dossier blijft open tot een uitkeringsadministrateur vastlegt dat er buiten het systeem is betaald (R-069) [P] (F8).
  - Verstrekt: tien jaar. Afgewezen: vijf jaar. Afgebroken: zes weken. Een vordering heeft een eigen termijn van zeven jaar.
  - Loopt er een vordering, dan is het dossier niet te vernietigen. Bij twijfel geldt de langste termijn [P].
  - Het eerste besluit bepaalt de categorie: `toekenning` 8.1, `afwijzing` 8.2, en `niet behandelen` 8.4.1 [P] (A5).
  - De termijn en haar bron staan per gemeente in de inrichting. Er is er één die nu geldt; de geschiedenis van de inrichting bewaart wat er eerder gold (ADR-0051). De vroegste dag wordt nooit
    opgeslagen, maar elke keer afgeleid, ook vóór het vernietigen [P] (A3).
  - Het dossier blijft in elk geval tot de termijn voor bezwaar tegen het laatste besluit voorbij is. Dat telt vooral bij de zes weken van een afgebroken aanvraag [P] (A4).
  - Na een `terugvordering` staat er dat een vordering het vernietigen tegenhoudt. Het systeem weet niet of de inwoner heeft betaald, want innen gebeurt in het financiële systeem [P] (A2).
  - Hoe een dossier na die dag weggaat, staat in R-073.
  - De termijn begint bij het sluiten, en na heropenen bij de laatste sluiting. Een terugvordering hoort bij de zaak [P] (A1, A2).
  - Staat er een maand na de laatste stap niets meer open, dan krijgt de consulent een taak om te sluiten [P] (A1). De laatste stap is de bekendmaking, de uitvoering van de betaling of het afhandelen
    van een taak, wat het laatst kwam.
  - De teksten van Wmo en Jeugd over bewaren gelden hier niet. Zonder categorie voor dit domein staat er `geen categorie`.
- Open vragen: A1 (wanneer begint de termijn bij een eenmalige betaling), A2, A3, A4, A5, F8 (bewijs van een betaling buiten het systeem).
- Concept-cases: V-I15, V-I29, V-I31, V-I34.

## R-072 Wie een zaak ziet

- Bron: B-073 art. 65 [F]: geheimhouding met een korte lijst uitzonderingen; Wmo en Jeugd staan daar niet bij. B-020 art. 5 [F]. ADR-0042 als voorbeeld; eigen rollen en
  een eigen databaserol: eigen productregel [P] (IB3, O4).
- Regel:
  - Vier rollen, met eigen doelen: `inkomensconsulent` (`bijstand beoordelen`, en `bijstandsaanvraag aannemen` van R-097) en `inkomensteamleider` (`inkomen werk verdelen`, `bewaartermijn inkomen bewaken` van R-073, en
    `bijstandsaanvraag aannemen als teamleider` van R-097) in een team; `inkomensbesluitvormer` (`inkomensbesluit nemen`) en
    `uitkeringsadministrateur` (`bijstand betalen`) voor de hele gemeente, buiten de teams (akkoord van Matthijs op 2026-12-26; ADR-0042, aanvulling 2026-12-26).
  - Het systeem zelf heeft één doel, `berekeningen narekenen` (R-067), en geen toegang tot andere handelingen (akkoord van Matthijs op 2026-12-26).
  - Een medewerker ziet een zaak alleen met een rol van dit domein en een toewijzing. Een Wmo- of Jeugdrol geeft geen toegang, ook geen teken dát er een zaak is.
  - Wie in twee domeinen werkt, ziet ze nooit op één scherm, en heeft per domein een eigen toewijzing nodig. Is dezelfde inwoner in beide bekend, dan waarschuwt het systeem niet, want dat verraadt
    dat er een zaak is. De controle is achteraf, met de audit [P] (P3).
  - Elke raadpleging en wijziging schrijft een auditregel met het doel. Bedragen, het rekeningnummer en het juridische probleem komen nooit in de audit of in een log.
  - De inwoner heeft recht op de datums en de doelen van die raadplegingen (B-019 dictum 1 en 2, B-020 art. 15 lid 1) [F]. Ze staan in "wie zag mijn gegevens" (R-024 van wmo-melding), in dezelfde
    lijst als die van de Wmo [P] (akkoord van Matthijs op 2026-12-29; P7):
    - Per dag de rol, "bekeken" of "vastgelegd", het doel, het aantal keer en de dag van ontvangst van de aanvraag. Geen naam, nummer, bedrag, rekeningnummer of tijdstip.
    - Een proefberekening staat er als "bekeken", want ze legt niets vast. Een geweigerde toegang staat er niet, zoals bij de Wmo. Dat het financiële systeem een betaling weigert, staat er wel.
    - Het narekenen van alle berekeningen (R-067) heeft geen auditregel per inwoner. Het scherm zegt dat in een vaste zin, aan iedereen. Geeft een berekening iets anders, dan staat dat wel in de lijst.
    - Is er iets te tonen, dan schrijft elke opvraging één eigen auditregel, met objecttype `inkomensraadplegingen` en doel `bijstand zaak volgen`. De Wmo en Jeugd zien die niet.
    - Zijn de regels van Inkomen niet te lezen, dan komt er een foutmelding en geen lijst, want een lijst waarin stil iets ontbreekt misleidt.
  - Verdelen gaat zoals bij de Wmo (R-010 van wmo-melding) en Jeugd [P]: de teamleider van het team wijst toe, en geeft bij herverdelen een reden. De vorige consulent kan er meteen niet meer bij. De
    nieuwe pakt de aanvraag zelf op; dat is de stand `in behandeling`.
  - De teamleider ziet per aanvraag het nummer, de data met de termijnstatus (R-061), de stand, de consulent en op wie de aanvraag wacht. Niet de inwoner, het inkomen, het vermogen, het rekeningnummer of waarom de aanvraag buiten de route valt [P].
  - **Wacht op** [P]. Het systeem leidt af wie nu aan zet is, zoals bij R-041 van jeugd. De eerste regel die past, geldt: zonder consulent de `teamleider`; nog niet opgepakt de `consulent`; als het
    besluit wacht op vaststellen (R-068) de `besluitvormer`; zolang de gemeente op stukken wacht (R-063) de `inwoner`; tot de bekendmaking de `consulent`. Daarna: met een ander rekeningnummer dat nodig is
    (R-069) of een taak na het besluit (R-070) de `consulent`; als een besluit over terugvorderen wacht op vaststellen de `besluitvormer`; zolang de betaling niet klaar is (R-069) de
    `uitkeringsadministrateur`; en anders de `consulent`. Het zegt niets over de inhoud van de zaak.
  - De consulent ziet het rekeningnummer niet: dat is pas nodig bij het betalen [P]. Wie een brief overneemt, typt het wel (R-097). Geeft de inwoner een ander nummer door, dan legt de consulent dat vast zonder het oude te zien.
  - Elk scherm van een aanvraag begint voor de consulent met dezelfde kop: het nummer, de naam van de inwoner, de stand en de termijn (AUD-060). De kop zegt nooit iets over geld of over de rechtszaak [P].
  - Buiten de route (R-062) biedt het scherm geen berekening of besluit aan, tenzij er al een concept ligt: dan kan de consulent dat nog lezen [P].
  - Het besluit van de Raad kan iets zeggen over de rechtszaak. Alleen de consulent en de besluitvormer van die zaak kunnen het openen.
- Open vragen: P2, P3, P7, P8.
- Concept-cases: V-I14, V-I22, V-I30, V-I36.

## R-073 Een dossier vernietigen

- Bron: B-022 art. 5.3 [F]: vernietigen als de bewaartermijn voorbij is. B-038 art. 4.1 en 4.2 [F]: volgens een procesbeschrijving, en met een verklaring. B-052, resultaten 8.1, 8.2 en 8.4.1 [F].
  B-020 art. 5 lid 1 onder e [F]: niet langer bewaren dan nodig. Wie controleert en hoe: eigen productregel [P], zoals R-035 en R-036 van archief; akkoord van Matthijs op 2026-12-27 (ADR-0041 en
  ADR-0050, aanvulling van die dag).
- Regel:
  - Een gesloten dossier staat op de vernietigingslijst vanaf de dag na de vroegste dag van vernietigen (R-071). De lijst wordt elke keer afgeleid.
  - De `inkomensteamleider` ziet de dossiers van het eigen team met vaste velden: het nummer, de categorie, de grondslag, de dag van sluiten, de vroegste dag en de stand (`wacht op controle` of
    `akkoord`). Geen inwoner, consulent of bedrag. Elk getoond dossier geeft een auditregel, met het doel `bewaartermijn inkomen bewaken`.
  - Per dossier geeft de teamleider **akkoord** of **zondert uit**.
    - Akkoord kan alleen als de teamleider verklaart dat er geen bezwaar of beroep loopt. Het systeem weet dat zelf niet, want bezwaar zit niet in deze route [P] (A4).
    - Uitzonderen vraagt een reden van hoogstens 500 tekens en een einddatum na vandaag. Tot en met die dag staat het dossier niet op de lijst; daarna wacht het weer op controle. Uitzonderen kan ook na een
      akkoord, en trekt dat in.
  - Onder de lijst staat een **overzicht van uitgezonderde dossiers** van het eigen team [P] (akkoord van Matthijs op 2026-12-28; V-I35): het nummer, de dag van sluiten, de laatste dag, de reden, wie het
    vastlegde en wanneer. Geen inwoner of bedrag. Elk getoond dossier geeft een auditregel, met hetzelfde doel.
    - De teamleider kan er een andere laatste dag kiezen, eerder of later. Dat is een nieuw oordeel met een eigen reden, en met dezelfde grenzen. Het gaat alleen door als de uitzondering die op het scherm
      stond nog geldt (`uitzondering geldt niet meer`).
    - De reden is vrije tekst en kan toch iets over de inwoner zeggen; het scherm vraagt om dat niet te doen [Q] (P5).
  - Een akkoord hoort bij één sluiting. Gaat het dossier daarna open (R-071), dan is het vervallen, ook als het dossier weer sluit. Een akkoord van vóór de vroegste dag telt niet: dat kan als de gemeente
    de termijn daarna verlengt [P].
  - Vorderde de gemeente iets terug, dan staat het dossier nooit op de lijst [P] (A2).
  - Een oordeel verandert niet meer; een ander oordeel is een nieuwe rij, en het laatste telt. Het blijft bewaard als het dossier weg is.
  - Met een akkoord gaat er niets weg. Dat doet het commando van het beheer dat ook zaken van de Wmo vernietigt (R-036 van archief), met dezelfde regels: een mens start het, het toetst op de klok van nu en zonder
    `--voer-uit` is het een proef.
  - Het commando neemt eerst de lock op het dossier en op de betalingen ervan, en toetst dan opnieuw. Het weigert, met een auditregel, als er geen geldig akkoord is (`geen akkoord`), als het dossier open is of de
    termijn nog loopt (`niet aan de beurt`) of als er is teruggevorderd (`terugvordering`).
  - Weg gaat alles van het dossier: de aanvraag, de feiten, de beoordeling, de berekeningen, de besluiten, de brieven, de documenten met alle versies, het rekeningnummer en de betalingen, ook een betaling die na
    een herstel is gevonden en aan het dossier is gekoppeld. De inwoner gaat mee als geen dossier en geen ander domein hem nog kent.
  - Er blijft: de verklaring van vernietiging, de oordelen met hun reden, en de auditregels.
  - Een herstel uit een oudere back-up brengt het dossier niet terug, en zijn betaling evenmin. Het herstel vernietigt het in dezelfde transactie opnieuw, met een auditregel. Is de hele database weg, dan
    komen de verklaringen uit het vernietigingsregister (R-036 van archief; ADR-0041, optie 5A en de aanvulling van 2026-12-24).
  - Gebruikt een ander dossier van de inwoner dezelfde draagkracht (R-065), dan blijven alleen de periode en de bedragen, zonder aanvraag, reden of medewerker [P] (P4). Wat het vernietigde dossier verbruikte, telt
    als één bedrag mee, zodat een volgende berekening blijft kloppen. Is het laatste dossier van die periode weg, dan gaat ook dit weg.
  - Een gevonden betaling die bij geen aanvraag hoort (ADR-0049), hoort bij geen dossier en gaat dus niet mee. [Q] Hoe lang die mag blijven, is vraag A7.
- Open vragen: A2, A4, A5, A6 (mag een betaling uit het betaaljournaal), A7 (een gevonden betaling zonder aanvraag), P4 (draagkracht die een ander dossier nog gebruikt), P5 (de reden van een uitzondering).
- Concept-cases: V-I31, V-I32, V-I35.
- Code: `apps/api/src/inkomen/domain/vernietigingslijst.ts`, `application/vernietigingslijst.ts` en `adapters/http/inkomen-vernietiging.controller.ts`; de tabel `inkomensvernietigingsoordeel` (migratie 0113). Het commando:
  `domain/vernietigen.ts`, `application/vernietigen.ts` en `adapters/database/vernietig-opslag.ts`, de ronde die elk domein gelijk doet in `apps/api/src/archief/application/vernietigronde.ts`, het commando zelf in
  `apps/api/src/vernietiger/`, en migratie 0114. Het herstel: `apps/api/src/database/herstel.ts`. De schermen: `apps/werkplek/src/BijstandvernietigingslijstScherm.tsx` en `Uitgezonderd.tsx`.
- Specificatie: `tests/specificaties/bijzondere-bijstand-vernietigen.feature`.

## R-085 Waar ligt het werk (voorlopig)

- Bron: eigen productregel [P] (ADR-0053; akkoord van Matthijs op 2026-12-30), zoals R-083 van wmo-melding. De wet noemt geen termijn per stap, alleen die voor het besluit
  (R-061). Doel: `inkomen werk verdelen` (R-072).
- Geldig: vanaf 2026-12-30; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke aanvraag ligt in hoogstens één stap. De stap volgt uit wat er al is vastgelegd, en past bij wie er aan zet is (R-072):

| Stap | Wacht op | Telt vanaf |
| --- | --- | --- |
| Toewijzen | teamleider | de ontvangst |
| Taak afhandelen | consulent | de dag waarop de oudste open taak na het besluit ontstond (R-069, R-070) |
| Besluit voorbereiden | consulent | de eerste consulent; na terugsturen die dag; na een vraag om stukken de dag waarop de termijn weer ging lopen (R-063) |
| Stukken aanleveren | inwoner | de vraag om stukken, zolang de termijn daarvoor stilstaat (R-063) |
| Vaststellen | besluitvormer | het aanbieden |
| Versturen per post | consulent | het vaststellen |
| Betalen | uitkeringsadministrateur | de bekendmaking, of de opdracht die de vorige vervangt |

  - Voor de telling geldt R-083: kalenderdagen, de eerste dag is nul, en een andere consulent zet de teller niet terug (V-I37).
  - Een later besluit op dezelfde aanvraag (R-070) loopt door dezelfde stappen. Loopt er na het eerste besluit meer tegelijk, dan telt één stap, in deze volgorde: versturen, een taak,
    vaststellen, betalen, en als laatste een terugvordering beoordelen.
  - Een aanvraag die alleen nog gesloten moet worden (R-071), en een gesloten dossier, liggen in geen stap.
  - Een aanvraag die buiten de route valt (R-062), blijft in Besluit voorbereiden liggen zolang er geen besluit is.
  - De `inkomensteamleider` ziet per eigen team en per stap hoeveel aanvragen er liggen en hoelang de langst wachtende. Opent hij een stap, dan staan daar het zaaknummer, de dagen en de
    termijn. **Nooit bij wie de zaak ligt, en geen inwoner of bedrag.** Geen cijfer per medewerker, geen filter op consulent en geen export.
  - Zonder die rol: 403. Een team waarvan je geen teamleider bent, ook in een andere gemeente: 404, met een auditregel `stappen raadplegen geweigerd` op dat team.
  - De aantallen geven één auditregel `stappen raadplegen` per team, een geopende stap één auditregel `raadplegen` per getoonde aanvraag.
  - Hoelang de stappen duurden in de laatste drie maanden, telt zoals bij de Wmo (R-086 van wmo-melding; V-I38). Alleen toekenningen en afwijzingen tellen mee: een aanvraag die niet
    in behandeling is genomen, kan na zes weken al vernietigd zijn (R-071), en dan klopt een terugblik van drie maanden niet. "Stukken aanleveren" is de tijd bij de inwoner.
    Ligt er intussen een aangeboden besluit, dan telt die tijd als vaststellen, net als in de stand van nu.
    Betalen telt vanaf de bekendmaking tot de betaling is uitgevoerd, en niet in de hele doorlooptijd. Kwam het geld terug, dan telt die betaling niet mee.
- Gevolgen om te kennen:
  - De dagen zeggen niet of er iemand aan de zaak werkt.
  - Vervalt een aangeboden besluit, dan is niet bekend op welke dag. De teller loopt dan vanaf het aanbieden.
- Open vragen: die van R-083 gelden ook hier; P9.
- Concept-cases: V-I37 en V-I38. De specificatie: `tests/specificaties/bijzondere-bijstand-behandelen.feature`.
- Code: `apps/api/src/inkomen/domain/stap.ts` en `verloop.ts`, `application/inkomensstappen-bekijken.ts` en, gedeeld met de Wmo en Jeugd, `apps/api/src/doorlooptijd/`; `apps/werkplek/src/StappenScherm.tsx`
  (`/bijstand/team/waar-ligt-het-werk`) en `ZakenInStapScherm.tsx`.

## R-097 Een aanvraag op papier

- Bron:
  - B-073 art. 41 lid 2 en 43 lid 1, en B-007 art. 4:1 [F]: wie schriftelijk aanvraagt bij de gemeente, heeft aangevraagd. Het portaal is geen plicht.
  - B-007 art. 4:13 [F]: de beslistermijn hangt aan de ontvangst van de aanvraag, niet aan de dag waarop iemand haar invoert.
  - B-007 art. 4:5 en 4:15 [F]: ontbreekt er iets, dan vraagt de gemeente erom, en staat de termijn stil (R-061, R-063).
  - B-083 r.o. 4.2.5 tot en met 4.3 [F]: van een advocaat vraagt de gemeente geen machtiging om aan te vragen. Betalen aan de advocaat vraagt een verklaring van de inwoner.
  - B-007 art. 2:8 [F]: berichten via het portaal alleen als de inwoner daarmee instemde. Een brief is geen instemming.
  - B-020 art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig.
  - Wie aanneemt, wat verplicht is en hoe het opzoeken gaat: eigen productregel [P] (akkoord van Matthijs op 2027-01-02).
- Geldig: aanvragen ontvangen vanaf 2027-01-01, zoals alle regels hierboven. Een brief van een eerdere dag neemt het systeem niet aan: er is voor die dag geen vermogensgrens bekend.
- Regel:
  - Een `inkomensconsulent` of `inkomensteamleider` die in een team van Inkomen zit, neemt een brief aan die per post kwam of aan de balie is afgegeven. De rol zonder team is niet genoeg (403).
  - De medewerker typt het BSN over uit de brief. Het systeem toont de naam, de geboortedatum en het adres uit de BRP, en de medewerker vergelijkt die met de brief en bevestigt dat het klopt. Er ontstaat dan nog
    niets. Staat er geen BSN in de brief, dan vraagt de medewerker het eerst na, buiten het systeem.
  - Verplicht zijn de scan van de brief en de dag van ontvangst. Die dag telt voor de beslistermijn (R-061), de draagkracht (R-065), de vraag of iemand op tijd is (R-064) en de leeftijd (R-062).
  - Van de rest neemt de medewerker over wat er staat: met wie de inwoner woont, het inkomen, het vermogen en het rekeningnummer. **Staat het er niet, dan kiest hij dat het er niet in staat.** Niemand vult
    iets in wat de inwoner niet zei. Het inkomen gaat over de kalendermaand vóór de ontvangst, en het scherm toont de vermogensgrens van die dag.
  - Een overgenomen feit heeft de herkomst `op papier`. Voor de vraag wie mag vaststellen (R-068) en vrijgeven (R-069) telt de medewerker die het overnam als voorbereider.
  - De aanvraag komt bij het team zonder consulent, zoals een aanvraag uit het portaal. De teamleider verdeelt haar (R-072).
  - De inwoner ziet de aanvraag ook in het portaal, met wat er uit de brief is overgenomen en wat er niet in stond. Daar kan hij alsnog instemmen met berichten (R-060). Tot dan gaat alles per post.
  - **Wat ontbreekt**, vraagt de consulent met de gewone brief (R-063). Daarvoor zijn er drie stukken bij: een opgave van de woonsituatie, van het vermogen en van het rekeningnummer. Staat er een partner in de brief die niet meetekende, dan kan hij ook de toestemming vragen (R-098). Hij kan er alleen om vragen zolang
    het antwoord er niet is. Het inkomen vraagt hij met een bewijs van inkomen. Het antwoord legt hij vast als feit of rekeningnummer.
    - Zonder woonsituatie is er geen inhoudelijk besluit: het systeem kan dan niet weten of iemand in de route past (R-062) [P].
    - Zonder rekeningnummer is er geen toekenning, want die is niet te betalen; een afwijzing kan wel [P].
    - Blijft een gevraagde opgave uit, dan kan de gemeente besluiten niet te behandelen, zoals bij elk ander stuk dan het besluit van de Raad (R-063).
  - **Kwam de brief van een advocaat**, dan blijft het de aanvraag van de inwoner. De gemeente vraagt geen machtiging. Het systeem bewaart de naam van het kantoor, en of het kantoor het geld zelf wil krijgen. Wil het dat,
    dan gaat de aanvraag buiten de route (R-062). Het systeem betaalt nooit aan het kantoor.
  - Elke keer opzoeken geeft een auditregel met objecttype `inkomensopzoeking`, ook als er niemand is gevonden. Het BSN en de naam van het kantoor staan nooit in een URL, een log, een foutmelding of de audit.
  - Wie twee keer klikt, krijgt één aanvraag (ADR-0046). Voor een tweede brief van dezelfde inwoner waarschuwt het systeem niet [P]: wie aanneemt, ziet geen andere zaken (R-072).
- Gevolgen om te kennen:
  - De inwoner kan een opgave in het portaal alleen als bestand sturen, niet als antwoord op een vraag.
  - Het systeem stuurt geen ontvangstbevestiging. Wil de gemeente die sturen, dan doet ze dat zelf.
- Open vragen: J21 (een brief zonder handtekening), P10 (opzoeken zonder dat er een aanvraag komt).
- Concept-cases: V-I12, V-I39. De specificatie: `tests/specificaties/bijzondere-bijstand-op-papier.feature`.
- Code: `apps/api/src/inkomen/domain/papieren-aanvraag.ts`, `application/papieren-aanvraag-aannemen.ts` en migratie 0137; `apps/werkplek/src/PapierenAanvraagScherm.tsx` (`/bijstand/papieren-aanvraag`).

## R-098 Een partner bij de aanvraag

- Bron:
  - B-073 art. 3 lid 2 tot en met 4 en art. 11 lid 4 [F]: echtgenoten hebben samen recht, tenzij een van hen geen recht heeft. Wie ongehuwd samen een huishouding voert, telt als gehuwd.
  - B-073 art. 43 lid 2 [F]: echtgenoten vragen samen aan, of een van hen vraagt aan met schriftelijke toestemming van de ander.
  - B-073 art. 43 lid 3 [F]: stemt een van hen niet in, dan kan de gemeente het recht toch vaststellen als de belangen van andere gezinsleden dat vragen.
  - B-073 art. 17 en 53a, en B-020 art. 5 lid 1 onder c [F]: niet meer vragen dan nodig, en niet wat de gemeente zelf kan weten.
  - Hoe de partner erbij komt, bevestigt en wat de aanvrager over die hoort: eigen productregel [P] (akkoord van Matthijs op 2027-01-02; ADR-0056).
- Regel:
  - Wie met een partner woont, noemt het BSN en de geboortedatum van die partner. Horen die volgens de BRP bij elkaar, dan hoort de partner bij de aanvraag. Anders hoort de inwoner alleen dat ze niet bij elkaar
    horen: niet welk van de twee niet klopt, en nooit een naam of adres. Het is hetzelfde antwoord voor iemand die de gemeente al kent.
  - Gaat de zaak waarvoor de advocaat nodig is tussen de partners zelf, of wil de inwoner eerst met een medewerker praten, dan zegt die dat in plaats van het BSN. Het systeem legt dan niets over de partner vast, en
    een medewerker behandelt de aanvraag buiten het systeem (R-062) [P].
  - **De partner bevestigt zelf**, ingelogd met de eigen DigiD, met ja of nee [P] ([Q] J22). Op papier tekent de partner mee; de medewerker die de brief overneemt, legt dat vast. Tekende die niet mee, dan vraagt de
    consulent erom (R-063), en legt die het getekende antwoord vast als feit `toestemming partner`.
  - Alleen wie als partner bij de aanvraag staat, kan antwoorden. Ieder ander, ook de aanvrager, krijgt hetzelfde antwoord als bij een aanvraag die niet bestaat, met een auditregel.
  - Een ander antwoord komt erbij, en het laatste geldt. Na het vaststellen kan het niet meer. Vanaf een nieuw antwoord zijn een berekening en een aangeboden besluit verouderd.
  - Zonder antwoord rekent het systeem niet, en is er geen toekenning en ook geen afwijzing aan te bieden. Blijft het gevraagde antwoord uit, dan beslist een mens of de gemeente de aanvraag niet behandelt (R-063) [P].
  - Bij nee gaat de aanvraag buiten de route: een medewerker kijkt of artikel 43 lid 3 past.
  - De partner kan alleen bij het aanvragen erbij komen. Blijkt later dat iemand samenwoont, dan valt de aanvraag buiten de route (R-063). Blijkt dat de inwoner toch alleen woont terwijl er een partner bij staat, dan ook [P].
  - Het systeem vergelijkt de adressen van de twee niet. Of ze samen een huishouding voeren en of ze allebei recht hebben, beoordeelt de consulent [P].
- Gevolgen om te kennen:
  - De partner weet na de aanvraag dat er een advocaat is.
  - Nog niet gebouwd: de schermen waarin de aanvrager de partner noemt en de partner antwoordt, wat de partner verder van de aanvraag ziet, en het besluit aan allebei. Tot dan valt wie in het portaal "met een partner" kiest
    buiten de route, zoals eerst.
- Open vragen: J22 (DigiD als schriftelijke toestemming), P11 (een partner die niet wist dat er is aangevraagd).
- Concept-cases: V-I16, V-I40. De specificatie: `tests/specificaties/bijzondere-bijstand-met-partner.feature`.
- Code: `apps/api/src/inkomen/domain/route.ts`, `application/partner.ts`, `bijstand-aanvragen.ts`, `partnertoestemming-geven.ts` en migratie 0138.

## R-099 Rekenen voor een stel

- Bron:
  - B-073 art. 21 onder b, 31, 32 en 34 lid 3 onder c [F]: een eigen norm en een eigen vermogensgrens voor gehuwden; het inkomen en het vermogen van allebei telt.
  - B-076 onderdeel J [F]: de norm voor gehuwden is € 2.068,63 per maand en de vermogensgrens € 16.530,00, vanaf 2027-01-01.
  - B-073 art. 35 lid 1 en 2 [F]: het college bepaalt begin en duur van de periode. Het drempelbedrag maakt geen verschil tussen een alleenstaande en een stel.
  - Eén draagkracht voor twee mensen samen: eigen productregel [P] (akkoord van Matthijs op 2027-01-02; ADR-0056).
- Regel:
  - Met een partner bij de aanvraag gaan het inkomen en het vermogen over allebei samen, als één bedrag. De consulent ziet niet wie wat verdient [P].
  - De som is die van R-065, met de norm en de vermogensgrens voor gehuwden, en met hetzelfde beleid van de gemeente. R-066 en R-067 veranderen niet.
  - Voor een alleenstaande verandert er niets: de rekenregels voor een stel zijn een eigen versie ernaast, en elke bewaarde berekening blijft gelijk (ADR-0048).
  - De draagkrachtperiode is van de twee samen. Vraagt later de ander iets aan, dan telt wat over is van dezelfde periode [P].
  - Heeft een van beiden een lopende periode alleen of met een ander, dan rekent het systeem niet en valt de aanvraag buiten de route. Dat geldt ook als iemand na een periode samen weer alleen aanvraagt [P] ([Q] J23). De
    database weigert twee perioden met dezelfde persoon die elkaar overlappen.
  - Alleen de tijd die echt telt, doet mee: van de maand van aanvraag tot het einde van de periode die voor deze aanvraag geldt. Een periode die een van beiden pas daarna begon, houdt een oudere aanvraag niet tegen [P].
  - Ontbreekt de norm of de vermogensgrens voor een stel, dan kan de inwoner geen partner opgeven, en wordt er niet gerekend. Alleenstaanden merken daar niets van.
- Open vragen: J23 (uit elkaar gaan of gaan samenwonen binnen de periode).
- Concept-cases: V-I40.
- Code: `apps/api/src/inkomen/domain/rekenregels-2027-gehuwden-uitgave-1.ts`, `parameters.ts` en `draagkrachtperiode.ts`; `application/rekeninvoer.ts`.
