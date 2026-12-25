# LES-0033: Eén kapot bericht vooraan hield de hele wachtrij tegen

- Context: de ketenverzender en de kennisgever (ADR-0038, ADR-0031; AUD-043)
- Categorie: ontbrekende-randgevallen
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

Een ronde liep de berichten van oud naar nieuw af. Een onverwachte fout bij één bericht brak de ronde af. Dat bericht was het oudste en stond de
volgende ronde weer vooraan, dus wat erachter stond kwam nooit aan de beurt. In de log stond alleen "ronde mislukt", zonder te zeggen bij welk
bericht, en er kwam geen taak.

## Hoe ontdekt

In de platformaudit (AUD-043), daarna nagespeeld met een test: één bericht dat altijd een fout geeft en één gezond bericht erachter.

## Oorzaak

De verwachte fouten (de keten of de mailserver weigert) werden per bericht afgehandeld. Voor een onverwachte fout was "de volgende ronde probeert het
opnieuw" de aanname. Die klopt alleen als de fout vanzelf overgaat.

## Oplossing

Elk bericht staat los van de andere. De fout komt met het ID van het bericht in de log, en na de termijn komt er een taak of een waarschuwing. Alleen
als de database weg is, stopt de ronde: dan zou elk bericht op een verbinding wachten.

## Les

Een wachtrij die het oudste eerst doet, heeft voor elk bericht een eigen foutafhandeling nodig, ook voor fouten die je niet verwacht. Vraag bij
"de volgende ronde probeert het opnieuw" wat er gebeurt als het nooit lukt, en wie dat dan merkt.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/api/src/wachtrij/per-bericht.test.ts`, `verzendproces.test.ts`, `kennisgever.test.ts` en `ketenverzender.integratie.test.ts`.
