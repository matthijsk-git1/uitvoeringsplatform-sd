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
- Geldig: vanaf 2015-01-01 [A]; art. 2.3.2 lid 1 nagelezen in de versies van 2026-01-01 en
  2026-07-01 (woordelijk gelijk). Of lid 1 sinds 2015 ongewijzigd is, is niet nagelopen [Q].
- Regel:
  - De onderzoekstermijn eindigt 42 kalenderdagen na de meldingsdatum. De meldingsdatum is
    dag 0 (besluit B1).
  - Valt die dag op een zaterdag, zondag of algemeen erkende feestdag, dan eindigt de termijn
    op de eerstvolgende dag die dat niet is (Atw art. 1 lid 1; besluit B2). Feestdagen: Atw
    art. 3 lid 1 en 2, plus de dagen die op grond van art. 3 lid 3 zijn gelijkgesteld (B-009).
    De concrete datums staan in `feestdagen.md` (2026 en 2027 volledig). Valt een datum die de
    regel moet beoordelen in een jaar dat de tabel niet volledig dekt, dan geeft de code een
    fout in plaats van een einddatum.
  - De meldingsdatum is de kalenderdatum in Nederlandse tijd (Europe/Amsterdam) waarop de
    melding de gemeente bereikt, ongeacht het kanaal. Niet de datum van registratie en niet
    de datum waarop een contactmoment aan een werkproces wordt gekoppeld (besluit B4).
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
  - [Q] Feestdagentabel 2028: de van Pasen afhankelijke dagen staan nog in geen officiële bron
    (`feestdagen.md`). Voor 2026 en 2027 is de tabel volledig, met bron.
  - [Q] Startmoment bij een mondelinge of telefonische melding, en bij een melding die bij een
    partner van de gemeente binnenkomt, zoals een gebiedsteam (B-015).
- Golden cases: GC-001, GC-002, GC-003 en GC-011
- Code: `apps/api/src/wmo-melding/domain/onderzoekstermijn.ts`, `meldingsdatum.ts` (B4) en
  `feestdagen.ts`

## R-002 Termijnrisico in de werkvoorraad

- Bron: eigen productregel [P], geen wettelijke regel. De interne documentatie kent voor deze
  termijn geen grenzen of statussen.
- Regel: een melding krijgt een termijnstatus op basis van de resterende kalenderdagen tot het
  einde van de onderzoekstermijn (R-001, dus na een eventuele verschuiving) op de peildatum:
  - `ruim`: meer dan 14 dagen
  - `let op`: 1 tot en met 14 dagen
  - `vandaag`: 0 dagen
  - `verstreken`: minder dan 0 dagen
- Dat de resterende dagen kalenderdagen zijn, staat er niet letterlijk; het volgt uit R-001
  [A].
- De grenzen zijn een voorstel en worden later per gemeente configureerbaar binnen kaders.
- Golden cases: GC-004 tot en met GC-008, en GC-010
- Code: `apps/api/src/wmo-melding/domain/termijnstatus.ts`

## R-003 Sortering werkvoorraad

- Bron: eigen productregel [P]
- Regel: de werkvoorraad sorteert op einddatum onderzoekstermijn (R-001), oudste eerst; bij
  gelijke einddatum op meldingsdatum, oudste eerst; bij gelijke einddatum en meldingsdatum op
  melding-ID, oplopend (besluit Matthijs, 2026-10-16), zodat de volgorde altijd vastligt.
- Golden cases: GC-009
- Code: `apps/api/src/wmo-melding/domain/werkvoorraad-volgorde.ts`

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
  - `afgerond` is definitief; oppakken wordt geweigerd. De overgang naar `afgerond` is nog
    niet gebouwd [Q].
  - De werkvoorraad bevat alleen meldingen die niet `afgerond` zijn.
  - De status verandert niets aan de onderzoekstermijn, de termijnstatus of de sortering
    (R-001 t/m R-003) (S6).
  - Een geslaagd oppakken en een geweigerde poging schrijven een auditregel (`oppakken`,
    `oppakken geweigerd`) met doel `onderzoek` (R-005; tot ADR-0024 `melding behandelen`); een
    statuswijziging en haar auditregel gaan samen in één transactie (S5).
- Golden cases: GC-012, GC-013, GC-014 en GC-015
- Code: `apps/api/src/wmo-melding/domain/status.ts`, use case
  `apps/api/src/wmo-melding/application/melding-oppakken.ts`

## R-005 Doel van een raadpleging of handeling

- Bron: eigen productregel [P] op wettelijke grondslagen. ADR-0024 (besloten 2026-10-20), besluit
  P5 in `besluiten-personen-en-doelen.md`. De grondslag staat per doel in de lijst, bijvoorbeeld
  B-001, art. 5.1.1 lid 1 voor `onderzoek` [F].
- Geldig: vanaf 2026-10-20; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke auditregel heeft een doel uit een gesloten lijst. Een doel zegt waarvoor iemand gegevens
    ziet of wijzigt, niet wat die doet; dat staat in de handeling.
  - Elk doel heeft een code, een domein (of geen) en een grondslag: een bron uit het register, of
    uitdrukkelijk een eigen productregel.
  - Werkvoorraad bekijken, een melding inzien en oppakken: `onderzoek`. De teamwerkvoorraad:
    `termijnen bewaken`.
  - Bestaande auditregels houden hun oude doel; de audit is append-only (ADR-0012).
  - Een doel moet passen bij een rol (P6; besluiten Q1 en K1 in
    `besluiten-golden-cases-personen.md`): consulent `onderzoek`, `besluit voorbereiden` en
    `persoon koppelen`; teamleider `termijnen bewaken` en `werk verdelen`; inwoner `eigen zaak
volgen`, `melden` en `eigen melding volgen`; de systeemactor alleen `persoon koppelen`. De
    teamleider koppelt niet. `levering door aanbieder` en `afstemmen met ander domein` passen nu bij
    geen rol.
  - Het doel hoort vast bij de use case; de aanvrager stuurt het niet mee (K2). Een geweigerde
    poging krijgt het doel van de gevraagde use case (Q2).
  - [Q] De beheerscripts (`back-up.sh`, `herstel.sh`) schrijven nog een eigen doel, buiten de
    lijst (`back-up naar …`, `herstel uit …`). Voorstel: een doel voor beheer, in een eigen stap.
- Golden cases: GC-016, GC-017 en GC-018 (doel bij de rol); GC-012 en GC-014 toetsen het doel bij
  oppakken.
- Code: `apps/api/src/wmo-melding/domain/doel.ts` en `rol-doel.ts`; het type in
  `apps/api/src/audit/audittrail.ts`

## R-006 Koppelen van een persoon (voorlopig)

- Bron: eigen productregel [P]. ADR-0024 P1, P2 en P4 (besloten 2026-10-20); besluiten Q5, Q6, K1,
  K4 en K5 in `besluiten-golden-cases-personen.md` (Matthijs, 2026-10-21). B-001, art. 5.2.9 lid 3
  en 5: het college stelt het BSN vast, een BSN uit de BRP volstaat [F]; lid 6: zonder BSN in ieder
  geval achternaam, voornamen, geboortedatum, postcode en huisnummer [F]. B-028, art. 10 [F].
- Geldig: vanaf 2026-10-21; productregel, geen wettelijke ingangsdatum.
- Regel:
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
  - [F] Bij het onderzoek stelt het college de identiteit van de cliënt vast met een
    identiteitsdocument (B-001, art. 2.3.4 lid 1). Een persoon uit invoer is dus nog niet
    geïdentificeerd; dat hoort bij het onderzoek (V6), niet bij het koppelen.
- Open vragen:
  - [Q] Normalisatie van namen bij het vergelijken (V8); nu exact gelijk.
  - [Q] Wie de taak afhandelt, wat die van de kandidaat ziet, en of het aanmaken van een taak een
    auditregel krijgt (V7).
  - [Q] Hoe de auditregel van het koppelen naar de melding verwijst (V9).
  - [Q] De officiële test-BSN's als bron (V11); tot dan synthetische nummers die de elfproef niet
    halen [A].
- Golden cases: GC-019, GC-020, GC-021 en GC-022
- Code: `apps/api/src/personen/domain/koppelen.ts`; de use case
  `apps/api/src/wmo-melding/application/persoon-koppelen.ts`

## R-007 Melden door een inwoner (voorlopig)

- Bron: eigen productregel [P]. ADR-0024 P1, P2 en P3; besluit Q3 in
  `besluiten-golden-cases-personen.md`. B-001, art. 1.1.1: de cliënt is ook degene door of namens
  wie een melding is gedaan [F]; art. 2.3.2 lid 1: na een melding doet het college onderzoek [F].
- Geldig: vanaf 2026-10-21; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Wie inlogt en meldt, is de melder. Meldt die voor zichzelf, dan heeft die bij de melding de rol
    `cliënt`. Meldt die namens een ander, dan zijn het twee personen: de melder met de rol `melder
namens` en de ander met de rol `cliënt` (P3). Precies één cliënt per melding.
  - De melding krijgt status `nieuw` en als meldingsdatum de dag van ontvangst (R-001, B4). De
    hulpvraag hoort bij de melding, niet bij de persoon (P2).
  - De auditregel heeft handeling `melding indienen`, objecttype `melding`, de melder als actor en
    doel `melden`.
  - De inhoud van de melding en het verslag ziet in het portaal alleen de `cliënt` (doel `eigen zaak
volgen`); de melder namens krijgt 404 en een auditregel (P3, P6).
  - De lijst van eigen meldingen (P3 Mijn zaak) toont alleen meldingen waarin de inwoner `cliënt` is,
    met de onderzoekstermijn (R-001) en een auditregel `raadplegen` per getoonde melding (doel `eigen
zaak volgen`). Wie nog geen persoon is, krijgt een lege lijst zonder auditregel.
  - Het meldformulier wordt vooraf ingevuld met de eigen gegevens uit de BRP: naam, geboortedatum en
    adres, met de herkomst, zonder BSN (ADR-0026). Dat is een raadpleging: een auditregel
    `raadplegen` met objecttype `persoon` en doel `melden`, ook als de BRP het BSN niet kent (K4).
    [Q] Is de inwoner nog geen persoon, dan noemt de regel het interne ID van de inlog, zoals bij het
    inzien.
- Open vragen:
  - [Q] Mag de melder namens de status zien (V1)? Getoetst door de privacy officer; tot dan wacht
    GC-025.
  - [Q] Hoe een melder aantoont namens een ander te mogen melden (P3).
  - [Q] Een opgegeven BSN dat de BRP niet bevestigt (RG10).
- Golden cases: GC-023, GC-024 en GC-026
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
- Regel:
  - Bij een melding geeft het systeem een ontvangstbevestiging met de meldingsdatum, de uiterste
    datum van het onderzoek met de uitleg van R-001, de termijn van zeven dagen voor het
    persoonlijk plan en de cliëntondersteuning, ook voor de mantelzorger.
  - De termijn voor het persoonlijk plan staat er als aantal dagen, zonder datum [P] (keuze
    2026-10-21), tot de telling vastligt.
- Uitleg aan de inwoner:
  - "U kunt binnen 7 dagen na uw melding een persoonlijk plan indienen. Dat plan wordt bij het
    onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2)."
  - "U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art.
    2.3.2 lid 3)."
- Open vragen:
  - [Q] Hoe tellen de zeven dagen: kalenderdagen, en geldt de Algemene termijnenwet (B-006)?
  - [Q] Welk kanaal is de officiële bevestiging: het portaal, post of e-mail (lo-fi, P2)?
  - [Q] Wat het persoonlijk plan inhoudt (lid 2 verwijst naar de onderwerpen van lid 4); de uitleg
    noemt het nu alleen.
- Golden cases: nog geen. [P] Voorstel: een case met een melding op 2026-11-07 (einde schuift, GC-002)
  en de drie onderdelen van de bevestiging.
- Code: `apps/api/src/wmo-melding/domain/ontvangstbevestiging.ts`; in het antwoord van
  `POST /portaal/meldingen` (`melding-indienen.ts`)
