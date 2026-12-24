# ADR-0046: Een sleutel per inzending

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord 2026-12-24 op het voorstel "opnieuw versturen geeft geen tweede zaak", AUD-026)

## Context

- [F] Projectbesluit bij randgeval RG13 (`docs/context/wmo-melding/besluiten-golden-cases-personen.md`): hetzelfde verzoek twee keer
  geeft één melding. ADR-0030 heeft dezelfde vraag nog open voor documenten.
- [F] Nagespeeld bij AUD-026: legt de API een melding vast maar komt het antwoord niet aan, dan leest de inwoner "Probeer het opnieuw",
  doet dat, en heeft twee meldingen. Hetzelfde geldt voor een aanvraag jeugdhulp, een correctieverzoek en een document.
- Een dubbele klik houden de schermen zelf tegen (`useVerzending`). Een verloren antwoord kan alleen de API herkennen.

## Opties

### Optie A: een sleutel per inzending, bij de zaak zelf

Het scherm maakt per formulier een willekeurige sleutel en stuurt die bij elke poging mee. De API bewaart haar in een kolom met een
unieke index.

- Voor: een bewuste tweede melding met dezelfde tekst blijft mogelijk. De index vangt ook twee verzoeken tegelijk. Back-up, herstel en
  vernietigen lopen vanzelf mee.
- Tegen: een migratie op vier tabellen, en elk scherm moet de sleutel meesturen.

### Optie B: een aparte tabel met sleutels en antwoorden

- Voor: één plek voor alle routes, en het antwoord is letterlijk hetzelfde.
- Tegen: het bewaarde antwoord is een kopie van persoonsgegevens met een eigen bewaartermijn, eigen herstel en eigen vernietiging.

### Optie C: zoeken op gelijke inhoud binnen een paar minuten

- Voor: geen wijziging in het scherm.
- Tegen: houdt ook een bewuste tweede melding tegen, en de grens in minuten heeft geen bron.

### Optie D: alleen de knop bewaken

- Voor: is er al.
- Tegen: helpt niet bij een verloren antwoord.

## Besluit

Optie A. `melding`, `jeugdaanvraag`, `correctieverzoek` en `document` krijgen een kolom `inzending` (uuid, mag leeg zijn) met een unieke
index (migratie 0063). Melding en jeugdaanvraag gebruiken haar meteen, de andere twee in een volgende stap.

- **Dezelfde sleutel, dezelfde persoon, dezelfde inhoud:** het antwoord van de eerste keer. Er komt geen tweede zaak, taak of bericht en
  er wordt niet opnieuw verdeeld. Wel een auditregel `melding indienen herhaald` of `aanvragen herhaald` op de bestaande zaak.
- **Dezelfde sleutel, andere inhoud:** 409 met `reden` `al ontvangen`, en een auditregel `... geweigerd` op de bestaande zaak. Het scherm
  zegt dat de eerste al is ontvangen en verwijst naar mijn zaken, zodat een aanpassing niet ongemerkt verdwijnt. De keuze voor
  berichten via het portaal (B-007 art. 2:8) telt als inhoud.
- **De sleutel van een ander:** precies dezelfde 409. De auditregel noemt de zaak van die ander niet.
- **Zonder sleutel** werkt de API als voorheen, zodat een scherm dat tijdens een uitrol openstaat blijft werken.
- De toegang gaat voor: bij jeugdhulp wordt het gezag ook bij een herhaling eerst opnieuw getoetst (ADR-0043) en vastgelegd.
- Twee verzoeken tegelijk: de verliezer botst op de unieke index en vindt in een tweede poging de zaak van de winnaar, zoals bij een
  dubbel BSN (RG2).
- [P] Alleen bij een melding voor zichzelf. Het portaal biedt melden namens een ander niet aan; met een sleutel erbij geeft dat 400.
- De sleutel staat alleen in het geheugen van het scherm, niet in het adres en niet in de browseropslag. Ze zegt niets over de inwoner.

## Gevolgen

- Positief: een nieuwe poging na een storing is veilig, en in de audit is te zien dat er opnieuw is verstuurd.
- Negatief: herlaadt de inwoner de pagina en vult hij alles opnieuw in, dan is dat een nieuwe inzending en dus een tweede zaak.
- Negatief: `apps/api` vergelijkt per domein zelf of de inhoud gelijk is. Komt er een veld bij, dan hoort het ook in die vergelijking.
- [Q] Of beide ouders voor hetzelfde kind apart mogen aanvragen, blijft open. Dat zijn twee inzendingen van twee mensen.
- Omkeerbaarheid: goed. De kolom kan weg zonder gegevens van een inwoner te verliezen; alleen de herkenning vervalt.
