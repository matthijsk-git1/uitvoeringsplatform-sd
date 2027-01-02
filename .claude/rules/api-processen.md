---
paths:
  - "apps/api/src/kennisgever/**"
  - "apps/api/src/ketenverzender/**"
  - "apps/api/src/vernietiger/**"
  - "apps/api/src/betaler/**"
  - "apps/api/src/financieel-nagebootst/**"
  - "apps/api/src/objectopslag/**"
  - "apps/api/src/database/**"
  - "apps/api/**/*.integratie.test.ts"
  - "apps/api/package.json"
---

# Processen en commando's van de API

De API zelf en al haar routes: `docs/api/routes.md`. Voeg een nieuwe of gewijzigde route daar toe. In het proces van de API loopt ook elke vijf
minuten een ronde langs meldingen die na de ontvangst niet verdeeld werden (`wmo-melding/verdeelronde.ts`; ADR-0027, aanvulling 2026-12-25), en elke
`JEUGDVERZOEKEN_INTERVAL_SECONDEN` (standaard 60) een ronde die van de verzoeken van aanbieders zaken maakt (`jeugd/verzoekenronde.ts`; R-110 van jeugd, ADR-0058).

- `pnpm --filter @uitvoeringsplatform/api migreer`: migraties per gemeente als beheerrol
  (ADR-0012); leest `.env` (`DB_HOST`, `DB_PORT`, `GEMEENTEN`, `APP_<NAAM>_PASSWORD`,
  `POSTGRES_ADMIN_USER`, `POSTGRES_ADMIN_PASSWORD`); richt daarna per gemeente drie buckets in (de documenten, het vernietigingsregister en de documenten van Inkomen) met
  versiebeheer en Object Lock, met de sleutel beheer (`OBJECTOPSLAG_URL`, `OBJECTOPSLAG_BEHEER_PASSWORD`,
  ADR-0030). Na een nieuwe tabel of kolom ook
  `bash scripts/ci/test-volume.sh 160` (ongeveer tien seconden): die proef draait op geen enkele PR (LES-0036)
- `pnpm --filter @uitvoeringsplatform/api test:integratie`: integratietests tegen een
  draaiende database en Keycloak, met dezelfde variabelen plus `KEYCLOAK_URL`,
  `API_AUDIENCE`, `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` en `OBJECTOPSLAG_APP_<NAAM>_PASSWORD` en `OBJECTOPSLAG_INKOMEN_<NAAM>_PASSWORD`
  in de omgeving, het wachtwoord van elke databaserol uit `infra/compose/init/rollen-per-gemeente.txt` (`<ROL>_<NAAM>_PASSWORD`,
  dus ook `TEAMBEHEER_`, `KETENVERZENDER_` en `VERNIETIGER_`), en voor de mail `SMTP_HOST`, `SMTP_PORT` en
  `MAILPIT_URL` (de HTTP-API van Mailpit); vereist de testclient
- `pnpm --filter @uitvoeringsplatform/api kennisgever`: de kennisgever na `pnpm build` (ADR-0031): elke
  `KENNISGEVER_INTERVAL_SECONDEN` (standaard 60) per gemeente de berichten die aan de beurt zijn, als de rol
  `kennisgever_<gemeente>` (`KENNISGEVER_<NAAM>_PASSWORD`); mail via `SMTP_HOST` en `SMTP_PORT`, met TLS tenzij
  `SMTP_TLS=nee`; de link naar het bericht zelf uit `PORTAAL_URL`, en vanaf 2027-01-01 per soort bericht wat het is, wat het betekent en de termijn (Awb 2:10 lid 2; migratie 0024, en 0025 voor het bericht bij het verslag); optioneel `MAIL_AFZENDER`. Stopt netjes bij SIGTERM. In het
  cluster een eigen Deployment met het image van de API, met `KENNISGEVER_HARTSLAG` en een exec-probe
  (`dist/kennisgever/probe.js`) op die hartslag (ADR-0031, aanvulling 2026-12-05). Ook de berichten van Jeugd: vlak voor elke poging toetst ze
  het gezag opnieuw, dus ze start niet zonder `GEZAGSBRON=nagebootst`; de mail noemt het kind, het nummer en Jeugd niet (ADR-0031, aanvulling
  2026-12-22)
- `pnpm --filter @uitvoeringsplatform/api ketenverzender`: de ketenverzender na `pnpm build` (ADR-0038, optie 4A): elke
  `KETENVERZENDER_INTERVAL_SECONDEN` (standaard 60) per gemeente de berichten uit de uitgaande wachtrij aanbieden en de
  retourberichten verwerken, als de rol `ketenverzender_<gemeente>` (`KETENVERZENDER_<NAAM>_PASSWORD`). De keten is
  nagebootst in het proces zelf (optie 5A): er gaat niets naar buiten. Zonder aanwijzing neemt ze elk geldig bericht aan
  en keurt ze het goed; een rij in `nagebootste_keten_aanwijzing` (alleen de beheerrol schrijft; migratie 0033) laat ze
  de berichten van één aanvraag `afkeuren`, `geen antwoord` geven of een `transportfout` geven. Na een transportfout
  opnieuw na `KETENVERZENDER_OPNIEUW_NA_SECONDEN` (standaard 300). Elke poging en elk retourbericht een rij en een
  auditregel met de actor `ketenverzender` en het doel `levering door aanbieder`. Keurt de aanbieder af, of blijft het
  retourbericht uit tot na de retourtermijn (drie werkdagen na de dag van verzenden, R-032), dan maakt de verzender een
  taak `retourbericht` bij de melding, hoogstens één per bericht (migratie 0034). Is een bericht na die termijn, gerekend
  vanaf zijn dagtekening, nog door geen keten aangenomen (alleen transportfouten), dan een taak met de aanleiding
  `niet verzonden` (migratie 0042); opnieuw versturen kan vanuit die taak niet (409), afhandelen met een reden wel. Leest de XSD's bij de start (eerst
  `bash scripts/ci/iwmo-xsd.sh` en `bash scripts/ci/ijw-xsd.sh`). Verzendt ook de toewijzingen van Jeugd (JW301, R-044 en R-045 van
  jeugd, ADR-0044; eigen wachtrij, migratie 0052, doel `jeugdhulp laten leveren`): vlak voor elke poging toetst ze het gezag opnieuw,
  dus ze start niet zonder `GEZAGSBRON=nagebootst`; mag het niet, dan blijft het bericht liggen met een taak die de reden noemt. Ontvangt ook de verzoeken van aanbieders na
  een verwijzing (JW315, R-110 van jeugd, ADR-0058) uit `nagebootst_verzoekbericht` (alleen de beheerrol zet er iets in; migratie 0137) en zet er een JW316 tegenover. Stopt netjes bij SIGTERM; optioneel `KETENVERZENDER_HARTSLAG` met de probe
  `dist/ketenverzender/probe.js`. In het cluster een eigen Deployment met het image van de API, alleen naar postgres
  (ADR-0038, aanvulling C7)
- `pnpm --filter @uitvoeringsplatform/api betaler`: het betaalproces van Inkomen na `pnpm build` (R-069 van inkomen, ADR-0049): elke `BETALER_INTERVAL_SECONDEN`
  (standaard 60) per gemeente de vrijgegeven betaalopdrachten, als de rol `betaler_<gemeente>` (`BETALER_<NAAM>_PASSWORD`; migratie 0103). Start alleen met
  `FINANCIEEL_SYSTEEM=nagebootst` en `FINANCIEEL_SYSTEEM_URL`. Vraagt eerst na, legt dan de poging vast en biedt dan pas aan; zonder antwoord blijft de opdracht `onbekend`
  en gaat ze nooit vanzelf nog een keer. Vraagt een aangeboden opdracht elke `BETALER_NAVRAAG_NA_SECONDEN` (standaard 3600) na, tot dertig dagen na de uitvoering.
  Zonder antwoord van het systeem stopt de ronde voor die gemeente. De log noemt gemeenten, aantallen en kenmerken, nooit een naam, rekeningnummer of bedrag. Stopt
  netjes bij SIGTERM; optioneel `BETALER_HARTSLAG` met de probe `dist/betaler/probe.js`. In het cluster een eigen Deployment, alleen naar
  postgres en het nagebootste financiële systeem
- `pnpm --filter @uitvoeringsplatform/api financieel-nagebootst`: het nagebootste financiële systeem (ADR-0049, optie 5A), op `FINANCIEEL_NAGEBOOTST_HOST` en `_PORT`
  (standaard 127.0.0.1:3004), met een eigen database en rol `financieel_nagebootst` (`FINANCIEEL_NAGEBOOTST_PASSWORD`). Eerst `... financieel-nagebootst:inrichten`,
  als beheerrol: maakt die database, voor zover ze er nog niet is. Voert een opdracht uit na `FINANCIEEL_NAGEBOOTST_UITVOEREN_NA_SECONDEN` (standaard 5). Een rij in
  de tabel `aanwijzing` van die database (alleen de beheerrol schrijft) laat het bij één kenmerk iets anders doen: `src/financieel-nagebootst/gedrag.ts`
- `pnpm --filter @uitvoeringsplatform/api inrichten <gemeente> <bestand.json> [--voer-uit]`: richt een gemeente in uit een bestand, na
  `pnpm build` en de migraties (R-050; ADR-0051, aanvulling 2026-12-25; geen route), als beheerrol. Het bestand bevat de hele inrichting en de
  teams (`infra/inrichting/polderveen.json` is het voorbeeld, met een verzonnen gemeente); een pad geldt vanaf de map waar je het typt. Eerst de
  controle van het bestand, dan het verschil met de database. Zonder `--voer-uit` een proef in een transactie die alleen leest. Voegt toe en
  wijzigt in één transactie, en haalt nooit iets weg. Wat de gemeente zelf beheert (de ondertekening, het aanbod, de naam van een team en het team voor
  nieuwe zaken; ADR-0052) vult het alleen als er nog niets staat; een verschil meldt het. In een noodgeval zet `--ook-wat-de-gemeente-beheert` het wel goed. Exit 2: de opdracht of het bestand klopt niet; exit 1: het kan niet of brak af. In
  beide gevallen is er niets veranderd. Nog niet in het cluster
- `pnpm --filter @uitvoeringsplatform/api normen <bestand.json> [--voer-uit]`: zet de landelijke bedragen van Inkomen uit `infra/normen/inkomen.json`
  in elke gemeente van `GEMEENTEN`, na de migraties en als beheerrol (ADR-0048; geen route). Zonder `--voer-uit` een proef. Voegt alleen toe: een ander
  bedrag voor dezelfde periode is een correctie, en de laatste telt. Toont ook wat er de komende dertig dagen afloopt, ook van het beleid van
  de gemeente, want zonder bedrag wordt er niet gerekend. Het beleid zelf staat in het inrichtingsbestand (`inrichten`). Een nieuw bedrag is een
  pull request met een bron uit het bronregister. Exit 1: bij minstens één gemeente mislukt, en daar is niets veranderd; exit 2: de opdracht of
  het bestand klopt niet. Nog niet in het cluster
- `pnpm --filter @uitvoeringsplatform/api wijken <gemeente> <adressen.csv> <wijken.csv> <peildatum> [--voer-uit]`: leest de tabel van het CBS met per
  postcode en huisnummer de wijk en de buurt (R-081, B-108; geen route) in de database van één gemeente, na de migraties en na `inrichten`, als beheerrol.
  Haal de zip bij het CBS op en pak haar uit; `infra/wijken/` is een verzonnen voorbeeld. Alleen de adressen met de gemeentecode van de gemeente komen erin. De
  peildatum staat bij het bestand op de site van het CBS, en het jaar moet kloppen met de kop. Zonder `--voer-uit` een proef. Een nieuwe tabel vervangt de vorige in één
  transactie; een oudere weigert het. Geldt voor meldingen die daarna binnenkomen. Exit 2: de opdracht of een bestand klopt niet, of de tabel is ouder; exit 1: het kan niet
  of brak af. In beide gevallen is er niets veranderd. Nog niet in het cluster
- `pnpm --filter @uitvoeringsplatform/api narekenen`: rekent in elke gemeente van `GEMEENTEN` elke bewaarde berekening van bijzondere bijstand opnieuw
  uit en vergelijkt alles (R-067 van inkomen, ADR-0048; geen route), met de rol `inkomen_<gemeente>`. Verandert geen berekening. Toont aantallen, en bij een verschil
  het ID van de berekening, met een auditregel; nooit een bedrag. Draai het na een wijziging van de rekenregels en na een herstel. Exit 1: een verschil, of
  in minstens één gemeente mislukt; exit 2: er staat een argument bij. Nog niet in het cluster
- `pnpm --filter @uitvoeringsplatform/api rollen [--voer-uit]`: voegt in elke gemeente van `GEMEENTEN` de databaserollen toe die nog ontbreken
  (ADR-0050; geen route), als beheerrol en met de wachtwoorden uit de omgeving. Zonder `--voer-uit` een proef. Laat staan wat er is,
  ook een wachtwoord, en haalt nooit iets weg. Daarna pas de migratie met de rechten van de rol. Exit 1: bij minstens één gemeente mislukt, en
  daar is niets veranderd; exit 2: de opdracht klopt niet. Nog niet in het cluster
- `pnpm --filter @uitvoeringsplatform/api vernietig <gemeente> [--voer-uit] [--zaak=<nummer> ...]`: het beheercommando
  dat vernietigt, na `pnpm build` (R-036, ADR-0041; geen route, geen Deployment): voor één gemeente, als de rol
  `vernietiger_<gemeente>` (alleen `VERNIETIGER_<NAAM>_PASSWORD` van die gemeente; migratie 0039 geeft de rol het recht
  om de rijen van een zaak te verwijderen en alleen de kolommen te lezen die ze nodig heeft). Zonder `--voer-uit` een
  proef: ze verandert niets en schrijft per bekeken zaak een auditregel `raadplegen`. Per zaak een transactie: eerst
  de lock, dan opnieuw toetsen op de echte klok (op de lijst, akkoord, akkoord niet vervallen), dan de verklaring, de
  auditregel `vernietigen` (actortype `beheer`, doel `bewaartermijn bewaken`), de sleutels van de objecten in
  `te_vernietigen_object` en het verwijderen; de persoon gaat mee als niets meer naar hem wijst. Anders een auditregel
  `vernietigen geweigerd` (de reden in de uitvoer) of `vernietigen bezet`. Hoogstens 500 zaken per run; de uitvoer telt
  en noemt nummers van zaken, geen namen. Een fout in de opdracht of een onbekende gemeente: exit 2, niets gedaan.
  Daarna de objectopslag (optie 4A): van elke verklaring zonder het tijdstip "objecten verwijderd" elke versie en elke
  delete-marker van elk object, met de sleutel beheer (`OBJECTOPSLAG_URL`, `OBJECTOPSLAG_BEHEER_PASSWORD`; met
  `--voer-uit` zonder die sleutel exit 2 en niets gedaan), dan het tijdstip en een auditregel `objecten vernietigen`;
  blijft er een object staan, dan exit 1 en maakt een volgende run het af (ADR-0030, aanvulling 2026-12-21). Vóór en
  na een echte run schrijft het commando het vernietigingsregister (`register-<gemeente>`; ADR-0041, aanvulling 2026-12-24):
  lukt het vooraf niet, of kent het register zaken die de database niet kent, dan exit 1 en niets vernietigd. Dezelfde
  run doet na de Wmo ook de dossiers bijzondere bijstand (R-073 van inkomen; migratie 0114; doel `bewaartermijn inkomen
  bewaken`; de bucket van Inkomen); breekt één domein af, dan gaat het andere door en is het exit 1. Een nieuwe tabel onder
  `inkomensaanvraag` hoort in `VERWIJDEREN` van een nieuwe migratie en in `vernietig-opslag.ts` van inkomen. Nooit
  tegen iets buiten de lokale omgeving
