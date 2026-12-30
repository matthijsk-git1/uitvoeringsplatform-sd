# LES-0039: De regel voor negatieve tests hield een route zonder test niet tegen

- Context: API, tests over HTTP (`.claude/rules/security.md`, #624 en #653)
- Categorie: ontbrekende-test
- Herhaling van: nee. LES-0037 lijkt erop: ook daar viel iets nieuws buiten een lijst die met de hand werd bijgehouden.
- Status: voorstel

## Wat ging er mis

De regel is dat elke nieuwe route een test krijgt zonder token, met een verkeerde rol en vanuit een andere gemeente. Toch kwamen er
twaalf routes bij zonder zulke tests over HTTP: acht volgens #624 (afwezigheid, naar een ander team, werk van Jeugd overdragen) en vier
volgens #653 (de betaalstop). De code was goed, maar een fout daarin was niet opgevallen.

## Hoe ontdekt

Door de wekelijkse drift-check, dus na de merge.

## Oorzaak

De regel stond alleen in een tekst. Tests per controller lopen een lijst van routes langs die met de hand wordt bijgehouden; een nieuwe
route die daar niet in staat, valt nergens op.

## Oplossing

De ontbrekende tests zijn geschreven, en de controle hieronder is toegevoegd. Bij de eerste keer draaien vond die nog meer routes die alleen
vanuit één gemeente waren getest; ook die hebben nu een test.

## Les

Een regel die voor elk nieuw onderdeel geldt, hoort in een controle die zelf opzoekt welke onderdelen er zijn.

## Borging

- Gekozen borging: twee tests die de routes uit de code lezen. De ene toetst elke route zonder token en met elke rol die er niet hoort. De
  andere faalt als een route in de unittests niet echt is aangeroepen, ook vanuit een andere gemeente.
- Waar: `apps/api/src/authenticatie/toegang-per-route.test.ts` en `apps/api/src/testhulp/routecontrole.testhulp.ts`.
- Wat het niet ziet: of een test het goede controleert. Dat blijft werk voor wie de pull request bekijkt.
