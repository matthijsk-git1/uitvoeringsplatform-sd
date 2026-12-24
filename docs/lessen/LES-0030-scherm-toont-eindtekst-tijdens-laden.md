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

Voor de inwoner was dat ook onjuist: wie al een aanvraag had, las even dat het nog kon, en bleef dat lezen als het ophalen mislukte.

## Oplossing

Eerst wachtte alleen de driver op het antwoord van de BFF (PR #561). Daarna het scherm zelf: tijdens het laden staat er "Bezig met
laden…", bij een fout alleen de foutmelding, en pas als vaststaat dat er geen aanvraag is of aanvragen kan. De driver kan daardoor weer
gewoon op het scherm wachten.

## Les

Zeg op een scherm pas dat iets er niet is als dat vaststaat, en niet tijdens het laden of na een fout.

## Borging

- Gekozen borging: test of invariant, en een regel voor de browserdrivers.
- Waar: `apps/portaal/src/AanvraagScherm.test.tsx` (tijdens het laden, bij een fout en bij een 404) en `.claude/rules/testen.md`.
