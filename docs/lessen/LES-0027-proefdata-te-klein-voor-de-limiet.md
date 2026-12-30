# LES-0027: Een herstel met tien rijen zegt niets over een herstel met een half miljoen

- Context: herstel (ADR-0021; `herstel-cli.ts`, `back-up.sh`)
- Categorie: test
- Herhaling van: nee. Verwant aan LES-0003 (een groene check bewijst alleen iets over wat hij uitvoert).
- Status: voorstel

## Wat ging er mis

herstel-cli las de hele back-up in het geheugen. De herstelpod mag 256 MiB gebruiken; bij 300.000 auditregels werd het proces gestopt.
De audittrail groeit alleen, dus elke gemeente zou die grens een keer raken, en het dan pas merken als ze de back-up nodig heeft.

## Hoe ontdekt

In de platformaudit (AUD-006), door de code te lezen. Nagespeeld door hetzelfde commando met steeds meer rijen onder dezelfde limiet te
draaien. Een eigen tegenproef met lange teksten vond daarna in de eerste versie van de oplossing hetzelfde probleem nog een keer: weinig
rijen, maar een grote INSERT.

## Oorzaak

De pod had een limiet en de proeven hadden een handvol rijen. Niets bracht die twee bij elkaar.

## Oplossing

`apps/api/src/database/back-up-sql.ts` leest de back-up opdracht voor opdracht. `back-up.sh` zet minder rijen in een INSERT.

## Les

Heeft een proces een geheugenlimiet en groeit zijn invoer, toets het dan onder die limiet met veel rijen én met brede rijen. Lees de
limiet uit het manifest, zodat de toets meeverandert.

## Borging

- Gekozen borging: test of invariant.
- Waar: `scripts/ci/test-herstel-geheugen.sh`, in `pnpm controle`, en de job `cluster` met 500.000 auditregels in de echte herstelpod.
- Niet geborgd: andere processen met een limiet en groeiende invoer, zoals `vernietig-cli` en de verzenders.

## Aanvulling (2026-12-28, gemeten zonder de limiet)

De volumeproef deed hetzelfde herstel zonder limiet, mat het piekgebruik en vergeleek dat met de 256 MiB van de pod. Lokaal was dat 146 MiB, op de grotere
en snellere runner van GitHub 278 MiB: rood, terwijl het herstel in de pod past. Zonder limiet ruimt Node later op en neemt het meer geheugen. Zo'n
meting zegt dus iets over de machine en niet over het proces; ze kan ook ten onrechte groen zijn.

Nu draait de proef het herstel onder dezelfde echte limiet als `test-herstel-geheugen.sh`. Beide gebruiken `proef_herstel_onder_limiet` uit
`scripts/ci/herstel-proef.sh`. Gebruik die voor elke volgende toets op het geheugen van het herstel.
