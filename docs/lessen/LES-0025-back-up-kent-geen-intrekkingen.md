# LES-0025: Een back-up kent niet wat daarna is ingetrokken

- Context: herstel, jeugd, teams (R-010, R-022, R-039, R-041; ADR-0021, ADR-0035, ADR-0043)
- Categorie: autorisatie
- Herhaling van: nee. Verwant aan LES-0009 (een regel geldt voor elk pad naar de gegevens) en aan GC-189 (vernietigd blijft
  vernietigd).
- Status: voorstel

## Wat ging er mis

Een herstel zette teams, toewijzingen en blokkades terug zoals in de back-up. Wie daarna was geblokkeerd of uit een team was gehaald, had
na het herstel weer toegang. De audittrail wist het nog, maar niets las die, en de uitvoer van het herstel zweeg erover.

## Hoe ontdekt

In de platformaudit (AUD-005). Nagespeeld met de use cases van de API, een echte back-up en het echte herstel. Daarbij bleek ook dat een
consulent toegang krijgt door de toewijzing van de zaak en niet door het lidmaatschap; dat stond niet in de bevinding.

## Oorzaak

Het herstel was ontworpen vanuit "welke gegevens mogen we niet kwijtraken" en niet vanuit "wie mag er daarna bij". Voor de audittrail, de
nummers en de vernietiging was die tweede vraag wel gesteld, voor toegang niet. De oefeningen telden rijen en vroegen nooit aan een use
case of iemand erbij kon.

## Oplossing

`apps/api/src/database/herstel-toegang.ts` bewaart de stand waar toegang uit volgt en zet haar na het herstel weer neer. Bij twijfel
blijft het dicht, of weigert het herstel.

## Les

Behandel een herstel als een wijziging van autorisatie. Vraag bij alles wat toegang intrekt: wat gebeurt ermee als de stand van gisteren
terugkomt? En toets dat door als die persoon te lezen en te handelen, niet door rijen te tellen.

## Borging

- Gekozen borging: test of invariant.
- Waar: `scripts/ci/test-herstel-toegang.sh`, in `pnpm controle`. Het meet voor elke rol de toegang vlak vóór en na het herstel en eist
  dat die gelijk is.
- Niet geborgd: een nieuwe manier om toegang in te trekken valt niet vanzelf onder deze test. `.claude/rules/ci-scripts.md` noemt dat bij
  het script.
