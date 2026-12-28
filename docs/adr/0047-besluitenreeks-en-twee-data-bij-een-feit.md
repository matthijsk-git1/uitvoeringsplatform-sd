# ADR-0047: Inkomen: besluiten in een reeks, en twee data bij een feit

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord op 2026-12-24). Dit ADR werkt IB5 uit `docs/ontwerp/plan-bijzondere-bijstand.md` uit. Het is geen besluit
  om te bouwen.

## Context

De route bijzondere bijstand heeft een tweede besluit nodig: de Raad voor Rechtsbijstand verlaagt de eigen bijdrage nadat de gemeente al
betaalde (R-070, V-I8). Dat past niet in wat er is.

- [F] `beschikking` en `jeugdbesluit` hebben de aanvraag als primaire sleutel (migraties 0029 en 0049). Er kan er dus één per aanvraag zijn,
  en het is altijd een toekenning.
- [F] De app-rol voegt aan die tabellen alleen toe. De stand wordt afgeleid (ADR-0029, ADR-0037 optie 2A).
- [F] Het concept van een besluit staat in versies, en een aanbieding wijst naar één versie (ADR-0037, ADR-0042).
- [F] Wie na de toekenning een vergoeding voor dezelfde bestemming krijgt, **kan** de gemeente laten terugbetalen (B-073 art. 58 lid 2 onder
  f 2°). Bij dringende redenen kan ze er geheel of deels van afzien (art. 58 lid 8, na B-075).
- [Q] J10: moet het eerste besluit dan eerst worden herzien? Het ontwerp mag geen van beide antwoorden onmogelijk maken.
- [F] Een herstel uit een back-up zet reeksen waarvan een nummer het platform verlaat, nooit terug (`REEKSEN_DIE_NIET_TERUG_GAAN` in
  `apps/api/src/database/herstel.ts`).

## Opties

### 1. Hoe staan meer besluiten bij één aanvraag?

#### Optie 1A: een tabel `inkomensbesluit` met een volgnummer per aanvraag, alleen toevoegen
- Voor: het eerste besluit blijft staan zoals het was. Wmo en Jeugd veranderen niet. [P]
- Tegen: een derde vorm van besluit in de code. [F]

#### Optie 1B: één besluit per aanvraag, met correcties
- Voor: lijkt op wat er is. [P]
- Tegen: een correctie overschrijft wat er gold, en de app-rol krijgt `UPDATE`. [F]

#### Optie 1C: elke wijziging is een nieuwe aanvraag
- Voor: geen nieuwe vorm. [P]
- Tegen: niemand vroeg iets aan, en er loopt een beslistermijn die niet bestaat. [P]

### 2. Wat doet een later besluit met een eerder?

#### Optie 2A: elke soort zegt zelf wat ze doet; niets geldt "omdat het de laatste is"
Een terugvordering komt **naast** de toekenning. Wat per saldo geldt, is de toekenning min wat is teruggevorderd.
- Voor: klopt met het antwoord "geen herziening nodig" op J10. Is herzien wel nodig, dan komt er een soort `herziening` bij die het vorige
  besluit vervangt, zonder dat de tabel verandert. [P]
- Tegen: de afleiding moet elke soort kennen. Een onbekende soort is dan een fout, geen stilzwijgende keuze. [P]

#### Optie 2B: het hoogste volgnummer geldt
- Voor: één regel code. [P]
- Tegen: na de terugvordering lijkt er geen toekenning meer te zijn. Dat is onjuist, en het verstoort bewaren en betalen. [P]

### 3. Welke data krijgt een feit?

#### Optie 3A: twee data, alleen bij feiten waar de berekening of de terugvordering op rust
`geldt_vanaf` is de dag vanaf wanneer het zo is. `bekend_op` is de dag waarop de gemeente het hoorde.
- Voor: "wat gold er, en wat wisten we" is te beantwoorden, ook als een medewerker het later invoert. [P]
- Tegen: de consulent moet `bekend_op` soms zelf invullen. [P]

#### Optie 3B: alleen het tijdstip van vastleggen
- Voor: niets extra in te vullen. [P]
- Tegen: een brief die drie dagen op een bureau lag, telt dan als drie dagen onbekend. [P]

#### Optie 3C: twee tijdassen op alle tabellen
- Voor: elke vraag over vroeger is te beantwoorden. [P]
- Tegen: elke query wordt moeilijker, ook waar het niets oplevert. [P]

### 4. Waar staat "we zien af van terugvorderen"?

#### Optie 4A: als soort in de reeks, `afzien van terugvordering`
- Voor: dezelfde voorbereiding, dezelfde tweede persoon en een motivering. Het gaat om geld van de gemeente, dus één persoon is te weinig. [P]
- Tegen: [Q] of dit juridisch een besluit is waartegen bezwaar kan, is niet uitgezocht (nieuwe vraag J14).

#### Optie 4B: een aantekening van de consulent
- Voor: licht. [P]
- Tegen: één persoon laat dan geld lopen, en de inwoner hoort niets. [P]

## Besluit

**1A, 2A, 3A en 4A.** Akkoord van Matthijs op 2026-12-24.

### De reeks

| Tabel | Een rij is | Sleutel |
| --- | --- | --- |
| `inkomensbesluitconcept` | Een opgeslagen versie: soort, bedrag, berekening, motivering, wie, wanneer | aanvraag, volgnummer, versie |
| `inkomensaanbieding` | De consulent biedt één versie ter vaststelling aan | aanvraag, volgnummer, versie |
| `inkomensbesluit` | Het vastgestelde besluit, met de tekst als momentopname | aanvraag, volgnummer |

- Een besluit draagt: soort, bedrag in centen, de berekening (ADR-0048), een kenmerk, dagtekening, vastgesteld door en op, en vanaf nummer 2 het
  nummer van het vorige besluit. Dat vorige nummer is altijd precies één lager; de database dwingt dat af.
- Het **kenmerk** staat in de brief en komt uit een reeks per gemeente die een herstel nooit terugzet. Anders kan na een herstel een ander besluit
  hetzelfde kenmerk krijgen als een brief die al bij de inwoner ligt.
- Soorten in deze route: `toekenning`, `afwijzing`, `terugvordering` en `afzien van terugvordering`. Nummer 1 is een toekenning of afwijzing. Na een
  afwijzing volgt niets: de inwoner vraagt opnieuw aan. Na een toekenning kunnen alleen de laatste twee volgen, zo nodig vaker.
- Alle terugvorderingen samen zijn nooit hoger dan de toekenning, en nooit hoger dan wat de inwoner aantoonbaar terugkreeg (R-070).
- Voorbereiden, vaststellen en een feit vastleggen nemen dezelfde lock op de aanvraag (ADR-0033). Legt iemand een feit vast nadat een besluit is
  aangeboden, dan vervalt die aanbieding: het bedrag kan veranderd zijn.
- De app-rol voor dit domein (ADR-0050) leest en voegt toe. Geen `UPDATE`, geen `DELETE`.
- Elke raadpleging, wijziging en weigering schrijft een auditregel met de aanvraag en het volgnummer. Bedragen en motivering staan er nooit in (R-072).

### De feiten

- Eén tabel `inkomensfeit`: aanvraag, volgnummer, soort, waarde, `geldt_vanaf`, `bekend_op`, herkomst, zo nodig welk feit het vervangt, vastgelegd door
  en op.
- Vijf soorten: `eigen bijdrage`, `inkomen`, `vermogen`, `leefvorm` en `teruggave`. Het plan noemde de eerste vier. De **teruggave** komt erbij: V-I8 vraagt
  de dag waarop de inwoner het geld terugkreeg én de dag waarop de gemeente dat hoorde.
- `bekend_op` ligt niet in de toekomst. Uit het portaal is het de dag van ontvangst; voert een medewerker iets in, dan stelt het scherm vandaag voor.
  Het echte tijdstip van vastleggen blijft er altijd naast staan.
- **Een verandering** is een nieuw feit met een nieuwe `geldt_vanaf`. **Een correctie** wijst het feit aan dat ze vervangt. Dat verschil moet er zijn: een
  verkeerde ingangsdatum is anders niet te herstellen.
- De vraag "wat gold er op dag D, voor zover bekend op dag K" is één zuivere functie in het domein.
- Een berekening wijst naar de feiten die ze gebruikte. Wat er bij een besluit bekend was, hoeft dus nooit te worden gereconstrueerd.

### Wat eruit volgt

- **Heropenen is geen handeling.** Komt er na het sluiten een feit bij, dan is de zaak weer open. Ze sluit opnieuw met een eigen rij, en de
  bewaartermijn telt vanaf de laatste sluiting ([Q] A1).
- Elk besluit heeft een eigen bekendmaking en een eigen bezwaartermijn.
- Rechten over een periode, zoals bij algemene bijstand, bouwen we niet vooruit. Ze zouden een begin en eind op het besluit vragen.

## Kleinste proef

Concept-case V-I18, tegen een echte database. Drie besluiten op één aanvraag: een toekenning van € 424,00, een terugvordering van € 228,00 en een tweede van € 50,00 na nog een verlaging. Voor elke dag klopt
het antwoord op "wat is er per saldo toegekend" en "welke eigen bijdrage kenden we toen". Een derde terugvordering van € 150,00 wordt geweigerd, want samen
is dat meer dan de toekenning. Twee mensen die tegelijk vaststellen, geven één besluit en één weigering.

## Gevolgen

- Positief: een later besluit verandert niets aan een eerder. Dat geldt voor de tekst, het bedrag en de berekening.
- Positief: Wmo en Jeugd kunnen later een wijziging van een besluit zo oplossen, maar dat besluiten we hier niet.
- Negatief: de code kent straks drie vormen van besluit. [F] Tussen Wmo en Jeugd waren van drie vergeleken use cases 9 van 139, 12 van 203 en 30 van 204
  regels letterlijk gelijk (ADR-0042, J6). [P] Delen levert dus weinig op.
- Negatief: de grens op het totaal van terugvorderingen staat in het domein, achter de lock, en niet als check in de database. Een integratietest met twee
  gelijktijdige besluiten bewaakt hem.
- Negatief: een herstel uit een back-up verliest besluiten van daarna, zoals nu bij de Wmo en Jeugd. Voor de betalingen die erbij horen, regelt
  ADR-0049 wat er dan gebeurt.
- Omkeerbaarheid: hoog zolang er geen gegevens zijn. Daarna is terug naar één besluit per aanvraag niet mogelijk zonder iets weg te gooien.

## Open punten

- [Q] J10, jurist: eerst herzien, of meteen terugvorderen. Verandert de soorten, niet de tabel.
- [Q] J14, jurist: is afzien van terugvordering een besluit waartegen bezwaar kan, en moet de inwoner het schriftelijk krijgen? Tot dan: ja, met een brief.
- [Q] A1, archivaris: begint de termijn opnieuw als een gesloten zaak weer opengaat?

## Aanvulling 2026-12-26: een ingetrokken toevoeging, en wat er bij een feit staat

- Besloten door Matthijs op 2026-12-26 (vragen J12, U2 en P1). Geen besluit om te bouwen.
- [P] **Er komt een zesde soort feit: `toevoeging ingetrokken`**, met `geldt_vanaf` en `bekend_op` zoals de andere. Het geeft een taak voor de consulent en
  verder niets: geen berekening, geen besluit en geen terugvordering die vanzelf ontstaat.
- [F] De reden om in te trekken verschilt, en het gevolg voor de inwoner ook: een geldelijk resultaat van de zaak, onjuiste gegevens, een niet betaalde eigen bijdrage, of
  een ander inkomen in het peiljaar (B-077 art. 33, 34a en 34g). Soms kan hij de betaalde eigen bijdrage terugvragen (art. 34g lid 3). Daarom staat de reden bij het feit.
- [Q] J12, jurist: wat zo'n intrekking voor de bijstand betekent.
- [P] Bij `teruggave` staat wie betaalde, de Raad of de advocaat, en welk stuk dat laat zien. [F] De Raad betaalt terug of verrekent met een schuld (B-095).
- [P] Bij `vermogen` staat eerst of het boven de vermogensgrens ligt: ja of nee, met de grens die is getoond. Alleen bij ja komt er een bedrag bij. Onder de grens verandert het
  bedrag de uitkomst niet, en dan is het niet nodig (B-020 art. 5 lid 1 onder c [F]). Blijkt een getoonde grens later te hoog, dan vraagt de consulent het opnieuw.
- [F] Op J10 is een uitspraak gevonden over de andere grond van art. 58 lid 2 onder f (B-093). Ze wijst in de richting van dit ADR, maar beslist onze grond niet. J10 blijft open.

## Aanvulling 2026-12-26: een aanvraag niet behandelen

- Besloten door Matthijs op 2026-12-26 (kaart: "Ja, allebei"), met het akkoord op de wijziging van het datamodel die erbij hoort.
- [F] Heeft de inwoner een termijn gekregen om de aanvraag aan te vullen en gebruikt hij die niet, dan kan de gemeente besluiten de aanvraag niet te behandelen (B-007 art. 4:5 lid 1 onder c). Ze maakt dat
  bekend binnen vier weken nadat de termijn ongebruikt voorbij is (lid 4).
- [P] **Er komt een vijfde soort besluit: `niet behandelen`**, in dezelfde reeks, met een eigen kenmerk en langs dezelfde twee mensen. Het noemt welke gevraagde stukken ontbreken. Het heeft geen
  bedrag en geen berekening, en een beoordeling is niet nodig. De database eist dat elke soort precies haar eigen velden heeft (migratie 0101).
- [P] De consulent kiest het. Het systeem stelt het niet voor: het is een bevoegdheid en geen plicht, en gewoon beslissen blijft kunnen.
- [P] Dat de Raad nog niet besliste, is nooit een reden (V-I25, punt 4). Daar kan de inwoner niets aan doen.
- [P] De vier weken zijn 28 dagen zonder verlenging. [Q] J16, jurist: of de termijn doorschuift bij een weekend of feestdag. Zo ja, dan is het systeem nu te streng, en nooit te ruim.
- Alternatief: zo'n aanvraag afwijzen. Niet gekozen: een afwijzing gaat over de aanvraag zelf, en vraagt dus een beoordeling die er niet is.
- Concept-case V-I28.

## Aanvulling 2026-12-26: wat er na de toekenning te doen is

- Besloten door Matthijs op 2026-12-26: de consulent mag een taak zelf afhandelen, met een vaste toelichting, maar alleen als er niets terug te vorderen is.
- [P] **Een taak na het besluit staat nergens opgeslagen.** Ze volgt uit de feiten, zoals bij de Wmo (ADR-0029). `terugvordering beoordelen` gaat alleen weg met een besluit uit de reeks.
- [P] **Een andere taak handelt de consulent af, met een toelichting die niemand later wijzigt.** Dat staat in een eigen tabel, `inkomensafhandeling`: hoogstens één rij per feit, die niemand wijzigt of verwijdert (migratie
  0107). Zonder die rij blijft een zaak met een ingetrokken toevoeging altijd open, want sluiten kan pas als er geen taak openstaat (R-071).
- [P] **Is er iets terug te vorderen, dan loopt het via een besluit**, ook als de gemeente ervan afziet. Afhandelen doet één persoon, en over geld van de gemeente beslissen er twee. Zolang het meeste dat
  terug te vorderen is boven nul ligt, weigert het systeem daarom elke afhandeling bij die aanvraag.
- [P] Alternatief: een taak verdwijnt zodra iemand haar bekijkt. Niet gekozen: dan is niet te zien wat ermee is gedaan.
- [P] Een teruggave mag alleen naar nul als correctie van een eerdere: ze was er dan niet.
- [Q] J17, jurist: wat de bijstand had moeten zijn als de gemeente bij de toekenning van haar beleid afweek.

## Aanvulling 2026-12-26: het tweede besluit gebouwd

Binnen optie 1A en 4A; de soorten en de reeks waren al besloten.

- [P] **`inkomensbesluitconcept` krijgt een kolom `hoogstens`**: het meeste dat bij het voorbereiden terug te vorderen was (migratie 0108). Een terugvordering is nooit hoger. Een volgend besluit trekt het hele
  bedrag af, ook het deel waar de gemeente van afzag: daarover is al besloten.
- [P] De database bewaakt dat `terugvordering` en `afzien van terugvordering` nooit het eerste besluit zijn, dat het eerste een toekenning is, en dat het vorige besluit is bekendgemaakt.
- [P] Een besluitvormer noemt bij vaststellen en terugsturen het volgnummer dat hij las. Zonder dat nummer kan een oud scherm met versie 1 van het eerste besluit versie 1 van het tweede raken.
- [P] Wijst een correctie later uit dat er te veel is teruggevorderd, dan komt er een taak `terugvordering te hoog`, die de consulent met een toelichting afhandelt. Alternatieven: de taak openhouden tot een
  jurist antwoordt (dan blijft ze ook staan als de gemeente al terugbetaalde), of een herstelbesluit (waarschijnlijk nodig, maar de vorm hangt van het antwoord af). Het nadeel van de keuze: één medewerker kan
  de taak sluiten terwijl de inwoner nog geld tegoed heeft. [Q] J19, jurist; vóór productie beantwoord.
- [Q] J18, jurist: of de inwoner eerst moet kunnen reageren.

## Aanvulling 2026-12-27: het dossier sluiten gebouwd

"Heropenen is geen handeling" was al besloten; dit is hoe het werkt.

- [P] **Een sluiting legt vast wat er toen lag**: het laatste feit en de laatste betaalopdracht. Dat staat in een eigen tabel, `inkomenssluiting`, met een volgnummer per aanvraag, alleen toevoegen (migratie 0109).
- [P] **Of een dossier nu gesloten is, staat nergens opgeslagen.** De view `gesloten_inkomensdossier` leidt het af: de laatste sluiting telt, zolang er geen later feit is, geen nieuwe betaalopdracht, en de
  betaling die erbij hoorde nog op `uitgevoerd` staat. Elke lijst met werk gebruikt die view, ook die van het teambeheer.
- [P] Alternatief: een vlag die elke handeling na het sluiten weer uitzet. Niet gekozen: een teruggeboekte betaling komt binnen via het proces `betaler`, en dat mag niet bij de zaak (ADR-0050). Vergeet een
  handeling de vlag, dan blijft een dossier dicht terwijl de inwoner geen geld heeft.
- [P] De sluiting verwijst zonder sleutel naar de betaalopdracht, zoals het journaal naar het besluit (ADR-0049). Na een herstel uit een back-up kan een van beide er niet zijn; dan is het dossier open.
- Nadeel: niemand krijgt een bericht als een dossier weer opengaat. Het staat dan weer in de lijst van de consulent.

## Aanvulling 2026-12-28: de dag van verzending verbeteren

- Besloten door Matthijs op 2026-12-28 (kaart: "Akkoord op alle zes adviezen", adviezen 1 tot en met 3), met het akkoord op de tabel die erbij hoort. Concept-case V-I33.
- [F] De termijn voor bezwaar begint op de dag na de toezending (B-007 art. 3:41 lid 1 en 6:8 lid 1). Een dag die verkeerd is ingetypt, verandert dat niet.
- [P] **Een verbetering is een rij naast de eerste dag**, in `inkomensbekendmaking_verbetering` (migratie 0115): alleen toevoegen, met een nummer, een reden en de medewerker. De laatste geldt. De view
  `geldende_inkomensbekendmaking` zegt welke dat is; het betalen en de vernietigingslijst lezen die.
- [P] Alternatief: de eerste rij wijzigen. Niet gekozen: dan is niet te zien welke laatste dag voor bezwaar de inwoner eerst zag, en de rol van Inkomen mag niets wijzigen (ADR-0050).
- [P] **De consulent van de aanvraag doet het zelf, met een reden en een auditregel.** Hij legde de eerste dag ook alleen vast. Nadeel: niemand kijkt mee, terwijl de tijd voor bezwaar korter kan worden.
- [P] Een gesloten dossier gaat er niet van open: er is niets te doen. De vroegste dag van vernietigen schuift wel mee. Daarvoor telt nu de laatste dag voor bezwaar van alle besluiten bij de aanvraag, en niet
  alleen die van het laatste besluit.
- [Q] J20, jurist: of de inwoner mag afgaan op de eerste, latere laatste dag.
- De Wmo en Jeugd hebben dit niet.

## Aanvulling 2026-12-28: een stuk na het besluit

- Besloten door Matthijs op 2026-12-28 (kaart: "Akkoord op alle zes adviezen", adviezen 4 en 5), met het akkoord op de tabel die erbij hoort. Concept-case V-I34.
- [F] De inwoner meldt uit eigen beweging wat van belang is voor het recht op bijstand (B-073 art. 17 lid 1), en de gemeente verzamelt de nodige kennis voordat ze besluit (B-007 art. 3:2).
- [P] **Dat een stuk na het besluit kwam, staat nergens opgeslagen.** Het volgt uit het tijdstip van het stuk en van het eerste besluit (ADR-0029). Beide worden genomen onder de lock op de aanvraag.
- [P] **Alleen wat de consulent ermee deed, is een rij**: `inkomensstukafhandeling` (migratie 0116), met het feit dat het stuk gaf of een toelichting waarom er niets verandert. Precies een van de twee, één keer per
  stuk, alleen toevoegen.
- [P] Alternatief: een kolom bij het document. Niet gekozen: de rol van Inkomen mag niets wijzigen (ADR-0050), en een stuk van vóór het besluit heeft geen afhandeling.
- [P] **Een stuk dat nog niet is beoordeeld, houdt elk later besluit tegen.** Een besluit dat al ter vaststelling lag, komt pas terug als het stuk is beoordeeld. Zo besluit de gemeente niet langs iets heen dat ze al heeft.
- [P] Een stuk opent een gesloten dossier; de view `gesloten_inkomensdossier` kent nu ook de stukken. Daarmee vervalt een akkoord op vernietigen, en begint de bewaartermijn bij de volgende sluiting.
- Nadelen: een inwoner kan het vernietigen uitstellen door een stuk te sturen, en een verkeerd stuk is niet weg te halen zolang het dossier er is.
- De Wmo en Jeugd hebben dit niet.
