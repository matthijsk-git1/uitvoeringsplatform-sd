# LES-0015: Een unieke sleutel beschermt de gegevens, niet de audit

- Context: wmo-melding (verslag, documenten, contactmoment)
- Categorie: audit
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

Twee verzoeken tegelijk op dezelfde melding gaven geen nette weigering. Twee keer tegelijk verstrekken of
hetzelfde correctieverzoek afhandelen gaf de tweede een databasefout (`23505`): een 500 zonder auditregel.
Twee verschillende correctieverzoeken tegelijk kregen allebei versie 2, en een ervan faalde. En viel
herverdelen precies tussen het lezen van de toewijzing en het schrijven, dan schreef de vorige consulent nog,
met die consulent in de audit. Na elkaar ging alles goed: 409 of 404, met een auditregel.

## Hoe ontdekt

Bij de STRIDE-analyse van het verslag (`docs/dreigingsmodel/verslag.md`, T3 en T5, verbeterpunt VS5,
2026-11-13). De tests deden alles na elkaar; geen test liet twee verzoeken echt tegelijk lopen.

## Oorzaak

De use cases lazen de melding en de toewijzing in de transactie zonder lock, toetsten, en schreven dan. De
primaire sleutels (versie per verslag, één afhandeling per verzoek) hielden de gegevens juist. Daarom leek het
veilig. Maar de sleutel faalt pas bij het schrijven, na de toets. De use case kent die fout niet, dus er komt
geen 409 en geen auditregel. En een sleutel ziet niet dat de toewijzing intussen veranderde.

## Oplossing

ADR-0033: elke schrijvende transactie op een melding begint met `select ... for no key update` op die melding,
en toetst daarna. Het tweede verzoek wacht en ziet de nieuwe toestand: 409 of 404 met een auditregel. De
documenten in #223 (upload buiten de lock), het contactmoment in #222 (een `23505` op het nummer eigen fout,
één nieuwe poging), het verslag in #224.

## Les

Een unieke sleutel houdt de gegevens juist, maar geeft geen weigering met een auditregel; toets de toegang en de
toestand pas na een lock, en test gelijktijdigheid met twee echte transacties.

## Borging

- Gekozen borging: test.
- Waar: `apps/api/src/wmo-melding/verslag-gelijktijdig.integratie.test.ts` en
  `documenten-gelijktijdig.integratie.test.ts` (twee transacties, wachten met `pg_blocking_pids`, geen
  `pg_sleep`); `apps/api/src/wmo-melding/application/gelijktijdig.test.ts`; de geheugenopslag van het verslag
  weigert elk schrijven zonder lock.
