# LES-0029: Een overdracht zonder foutmelding is nog geen complete overdracht

- Context: back-up en herstel in het cluster (ADR-0021; `back-up.sh`, `herstel.sh`)
- Categorie: aanname-zonder-bron
- Herhaling van: nee. Verwant aan LES-0003 (een groene check bewijst alleen iets over wat hij uitvoert).
- Status: voorstel

## Wat ging er mis

In de job `cluster` weigerde herstel-cli een goede back-up: het slot ontbrak. Het einde van de SQL was onderweg van de postgres-pod
naar de herstelpod verdwenen, en geen van beide kubectl-opdrachten gaf een fout. Er veranderde niets, maar het herstel mislukte wel.
`back-up.sh` haalde de back-up op dezelfde manier op en controleerde niets. Daar was een afgekapt bestand als "gelukt" gemeld.

## Hoe ontdekt

In CI, in 1 van 7 runs met een half miljoen auditregels (run 51467653263). Niet nagespeeld: ruim 900 overdrachten in een eigen
cluster kwamen compleet aan. Dat `kubectl exec` uitvoer kan afkappen en toch met 0 eindigt, staat in kubernetes#124571. Dat dit hier de
oorzaak was, is een aanname.

## Oorzaak

We namen aan dat exitcode 0 van kubectl betekent dat alles is aangekomen.

## Oplossing

De back-up moet dezelfde SHA-256 hebben als in de pod. Een herstel dat het einde mist, krijgt een nieuwe poging in een nieuwe pod. Beide
hoogstens drie keer.

## Vervolg (2026-12-30)

In PR #673 brak de overdracht drie keer op rij af, nu met een fout (`websocket: close 1006`, `unexpected EOF`). Ook op `main` had het
herstel in drie runs van die week een tweede of derde poging nodig. De nieuwe pogingen vingen het gevolg op, niet de oorzaak.

- [F] Nagespeeld in een eigen kind-cluster met een langzame lezer (30 MB met 2 tot 3 MB per seconde): 10 van de 18 overdrachten
  misten het einde. In andere metingen kwam dat met en zonder foutmelding voor. Een snelle lezer miste in 122 overdrachten niets.
- [F] Eindigt het commando in de pod pas als hier alles binnen is, dan misten 0 van 18 overdrachten iets, tegelijk gemeten en met dezelfde
  lezer. Het gaat dus mis als het commando klaar is terwijl er nog gegevens onderweg zijn.
- [A] De server sluit de verbinding zodra het commando eindigt. Komt er daarna nog een ping van kubectl (elke vijf seconden), dan vervalt
  wat nog in de buffer van de server staat. Dat past bij de tijden: de nieuwe pogingen in CI die
  mislukten, braken vijf tot zes seconden na hun start af.

`stroom_uit_postgres` in `scripts/cluster/gedeeld.sh` laat het commando in de pod wachten tot alle bytes hier zijn. De checksum, het slot en
de nieuwe pogingen blijven als vangnet.

## Les

Gaan er gegevens door `kubectl exec` of `kubectl run -i`, vergelijk dan aan de andere kant wat er aankwam: een checksum, een slot of een
aantal bytes. De exitcode is niet genoeg.

Een nieuwe poging is een vangnet, geen oplossing. Is hij geregeld nodig, zoek dan de oorzaak.

## Borging

- Gekozen borging: test of invariant.
- Waar: `scripts/ci/test-overdracht.sh`, in `pnpm controle`, met een nep-kubectl die afkapt, en die het einde verliest als
  het commando in de pod niet op de ontvanger wacht.
