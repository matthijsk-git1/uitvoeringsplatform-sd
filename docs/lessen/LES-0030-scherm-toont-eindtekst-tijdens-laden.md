# LES-0030: De tekst van "geen aanvraag" stond er al tijdens het laden

- Context: browserdriver voor het portaal, "Mijn zaak" (R-025, R-030)
- Categorie: overig
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

De browserdriver meldde dat er geen aanvraag was, terwijl het besluit al per post was verstuurd. Het scenario "Een beschikking per post
bekendmaken" werd daardoor rood in de job `cluster`.

## Hoe ontdekt

In CI (run 51597441489). In de browseropname las de driver het scherm ongeveer 9 ms voordat het antwoord met de aanvraag binnen was.
Nagespeeld met de echte driver en een nagebootste BFF: antwoordt die 300 ms later, dan geeft de oude driver altijd "geen aanvraag".

## Oorzaak

De kaart Aanvraag toont "U kunt nu een aanvraag doen" ook zolang de aanvraag nog wordt opgehaald. De driver wachtte op die zin of op "U
heeft op … aangevraagd" en nam de eerste die er stond.

## Oplossing

De driver wacht op het antwoord van de BFF en daarna op de zin die bij dat antwoord hoort. Wat hij teruggeeft, leest hij nog steeds van
het scherm. Kan de aanvraag niet worden opgehaald, dan is dat nu een fout en niet "geen aanvraag" (PR #561).

## Les

Wacht in een browserdriver alleen op iets dat er tijdens het laden niet kan staan.

## Borging

- Gekozen borging: regel in `.claude/rules/`. Een test van de driver zelf vraagt een eigen browserrun met een nagebootste BFF; die is er
  niet.
- Waar: `.claude/rules/testen.md`; de wachtstap zelf in `eigenAanvraag` in `tests/drivers/browser/portaal-via-de-browser.ts`.
