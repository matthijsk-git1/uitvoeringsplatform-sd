# ADR-0038: De toewijzing door de systeemactor en de uitgaande wachtrij

- Status: besloten
- Datum: 2026-12-10
- Beslisser: Matthijs, 2026-12-10 ("Akkoord op alle 3", op de samenvatting van de drie ADR's met hun open punten). De bouw is fase C van
  `docs/ontwerp/plan-stap-8-en-9.md`.

## Context

[F] Stap 9 van de walking skeleton: na een toekennende beschikking in natura gaat één toewijzing (WMO301) naar een
nagebootste aanbieder, en het retourbericht (WMO302) wordt verwerkt. De regels staan in
`docs/context/wmo-aanvraag/regels.md` (R-031 tot en met R-033), de besluiten in `besluiten-briefing-e.md` (K1 tot en
met K9) en in het plan (PL8: een eigen proces zoals de kennisgever, met de keten als adapter).

[F] Wat er al ligt en hier meespeelt:

- De kennisgever (ADR-0031): een eigen proces met het image van de API, een eigen databaserol per gemeente met alleen
  de rechten die het nodig heeft, pogingen als rijen, een slot per bericht, een hartslag met een exec-probe, en een
  eigen NetworkPolicy.
- De systeemactor heeft de doelen `persoon koppelen`, `werk verdelen` en `kennisgeving sturen`; `levering door
  aanbieder` bestaat en hoort nu bij geen rol (R-005, P6).
- Taken met een afgeleide eigenaar (ADR-0029); de lock op de melding (ADR-0033).
- [F] B-002: de berichtidentificatie is uniek per berichtsoort voor de verzender (TR056); een toewijzingsnummer is
  uniek per gemeente per domein, hoogstens negen cijfers (TR332, OP275); opnieuw versturen houdt het nummer (IV066);
  de dagtekening ligt niet in de toekomst (TR135).
- [F] Na bekendmaken is de melding `afgerond` (R-030) en uit de werkvoorraad.

[P] Dit ADR beslist: het doel bij de systeemactor, waar de wachtrij staat en wanneer ze gevuld wordt, wie de XML
maakt, wie verstuurt, de sleutels, de nagebootste keten, en de taak bij een afgeronde melding. De bibliotheek voor XML
staat in ADR-0039.

## Opties

### 1. Het doel bij de systeemactor

- **A. `levering door aanbieder` komt bij de systeemactor in `rol-doel.ts` (R-005).** De systeemactor heet in de audit
  `ketenverzender`, zoals `kennisgever`. [P]
  - Voor: het doel en de grondslag bestaan (B-001 art. 5.2.1 lid 1 en lid 2 onder a; art. 5.1.1 lid 6).
  - Tegen: geen; een token met de rol `systeem` blijft ongeldig.
- B. Een medewerker stuurt de toewijzing met een knop.
  - Tegen: besloten is K1, optie B: de systeemactor, meteen na bekendmaking.

### 2. Waar de wachtrij staat en wanneer ze gevuld wordt

- **A. In de gemeentedatabase, geschreven in de transactie van het bekendmaken (een "outbox").** [P]
  - Tabellen, alle alleen toevoegen:

    | Tabel | Een rij is | Sleutel |
    | --- | --- | --- |
    | `toewijzing` | De opdracht aan de aanbieder voor één beschikking: aanbieder, product, toewijzingsnummer, de datums en de omvang | Uniek op de beschikking; het toewijzingsnummer uniek, uit een reeks van de gemeente |
    | `uitgaand_bericht` | Eén bericht voor één toewijzing: berichtsoort, berichtidentificatie, de XML als momentopname, tijdstip | Uniek op (berichtsoort, berichtidentificatie); de identificatie uit een reeks van de gemeente |
    | `verzendpoging` | Eén poging om een bericht aan te bieden: tijdstip en uitkomst (`aangenomen`, `transportfout`) | Hoogstens één `aangenomen` per bericht |
    | `retourbericht` | Het ontvangen retourbericht bij één uitgaand bericht: uitkomst (`goedgekeurd`, `afgekeurd`), de retourcodes, tijdstip | Uniek op het uitgaande bericht (IV028: precies één) |

  - De stand van een bericht wordt afgeleid: zonder poging "te versturen"; `aangenomen` zonder retourbericht "wacht op
    retour"; daarna "goedgekeurd" of "afgekeurd". De retourtermijn (R-032) rekent vanaf de dag van de poging
    `aangenomen`.
  - Voor: de beschikking en de opdracht om te versturen slagen of mislukken samen; er gaat nooit iets uit zonder
    bekendmaking en er blijft nooit een bekendmaking zonder opdracht. De wachtrij gaat mee in back-up en herstel.
  - Tegen: na een herstel uit een oudere back-up kan een bericht dat al weg was opnieuw "te versturen" lijken. [P]
    `herstel.sh` meldt zulke berichten, zoals bij de kennisgever (KG9); de verzender biedt ze met dezelfde
    identificatie aan en de keten keurt een dubbele af (TR056).
- B. Een wachtrij buiten de database (een broker).
  - Tegen: een nieuwe dienst en een nieuwe dependency; twee systemen die het eens moeten blijven.
- C. Versturen in het verzoek van het bekendmaken zelf.
  - Tegen: de API praat dan met de keten; een trage of kapotte keten houdt het besluit op.

### 3. Wie de XML maakt

- **A. De API maakt en valideert de XML in de transactie van het bekendmaken en bewaart haar in `uitgaand_bericht`.
  De verzender transporteert alleen.** [P]
  - Voor: de verzender heeft geen recht op `persoon`, `melding`, `verslag` of `beschikking`; hij leest alleen de
    wachtrij. De bewaarde XML is het bewijs van wat er is verstrekt.
  - Voor: alles wat de XML nodig heeft, is bij het aanbieden al getoetst (R-028). Een unittest valideert de XML van
    elk synthetisch product tegen de XSD.
  - Tegen: de XML bevat het BSN, de naam, de geboortedatum en het adres, en staat in de database. [P] De app-rol
    schrijft de kolom met de XML en krijgt er geen `SELECT` op; alleen de verzender leest haar.
  - Tegen: faalt de validatie toch, dan faalt het bekendmaken (`500`), en de beslistermijn loopt. Dat is een fout in
    de code, geen toestand van de zaak; de tests moeten hem vangen. [Q] Liever het besluit bekendmaken en een taak
    maken? Dat vraagt een extra stand "kon niet worden gemaakt".
  - De dagtekening in het bericht is de dag van bekendmaken; een latere poging stuurt dezelfde XML (R-033).
- B. De verzender maakt de XML vlak voor het versturen.
  - Voor: geen persoonsgegevens dubbel in de database; een fout in de XML houdt het besluit niet op.
  - Tegen: de verzender moet de persoon, het adres en de beschikking kunnen lezen; de enige weg naar de keten heeft
    dan ruime rechten. De XML-bibliotheek zit dan alleen in de verzender, wat wel een voordeel is.

### 4. Wie verstuurt (PL8: een eigen proces)

- **A. Een proces `ketenverzender`: het image van de API met een eigen ingang, een eigen Deployment, een eigen rol
  `ketenverzender_<gemeente>` en een eigen wachtwoord per gemeente.** [P]
  - De rol krijgt: `SELECT` op `uitgaand_bericht`, `verzendpoging`, `retourbericht` en `toewijzing`; `INSERT` op
    `verzendpoging`, `retourbericht`, `taak` en `audit`. Niets anders. Getoetst per rol, zoals bij de kennisgever.
  - Per bericht een slot (`pg_try_advisory_xact_lock`) en hoogstens één poging `aangenomen` (unieke index), zodat twee
    verzenders nooit dubbel versturen.
  - Na een transportfout opnieuw na vijf minuten [A: zoals de kennisgever]. [Q] Na hoeveel mislukte pogingen een taak
    ontstaat; voorstel: als de retourtermijn van R-032, gerekend vanaf de eerste poging, voorbij is.
  - Luistert op `error` van de pool (LES-0012); een hartslag met een exec-probe; stopt netjes bij SIGTERM.
  - De verstrekking schrijft haar auditregel in de transactie van de poging `aangenomen`; het verwerken van een
    retourbericht in de transactie die het retourbericht en zo nodig de taak schrijft.
- B. De kennisgever doet het erbij.
  - Tegen: afgewezen in PL8: een ander doel, een andere rol, en een fout in het een houdt het ander op.

### 5. De nagebootste keten

- **A. Een adapter in het proces van de verzender, achter een poort `Keten` (aanbieden, retourberichten ophalen).**
  De nagebootste adapter valideert de XML tegen de XSD, zoals VECOZO doet (B-046), en antwoordt per synthetische
  aanbieder: `goedgekeurd`, `afgekeurd` met een code, `technische fout` of `geen antwoord`. Het gedrag hangt aan de
  synthetische AGB-code in de configuratie van de gemeente. [P]
  - Voor: geen nieuw image, geen NetworkPolicy naar buiten: de verzender praat alleen met postgres. De poort is de
    plek waar later een echte aansluiting komt.
  - Tegen: de XML gaat niet echt over een lijn; TLS, certificaten en het transport van VECOZO worden niet geoefend.
- B. Een eigen kleine dienst in compose en het cluster.
  - Tegen: afgewezen in PL8: een image, policies en scans voor iets wat alleen nabootst.

### 6. De taak bij een afgeronde melding

[F] R-032: een uitgebleven of afkeurend retourbericht wordt een taak `retourbericht` voor de consulent van de zaak.
De melding is dan `afgerond`. `GET /taken` toont "de open taken van de meldingen die nu aan jou zijn toegewezen"; of
een afgeronde melding daarin meetelt, is niet eerder aan de orde geweest. Herverdelen van een afgeronde melding is
een [Q] in R-010, en overdragen neemt alleen niet-afgerond werk mee.

- **A. Een open taak telt, ook bij een afgeronde melding.** Mijn taken toont haar bij de consulent van de laatste
  toewijzing; de teamwerkvoorraad telt haar mee bij het team. Overdragen (R-010) neemt ook afgeronde meldingen met een
  open taak mee. [P]
  - Voor: het taakmodel blijft één regel: de eigenaar volgt de toewijzing van de melding.
  - Tegen: R-010 en mijn taken veranderen; een afgeronde melding kan nog van consulent wisselen.
- B. De melding gaat pas naar `afgerond` als het retourbericht goed is.
  - Tegen: tegen besluit 4 (afgerond bij bekendmaken), en de beslistermijn zou in de lijst blijven staan na het
    besluit.
- C. De taak hoort bij het team, niet bij een consulent.
  - Tegen: een tweede soort eigenaar in het taakmodel (ADR-0029).

### 7. Opnieuw versturen (R-033)

- **A. Na een transportfout biedt de verzender dezelfde rij opnieuw aan. Na afkeur of uitblijven maakt de handeling
  `opnieuw versturen` (de consulent, vanuit de taak) een nieuwe rij in `uitgaand_bericht` met een nieuwe
  identificatie en dezelfde toewijzing; ze neemt eerst de lock op de melding en weigert met `409` als er al een
  bericht voor deze toewijzing te versturen is of op retour wacht.** Het doel van de handeling is `besluit
  voorbereiden` [A: de consulent handelt de eigen zaak af; `levering door aanbieder` blijft van de systeemactor]. [P]
- B. Het systeem verstuurt na afkeur vanzelf opnieuw.
  - Tegen: een afkeur heeft een oorzaak die iemand moet bekijken (K3).

## Besluit

**1A, 2A, 3A, 4A, 5A, 6A en 7A** (besloten 2026-12-10, het voorstel).

In fase C volgen: aanvullingen op ADR-0012 (de rol `ketenverzender_<gemeente>` en haar grants), ADR-0024
(het doel bij de systeemactor), ADR-0029 (de taaksoort `retourbericht`, en een open taak bij een afgeronde melding),
ADR-0021 (de Deployment en de NetworkPolicy) en ADR-0036 (de verstrekking aan de aanbieder als "automatisch").

De vragen bij dit ADR, beantwoord met het akkoord van 2026-12-10 [F]:

- Optie 3A: de API maakt de XML in de transactie van het bekendmaken; de verzender leest alleen de wachtrij en geen
  persoonsgegevens uit andere tabellen.
- Optie 6A: een afgeronde melding met een open taak `retourbericht` kan nog worden overgedragen of herverdeeld, zodat
  de taak een eigenaar houdt.
- "Niet via het berichtenverkeer" (R-031) zet de consulent, bij het voorbereiden, met een reden. Er ontstaat dan wel
  een toewijzing, zonder bericht.

## Gevolgen

- Positief:
  - Besluit en opdracht slagen samen; niets gaat uit vóór bekendmaking. [P]
  - De enige weg naar de keten heeft de smalste rechten (optie 3A). [P]
  - Dubbele berichten en dubbele toewijzingsnummers zijn uitgesloten door sleutels, niet alleen door code. [P]
- Negatief:
  - Een derde Deployment met het image van de API, een rol en een wachtwoord per gemeente erbij; `lokaal.sh`,
    `test-omgeving.sh`, het cluster, `controleer-afscherming.sh`, back-up en herstel groeien mee. [F]
  - Het BSN en het adres staan ook in de bewaarde XML (optie 3A). Bewaren en vernietigen is stap 10. [Q]
  - R-010 en mijn taken veranderen voor afgeronde meldingen (optie 6A). [P]
  - Na een herstel kan een bericht nog eens worden aangeboden; de keten keurt de dubbele af en dat geeft een taak. [A]
- Omkeerbaarheid: 5 is een adapter en dus goedkoop te vervangen. 2 en de sleutels zijn duur na het eerste echte
  bericht: de identificaties en toewijzingsnummers zijn dan bij een ander bekend. 3A naar 3B kan voor nieuwe
  berichten.

## Aanvulling bij de bouw (C2, 2026-12-12): migratie 0032

- [F] De tabel voor de toewijzing heet `toewijzing_aanbieder`, niet `toewijzing`: die naam heeft de toewijzing van een
  melding aan een consulent al (migratie 0008). De woordenlijst maakt hetzelfde onderscheid.
- [F] De toewijzing draagt ook de melding, zodat de verzender later een taak kan maken zonder de aanvraag te lezen
  (optie 3A en 4A).
- [F] De toewijzingsnummers en de berichtidentificaties komen uit twee reeksen van de gemeente
  (`toewijzingsnummer_reeks`, hoogstens negen cijfers; `berichtidentificatie_reeks`), zonder opnieuw te beginnen. De
  app-rol neemt het nummer vóór ze de XML maakt, want het nummer staat in de XML.
- [F] Wat de database afdwingt (K4): één toewijzing per beschikking, een uniek toewijzingsnummer, een unieke
  identificatie per berichtsoort, hoogstens één bericht per toewijzing met de aanleiding `bekendmaking`, hoogstens één
  poging `aangenomen` per bericht en precies één retourbericht per bericht. "Geen nieuw bericht zolang er een op zijn
  retourbericht wacht" (R-033) dwingt de handeling af, met de lock op de melding (stap C5).
- [F] Eenheid en frequentie van de omvang zijn in de toewijzing een waarde uit de lijst van de standaard (B-056), met
  een check. De conceptbeschikking kent ze nog als vrije korte tekst (R-028); stap C3 brengt die bij elkaar.
- [F] De configuratie van de twee testgemeenten: de gemeentecode uit de testset (ADR-0025), één aanbieder met een
  verzonnen AGB-code en per voorziening een eigen productcode. [A] Dat de AGB-codes `00000001` en `00000002` niet
  zijn uitgegeven, is niet nagegaan.
- [Q] Na een herstel uit een oudere back-up staan ook de twee reeksen op de stand van de back-up. Een toewijzingsnummer
  of identificatie die na de back-up al naar de aanbieder ging, kan dan opnieuw worden uitgegeven. [P] In stap C7:
  het herstel zet de reeksen niet terug onder de hoogste waarde van vóór het herstel, en meldt het.

## Aanvulling bij de bouw (C3, 2026-12-12): de toewijzing bij het bekendmaken

- [F] Optie 1A: `levering door aanbieder` staat bij de systeemactor in `rol-doel.ts` en in R-005. De actor heet
  `ketenverzender`; `BeschikkingVaststellen` eist het doel bij het opstarten, zoals de andere systeemactoren.
- [F] Optie 2A en 3A: `vaststellen.ts` maakt in de transactie van het bekendmaken, na de beschikking, het bericht
  voor de cliënt en `afgerond`, de rij in `toewijzing_aanbieder` (nummer uit `toewijzingsnummer_reeks`) en de rij in
  `uitgaand_bericht` met de XML, getoetst tegen de XSD (`IwmoBerichten`), en één auditregel `toewijzen`
  (objecttype `toewijzing`, actor `ketenverzender`, doel `levering door aanbieder`). De berichtidentificatie is het
  nummer uit `berichtidentificatie_reeks`, als tekst.
- [P] De cliënt in het bericht komt uit de BRP op het moment van bekendmaken, met het BSN uit `persoon`. De auditregel
  `toewijzen` dekt die bevraging; een eigen regel `raadplegen` zou de ene handeling als twee tonen (GC-158: precies
  één regel). De verstrekking zelf krijgt haar regel bij het verzenden (C4).
- [P] Twee toetsen erbij vóór het bekendmaken, elk `422` met een auditregel: de configuratie (gemeentecode, product
  en aanbieder bij de voorziening), en met een bericht de cliënt (een BSN, en bekend in de BRP). [Q] in R-031.
- [P] "Niet via het berichtenverkeer" staat in de versie van het concept (`PUT /meldingen/:id/beschikking/concept`
  met `nietViaBerichtenverkeer` en `redenNietViaBerichtenverkeer`), niet in een eigen route: zo zien de toetser en de
  besluitvormer het, en vervalt een goedkeuring als het daarna verandert (R-029). De reden staat nooit in de audit.
  Er ontstaat dan wel een toewijzing (met het nummer en de reden) en geen bericht; de BRP wordt dan niet bevraagd.
  Het veld op het scherm volgt in C6; tot dan geeft de werkplek door wat er in het concept stond.
- [F] De eenheid en de frequentie van de omvang zijn beperkt tot de lijsten van de standaard (R-028): anders kan het
  bericht de omvang niet uitdrukken. De werkplek heeft er keuzelijsten voor.
- [F] De API leest de XSD's bij de start (`WmoAanvraagModule`): zonder de XSD's start ze niet. `scripts/lokaal.sh`
  en `scripts/ci/test-omgeving.sh` roepen daarom `scripts/ci/iwmo-xsd.sh` aan; de jobs `omgeving`, `images` en
  `cluster` bewaren de zip in de cache.
- [Q] De BRP wordt bevraagd binnen de transactie, met de lock op de melding. Voor de gesimuleerde BRP is dat geen
  punt; bij een echte bevraging hoort ze vóór de lock of met een eigen time-out (ADR-0033).

## Aanvulling bij de bouw (C4, 2026-12-12): de verzender en de nagebootste keten

- [F] Optie 4A: `apps/api/src/ketenverzender/main.ts` is het proces, met `KETENVERZENDER_<NAAM>_PASSWORD`,
  `KETENVERZENDER_INTERVAL_SECONDEN` (standaard 60), `KETENVERZENDER_OPNIEUW_NA_SECONDEN` (standaard 300) en
  `KETENVERZENDER_HARTSLAG` met de probe `dist/ketenverzender/probe.js`. Het leest de XSD's bij de start, zoals de API.
  `pnpm lokaal` start het; `test-omgeving.sh` toetst de start, de probe, het stoppen en de log. De Deployment volgt in C7.
- [F] Een ronde per gemeente: eerst wat te versturen is, dan wat op een retourbericht wacht. Per bericht een slot en
  binnen het slot opnieuw kijken. Een antwoord van de keten krijgt tien seconden [A]; daarna is het een transportfout.
- [F] De audit: `verstrekken aan aanbieder` bij een aangenomen bericht, `verstrekken aan aanbieder mislukt` bij een
  transportfout en `retourbericht verwerken` bij een retourbericht; object het uitgaande bericht, actor
  `ketenverzender`, doel `levering door aanbieder`. [P] Ook een transportfout krijgt een regel, zoals bij de
  kennisgever: de verzender las het bericht met de persoonsgegevens. De verstrekking telt alleen bij `aangenomen` (GC-167).
- [F] Een retourbericht dat niet in het formaat past, of niet de identificatie en de dagtekening van het eigen bericht
  noemt, wordt niet bewaard; de log noemt het ID van het bericht. Het bericht blijft op retour wachten. [Q] Een eigen
  auditregel of een taak voor zo'n geweigerd retourbericht: nu niet; het loopt uit op de taak `uitgebleven` (C5).
- [P] Optie 5A, anders dan het voorstel: het gedrag van de nagebootste keten hangt niet aan de AGB-code van de
  aanbieder, maar aan een aanwijzing per aanvraag in de tabel `nagebootste_keten_aanwijzing` (migratie 0033):
  `goedkeuren` (ook zonder rij), `afkeuren`, `geen antwoord` of `transportfout`. Reden: elke gemeente heeft één
  aanbieder en de testgebruikers zijn gedeeld (LES-0011); met een instelling per aanbieder zou het ene scenario het
  bericht van het andere afkeuren. De aanvraag bestaat al vóór het bekendmaken, dus de aanwijzing kan er staan voordat
  het bericht ontstaat. Alleen de beheerrol schrijft de tabel, de verzender leest haar, de API kent haar niet. Er is
  geen testroute. De keten onthoudt zelf niets: ze leest de aanwijzing bij elke vraag.
- [A] Wacht een bericht langer dan honderd andere op zijn retourbericht, dan komt het een ronde later aan de beurt.
- [Q] Een bericht dat de keten blijft weigeren als technische fout wordt elke vijf minuten opnieuw aangeboden, zonder
  einde. De taak na de retourtermijn (optie 4A, [Q]) komt in C5; of het aanbieden dan stopt, is niet besloten.

## Aanvulling bij de bouw (C5, 2026-12-12): de retourtermijn, de taak en opnieuw versturen

- [F] Optie 4A en 6A: de verzender maakt de taak `retourbericht` zelf, in de ronde waarin hij de afkeur verwerkt of
  ziet dat de retourtermijn voorbij is (R-032). Migratie 0034 geeft de rol `ketenverzender_<gemeente>` daarvoor
  `INSERT` op `taak` en lezen van drie kolommen (`id`, `soort`, `uitgaand_bericht`); een unieke index houdt het op één
  taak per bericht. De taak noemt het bericht en de aanleiding (`afgekeurd` of `uitgebleven`), niets van de cliënt.
  Bij `uitgebleven` schrijft de verzender de auditregel `retourbericht uitgebleven`; bij een afkeur dekt
  `retourbericht verwerken` het.
- [F] Optie 6A: een afgeronde melding met een open taak (van elke soort) staat in de teamwerkvoorraad en gaat mee
  bij herverdelen en overdragen. [P] Ze staat onderaan, zonder einddatum en zonder termijnstatus: het besluit is
  bekendgemaakt, er loopt geen termijn. Er komt geen veld bij (GC-016); de uitleg van de regel zegt waarom ze er staat.
  Lidmaatschap beëindigen (BH8, `nog werk in dit team`) telt een afgeronde melding met een open taak mee sinds
  migratie 0036 (aanvulling 2026-12-20, "Gebouwd").
- [F] Optie 7A: `POST /meldingen/:id/taken/:taak/opnieuw-versturen`, voor de consulent van de melding, met het doel
  `besluit voorbereiden` [A]. Eerst de lock op de melding; dan een nieuw bericht (aanleiding `opnieuw versturen`) met
  een nieuwe identificatie en hetzelfde toewijzingsnummer, de taak afgehandeld en één auditregel `opnieuw versturen`
  op de toewijzing. `409` met `reden` als de taak al is afgehandeld of er al een later bericht van de toewijzing is;
  `422` als de cliënt geen BSN heeft, de BRP hem niet kent of de gemeente niet is ingesteld; `404` met een auditregel
  voor wie de melding niet heeft.
- [P] Het nieuwe bericht wordt opnieuw gemaakt, niet gekopieerd: de app-rol leest de XML van het oude bericht niet
  (optie 3A). De cliënt komt dus uit de BRP van dat moment; de dagtekening is de dag van de handeling.
- [P] Keurde de aanbieder intussen toch goed, dan handelt de handeling alleen de taak af (auditregel `taak
  afhandelen`), zonder nieuw bericht. [Q] in R-033, met de andere open vragen van deze stap.
- Het scherm (de taak met de aanleiding en de knop) volgt in C6; de werkplek kent de taaksoort al.

- [Q] De verzender vraagt per ronde de honderd oudste aangenomen berichten zonder retourbericht na. Blijven er
  honderd of meer voorgoed zonder antwoord, dan komen nieuwere niet aan de beurt. Met de nagebootste keten gebeurt dat
  niet. [P] Vóór een echte aansluiting rouleert de verzender, bijvoorbeeld met een tijdstip "laatst nagevraagd" per
  bericht (een migratie), of stopt hij met navragen als de taak `retourbericht` er is.

## Aanvulling bij de bouw (C6, 2026-12-12): de schermen

- `GET /meldingen/:id/beschikking` geeft na het bekendmaken ook `toewijzing`: het toewijzingsnummer, de aanbieder, de
  reden als ze niet via het berichtenverkeer gaat, en per bericht de aanleiding, de dag, de afgeleide stand en de
  retourcodes. Geen XML en geen BSN. De werkplek toont dat bij het besluit ("Toewijzing aan de aanbieder"). [F]
- De consulent zet "niet via het berichtenverkeer" bij het concept met een veld voor de reden: een ingevulde reden is
  de keuze, een leeg veld is "via het berichtenverkeer" (optie 7A). Het label is een voorstel [P].
- "Mijn taken" toont bij een taak `retourbericht` de aanleiding en de retourcodes, met de knop "Opnieuw versturen"
  (R-033). Eén klik, zonder bevestiging [P]: de handeling maakt een nieuw bericht en is niet terug te draaien, maar een
  tweede klik geeft 409.
- "Wie zag mijn gegevens" toont de verstrekking met de aanbieder (ADR-0036, aanvulling 2026-12-12; GC-170).
- [Q] Bij de zaak zelf staat de taak, maar geen knop: opnieuw versturen kan alleen vanuit "Mijn taken". Genoeg?
- Besluit van Matthijs (2026-12-12): het gedrag van de nagebootste keten hangt aan de aanvraag, zoals gebouwd in stap
  C4 (migratie 0033), en niet aan de AGB-code van de aanbieder zoals optie 5A het eerst beschreef. [F]

## Aanvulling bij de bouw (C7, 2026-12-12): de verzender in het cluster, en de reeksen na een herstel

- De ketenverzender is in het cluster een eigen Deployment met het image van de API
  (`infra/k8s/base/platform/ketenverzender.yaml`), met de eigen rol uit het Secret `database-ketenverzender`, een
  hartslag en een exec-probe, zoals de kennisgever. Geen Service. [F]
- Het netwerkbeleid laat de verzender alleen naar postgres; niemand verbindt met hem, en er is geen weg naar buiten.
  `controleer-afscherming.sh` toetst dat (zes verbindingen, waarvan één open). Een echte aansluiting op een keten
  vraagt een eigen regel in het netwerkbeleid en een eigen besluit. [F]
- De rooktest van `cluster:op` toetst dat de verzender opkomt, een verse hartslag heeft en dat de laatste rondes slaagden (een ronde van vóór de migratie mag mislukken: de verzender start tegelijk met de migratie; hersteld op 2026-12-13). De hele
  weg van besluit tot retourbericht toetsen de specificaties (stap C8). [F]
- In het lokale cluster draait een ronde elke 5 seconden, en na een transportfout na 5 seconden opnieuw. [P]
- De [Q] over de reeksen uit de aanvulling bij C2 is gebouwd zoals daar voorgesteld [P]: het herstel zet
  `toewijzingsnummer_reeks` en `berichtidentificatie_reeks` nooit terug onder de stand van vóór het herstel, en
  `herstel.sh` meldt het met "LET OP" (getoetst in `scripts/ci/test-herstel-schema.sh`, geval 6). De toewijzingen en
  berichten van na de back-up zijn na een herstel wel weg, terwijl de aanbieder ze kan hebben gekregen.
  [Q] Wie gaat dat na, en hoort het herstel die toewijzingen op te sommen (uit de bewaarde auditregels kan dat)?
- De hersteloefening telt de auditregels van de ketenverzender niet mee, zoals die van de kennisgever: hij draait
  tijdens de oefening door. [F]
- [Q] Niet gebouwd (dreigingsmodel KB-E3): een bericht dat in de back-up nog geen poging had en daarna is verstuurd,
  gaat na een herstel opnieuw uit met dezelfde identificatie. Een echte keten keurt een dubbele af (TR056); de
  nagebootste keten niet. [P] Het herstel telt en meldt ze, vóór een echte aansluiting.

## Aanvulling bij de bouw (C8, 2026-12-12): de acceptatielaag

- De concept-specificatie `toewijzing-naar-aanbieder.feature` is bij de bouw bijgewerkt, van 12 naar 13 scenario's. [P]
  Wat veranderde: een eigen scenario voor "niet via het berichtenverkeer" zonder reden (R-031); de retourtermijn
  getoetst met een bericht dat twee weken geleden is verzonden; herverdelen met een reden uit de lijst van R-010; de
  aanleiding van de taak bij naam (`afgekeurd`, `uitgebleven`); en de weigering voor een andere consulent "alsof de
  melding niet bestaat" (404 met een auditregel). Het gedrag van de regels R-031 tot en met R-033 is niet veranderd.
- Twee scenario's lopen ook via de browser: de inwoner ziet in het portaal dat zijn gegevens naar de aanbieder gingen,
  en de consulent verstuurt in Mijn taken de toewijzing opnieuw. De andere elf alleen via de API, elk met reden in
  `ALLEEN_VIA_DE_API`: de wachtrij, het bericht en de audit hebben geen scherm, en een tweede scenario met dezelfde
  voorgeschiedenis kost de job `omgeving` een minuut (ADR-0021). [P]
- De scenario's sturen de nagebootste keten met de aanwijzing per aanvraag (optie 5A, aanvulling C6). De verzender
  biedt aan en verwerkt het retourbericht in één ronde; de stap "de beschikking is bekendgemaakt" zet daarom in deze
  specificatie eerst de aanwijzing `transportfout`, zodat het bericht blijft staan tot het scenario zegt wat de
  aanbieder doet. De driver schrijft de aanwijzing als beheerrol, rechtstreeks in de database. [F]
- "Twee weken geleden verzonden" zet de driver in de database: de tijdstippen van het bericht en de poging gaan terug.
  De verzender zelf kent geen peildatum. [F]
- `pnpm controle:omgeving` start de gebouwde ketenverzender naast de specificaties, via de API en via de browser, met
  elke seconde een ronde; daarna mag zijn log geen BSN en geen mislukte ronde bevatten. In het cluster draait de
  Deployment van C7, elke 5 seconden. [F]
- Axe op de taak `retourbericht` in Mijn taken en op de kaart "Toewijzing aan de aanbieder" was hier niet gebouwd: de
  axe-run maakt zijn toestanden via de API, en deze twee vragen een verzender en een aanwijzing ernaast. Sinds
  2026-12-20 draait de verzender naast de axe-run van de werkplek (`scripts/ci/test-omgeving.sh`; in het cluster
  draait hij al) en zet `tests/toegankelijkheid/werkplek/60-besluit.ts` de aanwijzing `afkeuren`: de check toetst de
  kaart, de taak, het formulier met de reden en het afhandelen. De doelbalk van Mijn taken noemt sindsdien ook het
  doel `besluit voorbereiden` (#254): opnieuw versturen en een taak retourbericht afhandelen schrijven dat doel.

## Aanvulling (2026-12-20): besluiten over de open punten van fase C

Matthijs gaf op 2026-12-20 akkoord op het voorstel bij de open punten van fase B en C. Wat daarmee vastligt [F]:

- De teksten uit de aanvulling bij C6 blijven zoals gebouwd: "Verstrekt aan <aanbieder>", het label van het veld voor
  de reden bij "niet via het berichtenverkeer", en de knop "Opnieuw versturen" met één klik, zonder bevestiging.
- Opnieuw versturen kan alleen vanuit "Mijn taken". Bij de zaak staat de taak, zonder knop.
- Keurde de aanbieder na een taak `uitgebleven` toch goed, dan handelt "opnieuw versturen" alleen de taak af, zonder
  nieuw bericht (aanvulling bij C5). De taak vervalt niet vanzelf.
- Een retourbericht dat niet in het formaat past, krijgt geen eigen auditregel en geen eigen taak (aanvulling bij C4).
  Het loopt uit op de taak `uitgebleven`.
- Het doel van "opnieuw versturen" is `besluit voorbereiden` (optie 7A).

Wat wordt opgelost, elk in een eigen pull request [P]:

- Een taak `retourbericht` afhandelen zonder opnieuw te versturen, met een verplichte reden en een auditregel.
- Lidmaatschap beëindigen (BH8) telt een afgeronde melding met een open taak mee.
- Axe op de taak `retourbericht` in Mijn taken en op de kaart "Toewijzing aan de aanbieder".
- Een bericht dat alleen transportfouten geeft: na de retourtermijn, gerekend vanaf het bekendmaken, een taak
  `retourbericht` met een eigen aanleiding.

Wat is uitgesteld tot een echte aansluiting op de keten of de BRP, elk met een issue [Q]: de verzender rouleert bij
het navragen van retourberichten (aanvulling bij C5); het herstel telt en meldt berichten die opnieuw uitgaan (KB-E3)
en somt de toewijzingen van na de back-up op (aanvulling bij C7); de BRP bevragen vóór de lock (aanvulling bij C3);
een laat retourbericht van een ouder bericht, na opnieuw versturen of na een taak `uitgebleven` (R-032, R-033); en
nagaan dat de AGB-codes `00000001` en `00000002` niet zijn uitgegeven (aanvulling bij C2).

Wat wacht op een antwoord van buiten, en dus [Q] blijft: de vragen voor de servicedesk van iStandaarden, de privacy
officer en het klantpanel in R-031 en R-032.

### Gebouwd: een taak `retourbericht` afhandelen zonder opnieuw te versturen (2026-12-20)

- [F] Route `POST /meldingen/:id/taken/:taak/niet-opnieuw-versturen` met `reden`, naast `opnieuw-versturen` in dezelfde
  use case (`application/opnieuw-versturen.ts`): dezelfde consulent, dezelfde lock op de melding, hetzelfde doel
  `besluit voorbereiden`. De naam volgt `niet-overnemen` bij een correctieverzoek (R-017).
- [P] De reden is verplicht, hoogstens 500 tekens (zoals de reden bij "niet via het berichtenverkeer"), zonder de
  spaties eromheen. Ze staat in `taakafhandeling.reden` (migratie 0035, met een check) en niet in de audit: de audit
  bevat geen vrije tekst. De app-rol kan een afhandeling niet bijwerken, dus de reden verandert niet meer.
- [P] De auditregel is `taak afhandelen` op de taak, dezelfde als wanneer "opnieuw versturen" een taak afhandelt omdat
  de aanbieder intussen goedkeurde. Een weigering schrijft `taak afhandelen geweigerd`: op de melding bij geen toegang
  of een onbekende taak (404), op de taak bij een taak die al is afgehandeld (409) of zonder geldige reden (422).
- [P] Afhandelen kan ook als er al een later bericht van de toewijzing onderweg is: de handeling verstuurt niets.
- [P] In Mijn taken staat naast "Opnieuw versturen" de knop "Niet opnieuw versturen". Die opent onder de tabel een
  formulier met het veld "Reden" en de knop "Taak afhandelen".
- [A] De reden is vrije tekst van de consulent en kan iets over de cliënt zeggen, zoals de reden bij het terugsturen
  van een concept. Ze staat alleen in de database van de gemeente (en dus in back-up en herstel), niet in de audit, de
  log of een bericht naar de aanbieder.
- [Q] De reden is nog op geen scherm terug te lezen (niet bij de zaak, niet voor de teamleider). Voorstel: bij de zaak
  tonen bij de afgehandelde taak, in een volgende stap.
- [Q] Er is geen scenario in `tests/specificaties/` voor deze handeling; de unittests, de integratietest en de
  componenttests dekken haar. Een scenario schrijft Claude Code; de merge door Matthijs is de goedkeuring (ADR-0006, aanvulling
  2026-12-22).

### Gebouwd: een taak als het bericht na de retourtermijn nog niet verzonden is (2026-12-20)

- [F] Een bericht dat alleen transportfouten gaf, werd elke vijf minuten opnieuw aangeboden zonder einde en zonder
  signaal (de [Q] van stap C4 en C5). Nu maakt de verzender na een mislukte poging een taak `retourbericht` met de
  aanleiding `niet verzonden`, als de retourtermijn van R-032 voorbij is, gerekend vanaf de dagtekening van het bericht
  (bij het eerste bericht de dag van bekendmaken). Migratie 0042 laat de aanleiding toe.
- [P] De auditregel is `bericht niet verzonden` op het uitgaande bericht, met de systeemactor en het doel `levering door
  aanbieder`, zoals `retourbericht uitgebleven`.
- [P] De verzender blijft het bericht aanbieden. Opnieuw versturen vanuit deze taak geeft `409` met de reden `bericht
  nog niet verzonden`; de werkplek toont bij deze taak alleen "Taak afhandelen" (met een reden, de route van hierboven).
- [Q] Wie de taak hoort te krijgen (consulent of beheer) en wat er gebeurt als de keten het bericht daarna alsnog
  aanneemt: zie R-033 in `docs/context/wmo-aanvraag/regels.md`.
- [Q] Geen scenario in `tests/specificaties/`: de retourtermijn is drie werkdagen en de acceptatielaag kan de klok van
  de verzender niet zetten. De unittests van de verzender dekken de termijn.

### Gebouwd: lidmaatschap beëindigen telt een afgeronde melding met een open taak (2026-12-20)

- [F] `openMeldingen` in `beheer/adapters/database/beheer-opslag.ts` telt een melding van de consulent in het team als
  ze niet is afgerond, of als er een open taak bij is. Dezelfde afleiding als bij overdragen en de teamwerkvoorraad
  (optie 6A). De weigering blijft `nog werk in dit team` (422): de teamleider draagt het werk eerst over.
- [F] Migratie 0036: `teambeheer_<gemeente>` leest van `taak` alleen `id`, `melding` en `soort`, en van
  `taakafhandeling` alleen `taak`. Niet de persoon, de kandidaat, het bericht, de aanleiding of de reden; niets
  schrijven. De migratie weigert als de rol ontbreekt, zoals 0027.
- [A] De verzender kan een taak maken nadat het lidmaatschap is beëindigd (het retourbericht komt later). De melding
  staat dan met een open taak in de teamwerkvoorraad, bij een consulent die geen lid meer is; de teamleider verdeelt
  haar opnieuw. Dat is hetzelfde als bij een melding die na het beëindigen nog op naam staat, en verandert hier niet.

### Een beschikking per post: de toewijzing ontstaat bij de verzending (2026-12-23, AUD-004)

- Akkoord van Matthijs op 2026-12-23 op het plan "besluit per post"; zie ADR-0037, aanvulling 2026-12-23. Via het portaal
  verandert er niets.
- De toewijzing en het WMO301 ontstaan in de transactie die bekendmaakt. Per post is dat het vastleggen van de verzending.
  De toewijzingsdatum is het tijdstip van vastleggen. Of de toewijzing gemaakt kan worden, toetst het systeem ook al bij
  het vaststellen.

### Een poging staat vast voordat het bericht weggaat (2026-12-24, AUD-044)

- Akkoord van Matthijs op 2026-12-24. De verzender legt de poging nu vast vóór hij het bericht aanbiedt, en de uitkomst erna. Het ontwerp, de
  rechten en wat niet is gekozen staan in ADR-0044, aanvulling 2026-12-24: het proces is van beide domeinen.

### Een late afkeur geeft weer een taak (2026-12-24, AUD-023, #485)

- Akkoord van Matthijs op 2026-12-24 op migratie 0064 en het extra leesrecht. Dit vervangt "hoogstens één taak per uitgaand bericht" uit
  stap C5: een afkeur na een afgehandelde taak gaf geen werk meer, en dan wist niemand dat de aanbieder geen opdracht had.
- Per bericht is er hoogstens één taak **per aanleiding** (`niet verzonden`, `uitgebleven`, `afgekeurd`), en nooit een nieuwe naast een
  open taak (`vraagtNieuweTaak` in `domain/retourtaak.ts`). Is de vorige taak afgehandeld en gebeurt er daarna iets anders, dan is dat
  een nieuwe taak. Bestaande taken veranderen niet.
- De verzender leest daarvoor ook `taak.aanleiding`, en van `taakafhandeling` alleen `taak`: dát een taak is afgehandeld, niet door wie,
  wanneer of waarom. Hij schrijft niets extra. Down weigert zolang een bericht twee taken heeft.
- Vanuit een open taak `niet verzonden` kan de consulent opnieuw versturen zodra het bericht is afgekeurd. Is het goedgekeurd, dan
  handelt dezelfde handeling alleen de taak af, zoals na `uitgebleven`. Zonder antwoord blijft het `409`, `bericht nog niet verzonden`.
- De werkplek toont bij een open taak de afkeur met de retourcode, ook als de taak om iets anders ontstond.
- [Q] Handelt de consulent een open taak af op een scherm van vóór de afkeur, dan ziet hij die niet en komt er geen nieuwe taak. Het venster
  is klein; dichtmaken vraagt dat het scherm meestuurt wat de consulent zag.
- [Q] Hoelang de verzender naar een antwoord blijft vragen, blijft open tot er een echte aansluiting is (#485).

### Een onbruikbaar bericht houdt het aanbieden al tegen (2026-12-24, AUD-024)

- Akkoord van Matthijs op 2026-12-24 ("Ja, zoals bij Jeugd"; ADR-0044 deed dit al voor het JW301). Dit vervangt in optie 3A: "faalt de
  validatie toch, dan faalt het bekendmaken (`500`)". Dat was geen fout in de code: een straatnaam in de BRP kan langer zijn dan de 24
  posities van de XSD (B-056).
- Aanbieden maakt een proef van het WMO301, met dezelfde code als het bekendmaken: het product van de gemeente, de cliënt uit de BRP en de
  XSD. Kan er geen geldig bericht komen, dan is het `422` met een vaste reden (`gemeente niet ingesteld`, `cliënt zonder BSN`, `cliënt niet in de
  BRP` of `bericht niet geldig`) en een auditregel `beschikking voorbereiden geweigerd`. De proef gebruikt vaste nummers: er gaat geen
  toewijzingsnummer en geen berichtidentificatie verloren, en er wordt niets opgeslagen.
- Vaststellen, de verzending per post vastleggen en opnieuw versturen toetsen hetzelfde nog eens, want de BRP kan veranderd zijn. Ook zij geven
  nu `422` met `bericht niet geldig` en een auditregel, in plaats van `500` zonder spoor.
- De BRP wordt daardoor een keer vaker bevraagd, bij het aanbieden. [P] De auditregel van het aanbieden dekt dat, ook als het wordt geweigerd,
  met het doel `besluit voorbereiden`. Er komt geen recht en geen auditregel bij.
- "Niet via het berichtenverkeer" (OP003) slaat de proef over. [Q] Of een gemeente dat ook mag kiezen omdat het bericht niet past, staat in geen
  gelezen bron; het scherm verwijst daarom naar beheer.
- Omkeerbaarheid: hoog. Eén aanroep in `beschikking-voorbereiden.ts`. [F]
