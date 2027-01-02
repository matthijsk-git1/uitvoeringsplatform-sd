# ADR-0044: Het verzendproces delen, en iJw als tweede berichtenformaat

- Status: besloten
- Datum: 2026-12-22
- Beslisser: Matthijs (akkoord op 2026-12-22). Het deel over het verzendproces van JB7 is akkoord in
  `docs/ontwerp/plan-jeugd-als-tweede-domein.md`; dit ADR werkt het uit voor J7 en J8.

## Context

De toewijzing van Jeugd gaat als JW301 naar de aanbieder en komt terug als JW302 (R-044, R-045). De Wmo doet dat al met de
WMO301 en WMO302 (ADR-0038, ADR-0039).

- [F] De XSD's van de JW301 en WMO301 hebben dezelfde elementen; de inhoud van vier typen verschilt (B-062, B-056).
- [F] De poorten `Keten` en `Berichtenformaat` kennen geen meldingen. `ketenverzender.ts` wel: het importeert de doelen, de
  kalender en de aanleidingen van de retourtaak uit `wmo-melding`.
- [F] De iJw vraagt de gezagsdrager als relatie (B-061 OP001, OP002) met een adres of telefoonnummer (OP130).
- [F] Een toewijzingsnummer is uniek per gemeente per wettelijk domein (B-061 TR332).
- [F] Proef op 2026-12-22 met onze XML-code en de XSD's van iJw 3.2.0, met verzonnen gegevens: een JW301 met de ouder als
  relatie is geldig, met een adres en ook met alleen een telefoonnummer. **Zonder relatie, en met een relatie zonder
  contactgegeven, is het bericht óók geldig.** Een productcategorie van de Wmo wordt geweigerd.
- [F] De XSD's van iJw 3.2.0 staan in de openbare repository van het Zorginstituut (B-062). [Q] Of we ze mogen
  verspreiden, zeggen ze niet; bij iWmo is dat dezelfde vraag (B-055, ADR-0039).

## Opties

### 1. Eén verzendproces of twee?

#### Optie 1A: het proces wordt een gedeelde module `berichtenverkeer`, in een eigen PR (J7)
Wachtrij aflopen, aanbieden, pogingen, retour koppelen en de retourtermijn staan in de module. Een domein levert per bericht: de
opslag, het formaat, de toets vlak voor het verzenden, en wat er gebeurt bij afkeur of uitblijven.
- Voor: "niet dubbel verzenden" staat op één plek, met één testset voor beide. [P]
- Tegen: verbouwt werkende Wmo-code. Daarom zonder ander gedrag, en met ongewijzigde Wmo-tests. [F]

#### Optie 1B: een eigen verzender voor Jeugd, als kopie
- Voor: raakt de Wmo niet. [F]
- Tegen: ruim driehonderd regels dubbel, juist waar fouten duur zijn. Het bewijst ook geen hergebruik. [F]

#### Optie 1C: Jeugd gebruikt de module `wmo-aanvraag`
- Tegen: dat verbiedt ADR-0042. [F]

### 2. Eén wachtrij of twee?

#### Optie 2A: eigen tabellen per domein, één proces dat ze na elkaar afloopt
- Voor: de domeinen blijven gescheiden, met eigen nummerreeksen. [P]
- Tegen: de databaserol `ketenverzender_<gemeente>` leest beide. Dat is een systeemactor zonder scherm. [F]

#### Optie 2B: één tabel met een kolom `domein`
- Voor: één query. [P]
- Tegen: verwijzingen naar twee soorten toewijzingen in één tabel, en een migratie van bestaande rijen. [F]

### 3. Waar komen de XSD's vandaan?

#### Optie 3A: zoals bij iWmo: ophalen met een script dat de sha256 per bestand toetst, buiten de repository
- Voor: dezelfde keuze als ADR-0039, zonder nieuwe afhankelijkheid. [F]
- Tegen: nog een bron die bereikbaar moet zijn bij het bouwen. [F]

#### Optie 3B: in de repository
- Tegen: de vraag over verspreiden is open. [Q]

## Besluit

**1A, 2A en 3A.** Akkoord van Matthijs op 2026-12-22.

- J7 haalt het proces uit `wmo-aanvraag`, nadat Jeugd een besluit kan nemen en voordat het een bericht verstuurt. Moet een
  verwachting in een Wmo-test veranderen, dan stop ik en leg ik 1B voor.
- J8 voegt de adapter voor iJw toe. Onze eigen controle weigert een JW301 zonder gezagsdrager of zonder contactgegeven, want de
  XSD doet dat niet.
- De toets vlak voor het verzenden is voor de Wmo altijd ja en voor Jeugd R-039. Is het antwoord nee, dan is er geen poging
  gedaan: het bericht blijft klaarstaan en de consulent krijgt een taak.
- De taak noemt een reden uit een vaste lijst (R-044; akkoord Matthijs, 2026-12-22).
- Al bij het **aanbieden** van het besluit toetst de API of er een geldige JW301 te maken is, met dezelfde code als bij het
  verzenden. Mist er iets, dan weigert ze met wat er mist, en lost de consulent het op vóór het besluit (akkoord Matthijs,
  2026-12-22). De toets bij het verzenden blijft, want gegevens kunnen intussen veranderen.
- Een JW301 en een JW302 horen bij het dossier en volgen de termijn van de zaak (R-046; akkoord Matthijs, 2026-12-22).
- De keten blijft nagebootst in het proces zelf (ADR-0038, optie 5A). Er gaat niets naar buiten.

## Gevolgen

- Positief: een derde domein met berichtenverkeer levert een opslag en een formaat.
- Positief: de regel tegen dubbel verzenden wordt voor beide domeinen op dezelfde manier getoetst.
- Negatief: een fout in de gedeelde module raakt beide domeinen. Een ronde die bij één domein faalt, mag de andere niet
  tegenhouden; daar komt een test voor.
- Negatief: twee rondes kunnen elkaar inhalen. Een test met twee verzendrondes tegelijk toont dat een bericht één keer weggaat.
- Negatief: de API vraagt bij het aanbieden de BRP naar kind en ouder. Zwijgt die, dan kan aanbieden even niet.
- Negatief: de API leest bij de start ook de XSD's van iJw en start niet zonder.
- Omkeerbaarheid: J7 is één PR zonder migratie en dus met een revert terug te draaien. De tabellen van J8 zijn van Jeugd alleen.

## Uitgewerkt in J7 (2026-12-22)

- [F] De module heet `apps/api/src/berichtenverkeer/`. `application/verzendproces.ts` heeft de ronde, `application/keten.ts` de poort
  naar de keten, `application/berichtenformaat.ts` het lezen van een retourbericht en `domain/` de pogingen, de retourtermijn en
  het retourbericht. De module importeert van geen enkel domein iets; `apps/api/src/domeingrenzen.test.ts` toetst dat.
- [F] Een domein levert een `Verzenddomein`: de wachtrij, de keten, het formaat, het doel, de naam in de audit, de taak en zo
  nodig de toets vlak voor het verzenden. Voor de Wmo is dat `apps/api/src/wmo-aanvraag/application/ketenverzender.ts`, van 321 naar
  ongeveer 60 regels. De Wmo levert geen toets: haar berichten mogen altijd weg.
- [F] Mag een bericht van zijn domein niet weg, dan telt de ronde het als `tegengehouden`: geen aanbieding, geen poging en geen
  verstrekking in de audit. Het domein maakt zelf de taak met de reden. Vroeg de toets iets over personen, dan schrijft het domein
  daar elke keer een auditregel van, ook zonder nieuwe taak (ADR-0043, 2026-12-23).
- [F] In de bestaande tests van de Wmo veranderden alleen de paden van imports, geen verwachting. Dat was de voorwaarde voor 1A.
- [F] Een ronde loopt de domeinen na elkaar af (`application/langs-domeinen.ts`). Faalt er een, dan gaan de berichten van het andere
  toch weg en faalt de ronde daarna alsnog. Getoetst met twee verzonnen domeinen; de kennisgever doet het net zo.
- [F] Twee verzendrondes tegelijk tegen een echte database: het bericht gaat één keer weg. De test faalt als het slot, of de toets binnen
  het slot, wordt weggehaald.
- [P] De XML-code en de toets tegen de XSD staan nog bij de Wmo. Ze verhuizen in J8, als iJw ze voor het eerst gebruikt.

## Uitgewerkt in J8 (2026-12-22)

- [F] De XML-code en de toets tegen de XSD staan nu in `apps/api/src/berichtenverkeer/adapters/istandaard/`, en de nagebootste keten in
  `adapters/keten/`. Per domein blijft over wat de standaard zelf anders wil: `wmo-aanvraag/adapters/iwmo/` en `jeugd/adapters/ijw/`.
- [F] Jeugd heeft eigen tabellen voor toewijzing, berichten, pogingen, retourberichten en taken, en twee eigen reeksen (migratie 0052).
  Bij een herstel uit een back-up gaan die reeksen nooit terug, net als bij de Wmo (`scripts/ci/test-herstel-schema.sh`).
- [F] `scripts/ci/ijw-xsd.sh` haalt de XSD's van iJw 3.2 op (B-062) en toetst elk bestand op zijn checksum.
- [F] Eén proces verzendt voor beide domeinen, met één databaserol per gemeente. Van een gezin leest die rol alleen de view
  `jeugdbericht_te_verzenden`: wie de ouder en het kind zijn, en alleen zolang het bericht nog niet is aangenomen.
  Tot 2026-12-23 klopte dat niet voor het bericht zelf; zie "Aanvulling 2026-12-23".
- [F] Het proces start niet zonder `GEZAGSBRON=nagebootst`, want het toetst het gezag vlak voor elke poging. De instelling bestond al; in
  compose en het cluster hoeft er niets bij.
- [F] De proef bij het aanbieden, het bericht bij het bekendmaken en het opnieuw versturen gebruiken dezelfde code
  (`toewijzingsberichten.ts`).
- [P] De proef weigert het aanbieden, het bekendmaken niet: is er intussen iets veranderd, dan staat het besluit en krijgt de consulent
  een taak.
- [P] De nagebootste keten kent geen dubbelen en keurt goed tenzij een aanwijzing iets anders zegt, zoals bij de Wmo.

## Aanvulling 2026-12-23: de verzender leest de JW301 alleen tot de aanname

- [F] Migratie 0052 gaf de verzender de hele tabel `jeugduitgaandbericht`. Daar staat ook de JW301 in, met BSN, naam, geboortedatum en
  adres van het kind, en die bleef leesbaar na de aanname (#545, punt 2).
- [P] Besloten door Matthijs op 2026-12-23: de verzender leest het bericht tot de aanbieder het heeft, en daarna niet meer. Niet gekozen: tot
  het antwoord er is, want blijft het antwoord uit, dan blijft het bericht leesbaar.
- [F] Migratie 0055: de inhoud staat voor de verzender alleen in de view `jeugdberichtinhoud_te_verzenden`, en die is leeg na de aanname. Van
  de tabel leest hij alleen de kolommen zonder inhoud; een retourbericht hoort daarmee bij het juiste bericht.
- [F] Het verzendproces leest de inhoud pas als het bericht weg mag. Een bericht dat het domein tegenhoudt, leest het niet.
- [F] De nagebootste keten maakte haar retourbericht uit de JW301. Voor Jeugd krijgt ze nu alleen de header: de gemeentecode, de AGB-code
  van de aanbieder, de identificatie en de dagtekening. Een echte keten heeft dat niet nodig.
- [F] Voor de Wmo verandert er niets: ADR-0038 (optie 4A) geeft de verzender daar de hele wachtrij.

## Aanvulling 2026-12-24: een wachtend bericht intrekken

- Besloten door Matthijs op 2026-12-24 (AUD-027 en AUD-028).
- [F] Bleef het gezag weg, dan wachtte het bericht voor altijd. De taak en het dossier bleven open, en er was geen handeling om verder te gaan.
  Sloot de consulent een andere taak over de toewijzing af, dan stond nergens of het kind hulp kreeg.
- [P] De consulent trekt een wachtend bericht in door de toewijzing zelf af te ronden, met een uitkomst en een toelichting. Bij elke andere taak
  over de toewijzing legt hij dezelfde twee vast.
- [P] Dit staat bij de afsluiting van de taak (`jeugdtaakafsluiting`, migratie 0071), niet in een eigen tabel. Het is één handeling van de
  consulent, en back-up, herstel en bewaren lopen zo vanzelf mee. Een ingetrokken bericht blijft staan met zijn inhoud: het hoort bij het dossier.
- [F] De twee views van de verzender laten een ingetrokken bericht weg. De verzender leest dus ook de inhoud en de BSN's niet meer, en vraagt de
  gezagsbron er niets meer over.
- [F] Samenloop: intrekken neemt hetzelfde slot op het bericht als de verzender, en kijkt pas daarna of het bericht is aangenomen. Getoetst met een
  verzender die midden in een poging zit. Hij wacht dan tot de verzender klaar is.
- [P] Niet gekozen: het bericht opnieuw maken met een andere gezagsdrager. Hoe dat volgens de standaard moet, is een vraag voor de servicedesk
  iStandaarden.
- [A] Herstelt de beheerder een back-up van vóór het intrekken, dan is het bericht weer klaargezet, net als elke andere handeling van na de
  back-up. De verzender biedt het dan alsnog aan als het gezag klopt.

## Aanvulling 2026-12-24: een poging staat vast voordat het bericht weggaat

- Besloten door Matthijs op 2026-12-24 (AUD-044), voor de Wmo en Jeugd. Het verandert ook stap C4 van ADR-0038.
- [F] De verzender bood het bericht aan en schreef daarna de poging en de auditregel, in dezelfde transactie. Viel de database daartussen weg,
  dan had de aanbieder het bericht en stond er bij de gemeente niets: geen poging en geen auditregel. De volgende ronde stuurde het nog eens.
- [P] Nu zijn het twee transacties. De eerste toetst of het bericht weg mag en legt de poging vast met de uitkomst `onbekend` en de auditregel
  `verstrekken aan aanbieder begonnen`. De tweede biedt het bericht aan en legt de uitkomst vast.
- [P] De tweede transactie wacht op het slot in plaats van het bericht over te slaan. Is de poging intussen niet meer de laatste, dan doet ze
  niets. Trok de consulent van Jeugd het bericht intussen in, dan gaat het niet weg en krijgt de poging de uitkomst `transportfout`.
- [P] Een poging zonder uitkomst telt voor de wachttijd als elke andere. Daarna gaat hetzelfde bericht opnieuw, met dezelfde identificatie.
- [F] Migratie 0072 geeft de verzender één extra recht: van een poging de uitkomst wijzigen. Een trigger laat dat één keer toe, en alleen van
  `onbekend` naar `aangenomen` of `transportfout`, voor elke rol. De migratie gaat niet terug zolang er een poging zonder uitkomst staat.
- [F] Getoetst met een verbinding die postgres echt afbreekt, vlak nadat de nagebootste keten het bericht aannam, voor beide domeinen.
- [P] Niet gekozen: een eigen tabel voor het begin van een poging. Dan staat één poging op twee plekken, en back-up, herstel en vernietigen
  krijgen er een tabel bij.
- [P] Niet gekozen: na een onbekende uitkomst niet opnieuw versturen en de consulent laten bellen. Kwam het bericht niet aan, dan wacht de hulp.
- [Q] Wat een echte keten antwoordt op een bericht dat zij al aannam, en hoe je bij haar nagaat of een bericht aankwam. Servicedesk
  iStandaarden.

## Aanvulling 2027-01-02: berichten ontvangen, en iPgb als derde formaat

- Status: besloten. Akkoord van Matthijs op 2027-01-02 (ADR-0058, ADR-0059 en ADR-0060).
- [F] Tot nu toe kwam er alleen iets binnen waar het platform zelf om vroeg: het retourbericht. Een JW315 komt ongevraagd.
- **Ontvangen** wordt een tweede deel van de ronde, naast aanbieden en navragen. De poort `Keten` krijgt twee handelingen erbij: wachtende berichten ophalen, en melden dat een bericht
  is bewaard. Pas na dat melden is het bij de keten weg. Valt het proces ertussen uit, dan komt hetzelfde bericht nog eens, en herkent het systeem het (R-110). [P]
- Een domein dat niets ontvangt, zoals de Wmo nu, levert dat deel niet. Aan zijn berichten verandert niets.
- **De wachtrij van Jeugd** kent naast de JW301 ook de JW316 (retour op een verzoek) en de JW319 (antwoord op een verzoek), elk met een eigen koppeling. Op een JW316 komt geen
  retourbericht. Op een JW319 wel: de JW320, met dezelfde termijn en taken als de JW302 (R-045).
- **De gezagsdrager in de JW301** mag ontbreken als de aanbieder in het verzoek zei dat hij hem al kent (B-061 OP002x1 [F]), en bij spoed als het gezag nog niet vaststaat [P]. In
  elk ander geval blijft onze eigen controle hem eisen.
- **iPgb** wordt het derde formaat, met een eigen `Verzenddomein` voor de SVB. De toets vlak voor het verzenden is die van R-039, want de ouder staat als vertegenwoordiger in
  het bericht.
- De XSD's komen via een script met een vaste checksum per bestand (B-062, B-132), zoals in optie 3A.
- Nadeel: een fout in de gedeelde ronde raakt nu ook het ontvangen. De regel "een domein dat faalt, houdt de andere niet tegen" geldt daarom ook per deel van de ronde.
- [Q] Servicedesk iStandaarden: hoe bevestigt de gemeente in de echte keten dat ze een bericht heeft, en hoelang blijft het daar anders staan?

## Open punten

- [Q] Bij gezamenlijk gezag: één gezagsdrager als relatie of beide? Servicedesk iStandaarden.
- [Q] Welk nummer hoort bij een relatie in de JW301? Nu `1`, geen BSN. Servicedesk iStandaarden.
- [Q] Is B-024 art. 7.4.0 genoeg grondslag om gegevens van kind en ouder te verstrekken? Privacy officer (vraag 4 in het plan). Blokkeert
  echt berichtenverkeer, niet de nagebootste keten.
