# LES-0032: Het scherm nam de nieuwe versie over zonder haar te tonen

- Context: het verslag in de werkplek, een correctieverzoek afhandelen (ADR-0028, aanvulling over de conceptversie; AUD-021)
- Categorie: aanname-zonder-bron
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

Sloeg een collega het concept op terwijl de consulent een correctieverzoek verwerkte, dan weigerde de API met 409. Het scherm haalde het verslag
opnieuw op, hield de eigen invoer en nam de nieuwe conceptversie over. Een gewone klik op Opslaan werd daarna wel aangenomen en overschreef het
hele concept van de collega. Haar tekst was nooit in beeld geweest.

## Hoe ontdekt

Bij de toets van #552 in de browser, met twee gelijktijdige bewerkingen en een open correctieverzoek.

## Oorzaak

#552 bouwde de vergelijking bij Opslaan. Het verwerken had al een eigen afhandeling van de 409, van vóór de conceptversie, en die bleef zoals ze
was. De test legde alleen vast dat de invoer bleef staan en dat opnieuw verwerken lukte.

## Oplossing

Elke keer dat het scherm het verslag na een afhandeling opnieuw ophaalt, vergelijkt het de conceptversie. Is die veranderd en wijkt de invoer af,
dan kiest de consulent eerst. Tot die keuze gaan opslaan en verwerken niet.

## Les

Een versienummer meesturen betekent "dit heb ik gezien". Neem een nieuwere versie dus pas over nadat de gebruiker haar gezien heeft. Loop bij een
nieuwe versiecontrole alle plekken na die het nummer verversen, niet alleen de plek die opslaat.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/werkplek/src/VerslagCorrecties.test.tsx`.
