# ADR-0024: Personen en doelen: één persoon per gemeente, een rol per zaak, en het doel als gesloten lijst

- Status: besloten
- Datum: 2026-10-20
- Beslisser: Matthijs (inhoudelijke voorstellen P1 t/m P10 in
  `docs/context/wmo-melding/besluiten-personen-en-doelen.md`)

## Context

Stap 1 en 2 van de walking skeleton (melden via het portaal, koppelen aan een cliënt) vragen een
model voor personen. Dat bestaat nog niet: de melding heeft id, meldingsdatum, status, team en
toegewezen_aan, en verder niets over wie er meldt of om wie het gaat (`apps/api/src/database/schema.ts`)
[F]. De audit heeft een kolom `doel`, maar daarin staat de naam van de handeling (`werkvoorraad
bekijken`, `melding inzien`, `melding behandelen`, `teamwerkvoorraad bekijken`), niet waarvoor [F].

Dit is de keuze die later het duurst is om terug te draaien (afspraak van 2026-10-20). Een tweede
domein, zoals Jeugd, moet erop kunnen voortbouwen zonder dat de persoon of de audit opnieuw moet.

Wat de wet zegt (uitgewerkt in het besluitendocument, "Wat de bronnen zeggen"):

- [F] Cliënt is ook wie meldt, of namens wie gemeld is (B-001, art. 1.1.1). Het college mag gegevens
  verwerken van cliënt, huisgenoten, mantelzorger en netwerk, elk voor zover nodig en alleen voor
  de genoemde taken (art. 5.1.1 lid 1–3).
- [F] Gegevens die het college voor de Jeugdwet, de Participatiewet of de schuldhulpverlening heeft,
  mag het voor de Wmo alleen gebruiken met uitdrukkelijke toestemming (art. 5.1.1 lid 4).
- [F] Het BSN wordt vastgesteld bij het eerste contact; zonder BSN vier vaste gegevens (art. 5.2.9);
  overheidsorganen mogen het BSN voor hun taak gebruiken (B-028, art. 10).
- [F] Doelbinding en privacy by default (B-020, art. 5 en 25; niet zelf nagelezen). Inzage vereist
  een doel; niet zomaar samenvoegen (B-003).
- [F] Elke gemeente heeft een eigen database (ADR-0003). Toegang rust op rol en relatie, en elke
  weigering is 404 met een auditregel (ADR-0015, ADR-0020). De audit is append-only (ADR-0012).

## Opties

### Personen

#### Optie A: één persoon per gemeentedatabase, met een rol per zaak
- Voor: een persoon heeft geen domein; wat een persoon in een domein is, zegt de rol in een zaak
  (cliënt, melder namens, mantelzorger, en later jeugdige of ouder). De rollen volgen de artikelen
  (art. 1.1.1, 5.1.1 Wmo; art. 1.1 Jeugdwet). [P]
- Voor: bij de persoon staan alleen de gegevens om te weten om wie het gaat; alles over de hulpvraag
  hoort bij de zaak. Een tweede domein deelt de persoon, niet de inhoud. [P]
- Voor: koppelen op het BSN gebeurt één keer; dubbele personen ontstaan niet ongemerkt. [P]
- Tegen: één tabel die alle domeinen gebruiken; een fout in de autorisatie op die tabel raakt alle
  domeinen. Daarom een vaste veldenlijst per doel en een test erop (P6). [P]

#### Optie B: een eigen cliëntregistratie per domein, zonder gedeelde persoon
- Voor: de scheiding tussen domeinen is maximaal; art. 5.1.1 lid 4 is vanzelf gewaarborgd. [P]
- Tegen: dezelfde inwoner bestaat twee of drie keer; afstemmen met toestemming (P7) vraagt dan
  alsnog een koppeling, achteraf en op naam. De inwoner wordt per domein opnieuw uitgevraagd, tegen
  "één keer vragen" in (scan, punt 2; B-025). [P]

#### Optie C: één klantdossier per persoon, met alles uit alle domeinen
- Voor: het integraal klantbeeld zonder moeite. [P]
- Tegen: botst met art. 5.1.1 lid 4 en met doelbinding: wat voor de Jeugdwet verkregen is, ligt
  dan klaar voor de Wmo. Inzage vereist een doel (B-003). [F]

### Doelen

#### Optie A: een gesloten lijst in de domeinlaag, elk doel met een grondslag
- Voor: elke use case noemt een doel uit de lijst; een test faalt bij een doel zonder grondslag. Het
  antwoord op "wie zag mijn gegevens, met welk doel" (P8; B-019) wordt eenduidig. [P]
- Voor: de lijst kan later aansluiten op het verwerkingsregister (B-020, art. 30; niet nagelezen). [P]
- Tegen: de huidige waarden veranderen; GC-012 en GC-014 noemen `melding behandelen`, en golden
  cases wijzigt alleen een mens. [F]

#### Optie B: vrije tekst, zoals nu
- Voor: niets verandert. [F]
- Tegen: een doel is dan de naam van de handeling; de toets "past dit doel bij deze rol" kan niet;
  de inwoner krijgt geen betekenisvol antwoord. [P]

## Besluit

- **Personen: optie A.** Een `persoon` per gemeentedatabase, met BSN (of de gegevens van art. 5.2.9
  lid 6), naam, geboortedatum en adres, elk met herkomst. Een `betrokkenheid` koppelt een persoon
  aan een zaak met een rol. Nu is de melding de zaak, en het domein is `wmo`.
- **Koppelen alleen op het BSN.** Zonder BSN en met een gelijkenis op naam en geboortedatum: een
  voorstel als taak, nooit zelf samenvoegen. Samenvoegen en ontkoppelen hebben een reden en een
  auditregel. Het BSN staat nooit in een URL, log of auditregel.
- **Doelen: optie A.** Een gesloten lijst in de domeinlaag (P5), elk doel met code, domein en
  grondslag. Elke use case noemt één doel; de server toetst rol, relatie en of het doel bij de rol
  past (P6). Bestaande auditregels blijven zoals ze zijn.
- **Over de grens van een domein: standaard niets.** Een signaal of afstemverzoek naar Jeugd alleen
  na vastgelegde uitdrukkelijke toestemming (P7). Alleen ontwerp; niet gebouwd.
- Gebouwd wordt alleen wat P10 noemt; de rest houdt het model open.

## Gevolgen

- Positief:
  - Een tweede domein voegt rollen en doelen toe, maar wijzigt de persoon niet. [P]
  - De audit krijgt een doel met betekenis, en de inwoner kan zien met welk doel er gekeken is. [P]
  - Art. 5.1.1 lid 4 is een regel in de code, niet een afspraak. [P]
- Negatief:
  - Nieuwe tabellen `persoon` en `betrokkenheid` (migratie 0005), met een uniek BSN per
    gemeentedatabase en precies één `cliënt` per zaak. [P]
  - De vier huidige doelen veranderen voor nieuwe auditregels. GC-012 en GC-014 noemen het oude doel;
    een mens beslist of ze mee veranderen, en tot dan blijft `melding behandelen` bij oppakken staan.
    [F]/[Q]
  - De werkvoorraad en het inzien van een melding krijgen persoonsgegevens; de veldenlijst per doel
    en de test erop worden verplicht (P6), ook in het dreigingsmodel. [F] (aanvulling 2026-12-03)
  - Testgegevens met officiële test-BSN's; de demomeldingen (`DEMO-*`) krijgen synthetische
    personen. [P]
- Omkeerbaarheid:
  - Van A naar B (scheiden per domein) kan later met een kopie per domein; van B naar A kost
    ontdubbelen achteraf, op naam. Daarom nu A. [P]
  - De lijst met doelen is code; een doel toevoegen is goedkoop, een doel hernoemen raakt de audit
    (append-only). [P]
  - Het huishouden als eenheid (Inkomen) kan er later naast komen zonder de persoon te wijzigen. [A]

## Aanvulling (2026-12-03): de veldenlijst voor het doel `onderzoek` (#311 punt 1)

- [F] Bij Gevolgen stond als [P]: "de veldenlijst per doel en de test erop worden verplicht (P6)". Dat gold al voor de
  teamwerkvoorraad (`TEAMWERKVOORRAAD_VELDEN`), de eigen zaak en melding van de inwoner (`EIGEN_ZAAK_VELDEN`,
  `EIGEN_MELDING_VELDEN`) en mijn teams (`MIJN_TEAMS_VELDEN`), maar niet voor het doel `onderzoek`, waar de consulent
  de meeste persoonsgegevens ziet.
- [F] Nu heeft elk antwoord van dat doel een vaste lijst naast het type, ook genest: `WERKVOORRAAD_VELDEN`
  (`werkvoorraad-regel.ts`), `MELDING_DETAIL_VELDEN` (detail, onderzoek, taak), `CONCEPT_VELDEN` (concept, onderwerp,
  versie, reactie, correctie), `DOCUMENT_VELDEN`, `VERSTREKT_VELDEN`, `VERWERKT_VELDEN`, `NIET_OVERGENOMEN_VELDEN` en
  `OPGEPAKT_VELDEN`. Elke lijst is `as const satisfies` het type, dus een veld dat niet bestaat, haalt de typecheck niet.
- [F] De use case kiest elk veld zelf en geeft niets uit de opslag door met `...`. Het concept gaf de reactie van de
  cliënt zoals de opslag haar teruggaf; een adapter met een te brede select had zo meer in het antwoord gezet. Dat is
  hersteld.
- [F] `velden-onderzoek.test.ts` toetst met een opslag die naam, BSN en adres meegeeft dat de sleutels precies de lijst
  zijn, op elk niveau, en dat die gegevens niet in het antwoord staan; de lijst zelf ligt in de test vast, zodat een
  extra veld een bewuste wijziging van de test vraagt. Verstrekken, de correcties en oppakken toetsen de sleutels in
  hun eigen tests. Er viel geen veld weg: werkplek en portaal merken niets.

## Aanvulling 2026-12-23 • Minimaal taaksignaal (AUD-020)

Besloten door Matthijs. Voor het doel `onderzoek` ziet de toegewezen Wmo-consulent in de eigen werkvoorraad
bij een open terugsturing één extra veld, `besluitTeruggestuurd: true` (VELDEN_BIJ_TERUGSTUREN).
Mijn taken en het zaakoverzicht gebruiken de bestaande taakvelden met de soort `besluit teruggestuurd`.
Zo kan de consulent de lopende beslistermijn bewaken en het werk hervatten. De bestaande raadpleging per
melding blijft gelden. De teamlijst en het portaal krijgen geen signaal.

De reden, de toetser en de inhoud van het besluit worden hiervoor niet geselecteerd. Alleen na afzonderlijk
openen van het besluit volgt een nieuwe controle van toewijzing, rol en doel `besluit voorbereiden`, met
een eigen auditregel. Zie ADR-0037 voor de afleiding.

## Aanvulling 2026-12-24 • Melden namens een ander staat uit, tenzij de gemeente het aanzet (AUD-031, migratie 0067)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Ja, alle zes"). Vult P3 aan.

- [F] Elke ingelogde inwoner kon via de API een melding doen op naam van een ander, ook een ouder zonder gezag voor het kind. De ouder met gezag zag
  die melding niet. Het antwoord op een onbekend BSN was anders dan op een bekend BSN. Het portaal biedt melden namens een ander niet aan (ADR-0026).
- Opties: (1) niets doen, het is een bekende [Q]; (2) uitzetten, met een instelling per gemeente; (3) eerst toetsen op gezag of machtiging. Optie 3 is
  groter werk en heeft een bron voor machtigingen nodig die er nu niet is.
- Besluit: optie 2 [P]. `gemeente_instelling.melden_namens_ander` staat standaard uit. Dan volgt `422` met een vaste reden en een auditregel, voordat het
  BSN wordt opgezocht. Vlietdorp heeft de instelling aan, zodat de regels voor een melder namens getoetst blijven; Heuvelstad niet.
- Gevolg: geen inwoner verliest iets op het scherm. Waar een gemeente het aanzet, geldt de [Q] van P3 nog: het systeem toetst daar niet of iemand
  namens die ander mag melden.
- Omkeerbaarheid: hoog. Down haalt de kolom weg.

## Aanvulling 2026-12-25 • Elke zaak een zaaknummer (AUD-019, migratie 0080)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 ("Ja, alle zeven"). Regel: R-051 in `docs/context/wmo-melding/regels.md`.

- [F] Een zaak heette op elk scherm naar haar interne ID, een UUID van 36 tekens. Een consulent kan dat niet onthouden, niet voorlezen aan de telefoon
  en niet van een andere zaak onderscheiden. De inwoner zag geen nummer om naar te verwijzen.
- Opties: (1) het interne ID korter tonen; twee zaken kunnen dan hetzelfde heten; (2) een eigen, kort nummer per gemeente naast het ID; (3) het ID
  zelf vervangen door zo'n nummer. Optie 3 raakt elke tabel, de audittrail en elk adres, en maakt het ID te raden.
- Besluit: optie 2 [P]. `melding` en `jeugdaanvraag` krijgen de kolom `zaaknummer`, uit één reeks per gemeente (`zaaknummer_reeks`). De database geeft
  het nummer als standaardwaarde, zodat geen enkel pad het kan vergeten; de app-rol kan het niet wijzigen.
- Eén reeks voor beide domeinen [P]: het nummer zegt zo niet of het om de Wmo of om Jeugd gaat. Dat past bij de scheiding tussen de domeinen.
- Het nummer is te raden en geeft nooit toegang [P]. Routes, adressen, de audittrail en het register van vernietigde zaken houden het interne ID. Er is
  geen route die een zaak op nummer opzoekt.
- `zaaknummer` staat in de vaste veldenlijsten van elk antwoord dat een zaak noemt. In de teamwerkvoorraad is het het elfde veld (GC-016). Het
  signaal over de e-mail (ADR-0031) geeft per zaak het ID en het nummer. De lijst met documenten van een zaak was een kale lijst en is nu een object met
  `zaaknummer` en `documenten`; andere afnemers dan de werkplek zijn er niet.
- Gevolg voor een herstel (ADR-0014): de reeks gaat bij een herstel niet terug, anders krijgt een nieuwe zaak een nummer dat al is uitgegeven
  (`REEKSEN_DIE_NIET_TERUG_GAAN` in `apps/api/src/database/herstel.ts`).
- Grens [A]: een back-up van vóór migratie 0080 heeft nog geen nummers. Het herstel deelt ze dan opnieuw uit, op volgorde van ontvangst, en dat zijn
  niet altijd dezelfde. Zolang er alleen synthetische data is, geeft dat niet. Maak vóór het eerste echte gebruik een nieuwe back-up.
- [Q] Hoort het zaaknummer op de verklaring van vernietiging? Archivaris.
- Omkeerbaarheid: hoog, zolang er geen brieven met een nummer zijn verstuurd. Down haalt de kolommen en de reeks weg.

## Aanvulling 2026-12-25 • De consulent ziet van wie de Wmo-zaak is (AUD-019)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 ("Ja, alle zeven"). Regel: R-052 in `docs/context/wmo-melding/regels.md`.

- [F] Bij Jeugd ziet de consulent de naam van het kind en van de ouder. Bij de Wmo stond nergens van wie de zaak was, terwijl de consulent met die
  cliënt praat en zijn identiteit vaststelt (B-001 art. 2.3.2 lid 1 en art. 2.3.4 lid 1). De [Q] daarover staat in de lo-fi (W2, W4).
- Opties: (1) zo laten; de consulent zoekt de naam dan buiten het systeem op, zonder spoor; (2) naam en geboortedatum op de schermen van de zaak,
  alleen voor de toegewezen consulent; (3) ook in de werkvoorraad en voor de andere rollen.
- Besluit: optie 2 [P]. De doelen `onderzoek` en `besluit voorbereiden` krijgen er twee velden bij: `cliënt.naam` en `cliënt.geboortedatum`. Geen BSN en
  geen adres. De use case leest de persoon pas na de toets op toewijzing, rol en doel (`magBehandelen`).
- De veldenlijsten van P6 veranderen mee: `MELDING_DETAIL_VELDEN`, `CONCEPT_VELDEN`, `BESCHIKKING_CONSULENT_VELDEN` en `CLIËNT_VELDEN`. De lijsten van de
  werkvoorraad, de teamleider, de toetser en de besluitvormer niet. Ook het antwoord met de documenten van een zaak (`GET /meldingen/:id/documenten`) krijgt de twee velden.
- Audit: de bestaande regel `raadplegen` dekt de naam. Twee antwoorden schreven er geen als er niets te zien was: het verslag zonder concept en de lege
  lijst met documenten. Die schrijven er nu een op de melding.
- [F] Zijn er wel documenten, dan komt er één regel per document, en geen op de melding. Die regels tellen ook voor de getoonde naam: ze horen via het document bij de
  melding en dus bij de cliënt (ADR-0036). Zo ziet de inwoner in "wie zag mijn gegevens" de dag, de rol en het doel.
- Optie 3 is [Q] voor de privacy officer: een naam in een lijst is per regel een raadpleging.
- Omkeerbaarheid: hoog. Er verandert niets in de database.

## Aanvulling 2026-12-26 • Wie aan zet is, en de afgeronde zaken van de consulent (AUD-065, AUD-068)

- Status: besloten. Akkoord van Matthijs op 2026-12-26 ("Ja, alle zes stappen"). Regels: R-004 in `docs/context/wmo-melding/regels.md` en R-041 in
  `docs/context/jeugd/regels.md`.

- [F] Geen lijst zei wie aan zet is. De teamleider zag een zaak met een naderende termijn, maar niet of die op de consulent, de toetser of de inwoner
  wachtte. En zodra een besluit was bekendgemaakt, was de zaak voor de consulent nergens meer te vinden, ook niet als de cliënt daarna belde.
- Opties voor de teamleider: (1) zo laten; (2) een vast veld dat alleen zegt wie aan zet is; (3) de stand van het besluit of de open taken laten zien.
  Optie 3 zegt iets over de inhoud van de zaak, en dat is voor `termijnen bewaken` niet nodig (P5).
- Besluit: optie 2 [P]. `wachtOp` komt bij de vaste velden van P6: het twaalfde veld in de teamwerkvoorraad (GC-016), en ook in de lijsten van Jeugd en
  in de eigen werkvoorraad van de consulent. Het wordt bij het lezen afgeleid en niet opgeslagen (ADR-0029). `aanbieder` bestaat alleen bij Jeugd; bij
  de Wmo is de melding dan al afgerond.
- De eigen werkvoorraad van de Wmo-consulent krijgt ook `taken`: de soorten van de open taken, zoals Jeugd die al had. Dat vervangt het losse veld
  `besluitTeruggestuurd` uit de aanvulling van 2026-12-23: een teruggestuurd besluit is een van die soorten. De lijst heet nu
  `EIGEN_WERKVOORRAAD_VELDEN`. De teamleider ziet de taken niet, alleen dat de zaak op de consulent wacht.
- Opties voor afgeronde zaken: (1) zo laten; (2) afgeronde zaken onder in de werkvoorraad, met een auditregel bij elk bezoek; (3) een eigen lijst
  met een eigen vraag. Besluit: optie 3 [P]. `GET /werkvoorraad/afgerond` geeft de toegewezen consulent zes weken lang vijf velden
  (`AFGERONDE_ZAAK_VELDEN`), zonder cliënt of besluit, met een auditregel per getoonde melding. Er ontstaat alleen een spoor als de consulent de lijst opent.
- Geen nieuwe toegang: de consulent mocht een afgeronde melding die aan hem is toegewezen al openen; hij vond haar alleen niet. Na zes weken houdt de
  lijst op en blijft die toegang zoals ze was. [Q] Hoort de toegang zelf ook te eindigen? Privacyfunctionaris.
- Jeugd krijgt geen lijst Afgerond: daar blijft een zaak in de werkvoorraad tot het dossier dicht is.
- Omkeerbaarheid: hoog. Er verandert niets in de database.

## Aanvulling 2026-12-30 • De doelen van het besluit en de levering, bijgeschreven (#466 punt 2)

- ADR-0037 en ADR-0038 (besloten 2026-12-10) kondigden deze aanvulling aan; ze ontbrak nog. Er verandert niets: dit staat al zo in de code. [F]
- Vier doelen erbij, elk bij precies één rol (R-005) [F]:

| Doel | Rol | Grondslag |
| --- | --- | --- |
| `aanvraag doen` | `inwoner` | B-001, art. 2.3.5 lid 1 |
| `besluit toetsen` | `toetser` | B-001, art. 5.1.1 lid 1, voor art. 2.3.5 [A] |
| `besluit nemen` | `besluitvormer` | B-001, art. 5.1.1 lid 1, voor art. 2.3.5 [A] |
| `levering door aanbieder` | `systeem` (de systeemactor) | B-001, art. 5.2.1 lid 1 en 2 |

- [A] De grondslag bij de twee doelen van het besluit is een eigen lezing (ADR-0037, optie 6A). De toets zelf is een productregel (R-029).
- De lijst staat in `apps/api/src/wmo-melding/domain/wmo-doelen.ts`. De doelen van Jeugd en Inkomen staan in hun eigen domein (ADR-0042; R-072 van inkomen).
