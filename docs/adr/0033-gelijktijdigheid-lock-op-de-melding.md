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
- Een `lock_timeout`: zie de aanvulling van 2026-11-14 hieronder (besloten).
- **Bouw**, in kleine PR's, elk met de tests hierboven:
  1. het verslag: verstrekken, verwerken, niet overnemen, bijwerken, en de routes van de inwoner;
  2. de documenten: toevoegen (uploaden vóór de transactie) en vrijgeven;
  3. het contactmoment: `23505` vertalen en één nieuwe poging;
  4. daarna het dreigingsmodel (T3, T5 en VS5 naar [F]) en een lesrecord.
  Stand 2026-11-14: 1 in #224, 2 in #223 (toevoegen en vrijgeven; het persoonlijk plan in #226), 3 in #222, 4 met LES-0015.
- Omkeerbaarheid: hoog. De lock zit in de opslag en de use cases; er verandert geen schema. Terug is de
  regel weghalen, met T3 en T5 weer open. [F]

## Aanvulling (2026-11-14): een `lock_timeout` van 5 seconden

- Status: besloten (Matthijs, 2026-11-14).

### Aanleiding

Het besluit liet open of een `lock_timeout` nodig is. Nu wacht een tweede verzoek zo lang als het eerste
duurt. Een lock wordt kort vastgehouden, want er staat geen trage stap onder (zie Gevolgen). Maar blijft een
transactie toch hangen, bijvoorbeeld door een fout in de code of een beheerder met een open `psql`, dan wacht
elk volgend verzoek op die melding of dat team. Elk wachtend verzoek houdt een verbinding uit de pool vast. De
pool heeft er 5 per gemeente (`maakPool` in `apps/api/src/gemeente/gemeente-databases.ts` r34). Na 5
wachtende verzoeken wacht de hele gemeente, ook wie alleen wil lezen.

### Feiten

- [F] `lock_timeout` breekt een statement af dat langer dan de ingestelde tijd op een lock wacht. Postgres
  geeft dan SQLSTATE `55P03` (`lock_not_available`) (PostgreSQL-documentatie, "Client Connection Defaults",
  `lock_timeout`; "PostgreSQL Error Codes"). Daarna is de hele transactie afgebroken (`25P02` op elk volgend
  statement); er wordt niets geschreven.
- [F] Getoetst op 2026-11-14 op een wegwerp-postgres 16, met `lock_timeout` als startoptie van de verbinding
  (`-c lock_timeout=2000`) en een rol met alleen `SELECT` en `UPDATE (status)`: terwijl een andere transactie
  de lock vasthoudt, geeft zowel `select ... for no key update` op de melding als `pg_advisory_xact_lock` (de
  lock van het team, ADR-0027) na 2,0 seconden `55P03`.
- [F] `pg` (in `apps/api/package.json`) kent de optie `options` van een verbinding; die gaat als startoptie
  naar postgres, net als `PGOPTIONS`.
- [F] Alle databaseverbindingen van de API en de kennisgever komen uit `maakPool`.

### Voorstel

- **Waar.** `maakPool` geeft elke verbinding `options: '-c lock_timeout=<ms>'`. Eén plek, ook voor
  toekomstige use cases; geen code per transactie. Standaard 5000 ms; `DB_LOCK_TIMEOUT_MS` overschrijft dat
  (de integratietests zetten een korte waarde). [P]
- **Waarom 5 seconden.** Een lock duurt zonder trage stap milliseconden. 5 seconden is ruim genoeg voor een
  drukke database en kort genoeg om de pool niet lang vast te houden. [A] Er is geen meting; de waarde is een
  schatting en kan via de variabele omhoog of omlaag.
- **Wat de gebruiker krijgt.** De opslag vertaalt `55P03` naar een eigen fout, `MeldingBezet`. De API geeft
  503 met `Retry-After: 2`. Niet 409: er is niets fout aan het verzoek, het kan zo opnieuw. Werkplek en
  portaal tonen "Even bezet, probeer het zo opnieuw". Geen automatische nieuwe poging in de API: dat zou de
  pool juist langer vasthouden. [P]
- **De auditregel.** Bij `MeldingBezet` schrijft de use case in een nieuwe transactie een auditregel
  `<handeling> bezet`, met de actor, de melding en het doel. Reden: een deel van de use cases leest al vóór de
  lock (de toegang bij een document, het team bij herverdelen). Zo blijft ook die raadpleging zichtbaar, en
  geldt "elke weigering op een melding met een auditregel" (ADR-0020) ook hier. De auditregel neemt geen lock
  op de melding, dus hij wacht niet op de transactie die de lock vasthoudt. Lukt ook die niet, dan 500 en een
  regel in de log, zoals bij elke databasefout. [P]
- **Waar het nog meer geldt.** Het geldt voor elke lock, ook voor de team-lock bij verdelen, herverdelen en
  overdragen. Bijgesteld op 2026-11-14 (Matthijs), na de bouw:
  - Verdelen na een melding uit het portaal: [F] dat loopt al ná de transactie van de melding, in een eigen
    transactie (`verdelen-na-ontvangst.ts`; ADR-0027: "mislukt het, dan blijft de melding staan"). Stuit verdelen
    op een lock, dan blijft de melding staan, krijgt de inwoner de ontvangstbevestiging en staat er een regel in de
    log; de melding blijft onverdeeld in het team. Geen 503 en geen auditregel: een 503 na het opslaan zou bij een
    nieuwe poging een tweede melding geven. [F]
  - Migraties en het herstel: [F] `migreer` maakt zijn verbinding ook met `maakPool`, dus een migratie krijgt
    dezelfde grens. Een migratie die langer dan 5 seconden op een lock wacht, faalt met `55P03`; die migratie is dan niet
    uitgevoerd en `migreer` stopt met een fout. Daarna opnieuw draaien. Bewust zo: een migratie die op een lock wacht, laat anders
    elk ander verzoek achter zich wachten. Het herstel (ADR-0021, #235) meldt bij `55P03` "database bezet,
    probeer opnieuw". [P]
  - De kennisgever: een ronde die op een lock stuit, faalt en de volgende ronde probeert het opnieuw
    (`kennisgever` logt "ronde mislukt"). [F]
  - Het contactmoment vertaalt `55P03` nog niet; daar blijft het een 500. [F] Bijgewerkt 2026-12-05: zie de aanvulling
    van 2026-12-05 hieronder. Werkplek en portaal tonen nog geen
    eigen tekst bij een 503. [F] Bijgewerkt 2026-12-03 (#290 punt 2): de werkplek toont "even bezet" bij
    herverdelen, overdragen, documenten, het concept van het verslag opslaan, verstrekken en een correctie
    afhandelen (de uitkomst `bezet` in de bff-modules van de werkplek), en ook bij het contactmoment, al geeft de
    API daar nog 500 (tot de aanvulling van 2026-12-05). Het portaal toont nog geen eigen tekst bij een 503, ook niet bij reageren, een correctie
    vragen en het persoonlijk plan, waar de API wel 503 kan geven. [F]
    Besluit Matthijs 2026-12-04 (#290 punt 2): het portaal krijgt een tekst bij een 503, zoals de werkplek. [F]
    Gebouwd bij reageren, een correctie vragen en het persoonlijk plan, de drie routes van het portaal die een lock
    nemen: "Uw melding is even bezet", wat niet gelukt is, en wanneer het opnieuw kan uit `Retry-After`
    (`bezetTekst` in `apps/portaal/src/bff.ts`; de tests onder "even bezet (503)" in `VerslagScherm.test.tsx` en
    `ZaakScherm.test.tsx`, sinds spoor 7 een testbestand per scherm). De invoer blijft staan. [F] Bijgewerkt
    2026-12-06 (spoor 7, stap 5): ook bij melden, waar de API sinds de aanvulling van 2026-12-05 een 503 met
    `Retry-After` geeft. Daar is nog geen melding, dus is niet de melding bezet maar het portaal: "Het portaal is even
    bezet. Uw melding is niet verstuurd; probeer het over 2 seconden opnieuw." De hulpvraag en de keuze voor berichten
    blijven staan (`MeldenScherm.test.tsx`; in het schermenboek `melden--versturen-bezet`). [F]
- **Bewust niet.** `statement_timeout`: dat breekt ook een trage, maar geldige query af; voor de PoC niet
  nodig. Bijgewerkt 2026-12-25: voor de API nu wel, zie de aanvulling van die datum hieronder. Een `lock_timeout` per transactie (`set local`): dat moet elke use case zelf doen en wordt vergeten.
- **Toetsen (eerst rood).**
  - Unit: de geheugenopslag kan een lock als bezet melden; de use case geeft `MeldingBezet` en schrijft een
    auditregel `... bezet`; de controller geeft 503 met `Retry-After`.
  - Integratie, tegen postgres, met `DB_LOCK_TIMEOUT_MS=200`: transactie A houdt de lock vast; B wacht en
    krijgt na ongeveer 200 ms 503 met één auditregel `... bezet`; er is niets geschreven. Eén geval met de
    rij-lock (verstrekken) en één met de team-lock (herverdelen).
  - Unit van `maakPool`: de optie `options` staat erin, ook met de variabele.

### Gevolgen

- Positief: een hangende transactie houdt hoogstens 5 seconden per verzoek een verbinding vast; de rest van
  de gemeente blijft werken. [P]
- Negatief: bij een zeer drukke melding kan een geldig verzoek 503 krijgen en moet de gebruiker het opnieuw
  doen. [A] In de PoC werkt één consulent per melding.
- Raakt ADR-0020 (een 503 met een auditregel naast 404, 409 en 422) en ADR-0027 (de team-lock krijgt
  dezelfde grens). Geen migratie, geen nieuw recht, geen nieuwe dependency.
- Omkeerbaarheid: hoog. De optie uit `maakPool` halen. [F]

## Aanvulling (2026-12-05): de zaakopslag bij een lock

- Status: besloten (Matthijs, 2026-12-05: besluit 2 in `docs/ontwerp/plan-vervolg-in-sporen.md`).

### Aanleiding

- [F] De zaakopslag (`apps/api/src/wmo-melding/adapters/database/zaak-opslag.ts`) vertaalde `55P03` niet. Registreren
  als melding, een contactmoment vastleggen en melden in het portaal gaven bij een lock een 500 zonder auditregel.
- [F] Ook daar kan een statement op een lock wachten, al vergrendelt geen van de drie een melding: een unieke sleutel
  wacht op een andere transactie die dezelfde waarde invoegt (een persoon met hetzelfde BSN, `contactmomentmelding`),
  en een vreemde sleutel wacht op een lock op de rij waarnaar hij wijst (de persoon bij een contactmoment). Getoetst op
  postgres in `zaak-bezet.integratie.test.ts`.

### Besluit

- **Waar.** `ZaakOpslag.binnen` gebruikt `vertaalLockTimeout` uit `lock-timeout.ts`, de ene plek die `55P03`
  vertaalt. De API geeft dan 503 met `Retry-After`, zoals bij elke `MeldingBezet`. [F]
- **De auditregel**, via `metAuditBijBezet`, in een nieuwe transactie, in de vorm van de bestaande weigering bij die
  handeling (besluit 2). Er is bij vastleggen en melden nog geen object: de regel noemt het ID dat het niet werd. [F]
  - registreren als melding: `registreren als melding bezet` op het contactmoment, doel `melding ontvangen`;
  - een contactmoment vastleggen: `contactmoment vastleggen bezet` op het nieuwe ID, doel `contact vastleggen`. Alleen
    met een BSN, net als `contactmoment vastleggen geweigerd`: een anoniem contactmoment heeft geen persoonsgegevens
    (R-019, GC-033) en krijgt ook bij een 503 geen auditregel;
  - melden in het portaal: `melding indienen bezet` op het ID dat geen melding werd, met de inlog als actor
    (`actorVanInwoner`), zoals `melding indienen geweigerd`, doel `melden`.
- **Geen nieuwe poging.** `metNieuwePoging` probeert alleen opnieuw bij een botsing op een unieke sleutel
  (`BsnBestaatAl`, `ContactmomentTegelijkGeregistreerd`), niet bij `MeldingBezet`, zoals hierboven. [F]
- **Geen verdelen.** Na een 503 is er geen melding, dus ook geen verdelen na ontvangst. [F]
- **Bewust niet.** Een specificatie voor de 503: techniek, geborgd in de tests (besluit 8). [F]

### Toetsen

- Unit (`bezet.test.ts`): de geheugenopslag kan "bezet" nabootsen (`bezet = true`); per handeling `MeldingBezet`,
  precies de auditregel hierboven en niets geschreven; anoniem geen auditregel. [F]
- Integratie (`zaak-bezet.integratie.test.ts`): transactie A van de beheerrol houdt de lock vast, B is de use case met
  de echte adapter en een `lock_timeout` van 1 seconde. De test ziet aan `pg_blocking_pids` dat B op A wacht
  (LES-0015). Drie gevallen: registreren (A registreert hetzelfde contactmoment), vastleggen met een BSN (A houdt de
  persoon vast met `for update`) en melden (A voegt een persoon met hetzelfde BSN toe). [F]

### Gevolgen

- [F] De werkplek toonde bij het contactmoment al "even bezet" bij een 503; nu geeft de API die ook.
- [F] Het portaal toont bij melden nog geen eigen tekst bij een 503 (`bezetTekst` staat alleen bij reageren, een
  correctie vragen en het persoonlijk plan); de inwoner ziet de algemene foutmelding en de invoer blijft staan. Een
  eigen tekst daar is werk voor het portaal, niet voor dit spoor. Bijgewerkt 2026-12-06: gebouwd in spoor 7, stap 5; zie de
  bijgewerkte regel bij werkplek en portaal hierboven. [F]
- Omkeerbaarheid: hoog. `vertaalLockTimeout` uit `ZaakOpslag.binnen` halen geeft weer een 500. [F]

## Aanvulling (2026-12-10): de aanvraag neemt dezelfde lock (ADR-0037)

- [F] Aanvragen en een aanvraag registreren nemen als eerste stap de lock op de melding (`vergrendelMelding` in de
  poort van `wmo-melding`, `for no key update`) en toetsen daarna. Twee aanvragen tegelijk: de tweede wacht, ziet de
  eerste en krijgt 409 met een auditregel; de unieke sleutel op `aanvraag.melding` is het vangnet.
- [F] Wacht een verzoek te lang: 503 met `Retry-After` en de auditregel `aanvragen bezet` of
  `aanvraag registreren bezet`. Getest met twee echte transacties en `pg_blocking_pids` in
  `apps/api/src/wmo-aanvraag/aanvraag.integratie.test.ts`; de geheugenopslag weigert schrijven zonder lock.

## Aanvulling (2026-12-25): een query van de API stopt na dertig seconden (AUD-049)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "storingen zien, sterker inloggen en zwaarder testen", punt 3.

### Aanleiding

- [F] `lock_timeout` begrenst alleen het wachten op een lock. Een query die zelf lang rekent, houdt haar verbinding vast tot ze klaar is. De BFF
  geeft na 10 seconden een 504, maar de query loopt dan door (ADR-0030, aanvulling 2026-12-04).
- [F] Een pool heeft vijf verbindingen per gemeente. Vijf trage queries houden een gemeente dus tegen, ook voor wie alleen wil lezen.
- [F] `statement_timeout` stopt een statement dat langer duurt dan de ingestelde tijd, en geeft SQLSTATE `57014` (`query_canceled`)
  (PostgreSQL-documentatie, "Client Connection Defaults" en "PostgreSQL Error Codes").

### Besluit

- **Waar.** `databasesVanDeApi` geeft elke verbinding van de API ook `statement_timeout` als startoptie, voor de app-rol en voor de rol van het
  beheer. Een test leest de modules van de API en faalt als er een zonder deze grens verbindingen maakt. [F]
- **Dertig seconden.** [A] Een keuze, geen gemeten waarde. `DB_STATEMENT_TIMEOUT_MS` overschrijft haar; 0 (geen grens) wordt geweigerd.
- **Waar niet.** Migraties, een herstel en het vernietigen: die mogen lang duren. Ook niet bij de kennisgever en de ketenverzender: die draaien
  buiten de API, elk met eigen verbindingen, en vielen buiten het voorstel. [P]
- **Wat de gebruiker krijgt.** 503 met "Even bezet, probeer het zo opnieuw", zoals bij een lock, maar met `Retry-After: 30`: dezelfde trage query
  meteen nog eens houdt de volgende verbinding bezet. [P]
- **Wat de gebruiker meestal ziet.** [F] De BFF wacht op bijna elke route maar 10 seconden, dus daar staat dan al dat er geen antwoord kwam (504).
  Alleen bij een document toevoegen en een persoonlijk plan indienen wacht hij 45 seconden, en ziet de gebruiker de 503. De winst zit in de
  verbinding die vrijkomt, niet in de melding.
- **Geen auditregel**, zoals bij elke andere databasefout: de transactie is teruggedraaid, en er is niets gewijzigd of geweigerd. Wel een regel in
  de log met de gemeente en de route, als fout. [P]
- **Stopt een beheerder een query met de hand**, dan geeft postgres dezelfde code en krijgt de gebruiker hetzelfde antwoord. [F]

### Toetsen

- Unit: de startoptie en de variabele (`gemeente-databases.test.ts`), en het antwoord met de logregel (`onverwachte-fout.filter.test.ts`).
- Integratie (`trage-query.integratie.test.ts`): met een grens van 200 ms stopt postgres zes trage queries tegelijk, en daarna werkt de pool weer.
  De verbindingen buiten de API hebben geen grens.

### Gevolgen

- Positief: één trage query houdt een verbinding hoogstens dertig seconden vast. [F]
- Negatief: een geldige query die langer duurt, kan niet meer via de API. De wekelijkse test met veel gegevens (AUD-051) moet laten zien of er zo een
  is. [A]
- De grens geldt per query. Een transactie met veel korte queries kan langer duren. [F]
- Omkeerbaarheid: hoog. De optie uit `databasesVanDeApi` halen. [F]
