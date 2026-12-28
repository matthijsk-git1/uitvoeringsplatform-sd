# LES-0035: Een lijst vroeg per afgerond dossier iets aan de database

- Context: jeugd (het overzicht van de teamleider) en archief (de vernietigingslijst)
- Categorie: ontbrekende-test
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

Het teamoverzicht van Jeugd stelde per gesloten dossier een paar vragen aan de database, om te bepalen of er nog iets mee moest. Met 8.000
gesloten dossiers in het team duurde dat elf seconden, en na tien seconden breekt de BFF af. De teamleider ziet dan geen lijst meer. De
vernietigingslijst deed hetzelfde per zaak die aan de beurt is, en liep daarbij telkens door alle toewijzingen.

## Hoe ontdekt

Door de proef met veel gegevens, de eerste keer dat ze draaide (AUD-051). De platformaudit mat alleen open zaken (AUD-089).

## Oorzaak

Elke test heeft een handvol zaken. Een vraag per zaak valt dan niet op, en wat er met zestien jaar afgeronde zaken gebeurt evenmin. Bij
Jeugd zat de vraag bovendien in een hulpfunctie die voor één dossier was bedoeld en in een lus terechtkwam.

## Oplossing

De lijsten halen op wat ze nodig hebben in één keer voor alle zaken, de vernietigingslijst in delen van 500. Wat erop staat en wat er in
de audit komt, veranderde niet.

## Les

Een lijst mag niets per zaak vragen. Het open werk blijft ongeveer gelijk, maar de afgeronde zaken worden er elk jaar meer.

## Borging

- Gekozen borging: test of invariant.
- Waar: `toewijzingroute.test.ts` en `vernietigingslijst.test.ts` tellen de vragen aan de opslag, en `scripts/ci/test-volume.sh` meet elke
  week de duur met 16.000 afgeronde zaken per domein.
