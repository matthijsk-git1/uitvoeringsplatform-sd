# LES-0040: Een auditregel over een ander verscheen in diens eigen lijst

- Context: jeugd en wmo-melding ("wie zag mijn gegevens")
- Categorie: autorisatie
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Opende een ouder zijn kinderen of een aanvraag jeugdhulp, dan stond er in de audit een regel met het kind als object. Logde dat kind later zelf in, dan las het in "Wie zag mijn gegevens": "Overig, bekeken, een aanvraag voor een
kind volgen". Zo ziet een kind dat een ouder jeugdhulp voor hem volgt, en het portaal geeft daar nergens anders iets over prijs (JG-I1). Alleen met synthetische gegevens; er is niemand geraakt.

## Hoe ontdekt

Bij het plan om jeugdhulp in de lijst op te nemen (vraag 7 van jeugd): de regels die Jeugd schrijft, zijn toen door de samenvatting van de lijst gehaald.

## Oorzaak

De lijst van de Wmo leest elke auditregel op de eigen persoon. Dat klopte zolang alleen medewerkers en de inwoner zelf zo'n regel schreven. Jeugd voegde een derde schrijver toe, een ouder die voor een ander handelt, en niemand keek
toen wie die regels weer leest. Het scherm zei intussen dat jeugdhulp er niet in stond.

## Oplossing

Een regel van een persoon of een inlog met een doel van Jeugd komt in niemands lijst (`isVanEenAndereOuder` in `apps/api/src/raadplegingen/domain/raadpleging.ts`). De verandering zit in de pull request die jeugdhulp in de lijst zet.

## Les

Schrijft een nieuw domein auditregels op een object dat al bestond, zoek dan eerst op wie de regels van dat object leest, en wat die er dan van ziet.

## Borging

- Gekozen borging: test
- Waar: `raadpleging.test.ts` (de regel) en `raadplegingen.integratie.test.ts` (het kind logt in nadat een ouder keek). `jeugdwerk.integratie.test.ts` en `jeugdverzending.integratie.test.ts` vergelijken elke auditregel die ze maken met
  wat in de lijst hoort.
