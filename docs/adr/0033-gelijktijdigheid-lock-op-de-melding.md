# ADR-0033: Gelijktijdigheid: lock op de melding

- Status: besloten
- Datum: 2026-11-13
- Beslisser: Matthijs (plan akkoord en besloten op 2026-11-13)

## Context

Het dreigingsmodel van het verslag noemt twee open punten over gelijktijdigheid: T3 en T5, met actie VS5
(`docs/dreigingsmodel/verslag.md`). Dit ADR legt vast hoe we ze oplossen, voor elke schrijvende handeling
op één melding.

Wat er nu in de code staat (stand `main` op 2026-11-13):

- [F] Elke use case op één melding draait in één transactie, in READ COMMITTED (de standaard van
  postgres). Hij leest eerst de stand en schrijft dan. Bijvoorbeeld `binnen` in
  `apps/api/src/wmo-melding/adapters/database/verslag-opslag.ts` r316-321.
- [F] Een handeling die maar één keer mag, rust op een unieke sleutel in de database:
  - verstrekken: `verslagversie_pk` op verslag en versie (migratie `0010-verslag.ts` r63); de use case
    kijkt eerst of er al een versie is (`verslag-verstrekken.ts` r69) en schrijft dan versie 1 (r77-78);
  - een correctie verwerken of niet overnemen: de primaire sleutel van `correctieafhandeling`
    (`0013-correctie.ts` r40); de use case kijkt eerst of er al een afhandeling is
    (`correctie-afhandelen.ts` r94);
  - een document vrijgeven: de primaire sleutel van `documentvrijgave` (`0014-document.ts` r46); de use
    case kijkt eerst (`documenten-consulent.ts` r218-221) en schrijft dan (r222);
  - een contactmoment registreren als melding: de primaire sleutel van `contactmomentmelding`
    (`0015-contactmoment.ts` r32); de use case kijkt eerst (`contactmoment.ts` r175) en schrijft dan
    (r188).
- [F] Na elkaar gaat dat goed: de tweede poging ziet de eerste en krijgt 409 met een auditregel. Echt
  tegelijk zien beide nog niets. De tweede loopt dan op de unieke sleutel: postgres geeft `23505`, en
  die komt als 500 bij de gebruiker (`apps/api/src/log/onverwachte-fout.filter.ts` r47). De transactie
  rolt terug, dus er komt geen auditregel. Dat botst met ADR-0020: elke weigering op een melding met een
  auditregel.
- [F] Twee verschillende correctieverzoeken bij hetzelfde verslag, tegelijk verwerkt, lezen dezelfde
  laatste versie en nemen allebei het volgende nummer (`correctie-afhandelen.ts` r104 en r118). De tweede
  loopt op `verslagversie_pk`: weer 500 zonder auditregel.
- [F] T5: de verslagroutes lezen de toewijzing in hun transactie zonder lock op de melding (`haalMelding`
  in `verslag-opslag.ts` r118-133). Herverdelen kan net na dat lezen committen. Dan gaat het schrijven
  van de vorige consulent nog door, met die consulent in de audit. Het venster is milliseconden.
- [F] Er is al een lock bij verdelen: een advisory lock per team voor de duur van de transactie
  (`verdeel-opslag.ts` r12-19; ADR-0027, punt "Gelijktijdig"). `select ... for update` op `team` kan
  niet, want de app-rol mag teams alleen lezen. Herverdelen en verdelen lezen de melding eerst zonder lock
  om het team te weten, nemen dan de team-lock en lezen opnieuw (`melding-herverdelen.ts` r69-72,
  `melding-verdelen.ts` r49-53). Overdragen neemt de team-lock en sorteert de meldingen (`werk-overdragen.ts`
  r71 en r87).
- [F] De app-rol heeft `UPDATE (status, toegewezen_aan)` op `melding` (`0007-ontvangsttijdstip.ts`
  r12-13). Op `contactmoment` en `contactmomentmelding` alleen `SELECT, INSERT` (`0015-contactmoment.ts`
  r12).
- [F] Een rij-lock (`for update`, `for no key update`, `for share`, `for key share`) vraagt in postgres
  het UPDATE-recht op minstens één kolom van de tabel (PostgreSQL-documentatie, SELECT, "The Locking
  Clause"). Op 2026-11-13 getoetst op een wegwerp-postgres met een rol met alleen
  `UPDATE (status, toegewezen_aan)`: `for no key update` op `melding` lukt; `for update` op een tabel
  zonder UPDATE-recht geeft `permission denied`.
- [F] `for update` blokkeert een insert in een tabel met een foreign key naar die rij, want de
  FK-controle neemt `for key share`. `for no key update` blokkeert dat niet (PostgreSQL-documentatie,
  "Explicit Locking", "Row-Level Locks"). Getoetst op dezelfde wegwerp-postgres: met `for update` op een
  melding wacht een insert in een tabel als `taak` tot de lock vrij is; met `for no key update` gaat hij
  meteen door. Twee keer `for no key update` op dezelfde melding: de tweede wacht, en
  `pg_blocking_pids` noemt de eerste.
- [F] `metNieuwePoging` probeert een transactie één keer opnieuw, maar alleen bij `BsnBestaatAl`
  (`apps/api/src/wmo-melding/application/zaakopslag.ts` r89-100). Die fout komt uit een `23505` op het BSN
  (`apps/api/src/personen/adapters/database/personen-opslag.ts` r15).
- [F] Een document gaat nu binnen de transactie naar de objectopslag (`documenten-consulent.ts` r124 en
  r135). ADR-0030 accepteert al dat bij een mislukte transactie een los object overblijft.
- [F] De kennisgever heeft een eigen advisory lock per bericht (`kennisgeving-opslag.ts` r95; ADR-0031).
  Die schrijft niet op een melding en valt buiten dit ADR.

## Opties

### Optie A: elke schrijvende transactie begint met een rij-lock op de melding (`for no key update`)

- Voor: lost T3 en T5 samen op. Na de lock leest READ COMMITTED de verse stand, dus de tweede ziet de
  eerste en weigert netjes, met een auditregel. [F]
- Voor: herverdelen en oppakken wijzigen dezelfde rij. Een `update` neemt zelf al dezelfde soort lock, dus
  ze wachten op elkaar zonder extra code. [F]
- Voor: geen nieuw recht en geen migratie; de app-rol heeft het UPDATE-recht al. [F]
- Voor: `for no key update` laat inserts met een foreign key naar de melding door, zoals een taak of een
  toewijzing. [F]
- Tegen: elke schrijver moet de lock nemen. Een vergeten lock valt niet vanzelf op; daarvoor zijn de tests
  hieronder. [P]
- Tegen: schrijvers op één melding wachten op elkaar. Dat is kort en zeldzaam: meestal werkt één consulent
  aan een melding. [A]

### Optie B: een advisory lock per melding

- Voor: werkt ook op tabellen zonder UPDATE-recht. [F]
- Tegen: een `update` op de melding (herverdelen, oppakken) neemt hem niet vanzelf. Iedere schrijver moet
  er zelf aan denken, ook herverdelen. Eén vergeten plek en T5 is terug. [P]
- Tegen: een tweede soort lock naast de team-lock, met een eigen naamruimte van sleutels. [P]

### Optie C: SERIALIZABLE

- Voor: postgres vindt de botsing zelf. [F]
- Tegen: de verliezer krijgt een serialisatiefout en moet opnieuw. Dat vraagt een nieuwe poging rond elke
  transactie. [F]
- Tegen: stopt T5 niet zonder meer: een consulent die leest en dan schrijft, en een teamleider die
  herverdeelt, kunnen in een volgorde vallen die serialiseerbaar is en toch de vorige consulent laat
  schrijven. [A]
- Tegen: zwaarder voor de database, ook voor transacties die nooit botsen. [P]

### Optie D: alleen `23505` vertalen naar 409

- Voor: klein; de unieke sleutels staan er al. [F]
- Tegen: lost T5 niet op, want daar botst geen sleutel. [F]
- Tegen: de auditregel moet dan na de mislukte transactie in een nieuwe transactie, met de vraag wat er
  in die tussentijd gebeurde. [P]

## Besluit

Optie A, met de regels hieronder. [P]

- **De lock.** Elke schrijvende transactie op één melding begint met
  `select ... from melding where id = $1 for no key update`. Niet `for update`, want dat blokkeert inserts
  met een foreign key naar de melding (zie Context). Dat geldt voor de consulent (verslag bijwerken,
  verstrekken, een correctie verwerken of niet overnemen, een document toevoegen of vrijgeven) en voor de
  inwoner (reageren, een correctie vragen, een persoonlijk plan). Na de lock leest de use case de toewijzing
  en de rest opnieuw. READ COMMITTED geeft dan de verse stand.
- **De tweede poging.** Die wacht op de eerste en ziet daarna wat de eerste deed. Ze geeft 409 (al
  verstrekt, al afgehandeld, al vrijgegeven) of 404 (na herverdelen geen toewijzing meer), altijd met een
  auditregel, zoals ADR-0020 vraagt.
- **Geen nieuw recht.** Het bestaande `UPDATE (status, toegewezen_aan)` op `melding` is genoeg. Tabellen
  zonder UPDATE-recht, zoals `team`, kunnen geen rij-lock krijgen; daarom houdt het team zijn advisory lock
  (ADR-0027).
- **Volgorde van locks.** Zo kan geen deadlock ontstaan:
  - team vóór melding: verdelen, herverdelen en overdragen nemen eerst de team-lock, dan de melding;
  - meerdere meldingen in één transactie: op volgorde van ID;
  - nooit een team-lock nemen terwijl je al een melding vasthoudt;
  - de lock is de eerste stap van de transactie. Alleen het lezen van het team, zonder lock, mag ervoor
    (zoals nu bij herverdelen).
- **Geen trage stap onder een lock.** Bij een document eerst de toegang en de invoer toetsen, dan de
  inhoud naar de objectopslag, buiten de lock. Dan de transactie: lock, de toegang opnieuw toetsen, en het
  document met de auditregel opslaan. Een los object bij een weigering accepteert ADR-0030 al.
- **Waar niets te vergrendelen is.** Een contactmoment registreren als melding raakt geen bestaande
  melding, en de app-rol mag `contactmoment` niet bijwerken. Daar vertaalt de opslag een `23505` op de
  primaire sleutel van `contactmomentmelding` naar een eigen fout. `metNieuwePoging` probeert dan één keer
  opnieuw, zoals nu bij `BsnBestaatAl`. De tweede poging ziet het contactmoment als geregistreerd en geeft
  409 met een auditregel.
- **Een `23505` ondanks de lock** is een fout in de code. Die blijft 500; we vertalen hem niet weg.
- **Toetsen.**
  - Integratietests die twee transacties echt laten botsen, zonder `pg_sleep`: de eerste neemt de lock en
    wacht; de test wacht tot `pg_blocking_pids` laat zien dat de tweede op de eerste wacht; dan gaat de
    eerste door. Per handeling: de tweede krijgt 409 of 404 met een auditregel, en er is één versie, één
    afhandeling of één vrijgave.
  - Een test voor T5: herverdelen terwijl de vorige consulent de lock wacht; die krijgt daarna 404 met een
    auditregel.
  - De geheugenopslag in de unittests weigert schrijven op een melding zonder dat de lock eerst is
    genomen. Zo valt een vergeten lock op in een unittest.
- **Bewust niet:** een advisory lock per melding (optie B), SERIALIZABLE (optie C) en alleen `23505`
  vertalen (optie D).

## Gevolgen

- Positief: een tweede poging tegelijk geeft 409 of 404 met een auditregel, net als na elkaar. T3 en T5
  zijn dicht. [P]
- Positief: twee correcties tegelijk krijgen elk een eigen versienummer; de tweede ziet de versie van de
  eerste. [P]
- Positief: geen migratie, geen nieuw recht, geen nieuwe dependency. [F]
- Negatief: elke nieuwe schrijvende use case op een melding moet de lock nemen. De geheugenopslag en de
  integratietests bewaken dat, maar alleen voor wat ze dekken. [P]
- Negatief: verandert de toegang tussen de eerste toets en de lock, dan blijft er een los object achter.
  Dat accepteert ADR-0030 al. [P]
- Negatief: wie lang op een lock wacht, wacht ook op de verbinding uit de pool. Een lock wordt alleen kort
  vastgehouden, want er staat geen trage stap onder. [A]
- [Q] Of een `lock_timeout` nodig is, en welke. Nu wacht de tweede zo lang als de eerste duurt.
- **Bouw**, in kleine PR's, elk met de tests hierboven:
  1. het verslag: verstrekken, verwerken, niet overnemen, bijwerken, en de routes van de inwoner;
  2. de documenten: toevoegen (uploaden vóór de transactie) en vrijgeven;
  3. het contactmoment: `23505` vertalen en één nieuwe poging;
  4. daarna het dreigingsmodel (T3, T5 en VS5 naar [F]) en een lesrecord.
  Stand 2026-11-14: 1 in #224, 2 in #223 (toevoegen en vrijgeven; het persoonlijk plan in #226), 3 in #222, 4 met LES-0015.
- Omkeerbaarheid: hoog. De lock zit in de opslag en de use cases; er verandert geen schema. Terug is de
  regel weghalen, met T3 en T5 weer open. [F]
