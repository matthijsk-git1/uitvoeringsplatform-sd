# LES-0034: De melding stond er al, de rest van het scherm liep nog achter

- Context: de werkplek, de waarschuwing bij vertrek met niet-opgeslagen invoer (AUD-021)
- Categorie: ontbrekende-test
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

Het scherm Documenten van Jeugd meldde "Het document is toegevoegd", maar de browser waarschuwde nog heel even dat er niet-opgeslagen invoer was.

## Hoe ontdekt

In de volle run van PR 575 viel één test. Dezelfde commit was eerder groen, en de PR raakte dat scherm niet.

## Oorzaak

De waarschuwing werd afgemeld in `useEffect`. React voert dat pas uit nadat het scherm is bijgewerkt. Een test die wacht op de melding en daarna
meteen naar de waarschuwing kijkt, zit daar soms tussenin. Op een drukke machine gebeurt dat vaker.

## Oplossing

De waarschuwing meldt zich aan en af in `useLayoutEffect`, in dezelfde stap als het bijwerken van het scherm.

## Les

Een test die de ene keer valt en de andere keer niet, kan een echte volgordefout in de code zijn. Zoek die eerst, en maak de test pas geduldiger
als de volgorde voor de gebruiker niet uitmaakt.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/werkplek/src/useWaarschuwBijVertrek.test.tsx` kijkt op het moment dat de melding verschijnt, en valt op de oude code elke keer.
