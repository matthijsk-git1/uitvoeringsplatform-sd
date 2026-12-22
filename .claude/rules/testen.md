---
paths:
  - "tests/**"
  - "apps/**/*.test.ts"
  - "apps/**/*.spec.ts"
---

# Testen

- Scenario's in `tests/specificaties/` beschrijven handelingen en uitkomsten in domeintaal.
  Nooit knoppen, velden, CSS-selectors, URL's of statuscodes.
- Tasks en questions in `tests/dsl/` volgen het screenplay pattern en zijn vrij van
  browser- en HTTP-details.
- Alle browser- en HTTP-details zitten alleen in `tests/drivers/`.
- Geselecteerde kernhandelingen moeten via de browser- en de API-driver werken.
  Heeft de API-driver meerdere aanroepen of rekenwerk nodig voor wat de werkplek in een
  klik doet, dan zit er logica in de frontend: maak er een use case in de backend van.
- Browserdrivers lokaliseren op rol en toegankelijke naam. Test-id's alleen als laatste
  redmiddel.
- Testdata alleen synthetisch, via data-builders. Nooit geanonimiseerde echte data.
- Datums in tests altijd expliciet (peildatum), nooit de systeemklok.
- Een falende test die vaker faalt zonder codewijziging is flaky: meld het, niet opnieuw
  draaien tot groen.
- Testgebruikers (Kees, Marieke, Fatima, ...) zijn gedeeld tussen de integratietests, de specificaties en de
  axe-runs in één omgeving. Een test zet zelf de toestand die hij toetst en rekent niet op "de enige",
  "de eerste" of "nog niets"; toets op sleutels en waarden, niet op losse woorden in JSON. En hij laat
  geen blijvende toestand achter die een andere test uitsluit: kan iets niet terug (zoals instemming met het
  portaal), gebruik dan een testgebruiker die het al heeft (LES-0011). Hetzelfde geldt voor een
  gedeelde teller of limiet, zoals de inloglimiet per adres: een controle rekent niet op een vers venster, maar
  slaagt vanuit elke beginstand die een eerdere stap kan achterlaten (LES-0011).
- Vergelijk geen lijst uit de database op volgorde als die uit `order by` op tekst komt: die volgorde hangt af van de
  taalinstelling, en die verschilt tussen CI en een lokale postgres. Sorteer in de test (LES-0021).
