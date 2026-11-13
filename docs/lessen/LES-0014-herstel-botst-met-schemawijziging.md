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

- Gekozen borging: pipeline-controle, in de CI-job `cluster`: `oefen-herstel.sh` (aangeroepen in
  `scripts/ci/cluster.sh`, regel 46).
- Waar: `scripts/cluster/oefen-herstel.sh`, regels 124-130 en 172-173.

De borging is niet volledig:

- [F] De oefening toetst niet wat hier misging. Ze maakt haar back-up met het schema van nu (zie "Hoe
  ontdekt"), dus de check in de back-up kent `inlog` al. Ze toetst alleen dat een regel met `inlog` een
  herstel met hetzelfde schema overleeft.
- [A] Niet gedraaid, afgeleid uit de code: met het oude `herstel.sh` was de oefening ook groen geweest.
  De terugval naar de oude check is in CI dus niet geborgd; alleen met de hand getoetst in PR #197.
- [F] `herstel.sh` regelt alleen de check met de naam `audit_actortype_geldig`. Een andere of nieuwe check op
  `audit` valt erbuiten. De oefening zou dat niet zien, om dezelfde reden.
- [F] Een nieuwe kolom op `audit` breekt het herstel uit een oudere back-up ook. Getoetst in een
  wegwerp-postgres 16 met de kern van `herstel.sh` (bewaren, `pg_restore --clean --if-exists`, terugzetten
  in één transactie): `audit` met twee kolommen, back-up, een kolom erbij en een regel, herstel. Uitkomst:
  `INSERT has more expressions than target columns`; alles teruggedraaid. Migratie 0006 voegde zo'n kolom
  (`actortype`) toe. Haar commentaar zegt dat de beheerscripts ook een back-up van vóór 0006 kunnen
  herstellen. [A] Niet gedraaid, maar volgens deze test lukt dat met de bewaarde regels van nu niet meer.
- [F] Een nieuwe tabel met een foreign key naar een tabel uit de back-up breekt het herstel ook. Getoetst
  op dezelfde manier: `pg_restore --clean` kan de oude tabel niet weggooien
  (`cannot drop constraint melding_pkey ... because other objects depend on it`); alles teruggedraaid.
  LES-0010 ging over de oefening; dit gaat over het herstel zelf, uit een back-up van vóór zo'n tabel.

Bij een volgende migratie die `audit` raakt (een check, een kolom, een standaardwaarde), of een tabel met
een foreign key naar een tabel die al bestaat:

1. Maak een back-up op de migratie ervóór, draai de nieuwe migratie, schrijf een regel die alleen in het
   nieuwe schema past, en draai `herstel.sh` (of de kern ervan) met die back-up. Het moet lukken, en de regel
   moet blijven staan. Noem in de PR dat dit gedraaid is.
2. Lukt het niet: pas `herstel.sh` aan, zoals in PR #197 voor de check, of leg het voor als [Q].
3. Maak up van de migratie zo dat hij ook slaagt als het schema al nieuw is: na het herstel draait hij
   opnieuw.

Voorstellen voor een betere borging, niet uitgevoerd (ze raken ADR-0021 en de werkwijze voor migraties):

- [P] Een test die een herstel uit een oudere back-up echt doet, buiten het cluster, bijvoorbeeld in de job
  `omgeving`: een wegwerpdatabase migreren tot de één-na-laatste migratie, een back-up maken, naar de
  laatste migreren, per check op `audit` een regel schrijven die alleen het nieuwe schema toelaat (de checks
  en kolommen uit `pg_catalog`, niet met de hand), dan herstellen en controleren dat elke regel er nog
  staat. Dan toetst een nieuwe check of kolom zichzelf. Daarvoor moet de SQL van `herstel.sh` ook buiten
  het cluster te draaien zijn.
- [P] `herstel.sh` alle checks op `audit` laten bewaren en terugzetten, niet één op naam.
- [Q] Voor de eigenaar: moet `herstel.sh` een back-up uit een ander schema (een andere stand van de
  migratietabel) weigeren met een duidelijke melding, of terugzetten en daarna migreren? Een nieuwe kolom
  of een nieuwe tabel met een foreign key laat zich niet zo eenvoudig terugzetten als een check.
