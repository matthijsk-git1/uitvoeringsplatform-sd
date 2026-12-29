# ADR-0012: Databasetoegang per gemeente: rollen, migraties en audittrail

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs (akkoord via het plan voor de databaselaag)

## Context

ADR-0003 geeft elke gemeente een eigen database en een eigen rol. ADR-0011 kiest Kysely.
`.claude/rules/security.md` eist een audittrail die alleen kan groeien ("geen update of delete
op de audittabel"). Nu de eerste tabellen komen, moet vastliggen wie de tabellen bezit, wie
migreert en hoe de API een verbinding krijgt.

- [F] `infra/compose/init/01-gemeenten.sh` maakte `app_<gemeente>` eigenaar van
  `gemeente_<gemeente>`. Een eigenaar kan in die database alles: tabellen aanmaken, wijzigen en
  verwijderen, ook de audittabel. Append-only was zo alleen door code af te dwingen.
- [F] Kysely bouwt een `Migrator` rond één `db`-instantie (https://kysely.dev/docs/migrations).
- [F] Kysely gebruikt voor PostgreSQL de driver `pg` (node-postgres) via `PostgresDialect`.

## Opties

### Optie A: de app-rol blijft eigenaar en migreert zelf

- Voor: één rol per gemeente, eenvoudig.
- Tegen: de API kan de audittrail wijzigen of verwijderen; append-only hangt dan alleen aan
  code en review.

### Optie B: de beheerrol is eigenaar en migreert; de app-rol krijgt alleen grants

- Voor: de database dwingt de rechten af. De app-rol kan op `audit` alleen `SELECT` en `INSERT`,
  op `melding` geen `DELETE`, en geen tabellen aanmaken of verwijderen. Er komen geen nieuwe
  wachtwoorden bij; de beheerrol bestaat al.
- Tegen: migreren vraagt de beheergegevens; die mogen niet in de API terechtkomen.

## Besluit

Optie B.

- `gemeente_<naam>` is eigendom van de beheerrol (`POSTGRES_ADMIN_USER`). `app_<naam>` heeft
  `CONNECT` en de grants die de migraties expliciet geven.
- Migraties staan in `apps/api/src/database/migraties/`, draaien per gemeente als beheerrol
  (`pnpm --filter @uitvoeringsplatform/api migreer`) en leiden de app-rol af uit
  `current_database()`.
- De API verbindt als de rol van het domein of de taak, en alleen via `GemeenteDatabases.voor(gemeente)`: `app_<naam>`,
  `inkomen_<naam>` voor Inkomen (ADR-0050) of `teambeheer_<naam>` voor de beheerroutes (ADR-0035). Nooit als beheerrol.
  Die heeft geen standaardgemeente en geen methode die alle databases teruggeeft. Een onbekende
  gemeente geeft een fout.
- Driver: `pg`. Typen in `apps/api/src/database/schema.ts`, met de hand (ADR-0011).
- Aanvulling (2026-10-19): beheerhandelingen op alle gegevens van een gemeente komen ook in de
  audittrail van die gemeente. Een back-up is een raadpleging (`raadplegen`, objecttype
  `database`), een herstel een wijziging (`wijzigen`). Actor is de databaserol
  (`current_user`), niet de gebruiker op de machine: die naam zou een echt persoonsgegeven zijn.
  [Q] Wie de beheerder is, moet bij de uitrol uit een eigen identiteit komen. Migraties staan
  niet in de audit: die raken het schema, geen persoonsgegevens [A].
- Aanvulling (2026-11-12, ADR-0031, #164): naast `app_<naam>` bestaat per gemeente de rol
  `kennisgever_<naam>`, voor het proces van de kennisgever, met minder grants dan de app-rol. Ook die
  verbindt alleen via `GemeenteDatabases.voor(gemeente)`, met de configuratie uit
  `leesKennisgeverConfiguratie` (`KENNISGEVER_<NAAM>_PASSWORD`). `infra/compose/init/01-gemeenten.sh`
  maakt beide rollen. `scripts/ci/test-omgeving.sh` toetst dat `kennisgever_<naam>` geen verbinding
  krijgt met de database van een andere gemeente. [F]
- Aanvulling (2026-11-14, ADR-0021, LES-0014): de beheerrol werkt ook in een kortlevende herstelpod, met de
  secrets en de securityContext van de Job `migratie`. Een herstel draait de migraties zelf, binnen de transactie
  van het herstel, met dezelfde migraties als `migreer`: een back-up van vóór een migratie komt zo op de stand van
  nu. Daarom moet elke migratie ook slagen op een database die net uit een back-up is teruggezet, en mag ze geen
  eigen transactie nemen. Migraties staan nog steeds niet los in de audit; de auditregel van het herstel noemt de
  stand van de back-up en de migraties die het herstel draaide. [F]
- Aanvulling (2026-12-07, ADR-0035, migratie 0027): per gemeente ook de rol `teambeheer_<naam>`, alleen voor de
  beheerroutes (R-023). Ze leest en wijzigt `team`, `teamlid` en `medewerker`, leest van een melding alleen ID, team,
  toewijzing en status, voegt auditregels toe en roept de schrijffunctie van de trigger van migratie 0026 aan; geen
  rechten op de geschiedenis zelf of op andere tabellen (ruimer sinds de aanvulling van 2026-12-29). De app-rol blijft teams alleen lezen. Configuratie uit
  `leesTeambeheerConfiguratie` (`TEAMBEHEER_<NAAM>_PASSWORD`); de API gebruikt die verbinding sinds de
  beheerroutes (#401) en start niet zonder dat wachtwoord. `01-gemeenten.sh` maakt de rol, in compose en in het cluster (Secret
  `database-teambeheer`); migratie 0027 weigert zonder de rol, zoals 0017, dus een lokaal volume van daarvoor eerst
  weggooien (`pnpm infra:down`). `test-omgeving.sh` toetst dat `teambeheer_<naam>` geen verbinding krijgt met de
  database van een andere gemeente, `migratie-0027.integratie.test.ts` de grants. [F]
- Aanvulling (2026-12-10, ADR-0037, migratie 0029): de app-rol krijgt `SELECT` en `INSERT` op `aanvraag`,
  `conceptbeschikking`, `aanbieding`, `toets` en `beschikking`, en alleen `SELECT` op de instelling van de gemeente
  (`gemeente_instelling`, `voorziening`); die schrijft alleen de beheerrol, in de migratie. De rollen
  `kennisgever_<naam>` en `teambeheer_<naam>` krijgen op deze tabellen niets. `migratie-0029.integratie.test.ts` toetst
  de grants per rol, `gemeente-scheiding.integratie.test.ts` dat de app-rol niets wijzigt of verwijdert, en
  `test-herstel-schema.sh` dat ze na een herstel weer gelden. [F]
- Aanvulling (2026-12-12, ADR-0038, migratie 0032): per gemeente ook de rol `ketenverzender_<naam>`, voor het proces
  dat berichten aan de keten aanbiedt (stap C4). Ze leest `uitgaand_bericht` (met de XML), `toewijzing_aanbieder` en
  `aanbieder`, leest en voegt toe aan `verzendpoging` en `retourbericht`, en voegt auditregels toe; geen recht op
  `persoon`, `melding`, `verslag`, `aanvraag`, `beschikking`, `bericht` of `taak`. `INSERT` op `taak` volgt met de
  taaksoort `retourbericht` (stap C5). De app-rol voegt toe aan `toewijzing_aanbieder` en `uitgaand_bericht`, neemt
  de nummers uit de twee reeksen en leest van een uitgaand bericht alles behalve de kolom met de XML; de pogingen en
  het retourbericht leest ze alleen. De configuratie (`aanbieder`, `voorziening_product`, de gemeentecode) schrijft
  alleen de beheerrol, in de migratie (sinds 2026-12-28 schrijft `teambeheer_<naam>` het aanbod; zie de aanvulling van 2026-12-29). `01-gemeenten.sh` maakt de rol, in compose en in het cluster (Secret
  `database-ketenverzender`, `KETENVERZENDER_<NAAM>_PASSWORD`); migratie 0032 weigert zonder de rol, zoals 0017 en
  0027, dus een lokaal volume van daarvoor eerst weggooien (`pnpm infra:down`). `test-omgeving.sh` toetst dat
  `ketenverzender_<naam>` geen verbinding krijgt met de database van een andere gemeente,
  `migratie-0032.integratie.test.ts` de grants per rol en per kolom, en `gemeente-scheiding.integratie.test.ts` dat de
  app-rol de XML niet leest en niets wijzigt of verwijdert. [F]
- Aanvulling (2026-12-12, ADR-0038 stap C4, migratie 0033): de rol `ketenverzender_<naam>` leest ook
  `nagebootste_keten_aanwijzing`, de instelling van de nagebootste keten per aanvraag; alleen de beheerrol schrijft
  haar, de app-rol krijgt niets. De verzender verbindt met `leesKetenverzenderConfiguratie`
  (`KETENVERZENDER_<NAAM>_PASSWORD`). `migratie-0033.integratie.test.ts` en `ketenverzender.integratie.test.ts`
  toetsen de rechten. [F]
- Aanvulling (2026-12-12, ADR-0038 stap C5, migratie 0034): de rol `ketenverzender_<naam>` mag toevoegen aan `taak`
  (de taak `retourbericht`, R-032) en leest daarvan alleen `id`, `soort` en `uitgaand_bericht`, om te zien of de taak
  er al is. Ze handelt geen taak af. `migratie-0034.integratie.test.ts` en `migratie-0032.integratie.test.ts` toetsen
  de rechten. [F]
- Aanvulling (2026-12-24, ADR-0038, migratie 0064): de rol `ketenverzender_<naam>` leest van `taak` ook `aanleiding`, en van
  `taakafhandeling` alleen `taak`, om te zien of een taak is afgehandeld. Niet door wie, wanneer of waarom.
  `migratie-0064.integratie.test.ts` toetst het. [F]
- Aanvulling (2026-12-21, ADR-0041 optie 3A, migratie 0038): een vijfde rol per gemeente, `vernietiger_<naam>`, voor
  het beheercommando dat vernietigt; niet voor de API. Ze leest `vernietigingsoordeel` en `bewaarcategorie`, voegt toe
  aan `vernietigingsverklaring`, `te_vernietigen_object` en `audit`, zet op een verklaring alleen de kolom
  `objecten_verwijderd_op` en schrapt de rij van een object dat weg is. Op `audit` niets dan toevoegen. Het recht om
  de rijen van een zaak te lezen en te verwijderen volgt met het commando zelf, met een test per tabel. De app-rol
  voegt een oordeel toe en leest de oordelen; de verklaring en de objecten ziet ze niet. `01-gemeenten.sh` maakt de
  rol, in compose en in het cluster (Secret `database-vernietiger`, `VERNIETIGER_<NAAM>_PASSWORD`); migratie 0038
  weigert zonder de rol, dus een lokaal volume van daarvoor eerst weggooien (`pnpm infra:down`).
  `migratie-0038.integratie.test.ts` toetst de rechten per rol en per kolom, `test-omgeving.sh` en
  `gemeente-scheiding.integratie.test.ts` dat de rol alleen bij de eigen gemeente komt. [F]
- Aanvulling (2026-12-21, ADR-0041 optie 3A, migratie 0039): de rol `vernietiger_<naam>` mag de rijen van een zaak
  en van een persoon verwijderen (alleen `DELETE`, op de tabellen die bij een zaak horen, R-034) en leest daarvan
  alleen de kolommen die het commando nodig heeft om de zaak te vinden, opnieuw te toetsen en de verklaring te
  maken: sleutels, verwijzingen, statussen en tijdstippen, geen inhoud. Van `audit` leest ze alles behalve de
  actor. Ze kan niets wijzigen, en `FOR UPDATE` vraagt dat recht; de lock op de melding neemt ze daarom via de
  functie `vergrendel_melding_voor_vernietigen` (`SECURITY DEFINER`, vast `search_path`, uitvoeren alleen voor
  deze rol). Op teams, medewerkers en de instellingen van de gemeente verwijdert ze niets.
  `migratie-0039.integratie.test.ts` toetst per tabel en per kolom wat ze mag en wat geweigerd wordt. [F]
- Aanvulling (2026-12-27, ADR-0041 en ADR-0050, migratie 0114): `vernietiger_<naam>` mag ook de rijen van een dossier
  bijzondere bijstand en van zijn betaling verwijderen, en leest daarvan alleen nummers, dagen en de soort van een besluit.
  `migratie-0114.integratie.test.ts` toetst het. [F]
- Aanvulling (2026-12-29, ADR-0035 en ADR-0052, #653): `teambeheer_<naam>` mag meer dan in de aanvulling van 2026-12-07 staat. Wat ze
  schrijft en leest, bij elkaar; het waarom staat in de ADR's. [F]
  - **Open werk**, alleen of het er is: van `taak` het ID, de melding, de soort en het moment, en van `taakafhandeling` de taak (migratie 0036 en 0081); bij Jeugd de aanvraag met haar
    team, de toewijzing en de sluiting (0046 en 0053); bij Inkomen de view `inkomen_open_werk` (0092).
  - **De inrichting**, sinds ADR-0052 door de gemeente zelf. Lezen: migratie 0078 en 0111. Toevoegen: `ondertekening` (0117), `voorziening`, `voorziening_product`,
    `jeugdproduct` en `aanbieder` (0119), `verdeelregel` (0120), `signaalgrens` (0121), `controle` (0122), `voorstel` en `voorstel_afhandeling` (0123) en `parameter`
    (0124). Een controle uitzetten en een rij in `parameter` kan alleen met een goedgekeurd voorstel.
  - **Wijzigen** alleen de naam van een voorziening, de naam en de laatste dag van een aanbieder (0119), en welk team nieuwe zaken krijgt (0075 en 0087).
  - **De gevolgen vooraf en de laatste wijzigingen** uit views en functies die geen zaak of inwoner noemen; de geschiedenis zelf blijft dicht. Van
    een account leest ze of er ooit mee is ingelogd (0070).
  - De zin van 2026-12-12 dat alleen de beheerrol de configuratie schrijft, geldt dus nog voor de gemeentecode, en niet meer voor `aanbieder` en `voorziening_product`.
  - De tests `migratie-NNNN.integratie.test.ts` bij deze nummers toetsen de rechten.

## Gevolgen

- Positief: append-only en "geen code-pad naar een andere gemeente" worden door de database en
  de verbindingsopbouw afgedwongen, en in de job `omgeving` getest.
- Negatief: elke nieuwe tabel vraagt in de migratie expliciete grants.
- Negatief: een bestaande lokale database heeft de oude eigenaar; `pnpm infra:down` en
  `pnpm infra:up` zijn nodig (alleen synthetische data).
- [Q] Hoe schaalt één pool per gemeente bij 10 tot 300 gemeenten? Zie de [Q] in ADR-0003.
- Omkeerbaarheid: hoog zolang er geen productiedata is.
