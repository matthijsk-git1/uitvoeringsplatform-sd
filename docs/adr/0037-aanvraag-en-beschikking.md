# ADR-0037: Aanvraag en beschikking: een eigen module, de rollen toetser en besluitvormer, en de regel in de audit

- Status: besloten
- Datum: 2026-12-10
- Beslisser: Matthijs, 2026-12-10 ("Akkoord op alle 3", op de samenvatting van de drie ADR's met hun open punten). De bouw is fase B van
  `docs/ontwerp/plan-stap-8-en-9.md`.

## Context

[F] Stap 8 van de walking skeleton: de inwoner doet een aanvraag, de consulent bereidt het besluit voor, in Vlietdorp
toetst een tweede medewerker, en wie het mandaat heeft stelt vast en maakt bekend. De regels staan in
`docs/context/wmo-aanvraag/regels.md` (R-025 tot en met R-030), de besluiten in `besluiten-briefing-e.md` (besluit 1
tot en met 11) en in het plan (PL1 tot en met PL9, besloten op 2026-12-10).

[F] Wat er al ligt en hier meespeelt:

- De melding met haar status, toewijzing en termijnen in `apps/api/src/wmo-melding/`; de context sluit aanvraag en
  besluit uit.
- Autorisatie op toewijzing voor de consulent (ADR-0015), op teamleiderschap (ADR-0020) en op rol en doel zonder
  toewijzing voor het contactmoment (ADR-0032).
- Afleiden in plaats van bijwerken (ADR-0029): de app-rol voegt toe en wijzigt bijna niets; de stand volgt uit wat er
  is gebeurd.
- De lock op de melding voor elke schrijvende use case (ADR-0033, LES-0015).
- De audit met `actor`, `actortype`, `handeling`, `objecttype`, `object_id` en `doel`; "wie zag mijn gegevens" leidt
  de lijst daaruit af, met een tak per objecttype en "één doel, één rol" voor medewerkers (ADR-0036).
- `.claude/rules/domein.md`: "de regel in de audit volgt pas met een ADR, bij het besluit (stap 8)". Besluit 11: dat
  ADR hoort bij deze stap.
- Een migratie op `audit` is riskant voor het herstel dat auditregels van na de back-up bewaart (LES-0014).

[P] Dit ADR beslist zes dingen die later duur zijn om terug te draaien: de grens van de module, de opslag, de
autorisatie van toetser en besluitvormer, de instelling per gemeente, wat er in de audit komt, en de doelen.

## Opties

### 1. De grens van de module (PL7: een eigen module)

- **A. `apps/api/src/wmo-aanvraag/` met een eigen `domain/`, `application/` en `adapters/`. De module leest de melding
  via een poort die `wmo-melding` aanbiedt, en schrijft nooit zelf in de tabellen van de melding.** [P]
  - `wmo-melding` biedt aan: de melding met cliënt, toewijzing en instemming; of aanvragen mogelijk is (R-016); de lock
    (`vergrendelMelding`); en één schrijvende functie `rondAf` die de status naar `afgerond` zet, in de transactie van
    de aanroeper.
  - `wmo-aanvraag` biedt aan: de aanvraagdatum van een melding, zodat de werkvoorraad de lopende termijn kan tonen
    (R-027). De regel voor de werkvoorraad blijft in `wmo-melding`.
  - Voor: de afhankelijkheid loopt twee kanten op, maar elke kant via één smalle poort. Een lintregel of test kan
    bewaken dat `wmo-aanvraag` geen bestand uit `wmo-melding/adapters` importeert.
  - Tegen: de status `afgerond` verandert door een andere module dan die de status bezit; de functie `rondAf` moet
    dat scherp houden.
- B. `wmo-aanvraag` schrijft de status van de melding zelf.
  - Tegen: twee modules schrijven dezelfde tabel; R-004 heeft dan twee eigenaren.

### 2. De opslag

- **A. Vijf tabellen in de gemeentedatabase waar de app-rol alleen aan toevoegt; de stand wordt afgeleid.** [P]

  | Tabel | Een rij is | Bijzonder |
  | --- | --- | --- |
  | `aanvraag` | Eén aanvraag: melding, voorziening, aanvraagdatum, tijdstip van ontvangst (of van registreren), de weg, wie | Uniek op de melding (PL2); geen UPDATE, geen DELETE |
  | `conceptbeschikking` | Eén opgeslagen versie van het concept: aanvraag, volgnummer, motivering, ingangsdatum, einddatum, omvang, "niet via het berichtenverkeer" met reden, wie, wanneer | Elke keer opslaan is een nieuwe rij; de laatste telt |
  | `aanbieding` | De consulent biedt één versie van het concept aan | Verwijst naar de versie |
  | `toets` | De uitkomst van de toets op één aanbieding: `goedgekeurd` of `teruggestuurd`, met de reden | Hoogstens één per aanbieding |
  | `beschikking` | De vastgestelde en bekendgemaakte beschikking: aanvraag, de versie van het concept, de volledige tekst als momentopname, de versie van het sjabloon, dagtekening, tijdstip, wie | Uniek op de aanvraag; verandert nooit |

  - De stand van R-029 volgt eruit: geen aanbieding van de laatste versie is `concept`; een aanbieding zonder toets
    is `wacht op toets` (of, bij de instelling `nooit`, `wacht op vaststellen`); een toets `teruggestuurd` is
    `teruggestuurd`; een toets `goedgekeurd` op de laatste versie is `wacht op vaststellen`; een rij in `beschikking`
    is `bekendgemaakt`.
  - "De goedkeuring vervalt als het concept verandert" en "wie voorbereidde" (iedereen met een rij in
    `conceptbeschikking` of `aanbieding` voor deze aanvraag) volgen vanzelf, zonder vlag.
  - Voor: hetzelfde patroon als verslag, reacties en correcties (ADR-0028, ADR-0029); geen UPDATE-recht; elke stap
    blijft bewijs.
  - Tegen: meer rijen dan bij het concept van het verslag, dat bij opslaan wordt vervangen (R-012). De motivering
    staat er dan in elke opgeslagen versie; dat zijn persoonsgegevens die langer blijven dan nodig is. [Q] voor de
    privacy officer, samen met de vraag over werkaantekeningen (GC-069).
- B. Eén tabel `beschikking` met een kolom `stand`, bijgewerkt bij elke stap.
  - Voor: eenvoudiger te lezen.
  - Tegen: de app-rol krijgt UPDATE; wie wat wanneer deed, staat dan alleen in de audit; "de goedkeuring vervalt"
    wordt code die een vlag terugzet.
- C. Zoals A, maar het concept wordt bij opslaan vervangen (zoals R-012) en alleen de aangeboden versie wordt een rij.
  - Voor: geen oude versies van de motivering.
  - Tegen: UPDATE op één tabel; "wie voorbereidde" moet dan apart worden bijgehouden.

### 3. De autorisatie van toetser en besluitvormer

- **A. Op rol en doel, zonder toewijzing, zoals het contactmoment (ADR-0032). De use case beslist wat ze zien.** [P]
  - De rollen `toetser` en `besluitvormer` staan in de realm. `token-controle.ts` weigert beide samen met `inwoner` of
    `beheerder`; samen met `teamleider` of `consulent` mag (besluit 6, PL5).
  - De toegang geldt voor elke aanvraag in de gemeente die op toetsen of vaststellen wacht, niet voor andere zaken.
    Een beschikking die niet (meer) wacht, geeft `404` met een auditregel.
  - Wat ze zien, staat vast in de use case: de aanvraag, de laatst verstrekte versie van het verslag en het concept;
    nooit documenten of werkaantekeningen (R-029). Een vaste veldenlijst met een test, zoals bij de teamwerkvoorraad.
  - De lijst `GET /besluiten` (PL6) geeft vaste velden zonder inhoud en schrijft een auditregel per getoonde zaak.
  - Een weigering schrijft altijd een auditregel `<handeling> geweigerd` (de routes krijgen `@ToegangInUseCase`,
    ADR-0020), ook zonder de rol: dan `403`. Dat wijkt af van beheer, waar `403` geen auditregel geeft (R-023): hier is
    het object een zaak van een inwoner.
  - Voor: toetser en besluitvormer zijn een rol per gemeente, los van het team (T7); er is geen toewijzing om op te
    toetsen.
  - Tegen: een besluitvormer kan elke wachtende zaak in de gemeente openen. De audit en "wie zag mijn gegevens" maken
    het zichtbaar; een beperking per team kan later.
- B. Een toewijzing van de beschikking aan één toetser of besluitvormer.
  - Voor: minder mensen zien een zaak.
  - Tegen: iemand moet toewijzen, en bij afwezigheid opnieuw; geen besluit vraagt erom.

### 4. De instelling per gemeente

[F] Nodig per gemeente: de toets (`altijd` of `nooit`), de functie voor de ondertekening, de verwijzing naar het
mandaatbesluit, en de lijst met voorzieningen (R-025, R-028).

- **A. In de gemeentedatabase, als tabellen die alleen de beheerrol vult (een migratie voor de testgemeenten); de
  app-rol leest ze.** [P]
  - Voor: het is gegeven van de gemeente, gaat mee in back-up en herstel, en een beschikking kan verwijzen naar de
    instelling die gold. Een scherm voor beheer kan later, met de trigger van ADR-0035.
  - Tegen: een migratie met synthetische inhoud per gemeente, zoals bij de teams.
- B. In de omgeving (`.env`, ConfigMap), zoals `GEMEENTEN`.
  - Voor: geen tabel.
  - Tegen: een wijziging is een uitrol; de instelling die gold bij een oud besluit is niet terug te vinden.

### 5. De audit, en "de regel in de audit"

[P] Nieuwe handelingen, elk met de geweigerde variant: `aanvragen`, `aanvraag registreren`,
`beschikking voorbereiden` (opslaan en aanbieden), `toetsen`, `terugsturen`, `vaststellen en bekendmaken`, en
`raadplegen` voor het lezen. Nieuwe objecttypen: `aanvraag` en `beschikking`; een weigering vóór er een aanvraag
is, schrijft op `melding`.

Voor de regel (het regel-ID waaronder het systeem iets besliste):

- **A. Geen kolom in de audit. De regel staat waar iemand hem leest: in het antwoord van het domein (de reden van een
  weigering, de uitleg van de termijn) en bij de beschikking, die de versie van het sjabloon en het wettelijk
  voorschrift vastlegt.** [P]
  - Voor: geen migratie op `audit` (LES-0014); de audit blijft zeggen wie, wat, waarvoor. Welke regel gold, volgt uit
    de handeling en het tijdstip, en de regels hebben een geldigheid.
  - Tegen: wie uit de audit alleen wil weten "op grond van welke regel", moet de handeling vertalen.
- B. Een kolom `regel` in `audit`, gevuld voor nieuwe regels.
  - Voor: de regel staat bij elke handeling.
  - Tegen: een migratie op `audit`, met een herstel uit een back-up van daarvóór als toets; oude regels hebben hem
    niet; elke use case (ruim dertig) moet hem meegeven.
- C. De regel in de tekst van de handeling ("toetsen geweigerd (R-029)").
  - Tegen: de handeling is een vaste lijst waar tests en "wie zag mijn gegevens" op rekenen.

### 6. De doelen

[F] Elk doel van een medewerker hoort bij precies één rol (ADR-0036); `rol-doel.test.ts` bewaakt het.

- **A. Drie nieuwe doelen:** `aanvraag doen` (inwoner; grondslag B-001 art. 2.3.5 lid 1), `besluit toetsen`
  (toetser) en `besluit nemen` (besluitvormer), de laatste twee met de grondslag van `besluit voorbereiden` (B-001
  art. 5.1.1 lid 1, voor art. 2.3.5) [A: eigen lezing]. De consulent registreert een aanvraag met
  `besluit voorbereiden`. Elk doel krijgt een tekst in `DOEL_TEKST` (R-024). [P]
- B. De inwoner vraagt aan met `reageren op eigen zaak`.
  - Tegen: dat doel gaat over het verslag en heeft art. 2.3.2 als grondslag, niet art. 2.3.5.

## Besluit

**1A, 2A, 3A, 4A, 5A en 6A** (besloten 2026-12-10, het voorstel).

In fase B volgen: aanvullingen op ADR-0012 (de grants: de app-rol krijgt alleen `SELECT` en `INSERT` op de
vijf tabellen en `SELECT` op de instellingen), ADR-0024 (de doelen), ADR-0031 (de berichtsoorten
`ontvangstbevestiging aanvraag` en `beschikking`), ADR-0033 (elke schrijvende use case van deze module neemt de lock
op de melding) en ADR-0036 (takken voor `aanvraag` en `beschikking`).

De vragen bij dit ADR, beantwoord met het akkoord van 2026-12-10 [F]:

- R-028: stap 8 kent alleen de aangevraagde voorziening toe. Iets anders toekennen is een gedeeltelijke afwijzing en
  hoort bij een latere stap.
- Optie 2A: elke opgeslagen versie van een concept blijft een rij, ook de niet aangeboden versies. Hoe lang ze
  blijven, is een vraag voor de privacy officer en voor stap 10 (bewaren en vernietigen); `besluit.md` BS-I6.
- Optie 3A: een weigering op de rol schrijft een auditregel `<handeling> geweigerd`, anders dan bij beheer.

Aanvulling (2026-12-10, migratie 0029, stap B3) [F]:

- Een conceptbeschikking en een beschikking hebben geen eigen ID. De sleutel is de aanvraag, met het volgnummer van de
  versie; "één beschikking per aanvraag" is zo een primaire sleutel. Het objecttype `beschikking` in de audit draagt
  het ID van de aanvraag. [P] In de concept-cases is `BES-1` een naam voor de lezer, geen ID in de database.
- Een versie wordt hoogstens één keer aangeboden. Na terugsturen slaat de consulent een nieuwe versie op en biedt die
  aan.
- De instelling staat in `gemeente_instelling` (één rij) en `voorziening`. De migratie vult ze alleen voor Vlietdorp
  en Heuvelstad, met synthetische inhoud; een gemeente zonder rij kan niet aanvragen of vaststellen. De functie en het
  mandaatbesluit mogen ontbreken; dan weigert vaststellen (GC-146).
- `beschikking.toets` legt vast welke instelling van de toets gold (`besluit.md` BS-T6).
- De database houdt de aanvraagdatum gelijk aan de dag van ontvangst in Nederlandse tijd, en de dagtekening aan de dag
  van bekendmaken. Eenheid en frequentie van de omvang zijn vrije kolommen; welke waarden mogen, volgt in stap B6 en
  fase C uit B-002.

Aanvulling (2026-12-10, aanvragen en registreren, stap B4) [F]:

- De poort van `wmo-melding` voor deze context is `application/meldingpoort.ts`: de melding vergrendelen (ADR-0033) en
  lezen met het tijdstip van de eerste verstrekking van het verslag, de cliënt van de melding, de instemming met het
  portaal, en het bericht bij de aanvraag toevoegen. De adapter `meldingpoortIn(trx)` werkt binnen de transactie van
  de aanroeper, zoals `personenopslagIn`. Het domein en de applicatielaag van `wmo-aanvraag` importeren geen adapter
  en geen tabel (`grenzen.test.ts`); alleen de eigen adapters en de module kennen de adapters van `wmo-melding`. Wat er sindsdien bij kwam, staat in de
  aanvulling van 2026-12-30.
- Twee routes: `POST /portaal/meldingen/:id/aanvraag` (rol `inwoner`, doel `aanvraag doen`) en
  `POST /meldingen/:id/aanvraag` (`@ToegangInUseCase`, de consulent van de melding, doel `besluit voorbereiden`).
  201 met de ontvangstbevestiging; 409 bij een tweede aanvraag, met de auditregel op de bestaande aanvraag; 422 met
  `reden` bij een fout in de inhoud of als R-016 nee zegt; 404 als het niet mag. Elke weigering schrijft
  `aanvragen geweigerd` of `aanvraag registreren geweigerd`.
- De volgorde in beide use cases: de lock op de melding, de toegang, al een aanvraag, de invoer, R-016, schrijven.
- [A] Bij registreren toetst R-016 op de dag van ontvangst, niet op de dag van registreren: de aanvraag is gedaan op
  de dag dat ze binnenkwam (B-007 art. 2:17 gaat over elektronisch; voor post geldt de dag van ontvangst, R-025).
- [P] Een melding zonder cliënt kan geen aanvraag krijgen: registreren weigert met 422 `geen cliënt bij de melding`.
  Geen bron; een voorzichtige keuze, omdat de aanvraag van een belanghebbende komt (B-007 art. 1:3 lid 3).
- De ontvangstbevestiging gaat als bericht naar de cliënt als die instemde met het portaal (Awb 2:14), ook na
  registreren door de consulent; zonder instemming is er geen bericht en hoort de bevestiging op papier ([Q], buiten
  de PoC).
- "Wie zag mijn gegevens" (ADR-0036) herleidt het objecttype `aanvraag` via de melding naar de inwoner
  (`raadplegingen-opslag.ts`, met een test in `aanvraag.integratie.test.ts`). `beschikking` volgt in stap B7.

Aanvulling (2026-12-10, de werkvoorraad, stap B5) [F]:

- De adapter van de melding leest de aanvraagdatum mee in dezelfde query als de eerste verstrekking van het verslag
  (één subselect op `aanvraag`, uniek per melding; geen lus). Alleen de datum; de rest van de aanvraag blijft bij
  `wmo-aanvraag`.
- De regel in `GET /werkvoorraad`, `GET /teamwerkvoorraad` en `GET /meldingen/:id` krijgt het veld `termijn`
  (`onderzoekstermijn` of `beslistermijn`); `einddatum`, `termijnstatus`, `resterendeDagen` en `uitleg` gaan over die
  termijn (R-027). De zaak geeft daarnaast `eindeOnderzoekstermijn`, en `onderzoek.binnenTermijn` blijft toetsen op
  de onderzoekstermijn, zodat een overschrijding zichtbaar blijft.
- [Q] GC-016 noemt "uitsluitend de negen vaste velden" van de teamwerkvoorraad; met `termijn` zijn het er tien.
  Voorgelegd aan Matthijs (2026-12-10); de golden case is van hem.
- Een aanvraag telt vanaf de aanvraagdatum: met een eerdere peildatum (ADR-0015) loopt nog de onderzoekstermijn.

Aanvulling (2026-12-10, voorbereiden en toetsen, stap B6) [F]:

- De stand wordt afgeleid uit de laatste versie van het concept: niet aangeboden `concept`; aangeboden en de
  instelling `nooit`, of goedgekeurd, `wacht op vaststellen`; aangeboden zonder toets `wacht op toets`; teruggestuurd
  `teruggestuurd`. Een nieuwe versie is weer `concept`, ook na een goedkeuring; de reden van de laatste terugsturing
  blijft zichtbaar tot de volgende toets.
- Opslaan en aanbieden schrijven beide de handeling `beschikking voorbereiden`; er is geen eigen handeling voor
  aanbieden (optie 6A). Dezelfde inhoud nog eens opslaan voegt geen versie toe, zodat een goedkeuring niet ongemerkt
  vervalt.
- Aanbieden, goedkeuren en terugsturen noemen de versie die de gebruiker zag; is dat niet de laatste, dan 409 met de
  reden `concept veranderd` (zoals `bijgewerkt` bij het verslag, ADR-0028 B5).
- De routes: `GET /meldingen/:id/beschikking`, `PUT .../concept` en `POST .../aanbieden` voor de consulent van de
  melding (404 met een auditregel als het niet mag); `GET /besluiten` voor de rol toetser of besluitvormer (anders
  403 zonder auditregel, zoals de teamwerkvoorraad); `GET /besluiten/:aanvraag`, `POST .../goedkeuren` en
  `POST .../terugsturen` op rol en doel (zonder de rol 403 mét een auditregel, optie 3A). De toetser opent alleen wat
  op de toets wacht, de besluitvormer alleen wat op vaststellen wacht; anders 404 met een auditregel.
- De lezende route van de consulent leest de melding via de poort met de lock (ADR-0033); een bezette melding geeft
  503 met de auditregel `raadplegen bezet`.
- [A] De naam van de gemeente op de beschikking is de naam uit de configuratie met een hoofdletter. [Q] Een eigen
  veld voor de officiële naam als die afwijkt.
- [Q] Eenheid en frequentie van de omvang zijn vrije korte tekst (hoogstens 40 tekens); de codelijsten van B-002
  horen bij de toewijzing in fase C.
- "Wie zag mijn gegevens" herleidt het objecttype `beschikking` via de aanvraag naar de melding.

Aanvulling (2026-12-10, vaststellen en bekendmaken, stap B7) [F]:

- `POST /besluiten/:aanvraag/vaststellen` met de versie die de besluitvormer zag. De volgorde van R-030: de rol
  (403 met een auditregel); de aanvraag bestaat (404); al bekendgemaakt (409); de stand is `wacht op vaststellen`,
  anders 422 met de reden `niet aangeboden`, `toets ontbreekt` of `teruggestuurd`; de versie (409 `concept
  veranderd`); de verplichte delen, ook de functie en het mandaatbesluit uit de instelling (422 `onvolledig` met
  `ontbreekt`); de instemming (422 `bekendmaken per post is nog niet mogelijk`; vervallen op 2026-12-23, zie de aanvulling over een beschikking per
  post).
- In één transactie, na de lock op de melding: de rij in `beschikking` met de volledige tekst als momentopname, het
  bericht `beschikking` voor de cliënt, de melding naar `afgerond` en één auditregel. De status zet `wmo-aanvraag` via
  de poort van `wmo-melding` (`rondAf`, optie 1A); de aanvraag schrijft niet zelf in `melding`.
- De tekst van de beschikking heeft vaste velden zonder naam of ID van een medewerker; `vastgesteld_door` staat alleen
  in de rij en in de audit (besluit 6).
- Het antwoord heeft vaste velden zonder de tekst: de stand, de dagtekening, het tijdstip, het einde van de
  beslistermijn en of de bekendmaking daarbinnen viel (afgeleid, GC-154).
- [A] De laatste dag van de bezwaartermijn: de dagtekening plus 42 dagen, verschoven volgens Atw art. 1; ze staat in
  het bericht en in de kolom `bezwaar_tot` voor de kennisgeving (migratie 0031). [Q] voor de juridische toets (R-030).
- De toewijzing voor de aanbieder (R-031) ontstaat nog niet bij het bekendmaken; dat is fase C.

Aanvulling (2026-12-10, het portaal, stap B8) [F]:

- `GET /portaal/meldingen/:id/aanvraag` (rol `inwoner`, alleen de cliënt, doel `eigen zaak volgen`): de lijst met
  voorzieningen (PL3), of de cliënt instemde met het portaal, en met een aanvraag wat is aangevraagd, de uiterste
  beslisdatum (R-026) en de dagtekening van het besluit zodra het is bekendgemaakt. Vaste velden
  (`EIGEN_AANVRAAG_VELDEN`); een auditregel `raadplegen` op de melding, en een ander krijgt 404 met
  `raadplegen geweigerd`, zoals bij "mijn zaak". De beschikking zelf leest de cliënt als bericht (R-021); deze route
  geeft de tekst niet.
- Het portaal: het scherm `/meldingen/:id/aanvragen` en het blok Aanvraag bij "mijn zaak". Zonder instemming met het
  portaal kan de inwoner aanvragen; het scherm zegt dan dat het besluit nog niet via Mijn Wmo kan komen. [Q] Alsnog
  instemmen bij het aanvragen (besluit 9) is niet gebouwd: dat vraagt een route die de instemming vastlegt.
- "Wie zag mijn gegevens" (R-024, ADR-0036) toont de rollen `toetser` en `besluitvormer`, afgeleid uit de doelen
  `besluit toetsen` en `besluit nemen`. [P] De teksten in het portaal: "Medewerker die het besluit controleert"
  en "Medewerker die het besluit neemt".

Aanvulling (2026-12-10, de werkplek, stap B9) [F]:

- Besluit voorbereiden (W6) op `/meldingen/:id/besluit`, met een link vanaf de zaak: een eigen scherm met een eigen
  raadpleging en het doel `besluit voorbereiden`; de zaak vraagt de beschikking niet op. Zonder aanvraag het formulier
  om er een te registreren (R-025); met een aanvraag de vaste delen om te lezen, het concept, opslaan en aanbieden.
  Aanbieden gaat over de opgeslagen versie: met wijzigingen die niet zijn opgeslagen vraagt het scherm eerst op te
  slaan.
- Besluiten (PL6) op `/besluiten` en `/besluiten/:aanvraag`, voor de rollen `toetser` en `besluitvormer`; één link in
  de kop. De knoppen volgen de stand en de rollen uit `GET /auth/ik`; de API toetst alles opnieuw. Vaststellen en
  bekendmaken vraagt eerst of je het zeker weet, omdat het niet terug kan.
- [A] De doelbalk van Besluiten is een vaste tekst per rol: `besluit toetsen` voor wie toetser is, anders
  `besluit nemen`; de zin over de audit noemt het tweede doel. De toegankelijkheidscheck vergelijkt de balk met de
  audittrail (#254). Komt het doel als veld in de API, dan vervalt de vaste tekst.
- De lopende termijn (R-027): de kolom heet "Einde termijn", de badge noemt de beslistermijn, en de zaak toont het
  einde van het onderzoek en van de beslistermijn naast elkaar.

Aanvulling (2026-12-20, besluiten over de open punten van fase B):

Matthijs gaf op 2026-12-20 akkoord op het voorstel bij de open punten van fase B en C. Wat daarmee vastligt [F]:

- De teksten in het portaal bij "wie zag mijn gegevens" voor de rollen `toetser` en `besluitvormer` blijven zoals
  gebouwd in stap B8: "Medewerker die het besluit controleert" en "Medewerker die het besluit neemt".
- De teksten van de kennisgeving voor de soorten `ontvangstbevestiging aanvraag` en `beschikking` blijven zoals
  gebouwd in stap B4 en B7 (`KENNISGEVINGSTEKST` in `apps/api/src/wmo-melding/domain/kennisgeving.ts`). De laatste dag
  van de bezwaartermijn daarin blijft een [A] met een vraag voor de juridische toets (R-030). Het commentaar in de
  code noemt de tekst nog een voorstel; dat gaat mee met de eerstvolgende wijziging van de code.
- Een melding zonder cliënt kan geen aanvraag krijgen (stap B4): een eigen productregel, zonder bron.
- De doelen in de audit blijven zoals gebouwd: `aanvraag doen` voor de inwoner en `besluit voorbereiden` voor de
  consulent die registreert (optie 6A; de open vraag in R-025 vervalt).
- Oorspronkelijk kwam er na terugsturen geen taak voor de consulent (vervangen door de aanvulling AUD-020). De stand `teruggestuurd` en de reden staan bij
  de zaak en op het scherm Besluit voorbereiden; dat is genoeg in de PoC.

Wat wordt opgelost, in een eigen pull request [P]: alsnog instemmen met het portaal bij het aanvragen (de [Q] van
stap B8). Zonder die stap kan een inwoner zonder instemming aanvragen, maar kan het besluit daarna niet worden
bekendgemaakt. De golden case GC-016 (tien velden) past Matthijs zelf aan.

Aanvulling (2026-12-20, alsnog instemmen bij het aanvragen):

- [F] Gebouwd: `POST /portaal/meldingen/:id/aanvraag` neemt optioneel `instemmingPortaal: true`. De instemming komt
  in `instemming_portaal` met de herkomst `aanvragen in het portaal` (migratie 0040 verruimt de check), in de
  transactie van de aanvraag en alleen als die slaagt. Geen eigen route: de instemming hoort bij de handeling
  `aanvragen` en krijgt geen eigen auditregel, zoals bij het melden (ADR-0028). Het scherm Aanvraag doen toont het
  keuzevakje alleen aan wie nog niet instemde. Uitgewerkt in R-025; concept-case GC-171.
- [P] De teksten op het scherm ("Ik ontvang berichten van de gemeente via Mijn Wmo" en de uitleg erbij).
- [Q], beantwoord op 2026-12-23 (aanvulling "later alsnog instemmen", hieronder). Wie al aanvroeg zonder in te stemmen, kan niet alsnog instemmen. Dat vraagt een eigen route en een plek op het
  scherm van de zaak; het hoort bij de vraag wat er gebeurt als bekendmaken per post nodig is.
- [Q], beantwoord op 2026-12-23 (dezelfde aanvulling). Geen scenario in `tests/specificaties/`: een instemming kan niet terug en de testinwoners zijn gedeeld
  (LES-0011). De unittests, de componenttests en een integratietest met een eigen persoon dekken het gedrag.

Wat wacht op een antwoord van buiten, en dus [Q] blijft: de vragen voor de privacy officer, de juridische toets en het
klantpanel in R-028, R-029 en R-030. Een eigen veld voor de officiële naam van de gemeente is uitgesteld (een issue).

Aanvulling (2026-12-23, een nieuwe versie van het verslag laat de aanbieding vervallen; AUD-001, #533):

[F] Besloten door Matthijs op 2026-12-23. Aanleiding: de toets en het vaststellen keken alleen naar de versie van het
concept. Werd het verslag na het aanbieden of na de goedkeuring gecorrigeerd, dan stelde de besluitvormer zonder
waarschuwing vast, en noemde de beschikking een versie van het verslag die niemand bij de toets had gezien.

Overwogen:

- A (gekozen): de aanbieding, met haar goedkeuring, geldt voor één versie van het verslag en vervalt bij een nieuwe
  versie. De consulent biedt opnieuw aan, ook met dezelfde tekst; de toets begint opnieuw. Nadeel: ook een kleine
  correctie kost een nieuwe toets.
- B: de goedkeuring blijft staan en de beschikking noemt de versie die is getoetst. Afgewezen: de inwoner krijgt dan
  een beschikking op een verslag dat al is gecorrigeerd, terwijl het college rekening houdt met de uitkomsten van het
  onderzoek (B-001 art. 2.3.5 lid 3).
- C: alleen de besluitvormer waarschuwen. Afgewezen: de toets gaat dan nog steeds over een ander verslag.

Wat daarmee vastligt [F]:

- Het moment dat telt is het verstrekken van een nieuwe versie van het verslag: het verwerken van een correctie, of de
  eerste verstrekking als er zonder verslag was aangeboden. Een open correctieverzoek of "niet overnemen" verandert
  niets. Elke nieuwe versie telt; het systeem beoordeelt niet of de wijziging ertoe doet.
- `aanbieding` krijgt de kolom `verslagversie` (migratie 0054): de versie waarop is aangeboden, `0` als er geen
  verstrekt verslag was, en `null` voor een aanbieding van vóór de migratie. Van die laatste is niet vast te stellen
  welke versie de consulent zag (een tijdstip bewijst dat niet, LES-0023). Zo'n open aanbieding vervalt daarom één
  keer; wat al is bekendgemaakt, verandert niet.
- Een zesde stand, `aanbieding vervallen`, afgeleid zoals de andere (optie 2A): aangeboden, niet teruggestuurd en niet
  bekendgemaakt, op een andere versie van het verslag dan de laatst verstrekte. Het is iets anders dan
  `teruggestuurd`: er is geen toetser die iets vond en er is geen reden om te lezen.
- Wie aanbiedt, goedkeurt, terugstuurt of vaststelt, stuurt naast `versie` ook `verslagversie` mee: de versie die op
  het scherm stond, of `null` als er geen verslag stond. Klopt ze niet, ontbreekt ze, of is de aanbieding vervallen,
  dan `409` met de reden `verslag veranderd` en een auditregel `... geweigerd`. De toets valt na de lock op de melding
  (ADR-0033), die ook het verwerken van een correctie neemt.
- Opnieuw aanbieden is één handeling: in de stand `aanbieding vervallen` voegt aanbieden een kopie van de laatste
  versie van het concept toe en biedt die aan. De regel "een versie wordt hoogstens één keer aangeboden" blijft zo
  staan, en de oude aanbieding en goedkeuring blijven bewaard.
- Een vervallen aanbieding staat niet in de lijst Besluiten en is er niet te openen (`404`, zoals elke stand die niet
  op de toetser of besluitvormer wacht). De consulent ziet de stand op Besluit voorbereiden.
- [Q] Een signaal aan de consulent in de werkvoorraad is er nog niet; dat hoort bij AUD-020.

## Gevolgen

- Positief:
  - De domeinlaag van de melding groeit niet; de nieuwe context heeft een eigen plek met eigen regels. [P]
  - Geen UPDATE-recht erbij en geen migratie op `audit`. [P]
  - Elke stap (opslaan, aanbieden, toetsen, vaststellen) is terug te vinden, ook zonder de audit. [P]
- Negatief:
  - "Wie zag mijn gegevens" krijgt twee objecttypen erbij; vergeet de adapter er een, dan ziet de inwoner de toets of
    het besluit niet. Een test per objecttype vangt dat (ADR-0036). [P]
  - Twee modules hangen via poorten aan elkaar; de werkvoorraad vraagt per melding de aanvraagdatum op. [P] Eén query
    met een join in de adapter, geen lus.
  - Een besluitvormer kan elke wachtende zaak in de gemeente openen (optie 3A). [F]
  - Een back-up van vóór de migratie kent de tabellen niet; de migratie moet ook op een herstelde database slagen
    (LES-0014). [F]
- Omkeerbaarheid: 1 en 3 zijn code en kunnen later anders. 2 is duur na de eerste echte beschikking: de tabellen zijn
  dan bewijs. 5A laat B later toe, voor nieuwe regels. 4A naar B kan altijd; andersom ook.

## Aanvulling 2026-12-23 • Teruggestuurd besluit (AUD-020)

Besloten door Matthijs. De consulent moet bij de dagstart zien dat een besluit opnieuw werk vraagt.
De eerdere keuze om alleen de stand op het besluitscherm te tonen vervalt.

- De toets bij de hoogste **aangeboden** versie bepaalt het signaal. Bij terugsturen ontstaat één afgeleide
  open taak met het tijdstip van de toets. De sleutel is stabiel per melding en aangeboden volgnummer.
- Opslaan van een nieuw concept laat de taak staan. Opnieuw aanbieden beëindigt haar, ook als de oude reden
  op het besluitscherm nog zichtbaar is. Een nieuwe terugsturing levert een nieuwe taak op.
- De actuele toewijzing bepaalt wie de taak ziet (ADR-0029). Er is geen aparte opslag of afhandelknop.
  De historische terugsturing blijft een besluitmoment. De reden blijft achter de bestaande doelcontrole (ADR-0024).

## Aanvulling 2026-12-23 · gelijktijdig opslaan (AUD-021)

- Besluit van Matthijs [P]. Bij het opslaan van een conceptbeschikking is `conceptversie` verplicht.
  De waarde is de gelezen `concept.versie`, of null vóór de eerste opslag. Ontbrekend of ongeldig geeft 400.
  Onder de bestaande lock en na de toegangscontrole vergelijkt de API dit met het laatste volgnummer.
  Een verschil geeft 409 met reden `concept veranderd` en de bestaande auditregel voor geweigerd voorbereiden,
  zonder tekst. Ook bij twee eerste schrijvers slaagt er maar één. Ongewijzigde inhoud met de juiste versie
  voegt nog steeds geen rij toe.
- Na een conflict vergelijkt de consulent de eigen invoer met een opnieuw opgevraagde beschikking.
  Dezelfde regels voor hervatten en ingetrokken toegang gelden als bij het verslag (ADR-0028).
  Een bekendgemaakte beschikking kan niet worden hervat. Het aanbieden en vaststellen blijven de versies
  van het besluit én het verstrekte verslag controleren volgens AUD-001.

## Aanvulling 2026-12-23 • Een beschikking per post (AUD-004, migratie 0059)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 op het plan "besluit per post", in twee handelingen. Voor Jeugd staat het in
  ADR-0031, aanvulling 2026-12-23; de opties zijn dezelfde. Vervangt besluit 9 van briefing E waar dat zegt dat een beschikking zonder
  instemming niet kan worden bekendgemaakt.

Aanleiding:

- [F] Zonder instemming mag een beschikking niet via het portaal (B-007 art. 2:8). Vaststellen weigerde, en de zaak kon niet verder terwijl
  de beslistermijn doorliep.
- [F] Een besluit werkt pas na bekendmaking, door toezending of uitreiking (art. 3:40 en 3:41 lid 1).

Besluit:

- Vaststellen en bekendmaken zijn per post twee handelingen. De besluitvormer stelt vast; de consulent van de melding drukt de brief af en legt
  de dag van verzending vast. Via het portaal blijft het één handeling.
- `beschikking` krijgt `kanaal` (`portaal` of `post`) en `vastgesteld_op`. Bij `portaal` staat `bekendgemaakt_op` er altijd, bij `post` nooit: de
  bekendmaking is dan de rij in `beschikking_verzending`, hoogstens één per aanvraag. Geen van beide rijen verandert nog.
- [P] `vastgesteld_op` stond niet in het plan. Zonder die kolom had een beschikking per post geen tijdstip, want `bekendgemaakt_op` is er dan
  leeg.
- Een zevende stand, `vastgesteld, nog te versturen`, afgeleid zoals de andere (optie 2A). Zolang die geldt, blijft de melding `in behandeling`,
  loopt de beslistermijn door en heeft de zaak nog geen bewaarcategorie (R-034 van archief).
- De taak `besluit versturen` is afgeleid, zoals `besluit teruggestuurd`: ze verdwijnt met het vastleggen van de verzending.
- De toewijzing aan de aanbieder ontstaat bij het vastleggen van de verzending. Of ze gemaakt kan worden, toetst het systeem ook al bij het
  vaststellen, zodat de brief niet weggaat en het vastleggen daarna strandt.
- Anders dan bij Jeugd is er geen toets op gezag bij het openen van de brief, en dus geen eis dat de brief eerst is geopend.
- Het systeem drukt niets af en verstuurt niets. De brief heeft geen adres.

Gevolgen:

- Positief: een cliënt zonder instemming krijgt een beschikking, en de bezwaartermijn begint op de echte dag.
- Negatief: de verzenddag rust op wat de consulent vastlegt. Een vergissing is niet te herstellen in het systeem.
- Omkeerbaarheid: hoog zolang er geen beschikking per post is. Daarna weigert het terugdraaien van de migratie.

Open:

- [Q] Aangetekend versturen of ander bewijs van verzending: jurist.
- [Q] Het adres op de brief, ook bij een geheim adres: privacy officer.

## Aanvulling 2026-12-23 • Later alsnog instemmen (AUD-004, migratie 0060)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 op het plan "alsnog instemmen en intrekken", deel 1. Voor Jeugd staat het in
  ADR-0031, aanvulling met dezelfde naam.

Aanleiding:

- [F] Wie aanvroeg zonder in te stemmen met berichten via het portaal, kon dat daarna niet meer doen. Het besluit ging dan altijd per post,
  ook als de cliënt intussen liever het portaal had. Hetzelfde gold als de consulent de aanvraag registreerde.
- [F] De geadresseerde maakt zelf uitdrukkelijk kenbaar dat hij langs die weg bereikbaar is (B-007 art. 2:8 lid 1). De wet noemt geen vast
  moment.

Opties:

1. Niets doen: het besluit gaat per post. Veilig, maar de cliënt heeft geen keuze meer.
2. De cliënt stemt later zelf in, bij de eigen zaak, tot het besluit is vastgesteld.
3. De consulent legt de instemming vast namens de cliënt. Dan is niet te zien dat de cliënt het zelf uitdrukkelijk liet weten.

Besluit: optie 2 [P].

- Alleen de cliënt, met het doel `aanvraag doen`. De knop staat in een eigen blok dat vooraf zegt wat er verandert. Er is geen vinkje dat al aan staat.
- De instemming is een nieuwe rij in `instemming_portaal`, met de herkomst `later in het portaal`. Ze geldt voor de persoon en voor alle
  berichten van de Wmo, zoals de andere herkomsten. Eerdere berichten ontstaan niet alsnog.
- De grens is het vaststellen, niet het versturen van de brief. Het kanaal staat bij de beschikking (aanvulling hierboven) en verandert niet meer.
- Instemmen neemt dezelfde lock op de melding als vaststellen (ADR-0033).
- Anders dan bij het melden en het aanvragen heeft deze instemming een eigen auditregel, `instemmen met het portaal`, ook bij een weigering:
  ze hoort niet bij een andere handeling.

Gevolgen:

- Positief: de cliënt kan zijn keuze herzien zolang dat voor het besluit nog uitmaakt.
- Negatief: van vastgesteld tot verstuurd kan het niet meer, ook al ligt de brief nog bij de gemeente.
- Omkeerbaarheid: hoog. Terugdraaien van de migratie laat een gegeven instemming staan; een nieuwe met deze herkomst kan dan niet meer.

Open:

- [Q] De instemming intrekken kan nog steeds niet. Moet dat kunnen, en vanaf wanneer werkt het dan? Jurist.

## Aanvulling 2026-12-24 • Een aanbieding geldt ook voor de inrichting van dat moment (AUD-016, migratie 0066)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "inrichting met geschiedenis", deel 2. Deel 1 is ADR-0051.

Aanleiding:

- [F] De stand van een aangeboden besluit las de toets en de ondertekening uit de instelling van nu. Zette de gemeente de toets uit, dan ging een
  besluit dat op de toets wachtte, ongetoetst naar de besluitvormer. Wijzigde ze de functie of het mandaatbesluit, dan ging het besluit uit met een
  ondertekening die bij de toets niemand had gezien.

Opties:

1. Niets doen, en alleen de geschiedenis van ADR-0051. Dan is het achteraf te zien, maar het besluit is al uit.
2. De aanbieding legt vast wat er gold, en vervalt als dat verandert. De consulent biedt opnieuw aan.
3. De aanbieding legt vast wat er gold, en het besluit gaat uit met de oude ondertekening. Dan ondertekent iemand op grond van een mandaat dat
   misschien niet meer bestaat.

Besluit: optie 2 [P], zoals bij een nieuwe versie van het verslag.

- `aanbieding` krijgt `toets`, `functie` en `mandaatbesluit`. `jeugdaanbieding` krijgt `functie` en `mandaatbesluit`: Jeugd kent geen toets.
- Het vervallen is afgeleid, zoals elke stand (optie 2A). Zet de gemeente de instelling terug voordat er opnieuw is aangeboden, dan geldt de aanbieding
  weer.
- Vaststellen, goedkeuren en terugsturen geven `409` met de reden `inrichting veranderd`. Veranderde ook het verslag, dan gaat dat voor.
- De consulent wijzigde de instelling niet zelf en merkt er dus niets van. Daarom is er een afgeleide taak `besluit opnieuw aanbieden`, bij de Wmo en bij
  Jeugd. Bij de Wmo staat er sinds wanneer: de dag van aanbieden, want de app-rol kan de geschiedenis van de inrichting niet lezen (ADR-0051).
- Jeugd houdt zijn vijf standen: het concept is weer `concept`, met `inrichtingVeranderd`. Ook daar wordt een versie voortaan hoogstens één keer met
  dezelfde beoordeling aangeboden; dezelfde inhoud opnieuw aanbieden is een nieuwe versie.
- Van een aanbieding van vóór migratie 0066 is niet bekend wat er gold. Ze houdt het gedrag van toen en vervalt niet. Dat is anders dan bij migratie 0054,
  omdat hier niets erop wijst dat er iets veranderde.

Gevolgen:

- Positief: een besluit gaat niet uit met een toets of ondertekening die bij het aanbieden niet gold.
- Negatief: wijzigt een gemeente haar mandaatbesluit, dan moet elk besluit dat op dat moment wacht, opnieuw worden aangeboden en getoetst.
- Omkeerbaarheid: hoog. Down laat de aanbiedingen staan, met het gedrag van vóór deze aanvulling.

## Aanvulling 2026-12-24 • Wie voorbereidde, stelt niet vast (AUD-032, migratie 0067)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Ja, alle zes"). Vervangt PL5, optie B, voor wie voorbereidde.

Aanleiding:

- [F] Bij de Wmo bepaalden alleen de rollen wie vaststelt (PL5). In een gemeente zonder toets kon één medewerker onderzoek, verslag, concept en
  vaststelling doen, met een opdracht aan een aanbieder erachteraan. Jeugd weigerde alleen wie een versie van het concept opsloeg of aanbood; wie
  de beoordeling schreef, kon wel vaststellen.
- [F] Geen openbare bron eist vier ogen op een eerste besluit. B-007 art. 10:3 regelt het mandaat, niet wie voorbereidt.

Opties:

1. Niets doen: de audittrail laat zien wie wat deed.
2. Wie voorbereidde, stelt niet vast, in beide domeinen en zonder uitzondering. Een kleine gemeente kan dan vastlopen.
3. Zoals 2, met bij de Wmo een instelling waarmee een gemeente het uitdrukkelijk toestaat.

Besluit: optie 3 [P].

- Wmo: `422` `eigen zaak` voor wie een versie van het verslag verstrekte, het concept van het verslag het laatst opsloeg, of een versie van de
  conceptbeschikking opsloeg of aanbood. Niet als `gemeente_instelling.voorbereider_mag_vaststellen` waar is. Die staat standaard uit, en een wijziging
  staat in de geschiedenis van de inrichting (ADR-0051).
- Jeugd: wie een versie van de beoordeling schreef, telt nu mee. Zonder instelling.
- De toetser blijft zoals hij was: hij toetst geen concept dat hij opsloeg of aanbood, en hij mag wel vaststellen.
- [A] Het verslag bewaart alleen wie het concept het laatst opsloeg. Wie er eerder in schreef en de zaak overdroeg, telt niet mee. Een geschiedenis van
  het concept is een eigen besluit.

Gevolgen:

- Positief: een besluit van één persoon kan alleen als de gemeente daar zelf voor koos, en dat is later terug te zien.
- Negatief: een gemeente met één besluitvormer die ook onderzoek doet, moet de instelling aanzetten of iemand anders laten vaststellen.
- Omkeerbaarheid: hoog. Down haalt de kolom weg; de regel is één voorwaarde in `vaststellen.ts`.

## Aanvulling 2026-12-25 • Een aanbieding vervalt ook als het product stopt (AUD-071)

- Status: besloten, met ADR-0051, aanvulling 2026-12-25. Daar staan de opties en de gevolgen.
- `vervallenDoor` kent een derde waarde, `product beëindigd`. De volgorde is: verslag, product, inrichting. Het verslag gaat voor omdat de consulent dan de
  inhoud opnieuw moet bekijken; het product gaat vóór de inrichting omdat hij dan zelf iets moet aanpassen.
- Sinds 2026-12-28 is er een vierde, `aanbod veranderd`: de gemeente wijzigde de aanbieder of het product. Zie ADR-0052, aanvulling 2026-12-28.

## Aanvulling 2026-12-25 • De versie van het programma en de rol staan bij het besluit (AUD-073, migratie 0084)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel van het verbeterprogramma. Geldt ook voor Jeugd (ADR-0042).

Aanleiding:

- [F] Bij een besluit staan de tekst, de versie van het sjabloon, wie besloot en wanneer. Met welke code het is gemaakt, staat er niet. Verandert een
  regel, dan is achteraf niet na te gaan volgens welke versie van die regel een oud besluit is genomen.
- [F] Een medewerker kan meer rollen hebben, en zijn rollen kunnen veranderen. In welke rol hij besloot, is later niet meer af te leiden.

Opties:

1. Een versienummer dat iemand ophoogt. Leesbaar, maar het klopt alleen als niemand het vergeet.
2. De commit waarvan het image is gebouwd. Klopt altijd, en leidt naar de precieze code, de regels en de specificaties van die dag.
3. De versie van elke gebruikte regel apart. Het meest precies, maar de regels hebben nu geen eigen versie.

Besluit: optie 2 [P].

- `beschikking` en `jeugdbesluit` krijgen `programmaversie` en `rol`. Ze zijn er allebei of geen van beide.
- `scripts/ci/images.sh` geeft de commit mee bij het bouwen, met `-gewijzigd` erachter als de werkmap anders was. De API leest hem bij de start uit
  `PROGRAMMAVERSIE`. Buiten een image is de versie `onbekend`. Het script faalt als het image de commit niet draagt.
- De rol is de rol die het besluit toestond: `besluitvormer` of `jeugdbesluitvormer`. Zijn andere rollen komen er niet bij.
- Een besluit van vóór de migratie houdt beide velden leeg: invullen zou een aanname zijn.
- Een test bewaakt dat de tekst van een besluit niet verandert zonder een nieuwe versie van het sjabloon.

Gevolgen:

- Positief: van een besluit is de code terug te vinden, zolang de repository bestaat.
- Negatief: de commit zegt een jurist of een inwoner niets. Wie de regel van toen wil lezen, heeft iemand nodig die in de repository kan kijken.
- De velden staan in de database en nog niet op een scherm.
- De inrichting van de gemeente op dat moment staat niet bij het besluit, op de toets en de ondertekening na. Daarvoor is de geschiedenis van ADR-0051.
- Omkeerbaarheid: redelijk. Down weigert zolang een besluit een versie draagt.

## Aanvulling 2026-12-30 • Wat de melding en de aanvraag van elkaar mogen gebruiken (#470, #580)

- Status: besloten. Matthijs koos op 2026-12-30 "Lezen mag, schrijven alleen via eigenaar". Dit vervangt in optie 1A "elke kant via één smalle poort", en in de
  aanvulling bij stap B5 "alleen de datum; de rest van de aanvraag blijft bij `wmo-aanvraag`".

Aanleiding:

- [F] De verzender van `wmo-aanvraag` schreef zelf in `taak`, een tabel van de melding. Optie 1A verbiedt dat.
- [F] De adapters van de melding lezen tien tabellen van de aanvraag: voor de werkvoorraad, de afgeleide taken, de stappen en "wie zag mijn gegevens".
  Het ADR noemde alleen de aanvraagdatum.
- [F] De aanvraag gebruikt meer van de melding dan `meldingpoort.ts`: ook de toegangstoets, de kop van de zaak en de fouten die daarbij horen.
- [F] De test bewaakte alleen de imports van het domein en de applicatielaag van `wmo-aanvraag`, en geen enkele tabel.

Opties:

1. Lezen mag volgens een lijst, schrijven alleen via de module die de tabel bezit. Een test bewaakt beide kanten.
2. Alles via een vaste doorgang, ook het lezen. De grens is dan het scherpst, maar de werkvoorraad moet de gegevens van twee modules in de code samenvoegen, of een
   query van de aanvraag gebruiken voor elke lijst van de melding.
3. Alleen dit ADR aanpassen aan de code. Dan bewaakt niets dat er morgen iets bij komt.

Besluit: optie 1.

- **Schrijven.** Alleen de module die een tabel bezit, voegt er een rij aan toe, wijzigt of verwijdert er een. Wie welke tabel bezit, staat in
  `apps/api/src/testhulp/wmo-tabellen.testhulp.ts`. De verzender maakt de taak `retourbericht` nu via `retourtaak-opslag.ts` van `wmo-melding`. Dat is een eigen
  bestand naast de poort, omdat de verzender met een eigen databaserol draait (ADR-0038, optie 4A). De rechten van die rol veranderen niet.
- **De melding leest van de aanvraag** deze tabellen: `aanvraag`, `aanvraagintrekking`, `conceptbeschikking`, `aanbieding`, `toets`, `beschikking`,
  `beschikking_verzending`, `toewijzing_aanbieder`, `uitgaand_bericht` en `retourbericht`. Verder gebruikt ze vijf bestanden: `domain/beslistermijn`,
  `domain/conceptbeschikking`, `domain/termijnstatus-beslistermijn`, en de adapters `aangeboden-lezen` en `producten-lezen`. Erbij sinds ADR-0055, omdat de
  beslistermijn in de werkvoorraad ermee rekent: de adapter `uitstel-lezen` (R-089), en de adapter `aanvulling-lezen` met de tabellen `aanvulverzoek` en
  `aanvulontvangst` (R-090).
- **De aanvraag leest van de melding** geen enkele tabel zelf. Ze gebruikt deze bestanden:
  - uit het domein: `meldingsdatum`, `reactie`, `taak` en `verslag`;
  - uit de applicatielaag: `meldingpoort` (vergrendelen, lezen, en alles wat de aanvraag in de melding laat schrijven), en voor de toegang en de kop van de zaak
    `client-van-de-zaak`, `eigen-zaak-inzien`, `melding-herverdelen`, `melding-inzien`, `poorten`, `werkvoorraad-regel` en `zaakkop`;
  - uit de adapters: `meldingpoort`, `portaal-opslag`, `retourtaak-opslag` en `verslagversies-lezen`, en `werkvoorraad.controller` voor het lezen van het ID en
    het vertalen van een fout naar HTTP. Erbij sinds ADR-0055: de adapter `zaakeinde`, want een gesloten zaak staat niet op de lijst Besluiten (R-092). Doorsturen en
    sluiten kunnen ook zonder aanvraag, dus de tabellen `doorsturing` en `zaaksluiting` zijn van `wmo-melding`.
- **De test.** `apps/api/src/wmo-aanvraag/grenzen.test.ts` heeft dezelfde lijsten. Ze faalt bij iets wat er niet op staat, en ook bij iets op de lijst dat niemand meer
  gebruikt. Een uitbreiding van de lijst is een regel in de test en hier, in dezelfde pull request. Testbestanden vallen erbuiten.

Gevolgen:

- Positief: een nieuwe afhankelijkheid tussen de twee valt op in de review, en geen van beide kan ongemerkt de gegevens van de ander wijzigen.
- Negatief: verandert de aanvraag een van de tien tabellen, dan kan een query van de melding breken. De typecontrole vangt
  een kolom die verdwijnt, behalve in losse SQL zoals bij "wie zag mijn gegevens"; daar en bij een andere betekenis moeten de integratietests het vangen.
- Negatief: wanneer een besluit is teruggestuurd, vervallen of nog op de post moet (R-028, R-029 en R-030), staat in SQL bij de melding én in het domein van de aanvraag. Wie zo'n
  regel wijzigt, moet beide aanpassen.
- De test leest de code en niet de database. Een tabelnaam die uit een variabele komt, ziet ze niet.
- Omkeerbaarheid: hoog. Optie 2 kan later nog, per tabel.
