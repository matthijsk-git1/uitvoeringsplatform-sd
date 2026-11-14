# LES-0014: Herstel uit een oudere back-up botst met een schemawijziging

- Context: lokaal cluster (scripts/cluster), audittrail (ADR-0012, ADR-0021, ADR-0025)
- Categorie: ontbrekende-test
- Herhaling van: nee; verwant aan LES-0009 (het herstel bewaart de auditregels van na de back-up) en
  LES-0010 (een schemawijziging gaf geen signaal in de hersteloefening)
- Status: goedgekeurd

## Wat ging er mis

Migratie 0019 maakte de check `audit_actortype_geldig` wijder met het actortype `inlog` (ADR-0025,
aanvulling 2026-11-12). Alleen de check; geen UPDATE op de audit. `herstel.sh` bewaart de auditregels van
na de back-up en zet ze na het terugzetten weer terug (LES-0009). Bij een back-up van vóór 0019 kwam ook
de oude check terug. Postgres weigerde dan de bewaarde regels met `inlog`, en het hele herstel mislukte.
Er veranderde niets (één transactie), maar herstellen kon niet meer. Er is geen echt herstel misgegaan:
het cluster heeft alleen synthetische data.

## Hoe ontdekt

- [F] In PR #197, bij het werk aan migratie 0019, door het herstel naast de nieuwe check te leggen. Daar
  lokaal nagespeeld: back-up van vóór 0019, dan 0019 en een regel met `inlog`, dan herstel. Met het oude
  script mislukte het op de check, met het nieuwe lukte het (PR #197, "Wat lokaal liep").
- [F] Niet door CI. De hersteloefening in de job `cluster` maakt haar back-up pas nadat de Job `migratie`
  alle migraties heeft gedraaid (`infra/k8s/base/platform/migratie.yaml`; `oefen-herstel.sh`, regel 118).
  Back-up en database hebben in de oefening dus altijd hetzelfde schema.

## Oorzaak

- [F] Een back-up van `pg_dump` bevat ook het schema: tabellen, kolommen, checks en constraints, niet alleen
  de rijen. `pg_restore --clean` zet dat schema terug. Bron:
  https://www.postgresql.org/docs/current/app-pgdump.html en
  https://www.postgresql.org/docs/current/app-pgrestore.html
- Het herstel mengt twee standen: het schema en de gegevens uit de back-up, plus de auditregels van nu.
  Die regels voldoen aan het schema van nu. Is het schema sinds de back-up veranderd, dan passen ze niet
  per se in het schema uit de back-up.
- Onderliggende aanname: "een back-up heeft hetzelfde schema als de database waarin je hem terugzet". Bij
  LES-0009 was dat zo. Bij elke migratie op de audit is het dat niet meer.
- Elke migratie werd getoetst op een database in de huidige stand (de integratietest van 0019 doet down,
  probeert, en up). Niemand toetste een herstel uit een back-up van vóór de migratie.

## Oplossing

In PR #197 (commit `f8a710f`):

- `scripts/cluster/herstel.sh` bewaart vóór het terugzetten de huidige definitie van
  `audit_actortype_geldig` (regels 33-42). Na het terugzetten, en vóór de auditregels terugkomen, zet het
  die definitie terug als de back-up een andere had, en meldt dat (regels 47-56 en 89-91).
- Migratie 0019 haalt de check eerst weg en maakt hem dan opnieuw. Zo slaagt up ook als de check `inlog`
  al kent, en kan 0019 na zo'n herstel gewoon nog eens draaien (`0019-actortype-inlog.ts`, regels 11-21).
  De back-up zet de migratietabel van vóór 0019 terug; de volgende `migreer` draait 0019 dus opnieuw.
- `scripts/cluster/oefen-herstel.sh` schrijft na de back-up als app-rol een auditregel met actortype
  `inlog` (regels 124-130) en controleert dat die na het herstel nog staat (regels 172-173).

## Les

Een back-up bevat ook het schema. Een herstel dat gegevens van na de back-up bewaart, moet die gegevens
kwijt kunnen in het schema uit de back-up. Toets daarom elke migratie op een tabel die bij een herstel
gegevens houdt (nu: `audit`) tegen een herstel uit een back-up van vóór die migratie.

## Borging

Bijgewerkt in PR #235, na het besluit voor variant B: terugzetten en daarna migreren (ADR-0021, aanvulling
2026-11-14).

- Gekozen borging: pipeline-controle, in de CI-job `omgeving`: `scripts/ci/test-herstel-schema.sh` (aangeroepen
  in `scripts/ci/test-omgeving.sh`, tegen postgres in compose). Zonder `DB_HOST` start het script een
  wegwerp-postgres.
- Het script draait herstel-cli met de echte migraties op een wegwerpgemeente. Vier gevallen:
  1. een back-up op de één-na-laatste migratie, dan de laatste migratie, dan per actortype een auditregel en een
     voorkeur voor de kennisgeving, dan herstel. Elke regel van na de back-up staat er nog, met dezelfde inhoud.
     Het schema is gelijk aan ervoor en de stand is de laatste migratie. De app-rol kan lezen en auditregels
     schrijven;
  2. hetzelfde met een back-up van vóór migratie 0006: `audit` had toen nog geen kolom `actortype`;
  3. een migratie die binnen het herstel faalt: het herstel faalt, en audit, schema, stand en teller zijn niet
     veranderd;
  4. een back-up met `COPY` (van vóór `--inserts`): herstel-cli weigert hem met een melding, en er is niets
     veranderd.
- De actortypes komen uit de check op `audit` in `pg_catalog`, niet met de hand. Een nieuw actortype toetst zich
  dus zelf. Het schema vergelijkt het script per regel met `platteGroepering` uit `herstel.ts`, net als het
  herstel zelf.

Wat dit dekt van de punten hiervoor:

- [F] De oefening in de job `cluster` maakt haar back-up met het schema van nu. Geval 1 en 2 maken de back-up
  op een oudere migratie. Dat toetst wat hier misging.
- [F] Een nieuwe check, een nieuwe kolom of een nieuwe tabel met een foreign key: het herstel gooit het schema
  `public` weg, zet de back-up terug en migreert daarna. De bewaarde regels komen pas terug in het schema van
  nu. Geval 2 toetst een nieuwe kolom op `audit` (0006).
- [F] Het voorstel voor een test buiten het cluster is uitgevoerd: dat is `test-herstel-schema.sh`. De [Q] over
  weigeren of terugzetten en migreren is beantwoord: variant B.
- [A] Een nieuwe tabel met een foreign key naar een bestaande tabel is niet apart getoetst. Het herstel gooit het
  hele schema weg en draait `pg_restore` zonder `--clean`. De fout van `--clean` kan daarom niet meer optreden.

Bij een volgende migratie die `audit` raakt: draai `test-herstel-schema.sh` (lokaal met een wegwerp-postgres, of
in de job `omgeving`). Noem in de PR dat dit gedraaid is.
