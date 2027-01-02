# LES-0042: nginx hield een groot document tegen dat de BFF wel toestond

- Context: inkomen (werkplek), afleverlaag
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Een consulent kon bij een toegekende aanvraag voor bijzondere bijstand geen stuk van meer dan ongeveer 700 kB toevoegen zodra de werkplek achter nginx draaide. Een scan van een aanvraag op papier zou hetzelfde krijgen. Lokaal, zonder nginx, ging het goed.

## Hoe ontdekt

Bij het schrijven van het scenario over een aanvraag op papier, voordat de route op `main` stond. Het eerste deel bestond al sinds een stuk na het besluit kan (V-I34). De tests gebruiken kleine bestanden en zagen het dus niet.

## Oorzaak

De grens op een grote body staat op drie plekken: in de API, in de BFF en in nginx. Een nieuwe route kwam in de eerste twee. Niets vergeleek de derde ermee.

## Oplossing

Beide routes staan in de expressie van nginx (`infra/images/werkplek/default.conf.template`).

## Les

Staat dezelfde grens op meer dan één plek, leg de plekken dan in een test naast elkaar.

## Borging

- Gekozen borging: test
- Waar: `apps/bff/src/nginx-grote-body.test.ts`
