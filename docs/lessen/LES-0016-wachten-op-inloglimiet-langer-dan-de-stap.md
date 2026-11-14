# LES-0016: De driver wacht op de inloglimiet, maar de stap is dan al afgebroken

- Context: werkplek, tests (browserdriver en Cucumber)
- Categorie: ontbrekende-test
- Herhaling van: nee (verwant aan LES-0011: een gedeelde limiet, niet rekenen op een vers venster)
- Status: goedgekeurd

## Wat ging er mis

In T1 (de teamwerkvoorraad, PR #240) gingen twaalf scenario's van de teamleider naar de browser. In de
browserrun liep daarna "Meldingen staan op volgorde van de onderzoekstermijn" (`werkvoorraad.feature`) vast:
"Fatima bekijkt de werkvoorraad" haalde de time-out van 30 seconden niet. De BFF gaf 429 ("Te veel
inlogpogingen"). De driver wachtte netjes zo lang als `Retry-After` zei, tot 61 seconden, maar Cucumber had de
stap al na 30 seconden afgebroken.

## Hoe ontdekt

De job `omgeving` op PR #240: de browserrun van de specificaties, met het spoor in het artifact
`browser-sporen-omgeving`.

## Oorzaak

Twee dingen die elk klopten, maar niet samen:

- `logInOp` (`tests/drivers/browser/werkplek/browser.ts`) wacht bij 429 op `Retry-After`, zoals LES-0011 vraagt.
  Die wachttijd kan tot een minuut zijn: de BFF telt 20 inlogs per adres in een vast venster van een minuut (M4).
- `tests/stappen/serenity.ts` gaf elke stap 30 seconden, ook via de browser. Niemand had de wachttijd van de
  driver naast de time-out van de stap gelegd.

Zolang weinig scenario's via de browser liepen, haalde de run die limiet niet. Elk scenario dat naar de browser
gaat, logt minstens één keer in, want elke actor heeft per scenario een eigen sessie. Met twaalf scenario's erbij
kwamen er meer dan 20 inlogs in één minuut, en toen pas wachtte de driver langer dan de stap mocht duren.

## Oplossing

In PR #240 (T1):

- `browser.ts` noemt hoeveel pogingen `logInOp` doet (drie) en hoe lang één keer wachten hoogstens duurt (61
  seconden), en exporteert de langste totale wachttijd, `LANGSTE_WACHT_OP_INLOGLIMIET_MS` (twee vensters).
- `serenity.ts` geeft een stap via de browser 30 seconden plus die wachttijd. Via de API blijft het 30 seconden.
- Na de laatste poging gooit `logInOp` een fout die de inloglimiet noemt, in plaats van te blijven hangen op het
  inlogformulier.
- De limiet zelf blijft: die eist het dreigingsmodel (M4).

Onnodige inlogs zijn er niet weggehaald. Een actor logt per scenario hoogstens één keer in bij de werkplek. Een
sessie over scenario's heen hergebruiken is niet veilig: een scenario kan een rol toevoegen
(`werktOokAlsConsulent`), en die rol zit in het token van de sessie.

## Les

Een wachttijd in een driver moet binnen de time-out van de stap passen, en een gedeelde limiet groeit mee met
elk scenario dat naar de browser gaat. Leid de time-out af van de langste wachttijd, en schat die wachttijd niet
op het aantal scenario's van nu.

## Borging

- Gekozen borging: een invariant in de code. De time-out van een stap via de browser komt uit de constante van
  de driver (`LANGSTE_WACHT_OP_INLOGLIMIET_MS`), dus meer pogingen of een langere wachttijd verlengen de time-out
  vanzelf.
- Waar: `tests/drivers/browser/werkplek/browser.ts` en `tests/stappen/serenity.ts`.
- Voorstel voor een sterkere borging: laat de browserrun aan het eind melden hoe vaak hij op de inloglimiet
  wachtte en hoe lang. Zo is te zien wanneer de run tegen de limiet aan loopt, voordat de duur van de job
  merkbaar oploopt. Nu niet gebouwd.
