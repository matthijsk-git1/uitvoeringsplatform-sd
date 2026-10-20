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
  - Nog niet: de toets of een doel bij de rol past (P6); die komt met de rollen in een zaak.
  - [Q] De beheerscripts (`back-up.sh`, `herstel.sh`) schrijven nog een eigen doel, buiten de
    lijst (`back-up naar …`, `herstel uit …`). Voorstel: een doel voor beheer, in een eigen stap.
- Golden cases: nog geen eigen golden case; voorstellen in `besluiten-personen-en-doelen.md`,
  "Golden cases (voorstel)". Een mens schrijft ze. GC-012 en GC-014 toetsen het doel bij oppakken.
- Code: `apps/api/src/wmo-melding/domain/doel.ts`; het type in `apps/api/src/audit/audittrail.ts`
