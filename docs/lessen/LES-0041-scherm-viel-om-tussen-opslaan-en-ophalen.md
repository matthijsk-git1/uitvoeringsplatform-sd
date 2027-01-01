# LES-0041: Een scherm viel om tussen het opslaan en het ophalen

- Context: wmo-aanvraag en jeugd (werkplek)
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Na "Ja, vraag om een aanvulling" toonde de werkplek "Dit scherm kan nu niet worden getoond". De vraag was wel gesteld. Het formulier had zijn velden al leeggemaakt terwijl de bevestiging, die de gekozen dag noemt, nog op het scherm stond.

## Hoe ontdekt

Door het scenario via de browser, voordat de pull request open ging. De componenttests waren groen.

## Oorzaak

De nep-BFF van de componenttests antwoordt meteen. React tekende daardoor pas toen de nieuwe stand er al was, en de tussenstand kwam nooit op het scherm. Bij een echte BFF zit daar tijd tussen.

## Oplossing

De bevestiging gaat weg op hetzelfde moment dat de velden leeg worden (`Aanvulkaart.tsx`). Uitstel en de vraag om een reactie hebben dit niet: daar verdwijnt de bevestiging al met het veld, of blijft de dag staan.

## Les

Maakt een formulier na het opslaan zijn velden leeg, test dan ook het scherm terwijl het antwoord op de volgende vraag nog onderweg is.

## Borging

- Gekozen borging: test
- Waar: `Aanvullen.test.tsx`, "laat de nieuwe stand op zich wachten, dan blijft het scherm staan"; het scenario "Ontbreekt er iets, dan staat de beslistermijn stil tot de inwoner het geeft" loopt via de browser
