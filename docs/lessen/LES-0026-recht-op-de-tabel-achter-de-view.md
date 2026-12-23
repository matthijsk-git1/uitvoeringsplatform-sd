# LES-0026: Een view beschermt niets als de rol ook de tabel mag lezen

- Context: jeugd, ketenverzender (R-044; ADR-0044, JG-I11)
- Categorie: autorisatie
- Herhaling van: nee
- Status: goedgekeurd (Matthijs, 2026-12-23)

## Wat ging er mis

ADR-0044 zegt dat de verzender van een gezin alleen een view leest, en alleen tot het bericht is aangenomen. Dezelfde migratie gaf hem ook
`select` op de hele tabel met de berichten. Daar staat de JW301 in, met BSN, naam en adres van het kind, van elk bericht dat er ooit was.

## Hoe ontdekt

Bij het naast elkaar leggen van documentatie en code (issue 545, punt 2).

## Oorzaak

De view dekte de tabellen `persoon` en `jeugdaanvraag`. Dat het bericht zelf dezelfde gegevens bevat, is niet meegenomen. De test op "niets
van het gezin buiten de view" noemde de tabellen die de maker had bedacht, en deze niet. De test op de rechten legde het te ruime recht vast
als goed gedrag.

## Oplossing

Migratie 0055: de inhoud alleen via een view die leeg is na de aanname, en van de tabel alleen kolommen zonder persoonsgegevens. Zie de pull
request bij #545, punt 2.

## Les

Zoek bij een belofte als "leest alleen de view" elke plek waar dezelfde gegevens staan, ook als kopie in een bericht of momentopname, en
toets als die rol dat de weg eromheen dicht is.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/api/src/database/migratie-0055.integratie.test.ts` legt vast welke kolommen de verzender leest, en dat de inhoud langs de view
  om niet te lezen is. `apps/api/src/jeugd/jeugdverzending.integratie.test.ts` (V-J16) toetst het na een echte ronde.
- Niet geborgd: een nieuwe tabel met een kopie van persoonsgegevens valt niet vanzelf onder deze test.
