# ADR-0053: Waar ligt het werk, per stap en per team

- Status: besloten
- Datum: 2026-12-30
- Beslisser: Matthijs (akkoord 2026-12-30 op het voorstel over doorlooptijd en stilligtijd, met de vier adviezen erin)

## Context

- [F] Een teamleider ziet elke melding van het team, met de termijn en wie nu aan zet is (R-004, ADR-0020). Hoelang ze daar al ligt, staat er niet. Een
  zaak met een ruime termijn kan dus ongemerkt blijven liggen.
- [F] Waar een zaak op wacht, leidt het systeem af uit wat er al is vastgelegd; niemand houdt het bij (ADR-0029). De tijdstippen van de stappen staan er
  ook al: toewijzen, verslag verstrekken, aanvraag, aanbieden, toetsen, vaststellen, versturen en het antwoord van de aanbieder.
- [F] Wat het platform meet, was nog nergens besloten. AUD-009 gaat alleen over de techniek.
- [F] Een voorziening die geschikt is om gedrag of prestaties van medewerkers waar te nemen, vraagt instemming van de ondernemingsraad (B-111, art. 27 lid 1
  onder l).

## Opties

### Waar de dagen vandaan komen

A. Afleiden bij het lezen, uit de tijdstippen die er al staan. Geen nieuwe gegevens en geen kans dat twee administraties verschillen. Wel een zwaardere vraag
   aan de database, en een stap waarvan het begin nergens staat, is alleen te benaderen.
B. Een tabel met per zaak elke stap, met begin en eind. Snel te lezen en precies vanaf de dag dat ze er is. Elke handeling moet haar bijwerken, en over
   lopende zaken weet ze niets.
C. De audittrail lezen. Die is er voor verantwoording en mag niet het geheugen van het werk worden (ADR-0012).

### Wat er bij een zaak staat

1. De dagen als kolom in de teamwerkvoorraad. Dan staan ze naast de naam van de consulent, en is het een lijst van wie traag is.
2. Een eigen tabblad met aantallen per stap, en per stap de zaken zonder naam.

### Vanaf wanneer een zaak telt

- Vanaf de laatste handeling, of vanaf het begin van de stap. De laatste handeling zegt iets over een medewerker en mist werk buiten het systeem, zoals
  een huisbezoek.

## Besluit

Optie A, optie 2, en tellen vanaf het begin van de stap [P]. De regel is R-083, voor Jeugd R-084 en voor Inkomen R-085.

- **Het gaat over de stap, nooit over een medewerker.** Er is geen naam, geen filter op consulent en geen export. De velden van beide antwoorden liggen
  vast; een test faalt als er een bij komt.
- **Alleen de teamleider, alleen de eigen teams**, met het doel dat er al is: `termijnen bewaken`. Geen nieuwe rol, tabel of recht in de database.
- **Audit:** de aantallen geven één regel `stappen raadplegen` per team. Een stap openen geeft één regel `raadplegen` per getoonde zaak, zoals bij de
  teamwerkvoorraad. Een stap van een ander team geeft 404 en één regel op dat team.
- Er is nog geen grens waarboven een zaak een signaal krijgt. Daarvoor is eerst ervaring nodig.
- Het komt in drie delen: de Wmo nu, daarna Jeugd en Inkomen, en dan een terugblik over de laatste drie maanden. De terugblik toont niets bij minder dan
  vijf afgeronde zaken in een stap.

## Gevolgen

- Positief: de teamleider ziet waar het vastloopt, ook als er nog tijd genoeg is, en ook bij de inwoner of de aanbieder.
- Positief: het werkt meteen voor lopende zaken.
- Negatief: "35 dagen in onderzoek" zegt niet of er iemand aan werkt. Het scherm zegt dat de dagen vanaf het begin van de stap tellen.
- Negatief: van een aanbieding die verviel, is de dag niet bekend. De teller loopt dan vanaf het aanbieden, en is dus hoogstens te hoog.
- Negatief: wie zowel dit tabblad als de teamwerkvoorraad opent, kan met het zaaknummer alsnog zien wie een zaak heeft. In een klein team weet de
  teamleider dat ook zonder nummer. Dat voorkomt dit scherm niet.
- Negatief: elke keer openen leest alle lopende zaken van het team, zoals de teamwerkvoorraad ook doet.
- [Q] Privacyfunctionaris: vallen deze tellingen onder `termijnen bewaken`, en is vijf zaken genoeg voor de terugblik?
- [Q] Ondernemingsraad van de gemeente: is hiervoor instemming nodig (B-111)? Het scherm is er niet op gericht medewerkers te volgen; of het er geschikt voor
  is, beoordelen zij.
- [Q] Teamleiders: welke van deze cijfers gebruiken zij echt?
- Omkeerbaarheid: goed. Er is niets opgeslagen; het tabblad en de twee routes kunnen weg.

## Aanvulling 2026-12-30: Jeugd en Inkomen

Het tweede deel, volgens hetzelfde akkoord. Het besluit hierboven verandert niet.

- Elk domein heeft eigen stappen, een eigen rol en een eigen doel: `jeugdteamleider` met `jeugd werk verdelen` en `inkomensteamleider` met `inkomen werk verdelen`. Er is geen
  scherm of telling over domeinen heen (ADR-0042).
- De telling zelf en het scherm zijn gedeeld: `apps/api/src/doorlooptijd/` weet niets van een domein.
- Inkomen heeft twee stappen die de andere niet hebben. In "Stukken aanleveren" wacht de aanvraag op de inwoner en staat de termijn stil. In "Betalen" is het besluit al bekend.
- Negatief: voor een aanvraag met een aangeboden besluit leest het systeem het hele verloop van dat besluit. In de volumeproef, met 600 open aanvragen, bleef dat bij Jeugd ruim
  onder de grens. Voor Inkomen heeft die proef nog geen gegevens.

## Aanvulling 2026-12-30: de terugblik

Het derde en laatste deel, volgens hetzelfde akkoord. Het besluit hierboven verandert niet. De regel is R-086.

- Per stap staat er hoelang ze meestal duurde in de laatste drie maanden, en bovenaan hoelang het van ontvangst tot bekendmaken duurde. Ook dat wordt bij het lezen afgeleid (optie A).
- "Meestal" is de middelste zaak, niet het gemiddelde: één zaak die een jaar lag, zegt niets over de andere. Daarnaast staat binnen hoeveel dagen negen van de tien klaar waren.
- Bij minder dan vijf zaken staat er niets, ook niet het aantal. Bij een enkele zaak zou het getal over één inwoner en één consulent gaan.
- Het zit in het antwoord dat er al was, dus er komt geen route, rol, doel of auditregel bij. De vaste velden zijn uitgebreid; de test die een extra veld weigert, geldt ook hiervoor.
- Een taak die af is, heeft geen eigen duur. Niet elk domein legt vast wanneer dat was. Haar dagen tellen bij de stap waarin de zaak lag.
- Negatief: bij Inkomen telt "niet behandelen" niet mee, want zulke dossiers kunnen binnen de drie maanden al vernietigd zijn.
- Negatief: elke keer openen leest ook de zaken die in drie maanden klaar kwamen. In de volumeproef, met duizend zaken in die
  drie maanden, kwam er ongeveer een tiende seconde bij; het hele antwoord bleef ruim onder de grens.
- Negatief: een zaak die van team wisselde, telt helemaal bij het team waar ze nu ligt, ook de dagen bij het vorige.
