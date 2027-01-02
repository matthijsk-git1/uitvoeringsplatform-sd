# Regels: Wmo-melding

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één golden case.
Code verwijst naar het regel-ID.

## R-001 Onderzoekstermijn

- Bron:
  - B-001, Wmo 2015 art. 2.3.2 lid 1 [F]: "zo spoedig mogelijk, doch uiterlijk binnen zes
    weken, een onderzoek".
  - B-006, Algemene termijnenwet art. 1 lid 1, art. 3 en art. 4 onder a [F].
  - B-011, CRvB 2018:3972, telwijze (review nodig).
  - B-007, Awb art. 2:20, ontvangst van een digitale melding (review nodig).
  - B-001, Wmo 2015 art. 2.3.2 lid 2 [F]: binnen zeven dagen na de melding de gelegenheid een
    persoonlijk plan in te dienen. B-006, Atw art. 1 lid 1 en art. 2 [F].
  - B-008, memorie van toelichting par. 3.4, en B-007, Awb art. 2:25 [F]: het tijdstip van de
    melding vastleggen en kunnen bewijzen wanneer een bericht binnenkwam.
- Geldig: vanaf 2015-01-01 [A]; art. 2.3.2 lid 1 nagelezen in de versies van 2026-01-01 en
  2026-07-01 (woordelijk gelijk). Of lid 1 sinds 2015 ongewijzigd is, is niet nagelopen [Q].
- Regel:
  - De onderzoekstermijn eindigt 42 kalenderdagen na de meldingsdatum. De meldingsdatum is
    dag 0 (besluit B1).
  - Valt die dag op een zaterdag, zondag of algemeen erkende feestdag, dan eindigt de termijn
    op de eerstvolgende dag die dat niet is (Atw art. 1 lid 1; besluit B2). Feestdagen: Atw
    art. 3 lid 1 en 2, plus de dagen die op grond van art. 3 lid 3 zijn gelijkgesteld (B-009).
    De concrete datums staan in `feestdagen.md` (2026 tot en met 2028 volledig; voor de dagen van 2028 die van
    Pasen afhangen is de bron de algemeen verbindend verklaarde cao in de Staatscourant, B-053, met B-054 voor
    Hemelvaartsdag: optie B, Matthijs 2026-12-06). Valt een datum die de
    regel moet beoordelen in een jaar dat de tabel niet volledig dekt, dan geeft de code een
    fout in plaats van een einddatum. Een scherm dat de termijn alleen toont, zegt dan "onbekend"; melden geeft de fout
    door (ADR-0015, aanvulling 2026-12-22).
  - De meldingsdatum is de kalenderdatum in Nederlandse tijd (Europe/Amsterdam) waarop de
    melding de gemeente bereikt, ongeacht het kanaal. Niet de datum van registratie en niet
    de datum waarop een contactmoment aan een werkproces wordt gekoppeld (besluit B4).
  - Het exacte ontvangsttijdstip wordt bewaard en verandert daarna niet, net als de meldingsdatum
    [P] (`besluiten-briefing-b.md`; steunt op B-008 par. 3.4 en B-007 art. 2:25). De database laat
    de app-rol van een melding alleen status en toewijzing wijzigen. Meldingen van vóór migratie
    0007 hebben geen ontvangsttijdstip; dat wordt niet gegokt.
  - De wettelijke plangelegenheid voor het persoonlijk plan telt als de onderzoekstermijn: de
    meldingsdatum is dag 0, het einde is dag 7, en valt dat op een zaterdag, zondag of feestdag,
    dan schuift het naar de eerstvolgende dag die dat niet is (B-001 art. 2.3.2 lid 2; B-006 art. 1
    lid 1; vraag 1 optie A in `besluiten-briefing-b.md`). De datum heet "einde wettelijke
    plangelegenheid", niet "uiterste datum": een later plan wordt nooit geweigerd (R-VB3, gebouwd in
    R-020).
  - Atw art. 2 (minstens twee werkdagen in de termijn) is niet gebouwd [A]: met de feestdagentabel
    van 2026 tot en met 2028 bevat de plangelegenheid altijd minstens twee werkdagen. Een test loopt elke
    meldingsdatum in die jaren na; een nieuw jaar in de tabel valt er vanzelf onder.
- Uitleg aan de gebruiker:
  - Gewoon: "Het onderzoek moet uiterlijk op [datum] klaar zijn: zes weken na de melding van
    [datum] (Wmo 2015, art. 2.3.2)."
  - Verschoven: "Het onderzoek moet uiterlijk op [datum] klaar zijn: zes weken na de melding
    van [datum] valt op een [zaterdag/zondag/feestdag], daarom schuift het einde naar de
    eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1)."
- Besluiten (Matthijs, 2026-10-16), toelichting in `besluiten-golden-cases.md`:
  - B1: dag van melding is dag 0, einde = meldingsdatum + 42 dagen.
  - B2: de Algemene termijnenwet wordt toegepast.
  - B4: de meldingsdatum is de dag van ontvangst, in Nederlandse tijd.
- Open vragen:
  - [Q] B3, opschorting: de Wmo regelt geen opschorting; de memorie van toelichting (B-008)
    noemt overleg en instemming met een langere duur. Voorlopig [P]: geen opschorting in het
    systeem; de wettelijke einddatum blijft altijd staan. Besluit nog open.
  - [F] Feestdagentabel 2028: opgelost op 2026-12-06 (optie B). De dagen die van Pasen afhangen staan in B-053, een
    tekst van cao-partijen die de minister algemeen verbindend verklaarde, met een bekende fout voor 2027
    (`feestdagen.md`). Zodra de Rijksoverheid (B-017) 2028 noemt, de bron vervangen.
  - [Q] Startmoment bij een mondelinge of telefonische melding, en bij een melding die bij een
    partner van de gemeente binnenkomt, zoals een gebiedsteam (B-015).
- Golden cases: GC-001, GC-002, GC-003 en GC-011; plangelegenheid GC-027 t/m GC-032 en GC-036;
  ontvangsttijdstip GC-050; GC-127 en GC-128 (2028)
- Code: `apps/api/src/wmo-melding/domain/onderzoekstermijn.ts`, `plangelegenheid.ts`,
  `meldingsdatum.ts` (B4) en, in `kalender/domain/`, `feestdagen.ts` en `zes-weken.ts` (gedeeld met R-030 en R-043); het ontvangsttijdstip in `melding-indienen.ts` en
  migratie `0007-ontvangsttijdstip.ts`

## R-002 Termijnrisico in de werkvoorraad

- Bron: eigen productregel [P], geen wettelijke regel. De interne documentatie kent voor deze
  termijn geen grenzen of statussen.
- Geldig: vanaf de start van de PoC; productregel, geen wettelijke ingangsdatum.
- Regel: een melding krijgt een termijnstatus op basis van de resterende kalenderdagen tot het
  einde van de onderzoekstermijn (R-001, dus na een eventuele verschuiving) op de peildatum:
  - `ruim`: meer dan 14 dagen
  - `let op`: 1 tot en met 14 dagen
  - `vandaag`: 0 dagen
  - `verstreken`: minder dan 0 dagen
  - `onderzoek uitgevoerd`: het onderzoek is op of vóór de peildatum uitgevoerd (R-013), ongeacht de resterende
    dagen; dan zonder resterende dagen, en ook als het einde van de termijn niet te bepalen is. De melding blijft in
    de werkvoorraad zolang de status `afgerond` niet bestaat [P] (besluit 9, Matthijs 2026-12-05; GC-124)
- Dat de resterende dagen kalenderdagen zijn, staat er niet letterlijk; het volgt uit R-001
  [A].
- De 14 dagen gelden als de gemeente niets instelde. De beheerder kan een ander getal kiezen (R-077).
- Golden cases: GC-004 tot en met GC-008, en GC-010; GC-124
- Code: `apps/api/src/wmo-melding/domain/termijnstatus.ts`; de regel per melding in `werkvoorraad-regel.ts`. Met een
  aanvraag loopt de beslistermijn en geldt R-027 (`docs/context/wmo-aanvraag/regels.md`)

## R-003 Sortering werkvoorraad

- Bron: eigen productregel [P]
- Geldig: vanaf de start van de PoC; productregel, geen wettelijke ingangsdatum.
- Regel: de werkvoorraad sorteert op einddatum onderzoekstermijn (R-001), oudste eerst; bij
  gelijke einddatum op meldingsdatum, oudste eerst; bij gelijke einddatum en meldingsdatum op
  melding-ID, oplopend (besluit Matthijs, 2026-10-16), zodat de volgorde altijd vastligt.
- Meldingen zonder te bepalen einde (een jaar buiten de feestdagentabel) staan daarna, op meldingsdatum en ID
  (ADR-0015). Meldingen met de termijnstatus `onderzoek uitgevoerd` (R-002) staan helemaal onderaan, onderling ook
  volgens deze regel [P] (besluit 9; bevestigd door Matthijs op 2026-12-09 met GC-125). Zo staat bovenaan wat nog binnen
  de termijn moet.
- Golden cases: GC-009; GC-125
- Code: `apps/api/src/wmo-melding/domain/werkvoorraad-volgorde.ts`; de einddatum is die van de lopende termijn (R-027)

## R-004 Status van een melding

- Bron: eigen productregel [P], geen wettelijke regel. De Wmo regelt geen statussen, alleen het
  onderzoek binnen zes weken (B-001, art. 2.3.2 lid 1) [F]. De interne bronnen beschrijven geen
  statusmodel voor de melding (I-002 noemt alleen fasen). Besluiten S1 t/m S5 (Matthijs,
  2026-10-16), toelichting in `besluiten-statusmodel.md`.
- Geldig: vanaf de start van de PoC; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een melding heeft precies één status: `nieuw`, `in behandeling` of `afgerond`. Een nieuwe
    melding is `nieuw` (S2).
  - De status staat los van de toewijzing; een `nieuw`e melding kan al toegewezen zijn (S1).
  - Oppakken: `nieuw` wordt `in behandeling`. Alleen de consulent aan wie de melding is
    toegewezen; anders weigeren zoals bij inzien (ADR-0015) (S3).
  - Opnieuw oppakken van een melding `in behandeling` wijzigt niets en is geen fout (S4).
  - `afgerond` is definitief; oppakken wordt geweigerd. Een melding wordt `afgerond` als de
    beschikking op de aanvraag is bekendgemaakt, in dezelfde transactie (R-030, besluit 4 van
    briefing E) [P], of als de cliënt de aanvraag introk (R-048 van wmo-aanvraag, ADR-0045) [P], of als de consulent
    de melding doorstuurde (R-091 van wmo-aanvraag, ADR-0055) [P]. Een andere overgang naar `afgerond` is er niet.
  - Sluit de consulent de zaak zonder besluit (R-092 van wmo-aanvraag), dan verandert de status niet. Het scherm toont dan `gesloten`, afgeleid uit de laatste
    keer sluiten of heropenen. Gaat de zaak weer open, dan heeft ze de status van ervoor [P].
  - De werkvoorraad bevat alleen meldingen die niet `afgerond` en niet gesloten zijn.
  - Een `afgerond`e of gesloten melding ziet de toegewezen consulent nog zes weken in een aparte lijst, **Afgerond** [P] (AUD-065, akkoord 2026-12-26).
    Zo lang duurt de bezwaartermijn (B-007, Awb art. 6:7 en 6:8 lid 1 [F]), geteld zoals in R-030, dus met de Algemene termijnenwet.
    Die begint bij het bekendmaken (per post: de verzending), of op de dag waarop de consulent de intrekking, het doorsturen of het sluiten vastlegde. De lijst noemt nummer,
    meldingsdatum, wanneer en hoe er is afgerond, en niets over de cliënt of het besluit. Ze wordt pas opgehaald als de consulent haar
    opent, met een auditregel `raadplegen` per getoonde melding en doel `onderzoek`.
  - **Wacht op** [P] (AUD-065, akkoord 2026-12-26). Het systeem leidt af wie nu aan zet is, uit wat er al is vastgelegd; niemand houdt het bij en
    het staat niet in de database. Het zegt niets over de inhoud van de zaak. De eerste regel die past, geldt:
    1. zonder consulent: de `teamleider`;
    2. met een open taak (R-011, ook een afgeleide): de `consulent`;
    3. het aangeboden besluit ligt bij de toets of wacht op vaststellen (R-029): de `toetser` of de `besluitvormer`;
    4. de gemeente wacht op een aanvulling van de aanvraag (R-090 van wmo-aanvraag): de `inwoner`;
    5. het verslag is verstrekt en er is geen aanvraag (R-025): de `inwoner`;
    6. anders de `consulent`.
    Oppakken telt niet mee: het is bij de Wmo nergens een voorwaarde voor. Hoelang een zaak al ergens op wacht, staat in R-083.
  - De status verandert niets aan de onderzoekstermijn, de termijnstatus of de sortering
    (R-001 t/m R-003) (S6).
  - Een geslaagd oppakken en een geweigerde poging schrijven een auditregel (`oppakken`,
    `oppakken geweigerd`) met doel `onderzoek` (R-005; tot ADR-0024 `melding behandelen`); een
    statuswijziging en haar auditregel gaan samen in één transactie (S5).
- Golden cases: GC-012, GC-013, GC-014 en GC-015; GC-254 (wacht op); GC-316 (wacht op een aanvulling); GC-255 (de lijst Afgerond); GC-318 en GC-319 (doorgestuurd en gesloten)
- Code: `apps/api/src/wmo-melding/domain/wacht-op.ts` en `afgerond.ts`, met `application/afgerond-bekijken.ts`;
  `apps/api/src/wmo-melding/domain/status.ts`, use case
  `apps/api/src/wmo-melding/application/melding-oppakken.ts`; de overgang naar `afgerond` via
  `rondAf` in `apps/api/src/wmo-melding/application/meldingpoort.ts`, aangeroepen door
  `vaststellen.ts`, `aanvraag-intrekken.ts` en `zaak-doorsturen.ts` in `apps/api/src/wmo-aanvraag/application/`

## R-005 Doel van een raadpleging of handeling

- Bron: eigen productregel [P] op wettelijke grondslagen. ADR-0024 (besloten 2026-10-20), besluit
  P5 in `besluiten-personen-en-doelen.md`. De grondslag staat per doel in de lijst, bijvoorbeeld
  B-001, art. 5.1.1 lid 1 voor `onderzoek` [F]. De doelen voor beheer: ADR-0035, BH7 (besloten 2026-12-07). De doelen
  en rollen voor aanvraag en beschikking: ADR-0037, optie 3A en 6A (besloten 2026-12-10).
- Geldig: vanaf 2026-10-20; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke auditregel heeft een doel uit een gesloten lijst. Een doel zegt waarvoor iemand gegevens
    ziet of wijzigt, niet wat die doet; dat staat in de handeling.
  - Elk doel heeft een code, een domein (of geen) en een grondslag: een bron uit het register, of
    uitdrukkelijk een eigen productregel.
  - Werkvoorraad bekijken, een melding inzien en oppakken: `onderzoek`. De teamwerkvoorraad:
    `termijnen bewaken`. Teams, medewerkers en lidmaatschappen inrichten: `toegang inrichten` (R-023). Een back-up
    maken of terugzetten: `gegevens veiligstellen` (ADR-0035, BH7). De inrichting van de gemeente bekijken of wijzigen: `inrichting beheren` (R-050).
    Een voorstel daarvoor beoordelen: `inrichting goedkeuren` (R-079).
  - De vernietigingslijst controleren en een zaak vernietigen: `bewaartermijn bewaken` (ADR-0041, optie 2A, besloten
    2026-12-20). [A] De grondslag is een eigen lezing: B-022 art. 5.3 en B-001 art. 5.3.4.
  - [Q] De grondslag van `toegang inrichten` en `gegevens veiligstellen` is een voorstel, geen feit: B-020 (AVG)
    art. 32 lid 1 onder b en lid 4, en art. 32 lid 1 onder c. Tot de toetsing door de privacy officer staan ze als
    eigen productregel, zoals `werk verdelen` (actie BE-A2 in `docs/dreigingsmodel/beheer.md`). Ook voor de privacy
    officer: de namen van medewerkers zijn gegevens over medewerkers, niet over cliënten; valt het verwerken ervan
    onder dezelfde grondslag, of onder een andere grond uit B-020 art. 6 lid 1?
  - Bestaande auditregels houden hun oude doel; de audit is append-only (ADR-0012).
  - `eigen zaak volgen` dekt ook de raadplegingen van de eigen gegevens (scherm P5, R-024).
  - Een doel moet passen bij een rol (P6; besluiten Q1 en K1 in
    `besluiten-golden-cases-personen.md`). `rol-doel.test.ts` legt deze lijst naast de code:
    - consulent: `onderzoek`, `besluit voorbereiden`, `persoon koppelen`, `contact vastleggen` en
      `melding ontvangen` (R-019)
    - teamleider: `termijnen bewaken`, `werk verdelen` en `bewaartermijn bewaken` (R-035 van archief; ADR-0041, optie 2A)
    - toetser: `besluit toetsen` (R-029)
    - besluitvormer: `besluit nemen` (R-030)
    - jeugdconsulent: `jeugdhulp beoordelen` (R-041 van jeugd; ADR-0042, optie 2A)
    - jeugdteamleider: `jeugd werk verdelen` (R-041 van jeugd)
    - jeugdbesluitvormer: `jeugdbesluit nemen` (R-043 van jeugd)
    - inkomensconsulent: `bijstand beoordelen` (R-072 van inkomen; AUD-104) en `bijstandsaanvraag aannemen` (R-097 van inkomen)
    - inkomensteamleider: `inkomen werk verdelen` (R-072 van inkomen), `bewaartermijn inkomen bewaken` (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27) en `bijstandsaanvraag aannemen als teamleider` (R-097 van inkomen)
    - inkomensbesluitvormer: `inkomensbesluit nemen` (R-072 van inkomen)
    - uitkeringsadministrateur: `bijstand betalen` (R-072 van inkomen)
    - inwoner: `eigen zaak volgen`, `melden`, `eigen melding volgen`, `reageren op eigen zaak`
      (R-015), `persoonlijk plan indienen` (R-020), `aanvraag doen` (R-025), van Jeugd `jeugdhulp aanvragen` en
      `jeugd zaak volgen` (R-037 en R-039 van jeugd; ADR-0042, optie 3A), en van Inkomen `bijstand aanvragen` en `bijstand zaak volgen` (R-060 en R-072 van inkomen)
    - beheerder: `toegang inrichten` (R-023) en `inrichting beheren` (kiezen welk team nieuwe zaken krijgt, R-023; AUD-017; de inrichting bekijken, R-050; AUD-014; en wijzigen wie er ondertekent, R-074; welke aanbieder welke hulp levert, R-075; hoe een team verdeelt, R-076; de signaalgrenzen, R-077; en een controle aanzetten, R-078; en voorstellen er een uit te zetten, R-079)
    - goedkeurder: `inrichting goedkeuren` (een voorstel van een beheerder bekijken, goedkeuren of afwijzen, R-079; ADR-0052)
    - systeemactor: `persoon koppelen`, `werk verdelen` (R-009), `kennisgeving sturen` (R-021) en `levering door aanbieder` (R-031 van wmo-aanvraag; ADR-0038, optie 1A), van Jeugd `jeugdhulp laten leveren` (R-044 van jeugd; ADR-0044) en `verzoek om jeugdhulp ontvangen` (R-110 van jeugd; ADR-0058), en van Inkomen `berekeningen narekenen` (R-067 van inkomen; ADR-0048) en `bijstand betalen` (R-069 van inkomen; ADR-0049)
    - beheerrol: `toegang inrichten`, `inrichting beheren` (R-050), `gegevens veiligstellen`, `bewaartermijn bewaken` (vernietigen als beheercommando, R-036 van archief; ADR-0041, optie 6A) en `bewaartermijn inkomen bewaken` (hetzelfde commando, R-073 van inkomen)

    De teamleider koppelt niet. De toetser en de besluitvormer zijn rollen per gemeente, los van het team; ze hebben
    elk één doel en geen doel van een ander, ook niet `besluit voorbereiden`. Een medewerker kan ze naast `consulent`
    of `teamleider` hebben; een token met een van beide en `inwoner` of `beheerder` is ongeldig (ADR-0037, optie 3A).
    [A] De grondslag van `besluit toetsen` en `besluit nemen` is die van `besluit voorbereiden`: een eigen lezing
    (ADR-0037, optie 6A). De routes die deze doelen gebruiken, komen in de volgende stappen (R-025 tot en met R-030
    in `docs/context/wmo-aanvraag/regels.md`). De beheerrol is de rol van de database die de beheerscripts, `scripts/lokaal.sh` en de
    testdrivers gebruiken (actortype `beheer` in de audit); ze heeft geen token, en een token met de rol `beheer` is
    ongeldig, zoals met `systeem`. `afstemmen met ander domein` past nu bij geen rol; `levering door aanbieder` hoort
    sinds stap 9 bij de systeemactor en bij geen medewerker.
  - Het doel hoort vast bij de use case; de aanvrager stuurt het niet mee (K2). Een geweigerde
    poging krijgt het doel van de gevraagde use case (Q2).
  - De beheerscripts (`back-up.sh`, `herstel.sh`) schrijven het doel `gegevens veiligstellen` (ADR-0035, BH7), met
    de naam van de back-up en de stand in de handeling (`back-up naar …, stand …`, `herstel uit …, stand …`). Een
    auditregel van vóór 2026-12-07 heeft die tekst nog in het doel, buiten de lijst; de audit groeit alleen, dus die
    regels blijven zo.
- Golden cases: GC-016, GC-017 en GC-018 (doel bij de rol); GC-012 en GC-014 toetsen het doel bij
  oppakken.
- Code: de lijst en de toets in `apps/api/src/autorisatie/domain/doel.ts` en `rol-doel.ts`; de doelen van de Wmo in
  `apps/api/src/wmo-melding/domain/wmo-doelen.ts` (ADR-0042, optie 3A); het type in `apps/api/src/audit/audittrail.ts`

## R-006 Koppelen van een persoon (voorlopig)

- Bron: eigen productregel [P]. ADR-0024 P1, P2 en P4 (besloten 2026-10-20); besluiten Q5, Q6, K1,
  K4 en K5 in `besluiten-golden-cases-personen.md` (Matthijs, 2026-10-21). B-001, art. 5.2.9 lid 3
  en 5: het college stelt het BSN vast, een BSN uit de BRP volstaat [F]; lid 6: zonder BSN in ieder
  geval achternaam, voornamen, geboortedatum, postcode en huisnummer [F]. B-028, art. 10 [F]. De vorm van
  het BSN: B-033 en B-034 [F].
- Geldig: vanaf 2026-10-21; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een BSN heeft negen cijfers en haalt de elfproef: met de cijfers s0 tot en met s8 is
    9×s0 + 8×s1 + 7×s2 + 6×s3 + 5×s4 + 4×s5 + 3×s6 + 2×s7 − 1×s8 deelbaar door 11 (B-033, B-034) [F]. Iets
    anders is geen BSN: een fout in de invoer, of een token zonder inwoner. De vorm zegt niet dat het nummer
    is uitgegeven of dat de gemeente de persoon kent. [F] B-034 kent ook acht cijfers, met een voorloopnul in
    de proef; wij vragen negen cijfers, met de voorloopnul erbij [P]. De database toetst de elfproef ook, als
    tweede slot (migratie 0022) [P].
  - Eén persoon per BSN per gemeente. Is er een persoon met het ontvangen BSN, dan koppelt het
    systeem de melding aan die persoon (grond: gelijk BSN). Is er geen, dan maakt het een nieuwe
    persoon (grond: geen bestaande persoon met dit BSN). Het BSN beslist: een gelijke naam en
    geboortedatum met een ander BSN is een ander persoon, zonder taak (Q6).
  - Zonder BSN maakt het systeem een nieuwe persoon met de gegevens van art. 5.2.9 lid 6, elk met
    herkomst invoer. Heeft een bestaande persoon exact dezelfde achternaam en geboortedatum, dan komt
    er een taak voor een medewerker (mogelijke dubbele persoon); het adres telt niet mee (Q5). Het
    systeem koppelt nooit zelf op naam. Een ontbrekend of onbekend BSN volgt dezelfde route; een
    wettelijke basis claimen we alleen voor "geen BSN toegekend" (K5).
  - Elk persoonsgegeven heeft een herkomst (DigiD, BRP of invoer). Bij de koppeling staat waarop zij
    rust, zonder kopie van het BSN. Koppelen werkt bestaande persoonsgegevens niet bij.
  - De systeemactor koppelt automatisch, met doel `persoon koppelen` (K1). Auditregels, alle met
    objecttype `persoon`: `raadplegen` voor de BRP-bevraging, `persoon aanmaken` en `koppelen` (K3,
    K4). Het BSN komt niet in een URL, log of auditregel (P4).
  - Twee bestaande personen met hetzelfde BSN: niet kiezen en niet samenvoegen (RG3); de database
    voorkomt het met een unieke index.
  - **De taak beoordelen** [P] (V7; AUD-076, akkoord van Matthijs op 2026-12-25; ADR-0029, aanvulling 2026-12-25). De consulent aan wie de melding is
    toegewezen, met het doel `onderzoek` (GC-247):
    - Hij ziet van de andere persoon alleen of de voornamen, de postcode en het huisnummer gelijk zijn, verschillen of niet te vergelijken zijn. Geen
      gegeven, naam of nummer. Dat staat pas op het scherm als hij erom vraagt, en geeft twee auditregels `raadplegen`: op de taak en op de andere
      persoon. Zo ziet ook die in "wie zag mijn gegevens" dat er gekeken is (R-024).
    - Is het iemand anders, dan legt hij dat vast met een reden uit een vaste lijst: de identiteit is vastgesteld, of de gegevens verschillen. Dat
      laatste kan alleen als er iets verschilt. Er is geen toelichting: die zou over de andere persoon gaan. Eén auditregel `taak afhandelen` op de
      taak, en ze is dicht. De reden staat bij de afhandeling, en de database bewaakt de lijst (migratie 0082). Met de reden dat de gegevens
      verschillen, vergelijkt de API opnieuw. Dan is er ook een auditregel `raadplegen` op de andere persoon, ook als de reden wordt geweigerd: de
      weigering zegt namelijk dat er niets verschilt.
    - Is het wel dezelfde persoon, dan blijft de taak open. Het scherm zegt dat samenvoegen nog niet kan.
    - Weigeren zoals bij een overdracht (R-010): 404 zonder toegang, 409 als ze al is afgehandeld, 422 bij een ongeldige reden, elk met een auditregel.
  - [F] Bij het onderzoek stelt het college de identiteit van de cliënt vast met een
    identiteitsdocument (B-001, art. 2.3.4 lid 1). Een persoon uit invoer is dus nog niet
    geïdentificeerd; dat hoort bij het onderzoek (V6), niet bij het koppelen.
- Open vragen:
  - [Q] Normalisatie van namen bij het vergelijken (V8); nu exact gelijk.
  - [Q] Of het aanmaken van een taak een auditregel krijgt (de rest van V7 is besloten, zie hierboven).
  - [Q] Twee personen samenvoegen als het wel dezelfde is. Dat vraagt een eigen ADR; tot dan blijft de taak open.
  - [Q] Hoe de auditregel van het koppelen naar de melding verwijst (V9).
  - [F] De officiële test-BSN's als bron (V11): besloten door Matthijs op 2026-12-02. De test-BSN's en
    testgegevens komen uit de testset van de proefomgeving BRP-V van RvIG (B-030), alleen nummers die ook in de
    lijst met gereserveerde testnummers staan (B-031). Zie ADR-0025 (aanvulling 2026-12-02) en
    `docs/ontwerp/plan-testgegevens-brp-v.md`. Sinds stap B2 van dat plan zijn de testinwoners personen uit die
    testset. Sinds stap B3 toetst de code de elfproef, en hebben de verzonnen personen van de golden cases
    (`BSN-A`, `BSN-B`) in de tests een gereserveerd testnummer zonder persoon (B-031).
- Golden cases: GC-019, GC-020, GC-021, GC-022 en GC-247 (de taak beoordelen, ook in `tests/specificaties/zaak-voorbereiden.feature`)
- Code: `apps/api/src/personen/domain/koppelen.ts` en `vergelijken.ts`; `apps/api/src/wmo-melding/domain/dubbele-persoon.ts`; de use cases
  `apps/api/src/wmo-melding/application/persoon-koppelen.ts` en `dubbele-persoon-beoordelen.ts`; de personen zelf via de poort
  `apps/api/src/personen/application/personenopslag.ts` (ADR-0025, aanvulling 2026-10-27)

## R-007 Melden door een inwoner (voorlopig)

- Bron: eigen productregel [P]. ADR-0024 P1, P2 en P3; besluit Q3 in
  `besluiten-golden-cases-personen.md`. B-001, art. 1.1.1: de cliënt is ook degene door of namens
  wie een melding is gedaan [F]; art. 2.3.2 lid 1: na een melding doet het college onderzoek [F].
- Geldig: vanaf 2026-10-21; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Wie inlogt en meldt, is de melder. Meldt die voor zichzelf, dan heeft die bij de melding de rol
    `cliënt`. Meldt die namens een ander, dan zijn het twee personen: de melder met de rol `melder
namens` en de ander met de rol `cliënt` (P3). Precies één cliënt per melding.
  - **Melden namens een ander staat uit, tenzij de gemeente het aanzet** [P] (AUD-031, akkoord van Matthijs op 2026-12-24; ADR-0024). Het
    systeem toetst nog niet of iemand namens een ander mag melden, ook niet of een ouder gezag heeft. Staat het uit, dan volgt `422` met de
    reden `melden namens een ander kan niet in deze gemeente` en een auditregel `melding indienen geweigerd`, voordat het BSN wordt
    opgezocht: een bekend en een onbekend BSN geven hetzelfde antwoord (GC-222). Vlietdorp heeft het aan, Heuvelstad niet. De beheerder zet het zelf uit (R-078); weer toestaan vraagt een tweede persoon (R-079).
  - De melding krijgt status `nieuw` en als meldingsdatum de dag van ontvangst (R-001, B4). De
    hulpvraag hoort bij de melding, niet bij de persoon (P2).
  - De auditregel heeft handeling `melding indienen`, objecttype `melding`, de melder als actor en
    doel `melden`.
  - De inhoud van de melding en het verslag ziet in het portaal alleen de `cliënt` (doel `eigen zaak
volgen`); de melder namens krijgt 404 en een auditregel (P3, P6).
  - De lijst van eigen meldingen (P3 Mijn zaak) toont alleen meldingen waarin de inwoner `cliënt` is,
    met de onderzoekstermijn (R-001) en een auditregel `raadplegen` per getoonde melding (doel `eigen
zaak volgen`). Wie nog geen persoon is, krijgt een lege lijst zonder auditregel.
  - Bij het melden kan de inwoner uitdrukkelijk instemmen met berichten via het portaal (B-007 art.
    2:8; R-014). Standaard niet; de instemming geldt voor de inwoner zelf, nooit voor de cliënt namens
    wie hij meldt, en hoort bij de handeling `melding indienen`.
  - Dezelfde inzending twee keer geeft één melding (projectbesluit RG13; ADR-0046 [P], akkoord 2026-12-24). Het formulier stuurt bij
    elke poging dezelfde sleutel mee. Is alles gelijk, dan komt het antwoord van de eerste keer terug, met een auditregel `melding
    indienen herhaald`. Is de inhoud anders, of is de sleutel van een ander: `409` met `al ontvangen` en een auditregel
    `melding indienen geweigerd`. Alleen bij een melding voor zichzelf.
  - Het meldformulier wordt vooraf ingevuld met de eigen gegevens uit de BRP: naam, geboortedatum en
    adres, met de herkomst, zonder BSN (ADR-0026). Dat is een raadpleging: een auditregel
    `raadplegen` met objecttype `persoon` en doel `melden`, ook als de BRP het BSN niet kent (K4).
    [F] Besluit van de eigenaar: is de inwoner nog geen persoon, dan noemt de regel het interne ID van
    de inlog, als actor en als object, met actortype en objecttype `inlog` (ADR-0025, aanvullingen
    2026-11-12 en 2026-11-13). Oudere regels kunnen bij objecttype `persoon` het ID van een inlog hebben.
- Open vragen:
  - [Q] Mag de melder namens de status zien (V1)? Getoetst door de privacy officer.
  - [Q] Aan Matthijs (besluit 14 in `plan-vervolg-in-sporen.md`): GC-025, de case over de melder namens en de
    status, staat niet in de repository. `besluiten-golden-cases-personen.md` zegt dat ze naar `wacht-op-toets/`
    ging, maar die map bestaat niet, en in de geschiedenis van de repository komt geen bestand GC-025 voor
    (nagegaan 2026-12-05). Bestaat het bestand nog ergens?
  - [Q] Hoe een melder aantoont namens een ander te mogen melden (P3), en of een ouder gezag heeft over het kind. Tot dat er is, staat het uit tenzij
    de gemeente het aanzet.
  - [Q] Een opgegeven BSN dat de BRP niet bevestigt (RG10).
- Golden cases: GC-023, GC-024 en GC-026; GC-109 tot en met GC-111; GC-205 (dezelfde melding nog een keer); GC-222 (de gemeente zette melden namens niet aan). Melden namens een ander, wat de melder daarna niet ziet en dat de
  instemming van de melder niet voor de cliënt geldt, in `tests/specificaties/melden-namens-een-ander.feature` (goedgekeurd door
  Matthijs op 2026-12-08, uitgevoerd sinds 2026-12-09, alleen via de API: het portaal biedt melden namens niet aan)
- Code: `apps/api/src/wmo-melding/application/melding-indienen.ts`, `eigen-zaak-inzien.ts` en
  `eigen-gegevens-inzien.ts`; de routes in `adapters/http/portaal.controller.ts`

## R-008 Ontvangstbevestiging

- Bron: B-001, Wmo 2015 art. 2.3.2 [F] (per lid samengevat op 2026-10-20, bronregister):
  - lid 1: het college bevestigt de ontvangst van de melding; het onderzoek is uiterlijk binnen zes
    weken klaar (R-001);
  - lid 2: het college wijst op het persoonlijk plan en geeft binnen zeven dagen na de melding de
    gelegenheid het in te dienen;
  - lid 3: het college wijst cliënt en mantelzorger op gratis cliëntondersteuning.
- Geldig: vanaf 2015-01-01 [A], zoals R-001; art. 2.3.2 gelijk in de versies van 2026-01-01 en
  2026-07-01.
- Regel (met R-VB1 uit `besluiten-briefing-b.md`, vraag 3 en 8):
  - Bij een melding geeft het systeem een ontvangstbevestiging met de meldingsdatum, de uiterste
    datum van het onderzoek met de uitleg van R-001, het einde van de wettelijke plangelegenheid
    voor het persoonlijk plan (R-001) en de cliëntondersteuning, ook voor de mantelzorger.
  - De plandatum staat er als "in elk geval tot en met [datum]": een later plan wordt nooit
    geweigerd (R-VB3). Alleen de datum, zonder de reden van een verschuiving [P] (besluit
    Matthijs, 2026-10-22); de reden staat wel in het antwoord van het domein.
- Uitleg aan de inwoner:
  - "U kunt een persoonlijk plan indienen, in elk geval tot en met [datum]. Dat plan wordt bij het
    onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2)."
  - "U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art.
    2.3.2 lid 3)."
- Open vragen:
  - [Q] Wat het persoonlijk plan inhoudt (lid 2 verwijst naar de onderwerpen van lid 4); de uitleg
    noemt het nu alleen.
- Het kanaal: [F] het portaal als officiële bevestiging, met een kennisgeving per e-mail binnen 48 klokuren
  (R-VB1, vraag 3), is gebouwd: de ontvangstbevestiging als bericht en de kennisgever staan in R-021 (ADR-0031).
- Golden cases: GC-027; voor het kanaal GC-051 (goedgekeurd, zie R-021)
- Code: `apps/api/src/wmo-melding/domain/ontvangstbevestiging.ts`; in het antwoord van
  `POST /portaal/meldingen` (`melding-indienen.ts`)

## R-009 Verdelen (voorlopig)

- Bron: eigen productregel [P]; de Wmo regelt niet hoe een gemeente werk verdeelt. B-001, art. 2.3.2
  lid 1 regelt alleen dat het college na een melding onderzoekt [F]. Besluiten C-R01 t/m C-R04 in
  `besluiten-briefing-c.md` (punt 1 t/m 3 en 11, Matthijs, 2026-10-21); ADR-0027. Dat gemeenten op
  wijk of caseload willen verdelen is praktijkwens (I-021, I-022), geen bron voor de rekenregel.
- Geldig: vanaf 2026-10-22; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een nieuwe melding komt binnen bij het team dat de beheerder daarvoor koos (R-023), altijd één team tegelijk (AUD-017).
  - Vóór het verdelen zoekt het systeem de wijk bij het adres van de cliënt op (R-081) en legt het de melding bij het team van die wijk (R-082). Daarna verdeelt het in
    dat team.
  - Elk team kan één verdeelregel hebben, met oplopende versies. Welke versie er op een dag geldt, volgt uit de ingangsdagen (R-076). Bij elke
    automatische toewijzing staan regel en versie vastgelegd (C-R04). De beheerder kiest de regel (R-076).
  - **Een versie die is gebruikt, ligt vast** [P] (AUD-097, akkoord van Matthijs op 2026-12-25; ADR-0027, aanvulling 2026-12-25). Gebruikt is: er staat een
    toewijzing met die regel en die versie. De database weigert dan elke wijziging en het weghalen, ook voor
    de beheerrol. Een wijziging is altijd een nieuwe versie. Een versie die nog niet is gebruikt, is wel te verbeteren.
  - **Een team stopt met verdelen** door een nieuwe versie met de soort `geen` [P]. Vanaf dan geldt voor dat team hetzelfde als zonder verdeelregel.
  - Op wijk, met precies één consulent per wijk (C-R01), is vervallen op 2026-12-29: een wijk hoort nu bij een team (R-082). Een toewijzing van daarvoor noemt nog de oude
    regel en versie, en een oud signaal kan nog de reden `wijk onbekend` hebben.
  - Op caseload (C-R02): het aantal meldingen in het team dat aan de consulent is toegewezen en niet
    `afgerond` is, vlak vóór de toewijzing. De laagste wint. Bij gelijke stand wint wie het langst
    geen toewijzing kreeg; wie er nooit een kreeg, telt als het langst geleden; daarna het ID als
    tekst (punt 2; ADR-0027). Toewijzingen van vóór migratie 0008 hebben geen geschiedenis en tellen
    als nooit [A].
  - Alleen consulenten in het team die op de peildatum niet afwezig zijn, doen mee (T3).
  - **Afwezigheid** [P] (AUD-069, akkoord van Matthijs op 2026-12-24; ADR-0027, aanvulling 2026-12-25): de teamleider legt van een consulent in een
    eigen team de eerste en de laatste dag vast. De laatste dag mag leeg blijven; dan duurt het tot iemand haar invult (GC-240).
    - Het systeem vraagt en bewaart geen reden. Ziekte is een gegeven over gezondheid, en voor het verdelen is de reden niet nodig. Niet meer
      gegevens dan nodig: B-020, AVG art. 5 lid 1 onder c [F].
    - Wat al op naam staat, blijft daar staan tot de teamleider het overdraagt (R-010).
    - Hele dagen. De periode hoort bij de medewerker en geldt in elk team; elke teamleider met de consulent in een eigen team ziet en wijzigt haar.
    - Een nieuwe periode mag in het verleden beginnen, maar niet al voorbij zijn, en valt niet samen met een andere van dezelfde consulent (GC-241).
      Een nieuwe laatste dag mag wel voorbij zijn: dan is de consulent er weer. Wat voorbij is, is niet meer te zien of te wijzigen.
    - Weigeren: geen teamleider van het team, of geen consulent in dat team: 404. Een fout in de invoer: 422. Beide met een auditregel op het team.
    - De lijst geeft één auditregel op het team; vastleggen, wijzigen en verwijderen elk één op de medewerker. Het doel is `werk verdelen`.
    - Jeugd kent geen afwezigheid: daar wijst het systeem niets zelf toe (R-041 van jeugd).
  - Alleen wie ooit inlogde, doet mee (AUD-018, akkoord van Matthijs op 2026-12-24) [P]. De beheerder typt het ID van een account
    over (BH4); met een typefout hoort er geen account bij, en bleef een melding liggen terwijl de onderzoekstermijn loopt. Is
    daardoor niemand over, dan is de reden `niemand beschikbaar`, met het signaal voor de teamleider. De teamleider kan zelf wel
    aan zo iemand toewijzen (R-010).
  - Vindt de regel niemand (C-R03, optie A), dan blijft de melding bij het team zonder consulent en
    krijgen de teamleiders van het team een signaal met de reden, zonder inhoud van de melding.
  - De systeemactor verdeelt direct na `melding indienen`, in een eigen transactie; mislukt dat, dan
    blijft de melding staan. Een team zonder verdeelregel: er gebeurt niets, ook geen auditregel. Een
    melding die al is toegewezen, wordt niet opnieuw verdeeld.
  - **Alsnog verdelen** [P] (AUD-045, akkoord van Matthijs op 2026-12-24; ADR-0027, aanvulling 2026-12-25): elke vijf minuten verdeelt het systeem
    de meldingen die minstens vijf minuten geleden binnenkwamen en nog niet verdeeld zijn: status `nieuw`, geen consulent en geen regel in de
    geschiedenis van toewijzingen. Mislukt het weer, dan probeert een volgende ronde het opnieuw, zonder einde (GC-235).
    - Vond de regel eerder niemand, dan is de melding wel verdeeld: ze krijgt geen tweede ronde en geen tweede signaal (GC-041).
    - Krijgt een team later een verdeelregel, dan verdeelt de eerstvolgende ronde ook wat er bij dat team nog lag zonder consulent.
    - Een melding die uit een ander team kwam (R-010), verdeelt het systeem niet: dat doet de teamleider.
  - Eén auditregel per verdeling: `toewijzen` of `toewijzen zonder consulent`, objecttype `melding`,
    actor de systeemactor, doel `werk verdelen`. Het signaal hoort bij die handeling (punt 11).
  - Toewijzen verandert de meldingsdatum en de onderzoekstermijn niet (R-001).
- Open vragen:
  - [Q] De grondslag van `werk verdelen`; gebouwd met de grondslag als [Q], de toetsing door de
    privacy officer loopt (punt 8).
  - [Q] Wie het signaal opent en met welke audit; teams met meer of geen teamleiders (`twijfels-briefing-c.md`).
  - [Q] Hoe lang een afwezigheid die voorbij is, bewaard blijft (privacy officer). Nu gooit niets haar weg; ze is alleen niet meer te zien.
- Golden cases: GC-038 t/m GC-043; GC-102; GC-228 (nog nooit ingelogd); GC-235 (alsnog verdelen); GC-269 (welke regel op een dag geldt); GC-240 en GC-241 (afwezigheid vastleggen, ook in
  `tests/specificaties/afwezigheid.feature`); GC-040 en GC-042 en een afwezige consulent ook in
  `tests/specificaties/toewijzen-en-verdelen.feature` (goedgekeurd door Matthijs op 2026-12-08, uitgevoerd sinds
  2026-12-09, via de API en de browser; caseload, afwezigheid en de laatste toewijzing als testgegevens)
- Code: `apps/api/src/wmo-melding/domain/verdelen.ts`; de use case
  `apps/api/src/wmo-melding/application/melding-verdelen.ts`; alsnog verdelen in `onverdeeld-verdelen.ts` en `verdeelronde.ts`; migratie
  `0008-verdelen.ts`; afwezigheid in `domain/afwezigheid.ts`, `application/afwezigheid-bijhouden.ts`, `afwezigheid.controller.ts` en migratie
  `0076-afwezigheid-vastleggen.ts`; een gebruikte versie ligt vast in migratie `0085-gebruikte-verdeelregel-ligt-vast.ts`

## R-010 Herverdelen en overdragen (voorlopig)

- Bron: eigen productregel [P]. Besluiten C-R05 en C-R06 in `besluiten-briefing-c.md` (punt 4, 5, 9
  en 11, Matthijs, 2026-10-21); ADR-0027. Een consulent moet lid zijn van het team waar de melding
  ligt, en toegang loopt alleen via de toewijzing: T3, ADR-0015, ADR-0020 [F]. Dat gemeenten het werk
  van een afwezige in één keer willen overdragen, is praktijkwens (I-021, I-022).
- Geldig: vanaf 2026-10-22; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Alleen de teamleider van het team waar de melding ligt (R-022), herverdeelt of draagt over, en alleen
    naar een consulent in dat team. Een afwezige consulent mag; de taak wacht tot die terug is (ADR-0027).
  - Een reden uit de vaste lijst `afwezig`, `uit dienst`, `te hoge belasting`, `anders`; bij `anders`
    een toelichting, hoogstens 500 tekens [P] (C-R05). Heeft de melding nog geen consulent, dan hoort er geen reden bij: de redenen gaan over
    de consulent die de melding kwijtraakt. Een reden die toch meekomt, is een invoerfout [P] (AUD-067, akkoord van Matthijs op 2026-12-25;
    ADR-0027, aanvulling 2026-12-25), zoals bij Jeugd (R-041). GC-246.
  - Herverdelen: de nieuwe toewijzing werkt meteen. In één transactie: de toewijzing, de geschiedenis
    met reden, een taak `overdracht` voor de nieuwe consulent, en één auditregel
    `herverdelen` met doel `werk verdelen`.
  - Alleen de laatste overdracht is een taak [P] (AUD-067, akkoord 2026-12-25; ADR-0029, aanvulling 2026-12-25). Komt er een nieuwere, dan vervalt
    de oude: ze is niet meer open, en niemand heeft haar afgehandeld. De taak en de zaak noemen de vorige consulent bij naam. Was er geen, dan staat
    dat er; is de naam niet bekend, dan ook. Een ID staat er nooit. GC-246.
  - Overdragen (C-R06): alles van de consulent in het team wat niet `afgerond` is, gaat over, in één
    opdracht en alles of niets; per melding een toewijzing, een taak en een auditregel `overdragen`.
    Terugzetten na terugkomst gebeurt nooit vanzelf; dat is een nieuwe herverdeling (4a).
  - Weigeren (punt 9; ADR-0020): geen teamleider van het team, de melding bestaat niet, of de nieuwe
    consulent is geen consulent in het team: 404. Een invoerfout (reden, toelichting, geen consulent):
    422. Beide zonder gegevens van melding of persoon, en met een auditregel `herverdelen geweigerd`
    of `overdragen geweigerd`. Bij overdragen heeft die auditregel objecttype `team` [P]. Zonder de rol
    teamleider is overdragen 403, zoals de teamwerkvoorraad (T6); herverdelen is dan 404 met een
    auditregel, zoals elke route voor één melding.
  - Overdragen met `van` gelijk aan `naar` (na het weghalen van spaties) is een invoerfout: 422 met een
    auditregel `overdragen geweigerd` op het team, en er verandert niets. Eigen productregel [P], besluit
    van de eigenaar (Matthijs, 2026-11-13); T4 en W5 in `docs/dreigingsmodel/verdelen.md`.
  - Herverdelen naar de consulent die de melding al heeft (na het weghalen van spaties) is een
    invoerfout: 422 met een auditregel `herverdelen geweigerd`, en er verandert niets. Een melding zonder
    toewijzing valt hier niet onder. Eigen productregel [P], besluit van de eigenaar (Matthijs,
    2026-11-13); T4 en W5 in `docs/dreigingsmodel/verdelen.md`.
  - Het verzoek om te herverdelen noemt bij wie de melding lag toen de teamleider de lijst zag (`van`, of geen
    consulent); het veld is verplicht (zonder: `400`). Ligt de melding na de lock op het team bij een ander, dan `409`
    met de reden `toewijzing veranderd` en een auditregel `herverdelen geweigerd`, en er verandert niets. Eigen
    productregel [P], besluit 11 (Matthijs, 2026-12-05) en het verplichte veld (Matthijs, 2026-12-06), zoals `bijgewerkt`
    bij het verslag (B5); ADR-0027, aanvulling 2026-12-06; T6 en W7 in `docs/dreigingsmodel/verdelen.md`. Eerst de
    toets op teamleider en melding (`404`), dan deze, dan de invoer (`422`). GC-126.
  - **Naar een ander team** [P] (AUD-017, akkoord van Matthijs op 2026-12-24; ADR-0027, aanvulling 2026-12-25): de teamleider van het team
    waar de melding ligt, draagt haar over aan een ander team van de Wmo, met een reden (GC-236).
    - Het andere team heeft een teamleider. Anders ziet niemand de melding: ze heeft na de overdracht geen consulent.
    - Een eigen lijst met redenen: `hoort bij een ander team`, `te hoge belasting` en `anders`; bij `anders` een toelichting. Dat een
      consulent afwezig is, is een reden om hem te vervangen, niet om de melding weg te brengen.
    - In één transactie: het andere team, geen consulent, een rij `ander team` in de geschiedenis met beide teams en de reden, en één
      auditregel `aan ander team overdragen`. Het oude team kan er daarna niet meer bij. Een taak komt er pas als de teamleider daar toewijst.
    - Weigeren zoals bij herverdelen: 404, 409 `toewijzing veranderd` of 422, elk met een auditregel `aan ander team overdragen geweigerd`.
      Een team van een ander domein is een 404.
    - Terug kan ook: dan draagt de teamleider van het andere team haar over.
  - Een teamleider die in hetzelfde team ook consulent is, mag een melding naar zichzelf herverdelen,
    en het werk van een andere consulent aan zichzelf overdragen.
    Het blijft zichtbaar in de audit en in de geschiedenis, met een reden. Eigen productregel [P], geen
    wettelijke eis; besluit van de eigenaar (Matthijs, 2026-11-13); E1 en W1 in
    `docs/dreigingsmodel/verdelen.md`.
  - Status, meldingsdatum en onderzoekstermijn blijven gelijk (R-001).
- Open vragen:
  - [Q] Kan de teamleider van het andere team een melding weigeren? Nu niet: hij kan haar alleen terugbrengen.
  - [Q] Herverdelen van een `afgerond`e melding: nu niet apart behandeld (vervolgcases in GC-044).
  - [Q] Houdt de afwezige consulent toegang tot een afgeronde melding (GC-047,
    `twijfels-briefing-c.md`)? Een besluit over T3.
  - Open taken gaan mee bij herverdelen en overdragen (`besluiten-briefing-d.md`, punt 16): de
    eigenaar van een open taak is de consulent aan wie de melding nu is toegewezen; afgeleid, niet
    opgeslagen (ADR-0029). `GET /meldingen/:id` toont de taken met die eigenaar.
  - [F] Wie handelt de taak `overdracht` af: besloten door Matthijs op 2026-12-05 (besluit 6 in
    `docs/ontwerp/plan-vervolg-in-sporen.md`). De consulent aan wie de melding nu is toegewezen, met één handeling
    (`POST /meldingen/:id/taken/:taak/afhandelen`, in de werkplek "Afhandelen" op Mijn taken), met doel `onderzoek` en
    één auditregel `taak afhandelen` op de taak. Weigeren: geen toegang of een andere soort taak 404, al afgehandeld
    409, elk met een auditregel `taak afhandelen geweigerd` (ADR-0029, aanvulling 2026-12-05). [P] De namen van de
    handeling in het scherm en de audit liggen ter beoordeling voor. [Q] Wanneer de consulent haar afhandelt, zegt de
    regel niet: er is geen termijn.
- Golden cases: GC-044 t/m GC-049; GC-075 tot en met GC-083 (overdragen), GC-100, GC-101 en GC-126 (herverdelen); GC-236 (naar een ander team, ook in
  `tests/specificaties/ander-team.feature`), GC-239 (na een herstel) en GC-246 (één open taak met de vorige consulent, en toewijzen zonder
  reden). Toewijzen door de teamleider (een melding
  zonder consulent herverdelen, zonder reden) in `tests/specificaties/toewijzen-en-verdelen.feature`, uitgevoerd
  sinds 2026-12-09. Herverdelen naar de huidige consulent en wat
  de vorige consulent daarna ziet in `tests/specificaties/herverdelen-aanvulling.feature` (goedgekeurd door Matthijs op
  2026-12-08, uitgevoerd sinds 2026-12-09, via de API en de werkplek). Werk overdragen in
  `tests/specificaties/overdragen.feature` (goedgekeurd door Matthijs op 2026-12-08, uitgevoerd sinds 2026-12-09: alle
  negen via de API, zes ook via de werkplek); met GC-075 tot en met GC-083
- Code: `apps/api/src/herverdeling/domain/reden.ts` (de redenen, `toetsReden` en `toetsRedenBijToewijzing`, gedeeld met R-041) en `ander-team.ts` (AUD-017), met de use case
  `melding-aan-ander-team.ts`, de route `POST /meldingen/:id/ander-team` en migratie `0075-ander-team.ts`;
  `apps/api/src/wmo-melding/domain/herverdelen.ts` (`teOverdragen`, `vorigeConsulent`, de invoerfouten van
  2026-11-13 in `naarHuidigeConsulent` en `overdrachtAanZelfde`, en `zelfdeToewijzing` van besluit 11); de use cases `melding-herverdelen.ts` en
  `werk-overdragen.ts`; de routes `POST /meldingen/:id/herverdelen` en `POST /teams/:team/overdragen`
  in `werkvoorraad.controller.ts`; migratie `0009-taak-overdracht.ts`, en `0018-taak-zonder-eigenaar.ts`
  (eigenaar en status van de taak weg, ADR-0029), en `0081-eerste-toewijzing-zonder-reden.ts`; welke overdracht nog telt in
  `zonderVervallenOverdracht` (`domain/taak.ts`) en `adapters/database/open-taak.ts`; de taak afhandelen in `overdracht-afhandelen.ts` en
  `taken.controller.ts`. Sinds stap C5 (ADR-0038, optie 6A, besloten 2026-12-10) gaat ook een afgeronde melding met
  een open taak mee bij herverdelen en overdragen, en staat ze in de teamwerkvoorraad, onderaan en zonder termijn
  (`inTeamwerkvoorraad` in `domain/status.ts`, `teOverdragen`, `teamwerkvoorraad-bekijken.ts`)

## R-011 Voorbereiden: alleen de eigen melding (voorlopig)

- Bron: toegang alleen via de toewijzing: T3, ADR-0015, ADR-0020 [F]. Wat de consulent ziet: eigen
  productregel [P], `besluiten-briefing-d.md` punt 14 (D-R01). Dat consulenten in de praktijk eerdere
  dossiers lezen (I-009), is praktijk, geen grondslag.
- Geldig: vanaf 2026-10-22; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Wie een melding inziet om het gesprek voor te bereiden, ziet die melding met de hulpvraag, en niets
    van andere meldingen, ook niet van dezelfde inwoner. Een andere melding opvragen is `404` met een
    auditregel `raadplegen geweigerd`, zoals elke weigering op een melding (ADR-0020).
  - De hulpvraag wordt pas gelezen als de toegang klopt.
- Golden cases: GC-052, GC-053; ook in `tests/specificaties/zaak-voorbereiden.feature` (goedgekeurd door Matthijs op
  2026-12-08, uitgevoerd sinds 2026-12-09, via de API en de werkplek)
- Code: `apps/api/src/wmo-melding/application/melding-inzien.ts` (`GET /meldingen/:id`)

## R-012 Het concept van het verslag (voorlopig)

- Bron: de zeven onderwerpen van het onderzoek: B-001 art. 2.3.2 lid 4, onderdelen a t/m g [F],
  letterlijk in `zeven-onderwerpen.md`. Sjabloon, concept en herkomst: eigen productregel [P],
  `besluiten-briefing-d.md` punt 5 en 19 (D-R02); ADR-0028.
- Geldig: vanaf 2026-10-22; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Alleen de consulent aan wie de melding is toegewezen, leest en werkt het concept bij, met doel
    `onderzoek` (T3).
  - Het concept heeft de zeven onderwerpen, elk met de letter en de wettekst als uitleg. Per onderwerp
    inhoud, of `niet van toepassing` met een reden, nooit beide; een concept mag onvolledig zijn. De
    herkomst is vrije tekst tot de documenten er zijn (D4). Grenzen [P]: inhoud 10.000, reden 1.000,
    herkomst 200 tekens.
  - [P] Bij opslaan vereist `conceptversie` de gelezen `conceptversie` of null bij de eerste opslag.
    Een andere versie geeft 409 met reden `concept veranderd` en een auditregel voor de weigering.
  - Bijwerken vervangt het hele concept. Eén auditregel `verslag bijwerken` per keer opslaan; lezen is
    `raadplegen`; beide met objecttype `verslag`. Zonder verslag ziet de consulent de lege onderwerpen en van
    wie de zaak is (R-052): dan staat `raadplegen` op de melding.
  - Weigeren: geen toegang `404`, een invoerfout `422`, beide met een auditregel op de melding
    (`raadplegen geweigerd` of `verslag bijwerken geweigerd`).
  - "Mijn zaak" in het portaal toont geen verslagtekst; het verslag krijgt een eigen route met alleen
    verstrekte versies (bouwstap D1b).
- Open vragen:
  - [Q] Mag een concept nog worden bijgewerkt als de melding `afgerond` is? Nu niet apart behandeld.
- Golden cases: geen eigen case; GC-054 t/m GC-056 bouwen erop (bouwstap D1b).
- Code: `apps/api/src/wmo-melding/domain/verslag.ts`; de use cases in `verslag-opstellen.ts`; de routes
  `GET` en `PUT /meldingen/:id/verslag`; migratie `0010-verslag.ts`

## R-013 Onderzoek uitgevoerd (voorlopig)

- Bron: het college voert het onderzoek uit overeenkomstig het tweede tot en met achtste lid, en lid 8
  is het verstrekken van de schriftelijke weergave: B-001 art. 2.3.2 lid 1 en 8 [F]. Een samenvatting
  van CRvB 2018:1113 (B-029) ondersteunt dat. Verzonden zodra toegankelijk: B-007 art. 2:19 onder b
  [F]. "Uitgevoerd = verstrekt": eigen productregel [P], `besluiten-briefing-d.md` punt 1; ADR-0028.
- Geldig: vanaf 2026-10-22; productregel op wettelijke grondslag.
- Regel:
  - Het onderzoek is uitgevoerd op het tijdstip waarop de eerste versie van het verslag is verstrekt;
    de dag is die in Nederlandse tijd (zoals besluit B4). Een latere correctie verandert dat niet.
  - Binnen de termijn als die dag niet na het einde van de onderzoekstermijn ligt (R-001); onbekend
    als die einddatum niet te bepalen is.
  - Afgeleid, niet opgeslagen; de consulent ziet het bij `GET /meldingen/:id`.
  - In de werkvoorraad van consulent en teamleider: de termijnstatus `onderzoek uitgevoerd` vanaf die dag (R-002,
    besluit 9 van 2026-12-05; `besluiten-briefing-d.md` punt 19), onderaan (R-003).
- Golden cases: GC-063, GC-064; GC-103, GC-124 en GC-125. In
  `tests/specificaties/zaak-voorbereiden.feature` met een verstrekking op een vaste dag als testgegeven (besluit van
  Matthijs, 2026-12-08), uitgevoerd sinds 2026-12-09, via de API en de werkplek
- Code: `onderzoekUitgevoerd` in `apps/api/src/wmo-melding/domain/verslag.ts`

## R-014 Verstrekken en het verslag in het portaal (voorlopig)

- Bron: het college verstrekt de cliënt een schriftelijke weergave van de uitkomsten van het onderzoek:
  B-001 art. 2.3.2 lid 8 [F]. De zeven onderwerpen: lid 4 [F]. Elektronisch verzenden alleen als de
  geadresseerde uitdrukkelijk heeft laten weten zo bereikbaar te zijn: B-007 art. 2:8 [F]. Verzonden
  zodra toegankelijk: B-007 art. 2:19 onder b [F]. Inzage door de betrokkene: B-001 art. 5.3.2 [F]. De
  invulling: eigen productregel [P], `besluiten-briefing-d.md` punt 1, 3, 5, 13 en 18; ADR-0028. De reden van
  een weigering als veld: productkeuze van Matthijs, 2026-11-14 (besluit 1), geen wettelijke eis [P];
  ADR-0028, aanvulling 2026-11-14.
- Geldig: vanaf 2026-10-22; productregel op wettelijke grondslag.
- Regel:
  - De consulent aan wie de melding is toegewezen, verstrekt het verslag en accordeert daarmee (punt 3).
    Verstrekken legt een momentopname vast: versie 1 met de zeven onderwerpen, aan de cliënt, met het
    tijdstip. Die versie verandert nooit meer; de database dwingt dat af.
  - Verstrekken kan alleen als elk onderwerp is ingevuld, of niet van toepassing is met een reden. Een
    leeg onderwerp is `422`; de fout noemt alleen de lege letters.
  - Verstrekken kan alleen als de cliënt heeft ingestemd met berichten via het portaal; anders `422`
    ("verstrekken per post is nog niet mogelijk"). Een melding namens een ander kan dus nog niet worden
    verstrekt, tot de cliënt zelf instemt of verstrekken per post er is.
  - Al verstrekt is `409`; een nieuwe versie komt alleen met een correctie (R-017). Zonder toegang `404`.
    Elke weigering schrijft `verstrekken geweigerd`; geslaagd is `verstrekken`. Doel `onderzoek`.
  - Een `422` noemt naast de zin in `message` het veld `reden`: `geen verslag`, `leeg onderwerp` of
    `geen instemming`; bij `leeg onderwerp` ook `leeg`, de lege letters. `message` blijft zoals hij was. Een
    `404` en een `409` krijgen geen reden (besluit 1 van Matthijs, 2026-11-14; ADR-0028, aanvulling).
  - [P] Verstrekken noemt `bijgewerkt`: het tijdstip van het concept zoals de consulent het zag, of null. Is het
    concept daarna opgeslagen (een ander tabblad, een collega na herverdelen), dan `409` met de reden
    `concept veranderd` en een auditregel `verstrekken geweigerd`; er is niets verstrekt. Al verstrekt gaat voor.
    Productkeuze, geen wettelijke eis (besluit B5 van Matthijs, 2026-12-03, #257; ADR-0028, aanvulling 2026-12-04).
  - De melding blijft `in behandeling`; er wordt niets ondertekend en er ontstaat geen aanvraag (punt
    2 en 4).
  - [P] Verstrekken maakt ook een bericht voor de cliënt (R-021): soort `verslag`, met een verwijzing naar de verstrekte
    versie en zonder de inhoud, toegankelijk op het tijdstip van verstrekken. Daarop volgt de kennisgeving van art. 2:10
    lid 1 (B-007). Hoort bij `verstrekken`; geen eigen auditregel. Een nieuwe versie na een correctie (R-017) maakt een
    nieuw bericht. Verslagen die vóór 2026-12-06 al verstrekt waren, krijgen geen bericht achteraf. Voorstel van
    2026-12-06 (`docs/ontwerp/voorstel-bericht-bij-het-verslag.md`), akkoord Matthijs 2026-12-06; ADR-0028 en ADR-0031,
    aanvullingen 2026-12-06.
  - In het portaal ziet alleen de cliënt het verslag, alleen de laatste verstrekte versie, met de
    zeven onderwerpen en de dag van verstrekken. Een concept is nooit zichtbaar. Wie de melding namens
    een ander deed, krijgt `404`. Elke opvraging schrijft een auditregel met doel `eigen zaak volgen`,
    met objecttype `verslag` als er een verslag is. "Mijn zaak" verwijst naar het verslag zodra er
    een verstrekte versie is.
- Open vragen:
  - [Q] Verstrekken per post, met de verzenddatum; instemming intrekken. Later instemmen kan alleen bij een aanvraag (R-025 in
    `docs/context/wmo-aanvraag/regels.md`), niet vóór het verslag.
  - [Q] Wat de consulent over derden (mantelzorger, netwerk, hun gezondheid) in het verslag mag schrijven
    nu de cliënt de hele verstrekte versie ziet, en of verstrekken dan een tweede persoon vraagt (VS2 in
    `docs/dreigingsmodel/verslag.md`). De vraag aan de privacy officer: `vraag-privacy-officer-vs2.md`.
- Golden cases: GC-054, GC-055, GC-056, GC-065, GC-066; GC-092, GC-093, GC-110, GC-111 en GC-123; het concept
  V-KG5 (het bericht bij het verslag) in `wacht-op-plan/`, tot de juridische toets
- Code: `toetsVerstrekken` in `apps/api/src/wmo-melding/domain/verslag.ts`; de use cases
  `verslag-verstrekken.ts` en `eigen-verslag-inzien.ts`, de reden in `niet-verstrekt.ts`, de voorwaarde `bijgewerkt` in
  `application/concept-veranderd.ts` (`zelfdeBijgewerkt`), het bericht met
  `verslagbericht` en `voegVerslagberichtToe` (`verslagopslag.ts`); de routes
  `POST /meldingen/:id/verslag/verstrekken` en `GET /portaal/meldingen/:id/verslag`; migraties
  `0011-instemming-portaal.ts` en `0025-bericht-bij-het-verslag.ts`

## R-015 Reageren op het verslag (voorlopig)

- Bron: het onderzoek gebeurt in samenspraak met de cliënt: B-001 art. 2.3.2 lid 1 [F], de grondslag van
  het doel `reageren op eigen zaak`. Drie losse antwoorden, geen handtekening: eigen productregel [P],
  `besluiten-briefing-d.md` punt 4, 8, 12 en 20; ADR-0029.
- Geldig: vanaf 2026-10-22; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Alleen de cliënt reageert, in het portaal, op de laatste verstrekte versie van het verslag.
  - [P] Een reactie telt alleen op de versie die de inwoner las. Het portaal stuurt die versie mee. Is er intussen een nieuwe
    verstrekt, dan `409` met de reden `verslag veranderd` en `reageren geweigerd`; het portaal toont de nieuwe versie (GC-209, AUD-025).
    Zonder versie telt de laatste, voor een scherm dat tijdens een uitrol openstaat.
  - Drie losse antwoorden: over het verslag `klopt` of `klopt niet` (verplicht); over de oplossing
    `eens`, `niet eens` of `niet opgegeven`; over de aanvraag `wil aanvragen`, `ziet af` of `niet
    opgegeven`. "Klopt" is geen akkoord met de oplossing en geen aanvraag; `niet opgegeven` is niet
    `nee`.
  - Een tweede reactie op dezelfde versie is een nieuwe rij; de laatste telt (ADR-0029). De consulent
    ziet de laatste reactie per versie; de inwoner ziet de eigen laatste reactie bij het verslag.
  - Er ontstaat geen aanvraag; "wil aanvragen" is een wens (briefing E).
  - Eén auditregel `reageren` met objecttype `verslag` en doel `reageren op eigen zaak`. Weigeren: niet
    de cliënt of geen verstrekte versie `404`, een onbekend antwoord `422`; beide met een auditregel
    `reageren geweigerd`.
- Golden cases: GC-057, GC-062; GC-084 tot en met GC-088; GC-209 (een vervangen versie). De specificatie: `tests/specificaties/reageren-op-het-verslag.feature`, goedgekeurd
  door Matthijs op 2026-12-08, uitgevoerd sinds 2026-12-09 (via de API, en op drie weigeringen na ook via het portaal
  en de werkplek)
- Code: `apps/api/src/wmo-melding/domain/reactie.ts`; de use case `verslag-reageren.ts`; de route
  `POST /portaal/meldingen/:id/verslag/reactie`; migratie `0012-reactie.ts`

## R-016 Aanvragen mogelijk (voorlopig)

- Bron: een aanvraag kan pas na het onderzoek, tenzij het onderzoek niet binnen de termijn van lid 1 is
  uitgevoerd: B-001 art. 2.3.2 lid 9 [F]. "Uitgevoerd" is de dag van de eerste verstrekking (R-013).
  Weergave in "mijn zaak": eigen productregel [P], `besluiten-briefing-d.md` punt 20.
- Geldig: vanaf 2015-01-01 [A], zoals R-001.
- Regel:
  - Aanvragen is mogelijk zodra het onderzoek is uitgevoerd, of als de onderzoekstermijn op de
    peildatum voorbij is zonder dat het onderzoek is uitgevoerd. Instemming met de oplossing is geen
    voorwaarde (GC-062).
  - "Mijn zaak" toont of aanvragen mogelijk is. De API geeft de reden mee (`onderzoek uitgevoerd` of
    `onderzoekstermijn voorbij`); het portaal toont alleen of het kan, met het artikel, niet de reden
    (`ZaakScherm.tsx`). De aanvraag zelf hoort bij briefing E.
  - Is het einde van de onderzoekstermijn niet te bepalen (een jaar buiten de feestdagentabel), dan kan aanvragen alleen
    als het onderzoek is uitgevoerd [P] (ADR-0015, aanvulling 2026-12-22).
- Golden cases: GC-062; GC-085 en GC-095; "mijn zaak" voor en na het verstrekken in `tests/specificaties/reageren-op-het-verslag.feature`
- Code: `aanvragenMogelijk` in `apps/api/src/wmo-melding/domain/reactie.ts`; `eigen-zaak-inzien.ts`

## R-017 Correctie van het verslag (voorlopig)

- Bron: de cliënt mag om correctie vragen: B-001 art. 5.3.2 [F], de grondslag van het doel `eigen zaak
  volgen`. Een verslag dat niet klopt, wordt niet altijd aangepast; maak corrigeren eenvoudiger: B-025,
  p. 14 en 28 [F]. Verzoek, taak, aanpassen of uitleggen: eigen productregel [P], `besluiten-briefing-d.md`
  punt 8, 11, 12, 16 en 20; ADR-0029. De reden van een weigering bij verwerken als veld: productkeuze van
  Matthijs, 2026-11-14 (besluit 1), geen wettelijke eis [P]; ADR-0028, aanvulling 2026-11-14.
- Geldig: vanaf 2026-10-23; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Alleen de cliënt vraagt een correctie, in het portaal, op de laatste verstrekte versie, met een
    tekst van hoogstens 2.000 tekens. Het verzoek en een taak `correctieverzoek` ontstaan samen, met één
    auditregel `correctie vragen` op het verslag. Het verslag verandert niet vanzelf. Meer verzoeken
    tegelijk mag; elk krijgt een eigen taak.
  - [P] Het verzoek gaat over de versie die de cliënt las, zoals bij reageren (R-015): is er intussen een nieuwe, dan `409` met
    `verslag veranderd` en `correctie vragen geweigerd`. De tekst blijft in het portaal staan (GC-209).
  - Hetzelfde verzoek nog een keer versturen geeft geen tweede verzoek (projectbesluit RG13; ADR-0046 [P], akkoord 2026-12-24). Het
    portaal stuurt bij elke poging dezelfde sleutel mee. Zijn de tekst en de gelezen versie gelijk, dan komt het antwoord van de eerste
    keer terug, met een auditregel `correctie vragen herhaald`. Is de tekst of de gelezen versie anders, of hoort de sleutel bij een
    ander verslag of een andere persoon: `409` met `al ontvangen` en `correctie vragen geweigerd`. De toets op een herhaling gaat voor
    die op de versie.
  - De taak hoort bij de consulent aan wie de melding is toegewezen, en gaat mee bij herverdelen en
    overdragen (R-010).
  - Die consulent handelt het verzoek af, één keer:
    - verwerken: de aangepaste onderwerpen worden een nieuwe versie, verstrekt aan de cliënt (met de
      instemming van R-014), met een bericht `verslag` en de kennisgeving (R-021) [P]; het verzoek is `verwerkt` met die versie, de taak `afgehandeld`; één
      auditregel `corrigeren` op het verslag. De vorige versie blijft ongewijzigd en heet `vervangen`.
      Verwerken zonder wijziging ten opzichte van de laatste versie kan niet (`422`);
    - niet overnemen: alleen met uitleg (hoogstens 2.000 tekens); het verzoek is `niet overgenomen` en
      blijft bij het verslag horen, de taak `afgehandeld`; één auditregel `correctie afhandelen` op het
      correctieverzoek.
  - Het onderzoek blijft uitgevoerd op de dag van de eerste verstrekking (R-013).
  - De cliënt ziet per verzoek de eigen tekst, de status en de volledige uitleg, met een auditregel
    `raadplegen` op het correctieverzoek; de taak is intern. Het verslag in het portaal noemt de
    verzoeken met hun status, zonder tekst.
  - Weigeren: geen toegang, niet de cliënt, geen verstrekte versie of een onbekend verzoek `404`; al
    afgehandeld `409`; een lege of te lange tekst of uitleg, een onvolledig verslag of geen instemming
    `422`. Elke weigering met een auditregel (`correctie vragen geweigerd`, `corrigeren geweigerd`,
    `correctie afhandelen geweigerd`, `raadplegen geweigerd`). De tekst van de cliënt komt nooit in een
    log of foutmelding.
  - Een `422` van verwerken noemt naast de zin in `message` het veld `reden`: `ongeldig onderwerp` (de
    onderwerpen kloppen niet, R-012; met `onderwerp`, de letter die niet klopt, behalve bij een onbekende letter;
    ADR-0028, aanvulling 2026-12-04), `leeg onderwerp` (met `leeg`, de lege letters), `geen wijziging` of
    `geen instemming`, zoals bij verstrekken (R-014). Niet overnemen en correctie vragen geven een `422` met
    alleen `message` (besluit 1 van Matthijs, 2026-11-14; ADR-0028, aanvulling).
  - [P] Verwerken noemt `bijgewerkt` zoals verstrekken (R-014): is het concept opgeslagen na wat de consulent
    zag, dan `409` met de reden `concept veranderd` en een auditregel `corrigeren geweigerd`; er is niets
    verwerkt. Al afgehandeld gaat voor (besluit B5, #257; ADR-0028, aanvulling 2026-12-04).
  - [P] De consulent ziet per versie vanaf 2 wat er veranderde ten opzichte van de vorige versie
    (`GET /meldingen/:id/verslag/versies/:versie/verschillen`): per onderwerp a tot en met g of het veranderde, en bij
    een verandering hele onderwerpen (inhoud, reden van niet van toepassing, herkomst) van beide versies; geen verschil
    per woord. De API vergelijkt. Alleen de consulent aan wie de melding is toegewezen, doel `onderzoek`; elke opvraging
    is een auditregel `raadplegen` op het verslag; geen toegang, versie 1 of een onbekende versie `404` met
    `raadplegen geweigerd`. De inwoner ziet nog steeds alleen de laatste versie (R-014). Productkeuze, geen
    wettelijke eis (#273, het lo-fi voorstel in het issue, akkoord van Matthijs op 2026-12-04).
- Open vragen:
  - [Q] Een termijn voor het afhandelen van een verzoek; de wet die is gelezen noemt er geen
    (`twijfels-briefing-d.md`).
  - [Q] Wanneer een correctie juridisch geweigerd mag worden (`twijfels-briefing-d.md`).
  - [Q] Een correctie op initiatief van de consulent, zonder verzoek (`besluiten-briefing-d.md`, punt 20).
  - Hoe lang vervangen versies bewaard blijven: zo lang als de zaak, want ze horen bij de zaak (R-034 en R-036 in
    `docs/context/archief/regels.md`; GC-069). [Q] Of oude versies eerder weg mogen, staat daar als open vraag.
- Golden cases: GC-058 t/m GC-061; GC-209; GC-089 tot en met GC-091, GC-094 en GC-122 (het bericht bij een nieuwe versie); GC-207
  (hetzelfde verzoek nog een keer). De
  verschillen tussen versies en "concept veranderd" bij verstrekken en verwerken (besluit B5, #273), zonder golden
  case: `tests/specificaties/verslag-versies.feature`, goedgekeurd door Matthijs op 2026-12-08, uitgevoerd sinds
  2026-12-09 (via de API, en de verschillen bij versie 2 ook via de werkplek)
- Code: `apps/api/src/wmo-melding/domain/correctie.ts` en `taak.ts`; de use cases `correctie-vragen.ts`
  en `correctie-afhandelen.ts`, de reden in `niet-verstrekt.ts`, de voorwaarde `bijgewerkt` in
  `application/concept-veranderd.ts` (zoals bij R-014); de verschillen tussen twee versies in `correctie.ts`
  (`verschillenPerOnderwerp`) en de use case `versie-verschillen.ts`; de routes
  `GET /meldingen/:id/verslag/versies/:versie/verschillen`,
  `POST /portaal/meldingen/:id/verslag/correcties`,
  `GET /portaal/meldingen/:id/verslag/correcties/:correctie` en
  `POST /meldingen/:id/verslag/correcties/:correctie/verwerken` of `/niet-overnemen`; migratie
  `0013-correctie.ts`, en `0041-correctieafhandeling-zonder-null-gat.ts`: de database weigert nu ook een afhandeling
  `niet overgenomen` waarvan de uitleg ontbreekt (de check van 0013 liet een uitleg die NULL is door)

## R-018 Documenten bij een melding (voorlopig)

- Bron: medisch advies en offertes horen bij het onderzoek, documenten bij de onderzoeksnotities: I-004,
  I-006 (praktijk). Soort, herkomst, onderwerp en standaard niet zichtbaar voor de inwoner: eigen
  productregel [P], `besluiten-briefing-d.md` punt 7. Opslag: ADR-0030. Auditregel met doel: R-005,
  ADR-0024 [F].
- Geldig: vanaf 2026-10-23; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Alleen de consulent aan wie de melding is toegewezen, met doel `onderzoek`, voegt een document toe: soort
    `medisch advies`, `offerte`, `persoonlijk plan` of `overig`; herkomst `inwoner`, `consulent` of
    `externe partij`; een onderwerp van hoogstens 200 tekens.
  - Alleen PDF, JPEG of PNG, herkend aan de eerste bytes; hoogstens 5 MB [P]. Geen bestandsnaam.
  - Hetzelfde document nog een keer toevoegen, bijvoorbeeld na een 504, geeft geen tweede document (projectbesluit RG13; ADR-0046 [P],
    akkoord 2026-12-24). De werkplek stuurt bij elke poging dezelfde sleutel mee. Zijn bestand, soort, herkomst en onderwerp gelijk,
    dan is het antwoord het bestaande document, met een auditregel `toevoegen herhaald`. Anders `409` met `al ontvangen` en
    `toevoegen geweigerd`. Het persoonlijk plan (R-020) werkt net zo.
  - Een nieuw document is niet zichtbaar voor de inwoner. De consulent geeft het één keer vrij, met een
    auditregel `vrijgeven`; daarna `409`. Intrekken bestaat nog niet.
  - Auditregels: `toevoegen` op het document; de lijst een regel `raadplegen` per document, en zonder documenten één op de
    melding, want het scherm zegt van wie de zaak is (R-052); ophalen
    `raadplegen` op het document, pas nadat de inhoud er is. Weigeren: geen toegang of een document bij een
    andere melding `404`; een invoerfout `422`; elke weigering met een auditregel. Onderwerp en inhoud
    komen nooit in een log of foutmelding.
  - Ophalen altijd als bijlage, nooit getoond in de pagina.
- Open vragen:
  - [Q] Een virusscan vóór echte data (`docs/dreigingsmodel/documenten.md`, DOC5).
  - [Q] Vrijgeven intrekken; het formele inzageverzoek (B-001 art. 5.3.2), dat nooit met `404` mag.
  - De bewaartermijn en vernietigen: een document hoort bij de zaak en neemt haar categorie en termijn over (R-034
    in `docs/context/archief/regels.md`); het gaat met de zaak weg, met alle versies in de objectopslag (R-036;
    B-001 art. 5.3.4, B-022 art. 5.3).
  - [Q] De herkomst bij een onderwerp in het verslag laten verwijzen naar een document (GC-067).
  - In het portaal ziet alleen de cliënt de vrijgegeven documenten, met doel `eigen zaak volgen` en een
    auditregel `raadplegen` per document; zonder herkomst of wie het toevoegde. Niet vrijgegeven of niet
    de cliënt: `404` met `raadplegen geweigerd` op het document (GC-068). Dat is een keuze voor het portaal,
    geen weigering van het wettelijke inzagerecht.
- Golden cases: GC-067, GC-068; GC-112 tot en met GC-119; GC-208 (hetzelfde document nog een keer)
- Code: `apps/api/src/wmo-melding/domain/document.ts`; de inhoud toetsen en teruggeven als bijlage in
  `apps/api/src/documentinhoud/`, gedeeld met Jeugd; de use cases in `documenten-consulent.ts`; de routes
  in `documenten.controller.ts`; voor de inwoner `documenten-inwoner.ts` en de routes in
  `portaal.controller.ts`; migratie `0014-document.ts`; de inhoud in `apps/api/src/objectopslag/`

## R-019 Contactmoment (voorlopig)

- Bron: wie alleen informeert naar een algemene voorziening, of laat weten die te willen gebruiken, geeft
  geen aanleiding tot een onderzoek: B-008 par. 3.4 [F]. Een melding is vormvrij; de inhoud beslist, niet
  het kanaal (B-008 par. 3.4; `besluiten-briefing-b.md` vraag 4) [F]. Het contactmoment zelf: eigen
  productregel [P] R-VB2, met de besluiten voor de bouw in `besluiten-briefing-b.md` (2026-10-23).
  Dat de rol beslist en niet een toewijzing (besluit B1.1): ADR-0032.
- Geldig: vanaf 2026-10-23; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een vraag die alleen over een algemene voorziening gaat, legt de consulent vast als contactmoment:
    geen melding, geen meldingsdatum, geen termijn, niet in de werkvoorraad. Alleen vaste velden: kanaal
    (`telefoon`, `balie`, `e-mail`), onderwerp (`algemene voorziening`) en tijdstip; geen vrije tekst.
  - Anoniem blijft anoniem: geen persoon, geen persoonsgegevens, geen auditregel (GC-033). Een persoon die
    de gemeente al kent, mag eraan hangen (met BSN), met één auditregel `contactmoment vastleggen` en doel
    `contact vastleggen`; een BSN dat de gemeente niet kent: `422`, geen nieuwe persoon.
  - Was het contactmoment al een melding (GC-034), dan registreert een consulent het als melding: de
    melding krijgt het tijdstip van het contactmoment als ontvangsttijdstip, dus de meldingsdatum van toen
    (besluit B4); de systeemactor koppelt de cliënt; één auditregel `registreren als melding` met doel
    `melding ontvangen`; daarna verdelen (R-009). Eén keer (`409`); anoniem kan niet (`422`), onbekend `404`.
  - Stemde de cliënt al in met berichten via het portaal (B-007 art. 2:8), dan ontstaat bij het registreren de
    ontvangstbevestiging ook als bericht, toegankelijk op het moment van registreren; anders niets en geen vraag om
    instemming [P] (besluit 10, Matthijs 2026-12-05; #274; R-021). Hoort bij `registreren als melding`; geen eigen
    auditregel.
  - Een latere eigen melding van dezelfde persoon laat het contactmoment staan (GC-035).
- Open vragen:
  - [Q] De grondslag van het doel `contact vastleggen`; de privacy officer toetst.
  - [Q] De bewaartermijn van een contactmoment: het heeft geen categorie in het selectiebesluit en blijft staan, ook
    als de melding die eruit ontstond is vernietigd (R-034 en R-036 in `docs/context/archief/regels.md`).
    Archiefcollega.
  - [Q] Contactmomenten zoeken per persoon; vrije tekst; meer onderwerpen; de twijfelregel ("twijfel is
    melding", `twijfels-briefing-b.md` punt 2).
- Golden cases: GC-033, GC-034, GC-035; GC-120 en GC-121 (het bericht na registreren)
- Code: `apps/api/src/wmo-melding/domain/contactmoment.ts`; de use cases in `contactmoment.ts`; de routes
  `POST /contactmomenten` en `POST /contactmomenten/:id/melding` in `contactmoment.controller.ts`; migratie
  `0015-contactmoment.ts`

## R-020 Persoonlijk plan (voorlopig)

- Bron: de cliënt mag een persoonlijk plan indienen, met minstens zeven dagen gelegenheid, en het college
  betrekt het bij het onderzoek: B-001 art. 2.3.2 lid 2 en 5 [F], de grondslag van het doel
  `persoonlijk plan indienen`. Nooit weigeren: eigen productregel [P] R-VB3 (`besluiten-briefing-b.md`,
  vraag 2 en 9). Het plan als document: `besluiten-briefing-d.md` punt 9; R-018; ADR-0030.
- Geldig: vanaf 2026-10-23; productregel op wettelijke grondslag.
- Regel:
  - Alleen de cliënt dient in het portaal een plan in: PDF, JPEG of PNG, hoogstens 5 MB. Het wordt een
    document met soort `persoonlijk plan` en herkomst `inwoner`, met één auditregel `toevoegen` en doel
    `persoonlijk plan indienen`.
  - Een plan wordt nooit geweigerd om de datum, ook niet na het einde van de wettelijke plangelegenheid of
    na het verslag (GC-037). De meldingsdatum, de plangelegenheid en de onderzoekstermijn veranderen niet.
  - "Mijn zaak" toont het einde van de wettelijke plangelegenheid en wanneer de eigen plannen binnenkwamen;
    het plan valt buiten het vrijgeven van R-018. De consulent ziet het in de lijst van documenten.
  - Hetzelfde plan nog een keer versturen, bijvoorbeeld na een 504, geeft geen tweede plan (projectbesluit RG13; ADR-0046 [P], akkoord
    2026-12-24). Het portaal stuurt bij elke poging dezelfde sleutel mee. Is het bestand gelijk, dan is het antwoord dat van de eerste
    keer, met een auditregel `toevoegen herhaald`. Een ander bestand met die sleutel: `409` met `al ontvangen` en `toevoegen
    geweigerd`; het portaal zegt dat het vorige plan is ontvangen en verstuurt dit bij een volgende klik (GC-217).
  - Weigeren: niet de cliënt `404`; een ander type of te groot `422`; met een auditregel `toevoegen
    geweigerd`.
  - Is de zaak doorgestuurd of gesloten (R-091 en R-092 van wmo-aanvraag), dan is er geen onderzoek waar het plan bij hoort: `409`, met de reden en een
    auditregel. Het portaal zegt dat het plan niet is verstuurd. Gaat de zaak weer open, dan kan het weer [P].
- Open vragen:
  - [Q] Een virusscan: nu komt een bestand van de inwoner bij de consulent (dreigingsmodel documenten,
    DOC9).
  - [Q] Wanneer start het onderzoek (`twijfels-briefing-b.md` punt 4); met R-VB3 is dat voor het product
    minder dringend.
  - [Q] De herkomst bij een onderwerp in het verslag laten verwijzen naar het plan (punt 9 van briefing D).
- Golden cases: GC-037; GC-119; GC-217
- Code: `apps/api/src/wmo-melding/application/persoonlijk-plan.ts`; de route
  `POST /portaal/meldingen/:id/persoonlijk-plan` in `portaal.controller.ts`; het scherm in
  `apps/portaal/src/ZaakScherm.tsx`

## R-021 Berichten en de kennisgeving

- Bron: alleen elektronisch als de inwoner uitdrukkelijk liet weten zo bereikbaar te zijn: B-007 art. 2:8
  [F]. Een bericht in het portaal geldt als verzonden zodra het toegankelijk wordt (art. 2:19 onder b), en
  de gemeente moet kunnen bewijzen wanneer (art. 2:25) [F]. Binnen 48 uur een elektronische kennisgeving,
  tenzij de inwoner liet weten die niet te willen (art. 2:10 lid 1) [F]. Verstrekken van het verslag is elektronisch
  verzenden (R-014: instemming op grond van art. 2:8, verzonden zodra toegankelijk, art. 2:19 onder b); daarom ook daar
  een bericht en een kennisgeving [P] (voorstel van 2026-12-06, akkoord Matthijs 2026-12-06; eigen lezing, vraag 5 voor
  de juridische toets in ADR-0031). Vanaf 2027-01-01 ontsluit de
  kennisgeving het bericht, of noemt ze de aard en de rechtsgevolgen en, waar dat zo is, de termijn voor een
  handeling van de inwoner (art. 2:10 lid 2; in werking per 2027-01-01 volgens Stb. 2024, 321, punt 4; B-035) [F]. De
  mail doet beide: de link naar het bericht zelf (optie a) en, vanaf 2027-01-01, per soort bericht wat het is, wat het
  betekent en de datum als er een termijn is (optie b): besluit 15 (Matthijs, 2026-12-05) [P], zonder op de juridische
  toets te wachten. Zo voldoet de mail in beide lezingen van "ontsluiten". De datums bij een ontvangstbevestiging:
  B-001 art. 2.3.2 lid 1 en 2 (R-008) [F]. Het portaal als officieel kanaal, de e-mail als kennisgeving: eigen productregel [P]
  R-VB1. Opslag en versturen: ADR-0031, met de aanvulling van 2026-12-05.
- Geldig: vanaf 2026-10-23; productregel op wettelijke grondslag. Art. 2:10 lid 2 geldt vanaf 2027-01-01; de link
  naar het bericht zelf geldt in het product al vanaf de bouw (2026-12) [P]. De soort, de betekenis en de termijn in
  de mail gelden vanaf 2027-01-01, op de dag van de kennisgeving in Nederlandse tijd, ook bij een bericht uit 2026
  [P] (concept V-KG2).
- Regel:
  - Meldt een inwoner voor zichzelf en stemde hij (nu of eerder) in met berichten via het portaal, dan
    ontstaat de ontvangstbevestiging als bericht: een momentopname, toegankelijk op het moment van ontvangst,
    zonder de hulpvraag. Hoort bij de handeling `melding indienen`; geen eigen auditregel.
  - Registreert een consulent een contactmoment als melding (R-019) en stemde de cliënt al eerder in met berichten
    via het portaal, dan ontstaat de ontvangstbevestiging ook als bericht, toegankelijk op het moment van registreren
    [P] (besluit 10, Matthijs 2026-12-05; #274). Zonder instemming niets; registreren vraagt er niet om. Hoort bij de
    handeling `registreren als melding`; geen eigen auditregel.
  - Bij elke verstrekte versie van het verslag (R-014, R-017) ontstaat een bericht van soort `verslag` voor de cliënt:
    een verwijzing naar die versie (verslag, versienummer en tijdstip), niet de inhoud; toegankelijk op het tijdstip
    van verstrekken. Hoort bij `verstrekken` of `corrigeren`; geen eigen auditregel. Opent de inwoner een bericht over
    een versie die intussen is vervangen, dan zegt het portaal dat er een nieuwere versie is; het bericht zelf
    verandert niet (art. 2:25). De link gaat naar het verslag, dat alleen de laatste versie toont (R-014) [P] (ADR-0031
    en ADR-0028, aanvullingen 2026-12-06).
  - De inwoner ziet alleen de eigen berichten, met doel `eigen zaak volgen` en een auditregel `raadplegen`
    per bericht; een bericht van een ander: `404` met `raadplegen geweigerd`.
  - De inwoner geeft een e-mailadres op voor de kennisgeving en kan zich afmelden; elke keuze is een rij,
    de laatste telt. Een kennisgeving willen zonder geldig adres: `422`. Zonder keuze geldt de wettelijke
    standaard (wel een kennisgeving), die zonder adres niet te versturen is. Het adres komt nooit in de
    audit, een log of een foutmelding.
  - **Het e-mailadres bij de eerste melding of aanvraag** [P] (AUD-046, akkoord van Matthijs op 2026-12-24; ADR-0031, aanvulling 2026-12-25).
    Koos de inwoner nog niets, dan vraagt het formulier om een adres zodra hij instemt met berichten via het portaal; niet verplicht. Ook
    bij een aanvraag jeugdhulp (R-037 van jeugd). Het adres komt er in dezelfde transactie bij, met een eigen auditregel `kennisgeving
    instellen`, dus de ontvangstbevestiging geeft al een mail (GC-233).
    - Een eerdere keuze, ook een afmelding, blijft gelden, ook als een melding en een aanvraag tegelijk binnenkomen.
    - Geen geldige vorm: `422` met reden `geen geldig e-mailadres` en een auditregel van de weigering; er ontstaat geen melding of aanvraag.
    - Een adres zonder instemming geeft `400`: zonder berichten komt er geen mail.
    - Het adres hoort bij de inhoud van een inzending (RG13): dezelfde sleutel met een ander adres is een andere inzending. Bleef er een eerdere
      keuze gelden, dan telt het adres niet mee, en krijgt een herhaling het eerste antwoord.
    - Zonder zaak bewaart de gemeente geen adres. De pagina Berichten zegt dat het bij de eerste melding of aanvraag wordt gevraagd.
  - De kennisgeving: binnen 48 uur nadat een bericht toegankelijk werd een e-mail op het opgegeven adres, dat
    er een bericht klaarstaat (art. 2:10 lid 1). De 48 uur lopen door het weekend (B-006 art. 4 onder a) [F];
    [A] als verstreken tijd, ook bij de overgang naar wintertijd. De mail noemt de gemeente en de link naar het
    bericht zelf (`/berichten/:id` in het portaal, art. 2:10 lid 2). Wie de link zonder sessie opent, komt na het
    inloggen bij dat bericht [P] (ADR-0018 en ADR-0026, aanvulling 2026-12-05).
  - Vanaf 2027-01-01 noemt de mail ook, per soort bericht, wat het is, wat het betekent en de termijn (art. 2:10
    lid 2) [P] (besluit 15, optie b; ADR-0031, aanvulling 2026-12-05). Bij een ontvangstbevestiging: dat de gemeente
    de melding voor ondersteuning ontving, de datum waarop het onderzoek uiterlijk klaar is en de datum tot en met
    wanneer de inwoner in elk geval een persoonlijk plan kan indienen (R-008, R-VB3). Bij `voorkeur opnieuw
    instellen`: dat de keuze voor e-mail opnieuw moet, en dat er tot dan geen e-mail komt; geen termijn. Bij `verslag`,
    versie 1: dat het het verslag van het onderzoek is (B-001 art. 2.3.2 lid 8), dat het onderzoek daarmee is
    uitgevoerd, dat de inwoner nu een aanvraag kan doen (lid 9), en dat hij kan laten weten of het klopt en om een
    correctie kan vragen; bij een latere versie: dat het een nieuwe versie is na zijn verzoek om correctie, die de
    vorige vervangt. Geen termijn: de wet noemt geen termijn voor een handeling van de inwoner na het verslag (tekst
    vastgesteld door Matthijs, 2026-12-06). De datums
    komen uit de momentopname van het bericht (art. 2:25), niet opnieuw berekend. De teksten stelt Matthijs vast; een
    nieuwe soort bericht krijgt pas een kennisgeving met een eigen tekst. Het onderwerp noemt alleen dat er een
    bericht klaarstaat; nooit een naam, een kenmerk van de melding of de hulpvraag (ADR-0031). De kennisgever leest
    van een bericht alleen ID, persoon, tijdstip, soort, de twee datums en het versienummer van een verslag, niet de
    inhoud (dreigingsmodel KG2).
  - Het ID van een bericht is een eigen, willekeurig ID, niet afgeleid van de melding: de link zet het in de
    mailbox (dreigingsmodel KG11) [P]. Berichten die al bestonden, houden het ID `B-<melding>`.
  - De kennisgever (systeemactor `kennisgever`, doel `kennisgeving sturen`) beslist op de laatste voorkeur, op
    het moment van versturen: afgemeld of geen adres geeft `niet verstuurd` met de reden, en daarna niets meer.
    Weigert de mailserver, dan `mislukt` met reden `mailserver` en opnieuw na 5 minuten, zonder maximum, ook na
    de 48 uur [P]; na de 48 uur meldt de kennisgever dat in de log. Elke poging is een rij en een auditregel
    op het bericht (`kennisgeving sturen`, `kennisgeving sturen mislukt` of `kennisgeving niet sturen`); het
    adres staat nooit in de audit of de log.
  - Geeft één bericht een onverwachte fout, dan krijgen de andere in dezelfde ronde toch hun mail [P] (AUD-043). Het bericht staat
    elke ronde in de log, na de 48 uur ook als te laat. Is de mail al weg en mislukt alleen het vastleggen, dan legt de volgende
    ronde de poging vast zonder tweede mail.
  - **Signaal voor de teamleider** [P] (AUD-045, akkoord van Matthijs op 2026-12-24; ADR-0031, aanvulling 2026-12-25): boven de teamwerkvoorraad
    staat bij welke meldingen van zijn teams de e-mail na 48 uur nog niet weg is, ook van een afgeronde melding (GC-234). Alleen de nummers,
    het oudste bericht eerst; niet het adres, de inwoner of om welk bericht het gaat.
    - Elke keer opnieuw uitgerekend en nergens bewaard: het staat er zolang het speelt en verdwijnt als de mail alsnog lukt.
    - Ook zonder één poging, want dan staat de kennisgever stil. Een bewust niet verstuurde mail (`niet verstuurd`) telt niet.
    - Elke getoonde melding geeft een auditregel `raadplegen` met doel `termijnen bewaken`, zoals in de lijst; staat ze in beide, dan één.
  - Na een herstel uit een back-up [P] (ADR-0031, aanvulling 2026-11-14; besluit van de eigenaar 2026-11-13; KG9):
    wie na de back-up de voorkeur veranderde, krijgt een bericht `voorkeur opnieuw instellen` (bij geen melding,
    met een vaste tekst zonder wettelijke claim) en een markering bij de laatste voorkeur. Zolang die markering
    geldt, geeft de kennisgever `niet verstuurd` met reden `opnieuw instellen`, ook als de voorkeur aan staat. Een
    nieuwe voorkeur heft de markering op. Het herstel schrijft een auditregel per bericht, als beheer.
- Open vragen:
  - [P] Een bericht bij een correctieverzoek dat niet wordt overgenomen (R-017) en bij een vrijgegeven document
    (R-018): ja, bij allebei, met een eigen voorstel later (vraag 2 van het voorstel van 2026-12-06, akkoord Matthijs
    2026-12-06). Nog niet gebouwd; tot dan komen ze in het portaal zonder kennisgeving.
  - [Q] Een bericht bij melden namens een ander; post als de inwoner niet instemde (art. 2:8), ook na registreren als
    melding (besluit 10).
  - [Q] Na registreren later dan zeven dagen na het contactmoment noemt het bericht een datum voor het persoonlijk plan
    die al voorbij is (GC-120).
  - [Q] De berichtenbox van MijnOverheid (art. 2:19 onder c, art. 2:10 lid 3).
  - [Q] De vragen voor de juridische toets in ADR-0031 (aanvulling 2026-12-05): of de link "ontsluiten" is (met
    optie b erbij niet meer beslissend), of "de termijn" ook bij ontsluiten geldt, of het einde van de
    plangelegenheid een termijn voor een handeling is als een later plan nooit wordt geweigerd (R-VB3), welk recht
    geldt voor een kennisgeving in 2027 over een bericht uit 2026 (V-KG2), en of een verstrekt verslag een bericht is in
    de zin van art. 2:10 lid 1 (vraag 5, aanvulling 2026-12-06). Wie toetst, is open (besluit 15).
  - [Q] Het adres laten bevestigen voordat de eerste kennisgeving gaat (dreigingsmodel KG6). Met optie b staat de soort
    bericht met twee datums in de mailbox; daarom dringender. Niet gebouwd.
  - [Q] Na een herstel niet mailen tot de inwoner kiest: past dat bij art. 2:10 lid 1? Juridisch niet getoetst.
- Golden cases: GC-051; GC-233 (het adres bij de eerste melding); GC-234 (het signaal voor de teamleider); concepten V-KG1 (een kennisgeving in 2027), V-KG2 (een bericht van 31 december, de
  kennisgeving op 1 januari), V-KG5 (het bericht bij het verslag) in `wacht-op-plan/`, tot de juridische toets; GC-104
  tot en met GC-108, GC-120 tot en met GC-123. De specificatie: `tests/specificaties/berichten-en-kennisgeving.feature`,
  goedgekeurd door Matthijs op 2026-12-08, uitgevoerd sinds 2026-12-09: alle zes via de API, met de kennisgever naast
  de API-run van de omgevingstest en de mail in Mailpit; vier ook via het portaal (besluit van Matthijs, 2026-12-09)
- Code: `apps/api/src/kennisgeving/application/eerste-voorkeur.ts` (het adres bij de eerste melding of aanvraag) en in het portaal
  `EersteEmailadres.tsx`; het signaal in `teamwerkvoorraad-bekijken.ts` (`zakenZonderEmail` in `apps/api/src/kennisgeving/domain/kennisgeving.ts`; migratie
  `0074-app-leest-uitkomst-kennisgeving`) en in de werkplek `Emailsignaal.tsx`; `apps/api/src/wmo-melding/domain/bericht.ts` en `kennisgeving.ts` (`linkNaarBericht`, `KENNISGEVINGSTEKST`, `kennisgevingsmail`); de use cases `berichten.ts` en
  `kennisgever.ts`; het bericht ontstaat in `melding-indienen.ts`, `contactmoment.ts`, `verslag-verstrekken.ts` en
  `correctie-afhandelen.ts`; de routes in `portaal.controller.ts`; de
  kennisgever in `apps/api/src/kennisgever/main.ts`; migraties `0016-bericht.ts`,
  `0017-kennisgevingverzending.ts`, `0021-voorkeur-opnieuw-instellen.ts`, `0024-kennisgeving-soort-en-datums.ts` en `0025-bericht-bij-het-verslag.ts`; het herstel in
  `apps/api/src/database/herstel.ts`; dreigingsmodel `docs/dreigingsmodel/kennisgeving.md`

## R-022 Teamleiderschap per team

- Bron: eigen productregel [P], geen wettelijke regel. Hoe een gemeente het werk in teams organiseert,
  regelt de Wmo niet. Besluiten T1 en T5 in `besluiten-teamleider.md` (Matthijs, 2026-10-17); ADR-0020.
- Geldig: vanaf 2026-10-17; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een lidmaatschap koppelt een medewerker aan een team, met de rol `consulent` of `teamleider` in dat
    team. Beide rollen in één team mag, en lid zijn van meer teams ook (T1).
  - Een team hoort bij één gemeente; er is nooit een team over gemeenten heen (T1).
  - Teamleider van een team ben je met de rol `teamleider` in het token én een lidmaatschap met de rol
    `teamleider` in dát team. Lid zijn met een andere rol is niet genoeg (T5).
  - Teamleiderschap geeft geen toegang tot de inhoud van een melding (T4, R-005).
  - Na een herstel uit een back-up geldt geen lidmaatschap dat er vlak vóór het herstel niet meer was (ADR-0035, aanvulling
    2026-12-23; besluit van Matthijs). [P]
  - Een zaak ligt na een herstel bij het team dat haar vlak ervoor had (ADR-0035, aanvulling 2026-12-25). [P]
  - Bij de eigen teams ziet de teamleider ook de andere teams van de Wmo met een teamleider, alleen met ID en naam: daar kan een melding heen
    (R-010, AUD-017). [P]
- Gebruikt door: de teamwerkvoorraad (T4), herverdelen en overdragen (R-010), en de eigen teams met hun consulenten
  (`GET /mijn-teams`, ADR-0034).
- Golden cases: GC-016 en GC-017; GC-197 en GC-239 (na een herstel); GC-096 tot en met GC-099 (mijn teams); GC-044 t/m GC-046 via R-010; de scenario's in
  `tests/specificaties/teamwerkvoorraad.feature`, en voor de eigen teams `tests/specificaties/mijn-teams.feature`
  (goedgekeurd door Matthijs op 2026-12-08, zonder golden case; uitgevoerd sinds 2026-12-08, via de API, en op één
  scenario na ook via de werkplek)
- Code: `apps/api/src/wmo-melding/domain/team.ts` (`isTeamleiderVanTeam`, `teamsAlsTeamleider`, `consulentenVan`);
  de rol in het token toetsen de use cases `teamwerkvoorraad-bekijken.ts`, `melding-herverdelen.ts`,
  `werk-overdragen.ts` en `mijn-teams-bekijken.ts`; migraties `0004-team.ts` en `0020-medewerker.ts`

## R-023 Beheer van teams en medewerkers (voorlopig)

- Bron: eigen productregel [P], geen wettelijke regel (R-022): hoe een gemeente het werk in teams organiseert, regelt
  de Wmo niet. Doel: `toegang inrichten` (R-005, BH7). ADR-0035; plan `docs/ontwerp/plan-beheer-teams-en-medewerkers.md`
  (BH1 tot en met BH10, akkoord Matthijs 2026-12-07); dreigingsmodel `docs/dreigingsmodel/beheer.md`.
- Geldig: vanaf 2026-12-07; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een beheerder (rol `beheerder` in het token) maakt teams, hernoemt ze, voegt medewerkers toe met een
    weergavenaam, wijzigt die naam, en voegt lidmaatschappen toe of beëindigt ze, alleen in de eigen gemeente.
  - Een team-ID maakt het systeem; een teamnaam is 1 tot 200 tekens.
  - Een lidmaatschap eindigt niet als de consulent in dat team meldingen heeft die niet zijn afgerond, en niet als
    het team dan geen teamleider meer heeft (BH8). Een afgeronde melding met een open taak telt als niet afgerond: de
    taak is nog werk van deze consulent (ADR-0038, optie 6A; besloten door Matthijs op 2026-12-20).
  - Een team hoort bij één domein, zonder opgave de Wmo, en dat verandert nooit (ADR-0042, migratie 0044). "Nog werk in
    dit team" telt elk domein mee en noemt er geen. De beheerder kiest het domein bij het aanmaken, en een lid krijgt een rol van
    dat domein; een andere rol wordt geweigerd (R-041 van jeugd, migratie 0046).
  - **Welk team nieuwe zaken krijgt** [P] (AUD-017, akkoord van Matthijs op 2026-12-24; ADR-0035, aanvulling 2026-12-25): de beheerder kiest per
    domein één team (GC-237). Nieuwe meldingen komen bij het gekozen team van de Wmo binnen, en nieuwe aanvragen jeugdhulp bij het
    gekozen Jeugdteam. Zaken die er al zijn, blijven waar ze zijn.
    - Alleen een team met een teamleider, anders 422 `team zonder teamleider`. De laatste teamleider gaat niet weg, dus dat blijft zo.
    - Elke gemeente begint bij het standaardteam (migratie 0004). Een nieuw team krijgt dus niets tot de beheerder het kiest, of tot een
      teamleider er een zaak naartoe brengt (R-010). Het scherm zegt dat bij het aanmaken.
    - Staat Jeugd uit bij de gemeente, dan zet deze keuze het niet aan: 422 `domein staat uit`.
    - Het doel is `inrichting beheren` (R-005). De wijziging staat in de geschiedenis van de inrichting (R-050), met de beheerder erbij.
  - De beheerder ziet bij elk lid en elke medewerker of er ooit met het account is ingelogd, zonder wanneer (AUD-018, akkoord van
    Matthijs op 2026-12-24) [P]. "Ooit" begint bij de eerste inlog in de werkplek; wie al als medewerker in de audittrail stond, telt
    ook als ingelogd. Een rol die in Keycloak ontbreekt of later vervalt, is zo niet te zien.
  - **De laatste wijzigingen van een team** [P] (AUD-075, akkoord van Matthijs op 2026-12-24; ADR-0035, aanvulling 2026-12-25): de beheerder ziet per
    team de laatste twintig wijzigingen, met wie, wanneer en wat (GC-243).
    - Het gaat om: aangemaakt, een andere naam, een lid erbij, een lidmaatschap beëindigd, en of nieuwe zaken hier of elders binnenkomen.
    - Wie buiten de werkplek om met de beheerrol wijzigt, heet "Technisch beheer, buiten de werkplek om".
    - **Wie het deed, staat er met de naam uit de inlog** [P] (akkoord van Matthijs op 2026-12-29; ADR-0034, aanvulling van die dag; GC-291). Dat geldt op elk
      scherm van de inrichting met laatste wijzigingen, en ook voor een goedkeurder (R-079).
      - Het platform bewaart de naam bij de eerste wijziging of poging daartoe, en werkt hem bij als de inlog later een andere naam geeft. Het is dus altijd de
        naam van nu, ook bij oudere wijzigingen. Alleen kijken bewaart niets.
      - De namen staan in een eigen lijst. Een beheerder komt er niet door bij de medewerkers, en is dus niet per ongeluk als teamlid te kiezen.
      - Geeft de inlog geen bruikbare naam, dan telt de naam die een beheerder bij de medewerkers invulde. Is die er ook niet, dan staat er het ID van het
        account. Dat geldt ook voor wie na 2026-12-29 niets meer wijzigt.
      - Bewaren geeft een auditregel `naam uit de inlog vastleggen`, met het ID en zonder de naam.
    - Elke keer dat iemand kijkt, geeft een auditregel `geschiedenis raadplegen` op het team, naast `raadplegen`, met doel `toegang inrichten`.
  - Elke wijziging komt in de geschiedenis en in de audit; de stand van nu bepaalt de toegang (BH5, BH6).
- Golden cases: GC-237 (welk team nieuwe meldingen krijgt), GC-243 (de laatste wijzigingen van een team) en GC-291 (de naam erbij). De specificatie: `tests/specificaties/beheer.feature`, goedgekeurd door Matthijs op 2026-12-07, uitgevoerd sinds 2026-12-08 (via de API, en op drie scenario's na ook via de werkplek). Dat een beheerder geen andere rol
  heeft, regelt ADR-0035 (BH2), niet deze regel.
- Code: het doel in `apps/api/src/autorisatie/domain/gedeelde-doelen.ts` en `rol-doel.ts`; de rol in
  `apps/api/src/authenticatie/token-controle.ts`; de regels in `apps/api/src/beheer/domain/beheer.ts` en de routes in
  `apps/api/src/beheer/`; de geschiedenis en de trigger in migratie `0026-geschiedenis-teams.ts`, de rol
  `teambeheer_<gemeente>` in `0027-rol-teambeheer.ts`, de naam van wie beheert in `0127-naam-van-de-beheerder.ts`, en wat die rol van de geschiedenis leest in `0077-geschiedenis-van-een-team.ts`; de
  schermen in `apps/werkplek/src/BeheerScherm.tsx` (`/beheer`) en `BeheerTeamScherm.tsx` (`/beheer/teams/:team`).

## R-024 Wie zag mijn gegevens (voorlopig)

- Bron: B-019 (HvJ EU C-579/21) dictum 1 en 2 en B-020 (AVG) art. 15 lid 1, gelezen 2026-12-06 [F]: de inwoner heeft
  recht op de datums en de doeleinden van de raadplegingen van zijn gegevens, ook van vóór zijn verzoek; niet op de
  identiteit van de medewerkers, tenzij dat onontbeerlijk is. De rol, de samenvatting per dag en wat niet getoond
  wordt: eigen productregel [P], besluiten WZ1 tot en met WZ12 (Matthijs, 2026-12-07) in
  `docs/ontwerp/plan-wie-zag-mijn-gegevens.md`. Doel: `eigen zaak volgen` (R-005). ADR-0036.
- Geldig: vanaf 2026-12-07; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een inwoner (rol `inwoner`) ziet de auditregels over de eigen persoon, de eigen meldingen als cliënt en wat
    daarbij hoort (verslag, document, correctieverzoek, taak, aanvraag, beschikking, bericht, contactmoment), per dag samengevat met de
    datum in Nederlandse tijd, de rol, "bekeken" of "vastgelegd", het doel in gewone taal en het aantal keer (WZ1 B,
    WZ2 C, WZ3 B). De nieuwste dag eerst; bij een regel met een melding de meldingsdatum. Het scherm
    zet elke dag één keer als kop boven de regels van die dag, en wie meer dan één melding heeft, kan er een kiezen; dat
    gaat over wat al is opgehaald (AUD-063) [P].
  - De rol volgt uit het doel: `consulent`, `teamleider`, `toetser` of `besluitvormer` voor een medewerker (elk doel
    hoort bij precies één rol, R-005; de laatste twee sinds stap B8, bij `besluit toetsen` en `besluit nemen`,
    R-029 en R-030 in `docs/context/wmo-aanvraag/regels.md`; de tekst in het portaal is een voorstel [P]), "automatisch" voor de systeemactor (WZ6 A), "beheer" voor de beheerrol, en "de persoon die namens u
    meldde" voor het melden door een melder namens (WZ10 A).
  - Niet getoond: weigeringen en "bezet" (WZ4 A); de eigen handelingen van de inwoner, als persoon of als inlog
    (WZ5 A); de raadplegingen van een melding waarin de inwoner alleen melder namens is (WZ10 A); de back-up en het
    herstel van de hele database (WZ7 B: daarvoor een vaste zin op het scherm).
  - Nooit: een naam, een ID of het team van een medewerker, een tijdstip (WZ1 B, WZ2 C).
  - De verstrekking aan de aanbieder (sinds stap C6; R-031 in `docs/context/wmo-aanvraag/regels.md`, B-020 art. 15
    lid 1 onder c: de ontvangers [F]): een bericht dat de keten aannam, staat er als "verstrekt", met de rol
    "automatisch", het doel `levering door aanbieder` en de naam van de aanbieder. Dat is een organisatie, geen
    medewerker. Het toewijzen zelf en het verwerken van een retourbericht staan er als "vastgelegd"; een poging die
    mislukte niet (er is niets verstrekt), en het begin van een poging ook niet: de regel `verstrekken aan aanbieder` volgt als ze lukt. De tekst "Verstrekt aan <aanbieder>" is een voorstel [P].
  - Bewaren en vernietigen (sinds stap 10; R-035 en R-036 in `docs/context/archief/regels.md`): de teamleider die de
    vernietigingslijst bekijkt, staat er als "bekeken" met de rol `teamleider` en het doel `bewaartermijn bewaken`;
    een akkoord of een uitzondering als "vastgelegd". De proef van het beheercommando staat er als "bekeken" met de
    rol "beheer". Is de zaak vernietigd, dan toont het scherm haar regels niet meer: de afleiding loopt via de zaak,
    en die is er niet meer (ADR-0036; ADR-0041, gevolgen). De auditregels zelf blijven. De tekst bij het doel is een
    voorstel [P].
  - Bijzondere bijstand staat in dezelfde lijst (sinds 2026-12-29, akkoord van Matthijs van die dag; R-072 in `docs/context/inkomen/regels.md`, V-I36): met eigen rollen, en met de
    aanvraag in plaats van een melding. Inkomen leest de eigen regels met de eigen databaserol (ADR-0050).
  - Jeugdhulp ook (sinds 2026-12-30, akkoord van Matthijs van die dag; R-037 en R-039 in `docs/context/jeugd/regels.md`, V-J26): alleen bij een aanvraag die de ouder zelf deed, en alleen zolang hij nu voor het kind
    mag handelen. Het scherm zegt aan iedereen welke aanvragen jeugdhulp er niet in staan (AUD-035).
  - Een regel van een ouder over jeugdhulp staat in niemands lijst, ook niet in die van het kind dat zelf inlogt [P] (V-J26).
  - Ook de auditregels van vóór het scherm, op dezelfde manier afgeleid (WZ8 A, B-019 dictum 1).
  - Elke opvraging schrijft één auditregel `raadplegen` op objecttype `raadplegingen`, met de persoon als object en
    doel `eigen zaak volgen`. Zonder persoon in de gemeente: een lege lijst en geen auditregel (WZ5 A).
  - De teksten per doel: `DOEL_TEKST` in de code (WZ9). Een doel buiten de lijst heet "overig"; het herstel per
    persoon "gegevens terugzetten uit een reservekopie".
- Open vragen:
  - [Q] Leeftijd: kan een inwoner onder de zestien of de twaalf dit scherm zien, en de wettelijk vertegenwoordiger
    (B-001 art. 5.3.2 lid 2 en 3)? Privacy officer; vóór echte gegevens (actie P6 in `docs/dreigingsmodel/portaal.md`).
  - [Q] Is een geweigerde poging een verwerking die de inwoner moet zien (WZ4)? Privacy officer.
  - [Q] Hoe lang auditregels bewaard blijven (archiefcollega). Tot dan toont het scherm wat in de audit staat. De
    auditregels van een vernietigde zaak blijven (R-036 in `docs/context/archief/regels.md`, ST6).
  - [Q] Moet de inwoner de vernietiging zelf kunnen zien? Nu niet: zie de regel hierboven. Privacy officer.
- Golden cases: GC-070 tot en met GC-074 (Matthijs, 2026-12-07), getoetst in
  `raadplegingen-bekijken.test.ts`. De specificatie: `tests/specificaties/wie-zag-mijn-gegevens.feature`,
  goedgekeurd door Matthijs op 2026-12-07, uitgevoerd sinds 2026-12-08 (via de API, en op twee scenario's na ook via
  het portaal).
- Code: het gedeelde deel in `apps/api/src/raadplegingen/`: `domain/raadpleging.ts` en de use case `application/raadplegingen-bekijken.ts`
  (`RAADPLEGINGEN_VELDEN`, `RAADPLEGING_VELD_BIJ_VERSTREKKING` voor de aanbieder `RAADPLEGING_VELD_BIJ_BIJSTAND` en `RAADPLEGING_VELDEN_BIJ_JEUGDHULP` voor de aanvraag). Elk domein levert een bron
  (`Raadplegingenbron`); die van de Wmo is `apps/api/src/wmo-melding/application/wmo-raadplegingen.ts`, met de afleiding per objecttype
  (ook `toewijzing` en `uitgaand bericht`) in `adapters/database/raadplegingen-opslag.ts`. Wat er bewust niet in komt, staat daar met de reden
  (`NIET_IN_DE_LIJST`); `raadplegingen-van-de-wmo.test.ts` (in `archief`) en `raadplegingen-per-objecttype.integratie.test.ts` eisen dat elk objecttype een plek heeft. De route
  `GET /portaal/raadplegingen` in `raadplegingen.controller.ts` van het gedeelde deel; migratie `0028-index-audit-object.ts`. Het scherm
  `apps/portaal/src/RaadplegingenScherm.tsx` (`/raadplegingen`, met een link vanuit "Mijn zaken")

## R-050 Een wijziging in de inrichting laat een spoor na (voorlopig)

- Bron: eigen productregel [P] (ADR-0051, akkoord Matthijs 2026-12-24; AUD-015). Achtergrond: B-020 (AVG) art. 5 lid 2 en art. 24 lid 1 [F], de
  gemeente moet kunnen aantonen dat zij de beginselen naleeft. Doel: `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-24; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De inrichting is: de instelling van de gemeente (gemeentecode, Jeugdteam, het artikel uit de verordening jeugdhulp (R-093 van jeugd)), de controles (R-078), wie er ondertekent (R-074), de signaalgrenzen (R-077), de
    voorzieningen, de aanbieders, de producten van de Wmo en van Jeugd, de bewaarcategorieën, de bedragen en percentages voor bijzondere bijstand, de verdeelregels en welk team een wijk heeft (R-082). Teams en
    medewerkers vallen onder R-023.
  - Elke toevoeging, wijziging of verwijdering geeft één regel in de geschiedenis: wie, wanneer, welke tabel, en de waarden ervoor en erna. En
    één auditregel, met alleen de tabel en de sleutel. Dat geldt langs elk pad, ook buiten de toepassing om. Een wijziging zonder verschil telt
    niet.
  - De geschiedenis groeit alleen. Wat er al stond toen de geschiedenis begon, heet `beginstand`, zonder tijdstip en zonder naam.
  - De beheerder kiest zelf welk team nieuwe zaken krijgt (R-023, AUD-017), wie er ondertekent (R-074), welke aanbieder welke hulp levert (R-075) en hoe een team
    nieuwe meldingen verdeelt (R-076), vanaf hoeveel dagen een termijn op `let op` staat (R-077) en of een controle aangaat (R-078). Een controle uitzetten (R-079) en nieuw beleid voor bijzondere bijstand (R-080) gaan met een voorstel. Al het andere wijzigt nu alleen de beheerrol van de database; wat de gemeente nog meer zelf gaat beheren, staat in ADR-0052.
  - **De beheerder ziet de inrichting van de eigen gemeente op één pagina, om te lezen** [P] (AUD-014, akkoord van Matthijs op 2026-12-24;
    ADR-0035 en ADR-0051, aanvulling 2026-12-25; GC-244).
    - Er staat: de toets en of de voorbereider mag vaststellen, wie ondertekent, melden voor een ander, de gemeentecode, de voorzieningen, de
      producten, de aanbieders, de bewaartermijnen en van elk Wmo-team de verdeelregel die nu geldt, ook als het niet automatisch verdeelt.
    - Ook de bedragen en percentages voor bijzondere bijstand (R-065 en R-066 van inkomen; ADR-0048): wat nu geldt en wat nog komt, van wanneer tot wanneer, wie het vaststelt en de bron. Wat voorbij is of door
      een latere registratie is vervangen, staat er niet.
    - Bij elk onderdeel staat wanneer het voor het laatst veranderde. Niet wie dat deed, en niet wat er eerst stond.
    - Niet op deze pagina: welk team nieuwe zaken krijgt (dat staat bij de teams, R-023), en dat Jeugd aan of uit staat.
    - Elke keer dat iemand kijkt, geeft een auditregel `raadplegen` op de inrichting.
    - Vanaf hier gaat de beheerder naar het wijzigen van de ondertekening (R-074), van het aanbod (R-075), van de verdeelregels (R-076), van de wijken (R-082), van de signaalgrenzen (R-077), van de controles (R-078) en van het beleid voor bijzondere bijstand (R-080). De rest is alleen om te lezen.
  - **Een product of een aanbieder kan een laatste dag krijgen** [P] (AUD-071, akkoord van Matthijs op 2026-12-25; ADR-0051, aanvulling
    2026-12-25). De beheerder legt die vast (R-075). Hij ziet de dag bij het product en bij de aanbieder. Wat er dan met een
    besluit gebeurt, staat in R-028 van wmo-aanvraag en R-043 van jeugd.
  - **Een gemeente wordt ingericht uit een bestand** [P] (AUD-050, akkoord van Matthijs op 2026-12-25; ADR-0051, aanvulling 2026-12-25; GC-251).
    - In het bestand staat de hele inrichting, met de teams. Klopt er iets niet of ontbreekt er iets, dan komen alle fouten in beeld en verandert
      er niets.
    - Het commando toont eerst wat er zou veranderen, en voert dat pas uit als het gevraagd wordt.
    - Het voegt toe en wijzigt, en haalt nooit iets weg. Wat niet in het bestand staat, blijft staan en wordt genoemd.
    - Wat nooit verandert, houdt alles tegen: het domein van een team, de AGB-code van een andere aanbieder, en een andere bewaarcategorie voor een
      domein en resultaat waar er al een voor is.
    - Nog een keer hetzelfde bestand verandert niets.
    - Wat de gemeente zelf beheert, laat het staan (R-074 t/m R-078 en R-082; GC-259, GC-265, GC-271, GC-274, GC-277 en GC-289). Dat geldt ook voor de naam van een team en het team voor nieuwe
      zaken (R-023).
    - Het beleid van Inkomen (R-065 van inkomen) staat ook in het bestand. Het vult een nieuwe gemeente; daarna beheert de gemeente het zelf (R-080; GC-283). Een ander percentage is een
      nieuwe rij naast de oude, nooit een wijziging.
  - Na een herstel staat de geschiedenis zoals in de back-up. De auditregels van na de back-up blijven.
- Open vragen:
  - [Q] Hoelang de geschiedenis bewaard blijft (archivaris) en de grondslag van het doel (privacy officer).
- Golden cases: GC-211, GC-244 (de inrichting bekijken) en GC-251 (inrichten uit een bestand). De specificatie: `tests/specificaties/inrichting.feature`.
- Code: migraties `0065-geschiedenis-inrichting.ts`, `0078-inrichting-bekijken.ts`, `0083-laatste-dag-product.ts` en `0111-inkomensbedragen-bekijken.ts`; het bekijken in `apps/api/src/beheer/` (`domain/inrichting.ts`,
  `application/inrichting-bekijken.ts`) en `apps/werkplek/src/BeheerInrichtingScherm.tsx` (`/beheer/inrichting`); inrichten uit een bestand in `domain/inrichtingsbestand.ts`, `application/inrichten.ts` en `inrichten-cli.ts` van dezelfde map, met `infra/inrichting/polderveen.json` als voorbeeld; het doel in `apps/api/src/autorisatie/domain/gedeelde-doelen.ts` en `rol-doel.ts`.

## R-051 Elke zaak heeft een zaaknummer (voorlopig)

- Bron: eigen productregel [P] (ADR-0024, aanvulling 2026-12-25; akkoord van Matthijs op 2026-12-25; AUD-019). Geen wettelijke eis. Geldt voor de
  Wmo en voor Jeugd (R-041).
- Geldig: vanaf 2026-12-25; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke melding en elke Jeugdaanvraag krijgt bij het registreren een nummer zoals `2026-000123`: het jaar van registreren in Nederlandse tijd,
    een streepje, en minstens zes cijfers.
  - Er is één reeks per gemeente, voor de Wmo en Jeugd samen. Het nummer zegt dus niet om welk domein het gaat. De reeks begint niet elk jaar
    opnieuw en kan gaten hebben: een nummer dat is uitgegeven, komt niet terug.
  - Het nummer verandert nooit. Zaken van vóór deze regel kregen er een op volgorde van ontvangst.
  - De inwoner ziet hetzelfde nummer als de gemeente: in het portaal, in de werkplek en op de brief.
  - **Het nummer is te raden en geeft daarom nooit toegang.** Het adres van een scherm, de routes van de API, de audittrail en de verklaring van
    vernietiging houden het interne ID. Wie een nummer noemt, bewijst daarmee niets.
  - Het nummer staat alleen waar iemand de zaak al mag zien; het geeft dus niemand een nieuwe zaak te zien.
  - Het tabblad noemt het scherm en, op een scherm van één zaak, het zaaknummer. Nooit een naam: een tabblad en de geschiedenis van de browser zijn
    ook te lezen voor wie langsloopt.
- Open vragen:
  - [Q] Hoort het zaaknummer op de verklaring van vernietiging, naast het interne ID? Archivaris.
- Golden cases: GC-016 (de vaste velden van de teamwerkvoorraad). De specificaties die een zaak op het scherm aanwijzen, doen dat met dit nummer.
- Code: migratie `0080-zaaknummer.ts`; het veld `zaaknummer` in de antwoorden van `apps/api/src/wmo-melding`, `wmo-aanvraag`, `jeugd` en
  `archief`; `apps/werkplek/src/Schermkop.tsx` en `apps/portaal/src/Schermkop.tsx` voor het tabblad.

## R-052 De consulent ziet van wie haar zaak is (voorlopig)

- Bron: het college onderzoekt samen met degene door of namens wie is gemeld (B-001 art. 2.3.2 lid 1) en stelt de identiteit van de cliënt
  vast (B-001 art. 2.3.4 lid 1) [F]. Wie de naam ziet, op welke schermen en welke velden: eigen productregel [P] (ADR-0024, aanvulling
  2026-12-25; akkoord van Matthijs op 2026-12-25; AUD-019).
- Geldig: vanaf 2026-12-25; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De consulent aan wie een melding is toegewezen, ziet op de zaak, het verslag, de documenten en het besluit de naam en de geboortedatum
    van de cliënt. Geen BSN en geen adres. Kent de gemeente een van beide niet, dan staat er dat het onbekend is.
  - Op het verslag, de documenten en het besluit staan ook de status en de termijn, gelijk aan die op de zaak en in de werkvoorraad (R-002,
    R-004, R-027). Eigen productregel [P] (AUD-060; akkoord van Matthijs op 2026-12-26).
  - Niemand anders krijgt dit erbij: niet de teamleider, de toetser, de besluitvormer of een andere consulent. Na het herverdelen ziet de
    vorige consulent het niet meer.
  - Het staat niet in een lijst (de werkvoorraad, de taken), niet in het tabblad (R-051) en niet in een log.
  - De auditregel `raadplegen` van het scherm dekt de naam. Zonder verslag en zonder documenten was er geen auditregel, omdat er geen
    persoonsgegevens stonden; nu komt er dan één op de melding.
- Open vragen:
  - [Q] De naam in de werkvoorraad en zoeken op naam: elke regel in de lijst is dan een raadpleging van een naam. Privacy officer.
- Golden cases: GC-245.
- Code: `apps/api/src/wmo-melding/application/client-van-de-zaak.ts` en `zaakkop.ts` (status en termijn), het veld `cliënt` in `melding-inzien.ts`, `verslag-opstellen.ts`,
  `documenten-consulent.ts` en `wmo-aanvraag/application/beschikking-voorbereiden.ts`; `apps/werkplek/src/Clientregel.tsx`.

## R-074 De beheerder wijzigt wie een besluit ondertekent (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, akkoord van Matthijs op 2026-12-28; AUD-014). Achtergrond: een besluit in mandaat vermeldt namens welk
  bestuursorgaan het is genomen (B-007 art. 10:10) [F], en dat staat er met de functie en het mandaatbesluit (R-030 van wmo-aanvraag, R-043 van jeugd en R-068
  van inkomen). Taken scheiden en wijzigingen beheersen: B-107 [F]. Doel: `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-28; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De beheerder legt per domein (Wmo, Jeugd en bijzondere bijstand) vast welke functie ondertekent en onder welk mandaatbesluit. Allebei verplicht, elk
    1 tot 200 tekens. Het is een functie, nooit een naam.
  - Elke wijziging heeft een ingangsdag: vandaag of later, in Nederlandse tijd. Nooit eerder (`dag in het verleden`).
  - Op een dag geldt de laatste ingangsdag die er dan is. Legt de beheerder voor dezelfde ingangsdag nog iets vast, dan telt het laatste. Er verandert of
    verdwijnt nooit een vastlegging (GC-257).
  - Wat nog moet ingaan, kan de beheerder intrekken. Vanaf de ingangsdag kan dat niet meer (`geen geplande wijziging`); dan is een nieuwe wijziging
    nodig.
  - Een wijziging die niets verandert op haar ingangsdag, weigert het systeem (`niets veranderd`).
  - Een wijziging werkt direct, zonder goedkeuring van een tweede persoon (ADR-0052, optie 3).
  - Een aangeboden besluit met een andere ondertekening dan die van vandaag vervalt; de consulent biedt het opnieuw aan (R-028 en R-030 van wmo-aanvraag, R-043 van
    jeugd, R-068 van inkomen). De beheerder ziet vooraf hoeveel aangeboden besluiten nu de ondertekening van vandaag hebben. Alleen het aantal, geen zaken.
  - De beheerder ziet de laatste twintig wijzigingen: wie, wanneer, de ingangsdag, de functie en het mandaatbesluit. Wat er al stond toen het platform dit
    ging bijhouden, heeft geen datum en geen naam. Terugzetten vult een nieuwe wijziging met de vorige waarden (GC-258).
  - Elke wijziging staat in de geschiedenis van de inrichting en in de audit (R-050). Kijken geeft de auditregels `raadplegen` en `geschiedenis
    raadplegen` op de ondertekening van dat domein, een weigering `ondertekening wijzigen geweigerd` of `geplande ondertekening intrekken geweigerd`.
  - Het commando `inrichten` vult de ondertekening alleen als er voor het domein nog niets staat. Is ze anders dan in het bestand, dan blijft ze staan en
    komt het verschil in het verslag. Alleen met een aparte vlag voor een noodgeval wijzigt het commando haar toch, vanaf vandaag (GC-259).
- Open vragen:
  - [A] Voor een besluit telt het mandaat van de dag van vaststellen. Jurist.
  - [Q] Is een wijziging zonder tweede persoon hier genoeg voor B-107? CISO van de gemeente.
- Golden cases: GC-257, GC-258 en GC-259. De specificatie: `tests/specificaties/inrichting.feature`.
- Code: migratie `0117-ondertekening-met-ingangsdag.ts`; `apps/api/src/ondertekening/` (wat er op een dag geldt, voor alle domeinen);
  `apps/api/src/beheer/domain/ondertekening-wijzigen.ts` en `application/ondertekening-beheren.ts`; `domain/inrichtingsbestand.ts` in dezelfde map voor het commando;
  `apps/werkplek/src/BeheerOndertekeningScherm.tsx` (`/beheer/inrichting/ondertekening/<domein>`).

## R-075 De beheerder beheert welke aanbieder welke hulp levert (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-28; akkoord van Matthijs op 2026-12-28; AUD-014). Achtergrond: de productcategorie komt uit een
  vaste lijst en de productcode is vrije tekst van een tot vijf posities (B-056 voor de Wmo, B-062 voor Jeugd) [F]; de aanbieder heeft in het bericht een
  AGB-code van acht cijfers (B-002, klasse Header) [F]. Doel: `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-28; productregel, geen wettelijke ingangsdatum.
- Regel:
  - **Aanbieders** (Wmo en Jeugd). De beheerder voegt een aanbieder toe met een naam (1 tot 200 tekens) en een AGB-code (`agb-code ongeldig`). Een AGB-code
    komt één keer voor (`agb-code bestaat al`) en staat daarna vast. De naam is te verbeteren.
  - **Voorzieningen** (Wmo). De beheerder voegt een voorziening toe, met haar product en de dag waarop dat ingaat. Twee voorzieningen hebben nooit dezelfde
    naam (`naam bestaat al`). Een inwoner ziet haar meteen. De naam is te verbeteren tot iemand de voorziening aanvraagt (`voorziening al aangevraagd`): daarna
    staat ze in zaken. De voorzieningen van Jeugd zijn voor elke gemeente gelijk (R-037 van jeugd).
  - **Producten.** Bij de Wmo heeft een voorziening één product: een aanbieder, een productcategorie (`productcategorie ongeldig`) en een
    productcode (`productcode ongeldig`). Bij Jeugd heeft elke aanbieder zijn eigen product, altijd met categorie 45, en alleen als de gemeente Jeugd
    gebruikt (`domein staat uit`, R-023). Een wijziging heeft een ingangsdag: vandaag of later, in Nederlandse tijd (`dag in het verleden`).
  - Voor een dag telt de laatste ingangsdag die er dan is. Voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Er verdwijnt nooit iets (GC-263).
  - **De ingangsdag telt voor de dag waarop de hulp ingaat**, niet voor de dag van het besluit. Wat dat voor een besluit betekent, staat in R-028 van
    wmo-aanvraag en R-043 van jeugd.
  - **Laatste dag.** Een product en een aanbieder krijgen een laatste dag, vandaag of later. Daarna gaat er geen nieuwe hulp meer in; hulp die loopt, loopt
    door. De beheerder kan de dag verzetten of weghalen. Bij een product gaat het om wat vandaag geldt (`geen product`), en de dag ligt vóór een wijziging die
    al gepland staat (`wijziging eerder gepland`).
  - Een product van een aanbieder die op de ingangsdag al is gestopt, weigert het systeem (`aanbieder gestopt`).
  - Wat nog moet ingaan, kan de beheerder intrekken (`geen geplande wijziging`). Een wijziging die niets verandert, weigert het systeem (`niets veranderd`).
  - Een wijziging werkt direct, zonder goedkeuring van een tweede persoon.
  - **Vooraf ziet de beheerder** hoeveel aangeboden besluiten er door de wijziging vervallen en voor hoeveel aanvragen nog geen besluit is. Alleen het
    aantal, geen zaken.
  - De beheerder ziet de laatste twintig wijzigingen van het aanbod: wie, wanneer en wat. Wat er al stond toen het platform dit ging bijhouden, heeft geen
    datum en geen naam (GC-264).
  - Elke wijziging staat in de geschiedenis van de inrichting en in de audit (R-050). Kijken geeft de auditregels `raadplegen` en `geschiedenis raadplegen` op
    het aanbod. Een weigering heet zoals de handeling, met `geweigerd` erachter.
  - Het commando `inrichten` voegt toe wat er nog niet is. Is een aanbieder, voorziening of product anders dan in het bestand, dan blijft het staan en komt het
    verschil in het verslag (GC-265). Alleen met de vlag voor een noodgeval wijzigt het commando het toch, vanaf vandaag. Een verkeerde AGB-code kan de
    gemeente niet zelf verbeteren: dat doet het bestand, zonder die vlag. Heeft de gemeente al een voorziening met dezelfde naam, dan verandert er niets.
- Open vragen:
  - [Q] Mag een besluit naar een andere aanbieder gaan dan de inwoner verwachtte, en moet de beschikking hem noemen? Jurist.
  - [Q] Een aanbieder die failliet gaat, kan niet met een dag in het verleden stoppen. Wat gebeurt er met lopende hulp?
- Golden cases: GC-263, GC-264 en GC-265; wat een geplande wijziging met een besluit doet: GC-266 (R-028 van wmo-aanvraag). De specificatie:
  `tests/specificaties/inrichting.feature`.
- Code: migratie `0119-aanbod-met-ingangsdag.ts`; `apps/api/src/berichtenverkeer/domain/aanbod.ts` (wat er op een dag geldt);
  `apps/api/src/beheer/domain/aanbod-wijzigen.ts` en `application/aanbod-beheren.ts`; `domain/inrichtingsbestand.ts` in dezelfde map voor het commando;
  `apps/werkplek/src/BeheerAanbodScherm.tsx` (`/beheer/inrichting/aanbod`).

## R-076 De beheerder kiest hoe een team nieuwe meldingen verdeelt (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-29; akkoord van Matthijs op 2026-12-28; AUD-014). De Wmo regelt niet hoe een gemeente werk
  verdeelt (R-009). Doel: `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De beheerder kiest per team van de Wmo: op aantal zaken (`caseload`) of niet automatisch (`geen`). Wat dat doet, staat in R-009.
  - Op wijk bestaat niet meer (R-082). Een team dat zo verdeelde, verdeelt sinds de overgang niet automatisch, tot de beheerder iets anders kiest. In de laatste
    wijzigingen staat de oude keuze nog.
  - Elke wijziging heeft een ingangsdag: vandaag of later, in Nederlandse tijd (`dag in het verleden`). Op een dag geldt de laatste ingangsdag die er dan is.
    Voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Een regel zonder ingangsdag geldt vanaf het begin (GC-269).
  - De dag waarop het systeem verdeelt telt, niet de meldingsdatum. Wat al een consulent heeft, houdt die.
  - Wat nog moet ingaan, kan de beheerder intrekken (`geen geplande wijziging`). Een wijziging die niets verandert op haar ingangsdag, weigert het systeem
    (`niets veranderd`).
  - Wijzigde een ander dit team intussen, dan weigert het systeem (`intussen gewijzigd`) en laat het scherm de nieuwe stand zien. Zo overschrijft de een de ander
    niet zonder het te weten.
  - **Vooraf ziet de beheerder** bij op aantal zaken: hoeveel consulenten er op de ingangsdag meedoen, hoeveel er dan afwezig zijn en hoeveel nog nooit inlogden. En
    hoeveel nieuwe meldingen er nu zonder consulent liggen: die krijgen er in de eerste ronde op de ingangsdag een, behalve wat uit een ander team kwam of waar de
    regel eerder niemand voor vond (R-009). Alleen aantallen: geen namen en geen meldingen.
  - De beheerder ziet de laatste twintig wijzigingen van het team: wie, wanneer, de ingangsdag en de keuze. Wat er al stond toen het platform dit ging bijhouden,
    heeft geen datum en geen naam (GC-270).
  - Een wijziging werkt direct, zonder goedkeuring van een tweede persoon.
  - De teamleider ziet op de teamwerkvoorraad welke regel er vandaag geldt, en wijzigt hem niet.
  - Elke wijziging staat in de geschiedenis van de inrichting en in de audit (R-050). Kijken geeft de auditregels `raadplegen` en `geschiedenis raadplegen` op de
    verdeelregel van dat team. Een weigering heet `verdeelregel wijzigen geweigerd` of `geplande verdeelregel intrekken geweigerd`, ook als een
    andere beheerder eerder was. Een onbekend team, of een team van Jeugd of Inkomen: 404, met een auditregel.
  - Het commando `inrichten` geeft een team een verdeelregel als het er nog nooit een had. Kiest de gemeente iets anders dan het bestand, dan blijft dat staan en komt
    het verschil in het verslag. Alleen met de vlag voor een noodgeval wijzigt het commando het toch, vanaf vandaag (GC-271).
- Golden cases: GC-269, GC-270 en GC-271. De specificatie: `tests/specificaties/inrichting.feature`.
- Code: migratie `0120-verdeelregel-met-ingangsdag.ts`; `apps/api/src/wmo-melding/domain/verdeelregel.ts` (wat er op een dag geldt);
  `apps/api/src/beheer/domain/verdeelregel-wijzigen.ts` en `application/verdeelregel-beheren.ts`; `domain/inrichtingsbestand.ts` in dezelfde map voor het commando;
  `apps/werkplek/src/BeheerVerdeelregelScherm.tsx` (`/beheer/inrichting/verdeelregel/<team>`).

## R-077 De beheerder kiest vanaf hoeveel dagen een termijn op "let op" staat (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-29, deel 2; akkoord van Matthijs op 2026-12-28; AUD-072). De wettelijke termijnen zelf staan in R-001,
  R-026, R-038 van jeugd en R-061 van inkomen; die wijzigt de gemeente niet. Doel: `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een signaalgrens zegt vanaf hoeveel resterende dagen een termijn `let op` toont in plaats van `ruim`. De termijn, de volgorde van de lijst en de statussen
    `vandaag` en `verstreken` veranderen er niet door.
  - Er zijn vier signaalgrenzen, elk met een laagste en een hoogste aantal dagen [P]:

    | Termijn | Zonder instelling | Laagste | Hoogste |
    |---|---|---|---|
    | `wmo-onderzoek` (R-002) | 14 | 7 | 28 |
    | `wmo-beslissen` (R-027) | 5 | 3 | 10 |
    | `jeugd-beslissen` (R-038 van jeugd) | 14 | 7 | 28 |
    | `inkomen-beslissen` (R-061 van inkomen) | 14 | 7 | 28 |

  - Buiten die grenzen weigert het systeem (`dagen buiten de grenzen`). Zo kan niemand het signaal uitzetten, en toont niet elke zaak vanaf de eerste dag `let op`.
  - Elke wijziging heeft een ingangsdag: vandaag of later, in Nederlandse tijd (`dag in het verleden`). Voor dezelfde ingangsdag telt wat het laatst is vastgelegd.
    Een lijst rekent met de grens die op haar peildatum geldt (GC-272).
  - Wat nog moet ingaan, kan de beheerder intrekken (`geen geplande wijziging`). Een wijziging die niets verandert op haar ingangsdag, weigert het systeem
    (`niets veranderd`). Wijzigde een ander deze grens intussen, dan ook (`intussen gewijzigd`), en laat het scherm de nieuwe stand zien.
  - **Vooraf ziet de beheerder** hoeveel zaken er lopen, hoeveel daarvan vandaag op `let op` staan met de grens van nu, en hoeveel dat er met de nieuwe zouden zijn.
    Alleen aantallen, geen zaken. Een zaak die op een aanvulling van de inwoner wacht, telt niet mee: daar staat de termijn stil. Uitstel waarmee de aanvrager instemde (R-089 van
    wmo-aanvraag, R-094 van jeugd), telt mee in de termijn.
  - De beheerder ziet per termijn de laatste twintig wijzigingen: wie, wanneer, de ingangsdag en het aantal dagen (GC-273).
  - Een wijziging werkt direct, zonder goedkeuring van een tweede persoon.
  - Van een domein dat uit staat, is er geen signaalgrens te zien of te wijzigen: 404.
  - Elke wijziging staat in de geschiedenis van de inrichting en in de audit (R-050). Kijken geeft de auditregels `raadplegen` en `geschiedenis raadplegen` op de
    signaalgrenzen. Een weigering heet `signaalgrens wijzigen geweigerd` of `geplande signaalgrens intrekken geweigerd`.
  - Het commando `inrichten` vult een signaalgrens alleen als de gemeente er nog nooit een instelde. Koos de gemeente iets anders dan het bestand, dan blijft dat staan en
    komt het verschil in het verslag. Alleen met de vlag voor een noodgeval wijzigt het commando het toch, vanaf vandaag (GC-274).
- Open vragen:
  - [Q] Passen de laagste en hoogste aantallen bij hoe consulenten en teamleiders werken? Er is geen bron voor; het kan mee in de toets met consulenten.
- Golden cases: GC-272, GC-273 en GC-274. De specificatie: `tests/specificaties/inrichting.feature`.
- Code: migratie `0121-signaalgrens.ts`; `apps/api/src/signaalgrens/domain/signaalgrens.ts` (wat er op een dag geldt);
  `apps/api/src/beheer/domain/signaalgrens-wijzigen.ts` en `application/signaalgrenzen-beheren.ts`; `domain/inrichtingsbestand.ts` in dezelfde map voor het commando;
  `apps/werkplek/src/BeheerSignaalgrenzenScherm.tsx` (`/beheer/inrichting/signaalgrenzen`).

## R-078 De beheerder zet een controle aan (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-29, deel 3; akkoord van Matthijs op 2026-12-29; AUD-014). Wat elke controle doet, staat bij de regel zelf: de toets
  in R-029 van wmo-aanvraag, wie er vaststelt in R-030 van wmo-aanvraag, en melden voor een ander in R-007. Achtergrond: B-107 5.03.01 en 8.32.01. Doel:
  `inrichting beheren` (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Er zijn drie controles. Elke controle staat bij een gemeente aan of uit:

    | Controle | Aan | Uit |
    |---|---|---|
    | `toets` (R-029 van wmo-aanvraag) | een collega toetst elk besluit van de Wmo | een besluit gaat na het aanbieden meteen naar de besluitvormer |
    | `andere-vaststeller` (R-030 van wmo-aanvraag) | wie een besluit van de Wmo voorbereidde, stelt het niet vast | dat mag wel |
    | `alleen-voor-jezelf` (R-007) | een inwoner meldt alleen voor zichzelf | een inwoner mag ook voor een ander melden |

  - Een controle waarover niets is vastgelegd, staat aan [P].
  - Elke wijziging heeft een ingangsdag: vandaag of later, in Nederlandse tijd (`dag in het verleden`). Voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Het systeem
    rekent met de stand van vandaag (GC-275).
  - **De beheerder zet een controle zelf aan**, zonder goedkeuring van een tweede persoon: de gemeente wordt er strenger van. Staat de controle op die dag al aan, dan weigert
    het systeem (`niets veranderd`). Wijzigde een ander deze controle intussen, dan ook (`intussen gewijzigd`), en laat het scherm de nieuwe stand zien (GC-276).
  - **Uitzetten vraagt een tweede persoon**, en een geplande "aan" intrekken ook: de beheerder stelt het voor en een goedkeurder beslist (R-079). Een geplande "uit" trekt de
    beheerder zelf in, want dan blijft de controle aan.
  - **Vooraf ziet de beheerder** bij de toets hoeveel besluiten er zonder toets zijn aangeboden en nog op vaststellen wachten. Die vervallen op de ingangsdag en moeten opnieuw
    worden aangeboden (R-028 van wmo-aanvraag). Het is een aantal, geen lijst met zaken, en hoogstens: een besluit kan al om een andere reden zijn vervallen.
  - De beheerder ziet per controle de laatste twintig wijzigingen: wie, wanneer, de ingangsdag en of de controle aan of uit ging.
  - Elke wijziging staat in de geschiedenis van de inrichting en in de audit (R-050). Kijken geeft per controle de auditregels `raadplegen` en `geschiedenis raadplegen`. Een
    weigering heet `controle aanzetten geweigerd`.
  - Het commando `inrichten` vult de controles van een nieuwe gemeente uit het bestand, en laat ze daarna staan. Een verschil komt in het verslag. Alleen met de vlag voor een
    noodgeval wijzigt het commando een controle toch, vanaf vandaag (GC-277).
- Open vragen:
  - [Q] Voor de CISO van een gemeente: vraagt B-107 bij deze drie controles een tweede persoon, en ook bij het aanzetten?
- Golden cases: GC-275, GC-276 en GC-277. De specificatie: `tests/specificaties/inrichting.feature`; uitzetten staat in `inrichting-goedkeuren.feature`.
- Code: migratie `0122-controle.ts`; `apps/api/src/controle/domain/controle.ts` (wat er op een dag geldt); `apps/api/src/beheer/domain/controle-wijzigen.ts` en
  `application/controles-beheren.ts`; `domain/inrichtingsbestand.ts` in dezelfde map voor het commando; `apps/werkplek/src/BeheerControlesScherm.tsx`
  (`/beheer/inrichting/controles`).

## R-079 Een tweede persoon keurt goed dat een controle uitgaat (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-29, deel 4; akkoord van Matthijs op 2026-12-29; AUD-014). Achtergrond: B-107 5.03.01 en 8.32.01: conflicterende
  taken scheiden en wijzigingen gecontroleerd doorvoeren. Doelen: `inrichting beheren` voor wie voorstelt, en `inrichting goedkeuren` voor wie goedkeurt (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - **Wanneer er een tweede persoon nodig is.** Het systeem vergelijkt per dag hoe een controle staat, zonder en met de wijziging. Staat ze op een dag uit die eerst aan stond, dan
    is goedkeuring nodig. Anders niet. Dus ook een geplande "aan" intrekken vraagt goedkeuring, en een geplande "uit" intrekken niet (GC-278).
  - **Voorstellen** doet een beheerder: welke controle, uitzetten of een geplande dag intrekken, de ingangsdag en waarom. De reden is verplicht. De ingangsdag is vandaag of later.
    Vooraf ziet hij de gevolgen. Er verandert nog niets.
  - Per controle is er hoogstens één open voorstel (`al een voorstel`).
  - **Goedkeuren of afwijzen** doet iemand met de rol `goedkeurder`, en nooit wie het voorstel deed (`eigen voorstel`). Hij ziet wat er nu geldt, wat het wordt en vanaf wanneer, wie
    het voorstelt, wanneer en waarom, en de gevolgen van nu. Hij wijzigt niets aan het voorstel. Afwijzen vraagt een reden.
  - Na goedkeuren gaat de wijziging in op de ingangsdag, zonder nog een handeling (GC-279).
  - **Een voorstel vervalt vanzelf** als de ingangsdag voorbij is voordat iemand het goedkeurde (`voorstel verlopen`), of als de controle intussen is gewijzigd (`intussen
    gewijzigd`). Dan is een nieuw voorstel nodig. Een voorstel om een geplande dag in te trekken verloopt al op die dag zelf: dan is ze ingegaan.
  - Elke beheerder van de gemeente trekt een open voorstel in, ook dat van een collega.
  - **De rol `goedkeurder`** geeft geen toegang tot meldingen, aanvragen of besluiten. Ze mag samen met `beheerder`, zodat twee beheerders elkaar controleren. Samen met een rol van
    een consulent, teamleider, toetser, besluitvormer of andere medewerker, of met `inwoner`, is een token ongeldig.
  - De beheerder ziet per controle het laatste voorstel en wat ermee gebeurde. Er gaat geen e-mail naar de goedkeurder.
  - **De gevolgen vooraf**, voor beiden: bij de toets hoeveel besluiten er met toets zijn aangeboden en hoogstens vervallen (R-028 van wmo-aanvraag). Staan de toets
    én vaststellen door een ander dan op een dag tegelijk uit, dan staat er dat één persoon een besluit van de Wmo in zijn eentje voorbereidt en vaststelt. Dat mag [P]. Bij melden voor een ander staat er
    dat het systeem niet toetst of iemand dat mag (R-007).
  - Elk voorstel, elke uitkomst en elke weigering staat in de audit, en wat er met de controle gebeurt in de geschiedenis van de inrichting (R-050). Een voorstel verandert nooit.
  - De database bewaakt dit ook: de beheerder zet een controle alleen uit met een goedgekeurd voorstel van precies die inhoud, en één voorstel telt één keer.
  - De beheerrol van de database (de leverancier, `inrichten` met de vlag voor een noodgeval) heeft geen voorstel nodig. De geschiedenis laat zien dat zij het was.
- Open vragen:
  - [Q] Voor de CISO van een gemeente: één persoon met twee accounts keurt zijn eigen voorstel goed. Het systeem ziet dat niet; dat moet de gemeente bij het uitgeven van accounts regelen.
  - [Q] Voor de privacyfunctionaris: hoe lang blijven de namen en de redenen bij een voorstel staan? Ze staan er nu zolang de inrichting er staat.
- Golden cases: GC-278, GC-279 en GC-280. De specificatie: `tests/specificaties/inrichting-goedkeuren.feature`.
- Code: migratie `0123-voorstel.ts`; `apps/api/src/controle/domain/controle.ts` (`wordtLosser`); `apps/api/src/beheer/domain/voorstel.ts`, `application/controles-beheren.ts` en
  `application/voorstellen-goedkeuren.ts`; `apps/werkplek/src/BeheerControlesScherm.tsx` en `GoedkeurenScherm.tsx` (`/beheer/goedkeuren`).

## R-080 Een tweede persoon keurt nieuw beleid voor bijzondere bijstand goed (voorlopig)

- Bron: eigen productregel [P] (ADR-0052, aanvulling 2026-12-29, deel 5; akkoord van Matthijs op 2026-12-29; AUD-014). Dat de gemeente dit beleid kiest: B-073 art. 35 lid 1 en 2
  [F]. Wat het beleid doet, staat in R-064, R-065 en R-066 van inkomen. Doelen: `inrichting beheren` voor wie voorstelt, en `inrichting goedkeuren` voor wie goedkeurt (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - **Het beleid is één geheel**: het vrijgesteld percentage, het draagkrachtpercentage, de draagkrachtperiode, of de gemeente het drempelbedrag toepast, een eigen drempelbedrag of
    niet, een aanvraagtermijn of niet, en de bron. Een beheerder stelt altijd het hele beleid voor, ook als er één percentage verandert. Het scherm vult in wat er al geldt.
  - **Elke wijziging vraagt een tweede persoon.** Het systeem beoordeelt niet of beleid ruimer of strenger is.
  - Nieuw beleid begint op de eerste dag van een maand, want die dag bepaalt wat voor een aanvraag telt (R-065 van inkomen). Die dag is vandaag of later. Het eindigt op de laatste dag
    van een maand, hoogstens vijf jaar na het begin. Zonder beleid rekent het systeem niet (ADR-0048); daarom moet iemand het op tijd verlengen.
  - Een eigen drempelbedrag ligt nooit boven het landelijke van dezelfde periode (R-066 van inkomen), en kan alleen als de gemeente het drempelbedrag toepast.
  - **De gevolgen vooraf**, voor beiden: oud en nieuw naast elkaar, en wat er na de laatste dag geldt. Dat is het beleid dat er al stond, of niets.
  - Voorstellen, goedkeuren, afwijzen, intrekken en verlopen gaan zoals bij een controle (R-079). Er is hoogstens één open voorstel voor het beleid. Is het beleid intussen gewijzigd, dan
    gaat het voorstel niet door.
  - Bij goedkeuren kijkt het systeem opnieuw of het beleid kan. Kwam er na het voorstel een lager landelijk drempelbedrag, en ligt het eigen bedrag daar nu boven, dan gaat het niet door
    (`eigen drempelbedrag te hoog`). Het voorstel blijft open: de goedkeurder wijst het af of de beheerder trekt het in.
  - Voor een aanvraag uit een eerdere maand verandert er niets. Een fout in beleid dat al geldt, kan de gemeente niet met terugwerkende kracht herstellen; dat doet de leverancier.
  - Goedgekeurd beleid dat nog moet ingaan, trekt niemand zelf in. Terug naar het oude is ook een voorstel, want het gaat over geld van inwoners.
  - De landelijke bedragen wijzigt de gemeente niet (R-065 van inkomen).
  - Het inrichtingsbestand vult het beleid van een nieuwe gemeente. Staat er al beleid, dan laat het dat staan, behalve met de vlag voor een noodgeval. Dan is er geen voorstel, en laat
    de geschiedenis zien dat de beheerrol het deed.
  - Een gemeente die het platform niet voor Inkomen gebruikt, heeft geen beleid.
- Open vragen:
  - [Q] Voor de jurist: moet het college of de gemeenteraad het beleid eerst vaststellen? Het systeem vraagt naar de bron en controleert die niet.
  - [Q] Voor de CISO en de privacyfunctionaris: dezelfde vragen als bij R-079.
- Golden cases: GC-281, GC-282 en GC-283. De specificatie: `tests/specificaties/inrichting-goedkeuren.feature`.
- Code: migratie `0124-beleid-voorstellen.ts`; `apps/api/src/inkomen/domain/beleid.ts`; `apps/api/src/beheer/domain/voorstel.ts` en `inrichtingsbestand.ts` (`beleidsverschil`),
  `application/beleid-beheren.ts` en `application/voorstellen-goedkeuren.ts`; `apps/werkplek/src/BeheerBeleidScherm.tsx` (`/beheer/inrichting/beleid`) en `GoedkeurenScherm.tsx`.

## R-081 De wijk bij het adres van een nieuwe melding (voorlopig)

- Bron: eigen productregel [P] (ADR-0027, aanvulling 2026-12-29 over de wijk bij het adres; akkoord van Matthijs op 2026-12-29). Dat het CBS per postcode en huisnummer een wijk
  en een buurt geeft, en dat gemeenten die indeling in principe vaststellen: B-108 en B-109 [F]. Dat de BRP geen wijkcode bij een adres heeft: B-110 [F]. Doel: `werk verdelen`
  (R-005) voor het opzoeken, en `inrichting beheren` voor het inlezen van de tabel.
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - **De wijk volgt uit de postcode en het huisnummer** van de cliënt. Een letter of toevoeging telt niet mee: die staat niet in de tabel. Een postcode alleen is niet genoeg, want
    een postcode kan in twee wijken liggen (GC-284).
  - Het gaat om het adres van de cliënt, ook als iemand anders de melding deed.
  - Het systeem zoekt één keer per melding, vóór het verdelen (R-009) en ook bij een team zonder verdeelregel. Het gebruikt het adres dat al bij de persoon staat, en vraagt niets
    aan de BRP of aan een dienst buiten het platform.
  - Vindt het geen wijk, dan staat er op de melding waarom: `geen adres`, `adres niet in de tabel` of `geen wijktabel`. De melding gaat gewoon door.
  - Opzoeken geeft één auditregel `wijk opzoeken` op de melding, ook als er geen wijk bij hoort. Zonder tabel leest het systeem het adres niet; dan is er ook geen auditregel (GC-285).
  - Wat op een melding staat, verandert niet meer: niet als er een nieuwe tabel komt, en niet als de cliënt verhuist. Meldingen van vóór deze regel krijgen geen wijk
    (`niet bepaald`).
  - **De tabel** komt van het CBS en verschijnt één keer per jaar. De leverancier leest haar per gemeente in met het commando `wijken`, dat alleen de adressen van die gemeente
    bewaart. Een nieuwe tabel vervangt de vorige als geheel; een oudere weigert het. Een wijk die er niet meer in staat, vervalt en blijft bekend (GC-286).
  - De buurt van elk adres staat ook in de tabel. Het systeem gebruikt haar nog niet: in een gemeente met weinig wijken kan de buurt later de grens van een team worden.
  - Alleen voor de Wmo. Jeugd en Inkomen verdelen niet op wijk.
- Gevolgen om te kennen:
  - Een adres van na de peildatum van de tabel, zoals nieuwbouw, staat er pas een jaar later in.
  - De indeling van het CBS kan anders zijn dan hoe een gemeente haar teams indeelt.
  - Is de tabel meer dan vijftien maanden oud, dan staat dat op het scherm van de beheerder (R-082). De leverancier krijgt geen bericht.
  - Het adres van een persoon die het systeem al kende, werkt het niet bij (ADR-0024). Is die persoon verhuisd, dan hoort de wijk bij het oude adres.
- Open vragen:
  - [Q] Voor de privacyfunctionaris: mag de gemeente het adres gebruiken om werk te verdelen? Dit is dezelfde vraag als de grondslag van `werk verdelen` bij R-009.
  - [Q] Voor de privacyfunctionaris: bij een geheim adres laat de wijk iets zien over waar iemand woont. Nu toont geen scherm de wijk van een melding; de teamleider ziet
    alleen of de wijk het team koos (R-082).
  - [Q] Voor de gemeente: moet het adres van een bekende persoon eerst opnieuw uit de BRP komen? Dat vraagt een bevraging bij elke melding, met een eigen doel.
- Golden cases: GC-284, GC-285 en GC-286.
- Code: migratie `0125-wijk-bij-adres.ts`; `apps/api/src/wijk/` (`domain/wijk.ts`, `domain/cbs-bestand.ts`, `domain/wijktabel.ts`, `application/wijktabel-inlezen.ts`,
  `wijken-cli.ts`); `apps/api/src/wmo-melding/application/melding-verdelen.ts`.

## R-082 Een wijk hoort bij een team (voorlopig)

- Bron: eigen productregel [P] (ADR-0027, aanvulling 2026-12-29 over het team van een wijk; akkoord van Matthijs op 2026-12-29). De Wmo regelt niet hoe een gemeente werk verdeelt
  (R-009). Dat gemeenten op wijk willen verdelen is praktijkwens (I-021, I-022). Doel: `werk verdelen` voor het kiezen van het team, en `inrichting beheren` voor de indeling (R-005).
- Geldig: vanaf 2026-12-29; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Een wijk hoort bij hoogstens één team van de Wmo. Een team mag meer wijken hebben. Meer collega's kunnen zo samen een wijk doen.
  - **Een nieuwe melding gaat naar het team van de wijk** waar de cliënt woont (R-081), en wordt daar verdeeld (R-009; GC-038).
  - Is de wijk onbekend, heeft ze geen team, of heeft dat team geen teamleider, dan blijft de melding bij het team dat de nieuwe zaken krijgt (R-023). Daar verdeelt het systeem haar
    gewoon (GC-041).
  - Het systeem kiest het team één keer per melding, tegelijk met het opzoeken van de wijk. Op de melding staat welke vastlegging het team koos. Verandert de indeling later, of verhuist
    de cliënt, dan blijft de melding waar ze is. Verplaatsen doet de teamleider (R-010).
  - Kiezen van een ander team geeft één auditregel `team van de wijk` op de melding, naast `wijk opzoeken`.
  - **De beheerder koppelt een wijk aan een team**, met een ingangsdag: vandaag of later (`dag in het verleden`). Op een dag geldt de laatste ingangsdag die er dan is. Voor
    dezelfde ingangsdag telt wat het laatst is vastgelegd (GC-287). Hij kan ook kiezen dat een wijk geen team meer heeft.
  - Het systeem weigert een wijziging die niets verandert (`niets veranderd`), een team zonder teamleider (`team zonder teamleider`) en een team bij een wijk die niet meer in de
    tabel staat (`wijk vervallen`). Een onbekende wijk, een onbekend team en een team van Jeugd of Inkomen: 404. Alles met een auditregel (GC-288).
  - Wat nog moet ingaan, kan hij intrekken (`geen geplande wijziging`). Wijzigde een ander dezelfde wijk intussen, dan weigert het systeem (`intussen gewijzigd`).
  - Een wijziging werkt direct, zonder goedkeuring van een tweede persoon. Ze staat in de geschiedenis van de inrichting en in de audit (R-050).
  - Het inrichtingsbestand vult het team van een wijk alleen als er nog nooit iets voor die wijk is vastgelegd (GC-289). De wijk hoeft dan nog niet te zijn ingelezen.
  - **De teamleider ziet waarom een melding bij het team ligt** (GC-290): door de wijk, omdat de wijk geen team heeft, omdat de wijk onbekend is, of omdat een teamleider haar hierheen
    bracht. De wijk zelf staat er niet bij. Heeft de gemeente geen tabel met wijken, dan staat er niets.
  - **De beheerder ziet of de tabel verouderd is**: vijftien maanden na de peildatum of later. Het CBS geeft elk jaar een nieuwe tabel, met peildatum 1 augustus (B-108) [P].
  - Alleen voor de Wmo.
- Gevolgen om te kennen:
  - Het adres van een persoon die het systeem al kende, werkt het niet bij (R-081). Na een verhuizing kan een nieuwe melding dus bij het team van de oude wijk komen.
  - Heeft het team van de wijk geen verdeelregel, dan ligt de melding daar zonder consulent tot de teamleider haar toewijst. Er komt dan geen signaal, net als bij elk ander team zonder
    verdeelregel (R-009).
- Open vragen:
  - [Q] De vragen voor de privacyfunctionaris bij R-081 gelden ook hier: het adres bepaalt nu ook bij welk team een melding komt, en een teamleider kan daaruit de wijk afleiden.
- Golden cases: GC-038, GC-041 en GC-287 tot en met GC-290. De specificaties: `tests/specificaties/melden-in-het-portaal.feature` en `inrichting.feature`.
- Code: migratie `0126-wijk-bij-team.ts`; `apps/api/src/wmo-melding/domain/wijkteam.ts` (wat er op een dag geldt) en `application/melding-verdelen.ts`;
  `apps/api/src/beheer/domain/wijkteam-wijzigen.ts` en `application/wijken-beheren.ts`; `apps/werkplek/src/BeheerWijkenScherm.tsx` (`/beheer/inrichting/wijken`), en de reden bij een
  melding in `TeamwerkvoorraadScherm.tsx`.

## R-083 Waar ligt het werk (voorlopig)

- Bron: eigen productregel [P] (ADR-0053; akkoord van Matthijs op 2026-12-30). De Wmo zegt niet hoelang een stap mag duren, alleen het onderzoek als geheel
  (R-001) en de beslissing (R-027). Doel: `termijnen bewaken` (R-005).
- Geldig: vanaf 2026-12-30; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke melding ligt in hoogstens één stap. De stap volgt uit wat er al is vastgelegd, en past bij wie er aan zet is (R-004):

| Stap | Wacht op | Telt vanaf |
| --- | --- | --- |
| Toewijzen | teamleider | de ontvangst, of de dag waarop een ander team haar kreeg (R-010) |
| Onderzoek | consulent | de eerste consulent |
| Aanvraag doen | inwoner | de laatst verstrekte versie van het verslag |
| Taak afhandelen | consulent | de dag waarop de oudste open taak ontstond |
| Besluit voorbereiden | consulent | de aanvraag; na terugsturen de toets; na het wachten op stukken de dag waarop dat ophield |
| Stukken aanleveren | inwoner | de vraag om een aanvulling (R-090 van wmo-aanvraag) |
| Toetsen | toetser | het aanbieden |
| Vaststellen | besluitvormer | de goedkeuring door de toetser, of zonder toets het aanbieden |
| Versturen per post | consulent | het vaststellen |
| Antwoord van de aanbieder | aanbieder | het laatste bericht aan de aanbieder |

  - Het zijn kalenderdagen. De dag waarop de stap begint, telt als nul (GC-292).
  - **Een andere consulent of een ander team zet de teller niet terug** (GC-293). Voor de inwoner wacht de zaak gewoon door. Alleen als de melding door een
    ander team geen consulent meer heeft, ligt ze weer in Toewijzen, vanaf die dag.
  - Een open taak is alleen een eigen stap als de zaak anders op iemand anders zou wachten. Lag ze al bij de consulent, dan verandert er niets (GC-293).
  - Een afgeronde melding ligt nog in een stap zolang er een taak openstaat of de aanbieder niet antwoordde (GC-294). In de teamwerkvoorraad staat ze zonder
    open taak niet meer.
  - **De teamleider ziet per eigen team en per stap** hoeveel zaken er liggen en hoelang de langst wachtende. Toetsen staat er alleen als de gemeente toetst of als
    er nog iets in ligt. Een zaak telt bij het team waar ze nu ligt (GC-295).
  - **Opent de teamleider een stap**, dan staan daar de zaken met het zaaknummer, de dagen en de termijn die loopt, de langst wachtende bovenaan (GC-295).
  - **Er staat nooit bij wie de zaak heeft.** Er is geen cijfer per medewerker, geen filter op consulent en geen export.
  - Zonder de rol teamleider: 403. Een stap van een team waarvan je geen teamleider bent, ook in een andere gemeente: 404, met een auditregel
    `stappen raadplegen geweigerd` op dat team.
  - De aantallen geven één auditregel `stappen raadplegen` per team, een geopende stap één auditregel `raadplegen` per getoonde zaak.
- Gevolgen om te kennen:
  - De dagen zeggen niet of er iemand aan de zaak werkt.
  - Vervalt een aangeboden besluit, dan is niet bekend op welke dag. De teller loopt dan vanaf het aanbieden (GC-293).
  - Een melding zonder vastgelegde toewijzing, zoals in de demo, telt vanaf de meldingsdatum.
- Open vragen:
  - [Q] Voor de privacyfunctionaris: vallen deze tellingen onder `termijnen bewaken`?
  - [Q] Voor de ondernemingsraad van de gemeente: is hiervoor instemming nodig (B-111, art. 27 lid 1 onder l)?
  - [Q] Voor teamleiders: welke van deze cijfers gebruiken zij, en vanaf hoeveel dagen is een signaal nuttig?
- Golden cases: GC-292 tot en met GC-295. De specificatie: `tests/specificaties/waar-ligt-het-werk.feature`.
- Code: `apps/api/src/wmo-melding/domain/stap.ts`, `application/stappen-bekijken.ts` en `adapters/database/stappen-opslag.ts`;
  `apps/werkplek/src/StappenScherm.tsx` (`/team/waar-ligt-het-werk`) en `ZakenInStapScherm.tsx`.

## R-086 Hoelang stappen duurden (voorlopig)

- Bron: eigen productregel [P] (ADR-0053; akkoord van Matthijs op 2026-12-30). Doel: `termijnen bewaken` (R-005). Voor Jeugd en Inkomen geldt dezelfde telling, met hun eigen
  stappen (R-084 van jeugd, R-085 van inkomen).
- Geldig: vanaf 2026-12-30; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Naast de stand van nu (R-083) ziet de teamleider per eigen team hoelang de stappen duurden bij zaken die klaar zijn. Dat telt over de laatste drie maanden, tot en met de
    peildatum (GC-301).
  - **Een zaak is klaar** op de dag waarop haar besluit bekend werd: in het portaal meteen, per post op de dag van verzending (R-031 van wmo-aanvraag). Zaken zonder besluit
    tellen niet mee, ook geen ingetrokken aanvragen en geen doorgestuurde of gesloten zaken.
  - Een stap loopt tot de dag waarop de volgende begint. **Kwam een stap terug, dan tellen de rondes bij elkaar op** (GC-298, GC-299). Gaat een zaak na de bekendmaking naar een andere
    consulent of een ander team, dan verandert dat de dagen niet.
  - Toetst de gemeente niet meer, dan blijft de stap Toetsen staan zolang er een duur voor is.
  - Per stap staat er hoelang ze meestal duurde: de middelste zaak van kort naar lang. Daarnaast binnen hoeveel dagen negen van de tien zaken klaar waren (GC-301).
  - Bovenaan staat hetzelfde voor de hele doorlooptijd, van de ontvangst tot de bekendmaking, gesplitst in de tijd bij de gemeente en de tijd bij de inwoner.
  - **Bij minder dan vijf zaken staat er geen getal**, ook niet hoeveel het er waren.
  - Een zaak telt bij het team waar ze nu ligt. Er staat geen zaaknummer bij en geen naam, en er is geen filter op consulent en geen export.
  - Het antwoord van de aanbieder telt vanaf de bekendmaking tot de eerste goedkeuring, en niet in de hele doorlooptijd.
  - Het zit in hetzelfde antwoord als de aantallen van R-083, met dezelfde rol en dezelfde ene auditregel per team.
- Gevolgen om te kennen:
  - "Taak afhandelen" heeft geen eigen duur. Van een taak die af is, is niet altijd bekend wanneer dat was. De dagen tellen bij de stap waarin de zaak toen lag.
  - Verviel een aangeboden besluit, dan is niet bekend op welke dag. De dagen tot het volgende voorstel tellen als voorbereiden.
  - De tijd bij de gemeente en bij de inwoner zijn elk een eigen middelste zaak. Ze tellen niet precies op tot de hele doorlooptijd.
  - Een vernietigde zaak telt niet meer mee.
- Open vragen: die van R-083 gelden ook hier. [Q] Voor de privacyfunctionaris: is vijf zaken genoeg?
- Golden cases: GC-298, GC-299 en GC-301. De specificatie: `tests/specificaties/waar-ligt-het-werk.feature`.
- Code: `apps/api/src/doorlooptijd/domain/terugblik.ts` en `verloop.ts` (gedeeld), `apps/api/src/wmo-melding/domain/verloop.ts` en
  `adapters/database/afgeronde-zaken-lezen.ts`; `apps/werkplek/src/StappenScherm.tsx`. De demo krijgt zaken met een verleden uit `infra/demo/afgeronde-zaken.sql`.

## R-087 Tellen of schermen en formulieren gebruikt worden (voorlopig)

- Bron: eigen productregel [P] (ADR-0054; akkoord van Matthijs op 2026-12-30). Voor de medewerkers: B-111 en B-114. Voor wat er in de browser gebeurt: B-112. Geldt ook
  voor de schermen van Jeugd en Inkomen.
- Geldig: vanaf 2026-12-30; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De gemeente zet het tellen zelf aan. Standaard staat het uit, en dan stuurt de werkplek niets.
  - Er zijn vijf soorten tellers: een scherm **geopend**, een formulier **begonnen**, **opgeslagen**, **gestopt** bij een veld, en opslaan **tegengehouden** om een reden (GC-302).
  - Een formulier is begonnen als iemand er iets in verandert. Alleen openen telt niet als begin. Is het opgeslagen, dan begint een volgende wijziging opnieuw.
  - Gestopt telt als het scherm dichtgaat terwijl er iets is ingevuld en niet opgeslagen. Er staat dan bij welk veld het laatst veranderde, nooit wat erin stond.
    Wie annuleert en op hetzelfde scherm opnieuw begint, doet twee pogingen.
  - De reden van tegenhouden is een vaste waarde. `niet compleet` betekent dat de werkplek zelf een leeg of fout veld aanwees. Een onbekende reden is `anders`.
  - Alles telt per week, voor de hele gemeente. **Nooit wie het was, bij welk team, bij welke zaak of hoe laat.**
  - **Hebben minder dan vijf medewerkers de rol van het scherm, dan telt er niets** (GC-303). Een medewerker telt één keer, en pas als die ooit inlogde.
  - Alleen schermen van een rol uit een team tellen mee (R-010). Toetsen, besluiten, betalen en beheren doen niet mee.
  - Een teller gaat na dertien maanden weg.
  - Alleen de beheerder van de gemeente ziet de aantallen, per maand en per rol (GC-304). Een week telt bij de maand waarin haar donderdag valt. Elk scherm en elk formulier staat er,
    ook met nul: juist wat niemand gebruikt, is het antwoord.
  - "Niet opgeslagen" is begonnen min opgeslagen, nooit minder dan nul. Bij gelijke aantallen staat er bij "stopt het vaakst bij" de eerste op alfabet.
  - Aanzetten en uitzetten doet de beheerder zelf en werkt meteen. **Uitzetten gooit alle tellers weg**, ook een telling die op dat moment onderweg is. Bij aanzetten zegt het scherm dat de medewerkers het vooraf moeten weten en
    dat de ondernemingsraad misschien moet instemmen.
  - Telt de gemeente, dan staat dat bij "Meer over dit doel" boven elk scherm dat meetelt: wat er geteld wordt, wat niet, en wie het ziet.
- Gevolgen om te kennen:
  - De cijfers zeggen wat er gebeurt en niet waarom. Eén medewerker kan een cijfer bepalen.
  - Er is geen auditregel per telling: die zou juist vastleggen wie wat deed. Aanzetten, uitzetten en de aantallen bekijken staan wel in de audit, met wie het deed.
  - Wie uitzet en later weer aanzet, begint opnieuw. Dat is een keuze: na uitzetten hebben de aantallen geen doel meer, en is er niets dat ze later opruimt.
  - Een kort formulier van een paar velden telt niet mee. Welke dat zijn, staat met de reden in `apps/werkplek/src/gebruiklijst.test.ts`.
- Open vragen: die van ADR-0054, voor de privacyfunctionaris, de ondernemingsraad, een jurist en de archivaris.
- Golden cases: GC-302, GC-303 en GC-304.
- Code: `apps/api/src/gebruik/`, `apps/api/src/beheer/application/gebruik-beheren.ts`, `apps/werkplek/src/gebruik.ts`, `BeheerGebruikScherm.tsx` en migratie 0128.
