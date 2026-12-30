---
paths:
  - "tests/**"
  - "apps/**/*.test.ts"
  - "apps/**/*.test.tsx"
  - "packages/**/*.test.tsx"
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
- Heeft een handeling een scherm, dan loopt minstens één scenario met die handeling via de browser (ADR-0006, aanvulling 2026-12-30). Een scenario
  in `ALLEEN_VIA_DE_API` krijgt een reden die klopt: het loopt al (noem waar), het scherm biedt het niet aan, of er is geen scherm.
- Browserdrivers lokaliseren op rol en toegankelijke naam. Test-id's alleen als laatste
  redmiddel.
- Een browserdriver wacht op iets dat er tijdens het laden niet kan staan. Toont het scherm de tekst van "niets gevonden"
  ook al tijdens het ophalen, dan is dat een fout in het scherm: herstel die, met een componenttest (LES-0030).
- Testdata alleen synthetisch, via data-builders. Nooit geanonimiseerde echte data.
- Datums in tests altijd expliciet (peildatum), nooit de systeemklok, behalve waar de API zelf
  de echte klok leest en de specificatie "vandaag" zegt.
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
- Testinwoners `kees`, `marieke`, `karolien` (heeft als enige het gezag over haar kind Kyona) en
  `karel` (de andere ouder, zonder gezag), `edwina` en `ewald` (samen het gezag over Esmee) (Vlietdorp) en
  `anita` (Heuvelstad): personen uit de testset van RvIG, op één plek in `apps/api/src/personen/adapters/testinwoners.ts`
  (ADR-0025, aanvulling 2026-12-02), met het BSN dat geen gemeente kent; een verzonnen persoon in een test krijgt een
  gereserveerd testnummer uit `apps/api/src/testhulp/bsn.testhulp.ts`, nooit een zelfbedacht nummer dat de elfproef
  haalt; na een realmwijziging eerst `pnpm infra:down`, want Keycloak importeert een bestaande realm niet opnieuw

## Een route van de API

- `authenticatie/toegang-per-route.test.ts` toetst elke route vanzelf: zonder token of met een vervalst token 401, met een
  rol die er niet hoort 403. Daar hoef je niets voor te doen.
- Wat de use case beslist, schrijf je zelf, in de test van de controller. `testhulp/api.testhulp.ts` start de controller met
  de echte guards voor twee gemeenten; geef elke gemeente een eigen opslag in het geheugen. Voorbeeld:
  `wmo-melding/adapters/http/afwezigheid.controller.test.ts`.
- Na een volledige run van de unittests van de API kijkt een controle (`testhulp/routecontrole.testhulp.ts`) welke routes
  echt zijn aangeroepen. Hij faalt met de naam van de route als een test ontbreekt die de use case bereikt, die komt vanuit
  een andere gemeente, of, bij `@ToegangInUseCase`, die 404 krijgt. Draai je een deel van de tests, dan slaat hij over.
- De controle ziet dat er een test is, niet of die het goede toetst: controleer zelf ook de auditregel, en dat er in de
  andere gemeente niets verandert.
- Een paar routes van de Wmo zijn alleen tegen de echte database getest; die staan met hun bestand in
  `testhulp/routes-op-de-lijst.testhulp.ts`. Een nieuwe route komt daar niet bij.
