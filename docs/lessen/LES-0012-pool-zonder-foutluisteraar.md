# LES-0012: Een pool zonder luisteraar voor fouten laat het proces vallen

- Context: platform (databasetoegang per gemeente)
- Categorie: afhankelijkheid
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

In de CI-job `cluster` op main herstartte de kennisgever twee keer per run (na de merge van #124). Een
databaseverbinding die idle in de pool lag, werd verbroken; `pg` gaf dat als `error` op de pool, en zonder
luisteraar werd dat een `uncaughtException` die het hele proces stopte. De afschermingscontrole kon de pod op
dat moment niet in en meldde de verbindingen naar postgres en Mailpit als "dicht". Op de PR zelf was de job
groen: het gebeurde niet elke run.

## Hoe ontdekt

De job `cluster` op main. De oorzaak was pas te zien na #125: die zet bij een fout de vorige log van een
herstarte container in de CI-uitvoer, en laat de kennisgever bij een crash de soort fout en de plek loggen
(`pg/lib/client.js`, "Connection terminated unexpectedly").

## Oorzaak

`GemeenteDatabases` maakte per gemeente een `pg.Pool` zonder `pool.on('error', ...)`. De documentatie van `pg`
eist die luisteraar: een idle verbinding kan altijd wegvallen (netwerk, herstart, beheer). Dat gold ook voor de
API; die had alleen nog geen verbroken idle verbinding getroffen. Waarom de verbinding van de kennisgever in kind
wegviel, is niet vastgesteld [Q].

## Oplossing

In fix/pool-fout: `maakPool` geeft elke pool een luisteraar die de breuk in de log zet (de database en de
melding van pg, geen gegevens uit een query). De pool gooit de verbinding weg; de volgende query krijgt een
nieuwe. Een ronde van de kennisgever die op dat moment faalt, logt "ronde mislukt" en de volgende ronde probeert
het opnieuw.

## Les

Een langlopend proces luistert op `error` van elke bron die events geeft (pool, socket, transport); een
verbinding die wegvalt, is normaal en mag het proces niet stoppen.

## Borging

- Gekozen borging: unittest.
- Waar: `apps/api/src/gemeente/gemeente-databases.test.ts`, `maakPool (LES-0012)`: `emit('error')` op de pool
  gooit niet, en de melding staat in de log zonder het wachtwoord.
- Daarnaast (#125): bij een fout in de job `cluster` staan de reden, de exitcode en de vorige log van elke
  herstarte container in de uitvoer.

## Aanvulling 2026-12-21: een verbinding die in gebruik is

In de job `cluster` van PR 508 crashte de ketenverzender toch op een verbinding die wegviel ("gestopt na
uncaughtException", `pg/lib/client.js`). pg-pool luistert alleen naar een verbinding die vrij is: bij het
uitlenen haalt de pool zijn luisteraar eraf en bij het teruggeven zet hij hem terug. Valt een verbinding weg
terwijl ze uitgeleend is, in een transactie tussen twee queries, dan geeft pg de fout op de verbinding zelf,
zonder luisteraar. De borging van hierboven toetste alleen de pool.

- Oplossing: `maakPool` zet bij `connect` op elke verbinding een eigen luisteraar die de breuk in de log zet. De
  query die nog liep, faalt toch; de ronde logt "ronde mislukt" en de volgende probeert het opnieuw.
- Les, scherper: "elke bron" is ook elk ding dat een bron uitdeelt. Toets de luisteraar op het object dat de fout
  echt krijgt, niet alleen op het object dat je zelf maakt.
- Borging: unittest `maakPool: een verbinding die in gebruik is (LES-0012)` in dezelfde testfile: een verbinding
  die de pool uitdeelt, gooit niet bij `emit('error')`.
- Waarom de verbindingen in het cluster wegvielen, staat niet in de log [Q].
