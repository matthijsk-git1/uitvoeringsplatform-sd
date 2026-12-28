# LES-0036: Nieuwe tabellen braken de wekelijkse proef, en geen pull request liet dat zien

- Context: CI, de volumeproef (`scripts/ci/test-volume.sh`)
- Categorie: ontbrekende-test
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

De eerste run van de workflow `volume` op GitHub (2026-12-28) stopte na tien seconden bij het maken van de testgegevens. De proef heeft dus niets
getoetst van wat ze moet toetsen.

## Hoe ontdekt

Door de geplande run zelf. De pull requests die de proef braken, waren groen.

## Oorzaak

De proef kopieert elke tabel vanzelf, zodat een nieuwe tabel meedoet. Ze nam aan dat je elke kolom kunt meekopiëren. Migratie 0099 en 0115 hebben een
berekende kolom (`kanaal`), en migratie 0088 en 0113 een volgnummer dat alleen de database uitdeelt; daar weigert postgres een waarde. Daarnaast zet een
herstel sinds ADR-0049 altijd een betaalstop, en de proef zag die rij als een verschil met de back-up.

De proef draait bewust alleen op maandag, op `main`. Wie een tabel toevoegt, merkt daarom niet dat ze breekt.

## Oplossing

De proef slaat kolommen over die de database zelf vult. De betaalstop zit niet meer in de vergelijking; de proef toetst nu dat het herstel er precies één zet.

## Les

Een proef die niet op een pull request draait, breekt ongemerkt door een pull request. Draai haar zelf als je iets wijzigt waar ze van uitgaat.

## Borging

- Gekozen borging: een regel in `.claude/rules/`. De kleine proef (`160`, ongeveer tien seconden) op elke pull request laten draaien is voorgelegd en niet
  gekozen (Matthijs, 2026-12-28): ze blijft alleen op maandag draaien.
- Waar: `.claude/rules/api-processen.md`, bij `migreer` (laadt bij elke migratie), en `.claude/rules/ci-scripts.md`, bij `test-volume.sh`.
