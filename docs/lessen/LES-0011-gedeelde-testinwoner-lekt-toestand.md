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

## Herhaling (B3b, 2026-10-23)

In bouwstap B3b (de kennisgever) gebeurde het vier keer, nu ook van de andere kant:

- de nieuwe integratietest zette de voorkeur van Noor vóór Noor ooit meldde; een inwoner die nooit meldde,
  is nog geen persoon in de gemeente, dus 404. De test meldt nu eerst;
- dezelfde test liet Noor melden mét instemming met het portaal. Die instemming blijft staan, en
  `verstrekken.integratie.test.ts` rekent erop dat Noor nooit instemde: twee tests daar faalden. De
  kennisgevingstest gebruikt nu alleen Sam;
- de test verwachtte precies één mail op het nieuwe adres van Sam, maar Sam had nog berichten uit andere
  tests open, en de kennisgever stuurt die terecht naar het laatste adres. De test toetst nu op de pogingen
  bij het eigen bericht;
- de rooktest van `cluster:op` zette de voorkeur van Sam in een vers cluster, waar Sam nog nooit meldde: 404
  (CI-job `cluster`). Lokaal was dat niet te zien: daar had Sam altijd al gemeld. De rooktest meldt nu eerst
  zonder instemming (geen bericht, dus geen race met de kennisgever), zet dan de voorkeur en meldt dan met
  instemming.

Aanvulling op de les: een test laat geen blijvende toestand achter die een andere test uitsluit. Kan een
toestand niet terug (zoals instemming), dan gebruikt de test een testgebruiker die die toestand al heeft. De
regel in `.claude/rules/testen.md` is daarmee aangevuld. De sterkere borging blijft het voorstel hierboven:
eigen testgebruikers per soort test.
