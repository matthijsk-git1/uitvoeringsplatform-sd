# LES-0020 · Na mislukt herladen bleef de oude werkvoorraad staan

- Context: werkplek, werkvoorraad van de consulent
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Als na Oppakken het ophalen van de werkvoorraad mislukte, zag de consulent naast de fout ook de
vorige meldingen en knoppen. De werkplek kon op dat moment niet vaststellen welke meldingen nog
aan de consulent waren toegewezen.

## Hoe ontdekt

De componenttest liet eerst het ophalen en Oppakken slagen en gaf bij de tweede keer ophalen een
403 of 500 terug. In beide gevallen vond de test de oude tabel nog. Bij een fout tijdens de eerste
keer ophalen was er nog geen lijst die kon blijven staan.

## Oorzaak

De werkplek bewaarde de lijst en de fout los van elkaar. Na een fout veranderde alleen de foutvlag.

## Oplossing

In de pull request ‘feat(werkplek): filter de werkvoorraad van de consulent op termijn’ vervangt een
fout de vorige lijst. De terugkoppeling over Oppakken blijft apart zichtbaar, zodat de consulent
ook bij een mislukte vervolgaanvraag weet of het oppakken gelukt is.

## Les

Test een fout bij het ophalen ook vanuit een gevulde lijst en controleer welke gegevens en acties
daarna nog beschikbaar zijn.

## Borging

- Twee componenttests controleren na een 403 en een 500 de bevestiging, de fout en het verdwijnen
  van de tabel, de termijnkeuze, de peildatum en de knoppen. Een derde test controleert dat een
  vervallen toewijzing na succesvol herladen verdwijnt.
- Zie [WerkvoorraadScherm.test.tsx](../../apps/werkplek/src/WerkvoorraadScherm.test.tsx).
