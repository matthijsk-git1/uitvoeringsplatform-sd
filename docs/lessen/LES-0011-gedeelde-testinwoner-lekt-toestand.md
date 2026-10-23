# LES-0011: De gedeelde testinwoner lekt toestand van de ene test naar de andere

- Context: wmo-melding (portaal), tests
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

In bouwstap B3a (berichten, ADR-0031) faalde de omgevingstest drie keer, terwijl de code klopte. De axe-run
van het portaal en de integratietests van de API gebruiken in dezelfde omgeving dezelfde testinwoner Sam.
Wat de ene test achterliet, veranderde wat de andere zag:

- de integratietests maakten berichten voor Sam; de axe-run vond er zes in plaats van één, en de locator van
  Playwright weigerde (strict mode);
- een integratietest meldde Sam af voor de e-mail; de axe-run verwachtte een foutmelding bij opslaan zonder
  adres, maar afgemeld is opslaan zonder adres geldig;
- en, los daarvan, een te grove controle: de test zocht naar het woord `persoon` en vond het in
  `persoonlijkPlan`.

## Hoe ontdekt

`pnpm controle:omgeving`: de integratietest van berichten en de axe-run van het portaal.

## Oorzaak

De tests namen aan dat zij de enige waren die Sam gebruikten, en dat Sam begon in de toestand die zij
verwachtten. In één omgeving delen de integratietests, de specificaties en de axe-run dezelfde realm,
database en testgebruikers; de volgorde ligt vast, maar wat een eerdere test achterlaat, staat er nog.

## Oplossing

In dezelfde pull request als B3a (feat/berichten): de axe-run neemt het nieuwste bericht (`.first()`) en zet
zelf de toestand van het formulier (e-mail aan, adres leeg) vóór het opslaan; de integratietest toetst dat
het antwoord geen sleutel `persoon` heeft, in plaats van te zoeken naar een woord.

## Les

Een test die een gedeelde testgebruiker gebruikt, zet zelf de toestand die hij toetst en rekent niet op
"de enige", "de eerste" of "nog niets"; toets op sleutels en waarden, niet op losse woorden in JSON.

## Borging

- Gekozen borging: regel in `.claude/rules/testen.md`.
- Waar: `.claude/rules/testen.md`, de regel over gedeelde testgebruikers.
- Voorstel voor een sterkere borging: een eigen testinwoner voor de axe-run van het portaal (een gebruiker in
  de realm van Vlietdorp die geen andere test gebruikt). Dat vraagt een wijziging van de realm-export en
  `pnpm infra:down`; een eigen stap, na akkoord.
