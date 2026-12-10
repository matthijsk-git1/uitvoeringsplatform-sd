# Plan: stap 8 en 9 (aanvraag, besluit, beschikking en ketenbericht)

- Datum: 2026-12-10
- **Status: besloten** (2026-12-10). Matthijs gaf akkoord op het plan en alle voorstellen erin ("Akkoord op het plan
  en alle voorstellen in het plan"), gelezen als het voorstel [P] bij elke vraag en als akkoord op de aannames. Het
  antwoord per vraag staat onder "Besluit van 2026-12-10". Er is nog niets gebouwd; de ADR's 0037 tot en met 0039
  zijn nog niet geschreven en vragen elk een eigen akkoord.
- Onderzochte commit: `7c3d6db` (`main` na #435).
- Hoort bij `plan-vervolg-in-sporen.md` ("[P] Na golf 3 een stand in `docs/reviews/`, en dan het plan voor stap 8 en
  9") en bij `docs/reviews/2026-12-09-stand-na-golf-3.md` ("Volgende stap"). De besluiten staan in
  `docs/context/wmo-aanvraag/besluiten-briefing-e.md` (2026-12-09); dit plan herhaalt ze niet, maar verwijst ernaar
  als "besluit 1" tot en met "besluit 11" en "K1" tot en met "K9".
- Opgesteld in een cloudcontainer zonder Docker en zonder kubectl; gelezen uit de repository, niets gedraaid.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Waarom

[F] De walking skeleton (`flows-walking-skeleton.md`) loopt nu tot en met stap 7: melden, koppelen, verdelen,
voorbereiden, verslag, documenten en de termijnen. Stap 8 (de consulent bereidt een besluit voor, het systeem maakt
een conceptbeschikking) en stap 9 (één ketenbericht naar een gesimuleerde aanbieder) hebben nog de status "voorstel".
De context `wmo-melding` sluit aanvraag, besluit, beschikking en ketenberichten uit; `wmo-aanvraag` is daarvoor de
eigen context (besluit 7 in `plan-vervolg-in-sporen.md`).

[F] Sinds 2026-12-09 liggen de besluiten over briefing E er. Er zijn nog geen regel-ID's, geen golden cases en geen
ADR's voor stap 8 en 9. Dit plan zet die drie eerst, en daarna de bouw in stappen van één pull request.

## Besluit van 2026-12-10

[F] Akkoord van Matthijs op 2026-12-10: "Akkoord op het plan en alle voorstellen in het plan". Per vraag:

| Vraag | Antwoord |
| --- | --- |
| PL1 | A: doorlopende nummers, R-025 tot en met R-033, in een eigen `wmo-aanvraag/regels.md`; de test weigert een dubbel nummer |
| PL2 | A: één aanvraag per melding, voor één voorziening; een tweede wordt geweigerd met `409` |
| PL3 | A: de inwoner kiest uit de synthetische lijst van de gemeente |
| PL4 | A: een nieuw doel `besluit nemen` voor de besluitvormer; toegang op rol en doel, zonder toewijzing |
| PL5 | B: geen extra regel; alleen de rollen bepalen wie vaststelt. De [Q] voor het klantpanel blijft |
| PL6 | A: een scherm Besluiten (`/besluiten`, `GET /besluiten`) |
| PL7 | A: een eigen module `apps/api/src/wmo-aanvraag/` |
| PL8 | A: een eigen proces zoals de kennisgever, met de keten als adapter; vast te leggen in ADR-0038 |
| PL9 | A: eerst de documenten, dan stap 8, dan stap 9 |
| Aannames | Alle onder "Aannames om te bevestigen" gaan zo de regels in |

## Wat besloten is en dit plan stuurt

Alles [F], uit `besluiten-briefing-e.md`:

- Een eigen handeling `aanvragen` in het portaal, en de consulent registreert een aanvraag die op een andere weg
  binnenkwam (besluit 1). Alleen als R-016 "aanvragen mogelijk" zegt (besluit 2).
- De beslistermijn: aanvraagdatum is dag 0, het einde dag 14, verschoven volgens de Atw; geen opschorting, geen
  dwangsom (besluit 3).
- **In stap 8 alleen toekennen.** Afwijzen is een eigen stap, met de zienswijze en de herhaalde aanvraag (besluit 7
  en 10).
- De melding gaat naar `afgerond` zodra de beschikking is bekendgemaakt. **Afronden op "ziet af" wordt nog niet
  gebouwd** (besluit 4).
- Toetsen per gemeente: Vlietdorp `altijd`, Heuvelstad `nooit`. De toetser is nooit wie voorbereidde (besluit 5).
- **De besluitvormers zijn Tara (Vlietdorp, ook toetser) en Hanna (Heuvelstad).** Geen nieuwe testgebruikers
  (besluit 6).
- Eén handeling `vaststellen en bekendmaken`; zonder instemming met het portaal `422` (besluit 9).
- De systeemactor stuurt de toewijzing na bekendmaking, met het doel `levering door aanbieder` (K1). Echte XML volgens
  de XSD van iWmo 3.2; de keten is nagebootst (K5). Alleen natura (K7), één eerste toewijzing (K9).

## Wat er al ligt

Alles [F], nagelezen op `7c3d6db`.

- **R-016** (`regels.md` in `wmo-melding`) rekent uit of aanvragen mogelijk is, met de reden; `aanvragenMogelijk` in
  `apps/api/src/wmo-melding/domain/reactie.ts`. "Mijn zaak" in het portaal toont het. Er ontstaat geen aanvraag.
- **R-015**: de reactie "wil aanvragen" bestaat en blijft een wens (besluit 1).
- **R-004**: de status `afgerond` bestaat en is definitief; de overgang ernaartoe is niet gebouwd ([Q] in de regel).
- **R-002, R-003**: termijnstatus en sortering voor de onderzoekstermijn, met de groep `onderzoek uitgevoerd`
  onderaan (besluit 9 van het sporenplan, GC-124 en GC-125).
- **R-001** met de feestdagentabel (`domain/feestdagen.ts`, `feestdagen.md`, 2028 erbij) en de peildatum (ADR-0015).
- **R-005**: de doelen `besluit voorbereiden` (consulent) en `levering door aanbieder` (bij geen rol) bestaan in
  `domain/doel.ts`. `besluit toetsen` bestaat niet. De systeemactor heeft `persoon koppelen`, `werk verdelen` en
  `kennisgeving sturen` (`rol-doel.ts`).
- **Realms:** de rollen `consulent`, `teamleider`, `beheerder` en `inwoner`. Tara en Hanna hebben alleen
  `teamleider`. `token-controle.ts` weigert combinaties met `inwoner` en met `beheerder`.
- **Berichten** (R-021, ADR-0031): de soorten `ontvangstbevestiging`, `voorkeur opnieuw instellen` en `verslag`; de
  kennisgever stuurt per soort een mail. De instemming met het portaal staat bij de melding (ADR-0028).
- **Taken** (ADR-0029): de soorten `mogelijke dubbele persoon`, `overdracht` en `correctieverzoek`; de eigenaar wordt
  afgeleid uit de toewijzing. Mijn taken (`GET /taken`, W7) toont ze.
- **Het verslag** heeft zeven onderwerpen met vrije tekst (R-012). Het heeft geen gestructureerde lijst van
  uitkomsten of voorzieningen. Zie PL3.
- **De audit** kent de actortypen `medewerker`, `persoon`, `systeem`, `inlog` en `beheer`; "wie zag mijn gegevens"
  (R-024, ADR-0036) leidt de lijst af uit de audit, met `DOEL_TEKST` per doel.
- **Migraties** tot en met `0028`; **ADR's** tot en met `0036`; **regels** tot en met R-024; **golden cases** tot en
  met GC-128. Het volgende vrije lesnummer staat in `docs/lessen/`.
- **Tests die op één context rekenen:** `apps/api/src/regel-ids.test.ts` leest alleen `docs/context/wmo-melding/`, en
  `voorbeeldcasussen-dekking.test.ts` alleen `docs/context/wmo-melding/golden-cases/`.
- **Geen XML- of XSD-bibliotheek** in een `package.json`. Geen module voor een aanvraag in `apps/api/src/`.
- **De bronnen** B-040 tot en met B-047 (iWmo), B-050 en B-051 staan in het bronregister; de wetteksten zijn gelezen
  op 2026-12-05 (`bronnen-briefing-e.md`, `bronnen-briefing-e-ketenbericht.md`).

## Wat er komt (samengevat)

[P] Bij de voorstellen hieronder:

- In het portaal: de knop Aanvragen bij "mijn zaak", een bevestiging als bericht, en later de beschikking als bericht
  met een kennisgeving.
- In de werkplek: een aanvraag registreren, het besluit voorbereiden (W6) met een conceptbeschikking uit een vast
  sjabloon, toetsen (Vlietdorp) en vaststellen en bekendmaken. De uiterste datum in de werkvoorraad toont de termijn
  die loopt.
- Twee nieuwe rollen (`toetser`, `besluitvormer`), en per gemeente de instelling voor de toets en de verwijzing naar
  het synthetische mandaatbesluit.
- Na bekendmaking: de systeemactor maakt één toewijzing, zet een WMO301 in een uitgaande wachtrij, en verwerkt de
  WMO302 van een nagebootste keten. Een uitgebleven of afkeurend retourbericht wordt een taak.
- Negen nieuwe regels, wijzigingen in zes bestaande, drie ADR's, twee dreigingsmodellen en twee
  concept-specificaties.

## De regels (voorstel voor de indeling)

[P] Een eigen `docs/context/wmo-aanvraag/regels.md`, met doorlopende nummers (PL1). De tekst van elke regel komt in
stap A2, uit de besluiten; hier alleen de indeling. Elke regel noemt zijn bron: wat de wet eist met een `B-`bron, de
rest als eigen productregel [P].

| Regel | Onderwerp | Uit | Belangrijkste bron |
| --- | --- | --- | --- |
| R-025 | De aanvraag: aanvragen in het portaal, registreren door de consulent, de aanvraagdatum, de ontvangstbevestiging, alleen als R-016 het toelaat | Besluit 1 en 2 | B-007 art. 1:3 lid 3, 2:17, 2:20, 4:2; B-001 art. 2.3.2 lid 9 |
| R-026 | De beslistermijn: dag 0, dag 14, de Atw, geen opschorting; binnen de termijn is afgeleid | Besluit 3 | B-001 art. 2.3.5 lid 2; B-006 art. 1 en 4 |
| R-027 | De beslistermijn in werkvoorraad en teamwerkvoorraad: de lopende termijn, de grenzen, de sortering | Besluit 8 | Eigen productregel [P] |
| R-028 | Besluit voorbereiden: de conceptbeschikking, de verplichte delen, de voorziening uit de lijst, alleen toekennen | Besluit 7 | B-007 art. 3:45, 3:46, 3:47, 6:7, 10:10 |
| R-029 | Toetsen: per gemeente altijd of nooit, nooit de voorbereider, goedkeuren of terugsturen, wat de toetser ziet | Besluit 5 | Eigen productregel [P]; I-004 als praktijk |
| R-030 | Vaststellen en bekendmaken: wie het mandaat heeft, de instemming, de dagtekening, het bericht, `afgerond` | Besluit 4, 6 en 9 | B-007 art. 2:8, 3:40, 10:3, 10:10 |
| R-031 | De toewijzing naar de aanbieder: wanneer, wat erin gaat, alleen natura, één toewijzing per toekenning, "niet via het berichtenverkeer" | K1, K6, K7, K8, K9 | B-001 art. 5.2.1; B-002 |
| R-032 | Het retourbericht: drie werkdagen, uitblijven of afkeur wordt een taak | K2, K3 | B-002 OP090, IV028 |
| R-033 | Opnieuw versturen zonder dubbel bericht | K4 | B-002 TR056, IV066, OP087 |

[P] Wijzigingen in bestaande regels in `wmo-melding/regels.md`, elk in de pull request van de bouwstap die het
gedrag verandert:

- **R-002 en R-003:** verwijzen naar R-027 voor een melding met een aanvraag.
- **R-004:** de overgang naar `afgerond` bij bekendmaken; de [Q] over "ziet af" blijft staan (besluit 4).
- **R-005:** de doelen `besluit toetsen` en, bij PL4, `besluit nemen`; de rollen `toetser` en `besluitvormer`;
  `levering door aanbieder` bij de systeemactor (raakt P6: eerst ADR-0038).
- **R-016:** "de aanvraag zelf hoort bij briefing E" wordt een verwijzing naar R-025.
- **R-021:** de berichtsoorten voor de ontvangstbevestiging van de aanvraag en voor de beschikking.
- **R-024:** de nieuwe doelen in `DOEL_TEKST`, en de verstrekking aan de aanbieder als "automatisch" (K6).

[A] Geldigheid: de regels gaan in op de dag dat ze gebouwd zijn; de wettelijke delen gelden zoals de wet nu luidt.
Stap A1 leest Wmo, Awb en Atw opnieuw, ook de tekst per 2027-01-01 (de [Q] onder "Overkoepelend" in de besluiten).

## De concept-cases

[P] Concepten van Claude Code met een voorlopig nummer (`V-E<n>` voor stap 8, `V-K<n>` voor stap 9) in
`docs/context/wmo-aanvraag/wacht-op-plan/`, in het formaat van `golden-cases/README.md`. Matthijs beoordeelt ze, zet
ze op zijn naam en verplaatst ze naar `docs/context/wmo-aanvraag/golden-cases/` (alleen-lezen voor een agent); ze
krijgen dan een GC-nummer vanaf GC-129. De datums worden in stap A3 uitgerekend en met een test nagelopen; hier staat
alleen wat elke case toetst.

| Concept | Wat de case toetst | Regel |
| --- | --- | --- |
| V-E1 | De inwoner vraagt aan na een verstrekt verslag: aanvraagdatum, bevestiging als bericht, auditregel | R-025 |
| V-E2 | Aanvragen kort na middernacht Nederlandse tijd: de kalenderdag in Nederland telt (zoals GC-036) | R-025 |
| V-E3 | Aanvragen vóór het onderzoek en binnen de onderzoekstermijn: geweigerd, met `aanvragen geweigerd` | R-025, R-016 |
| V-E4 | Aanvragen nadat de onderzoekstermijn voorbij is zonder verslag: mag, de beslistermijn loopt vanaf de aanvraag | R-025, R-016, R-026 |
| V-E5 | De consulent registreert een aanvraag van een eerdere dag: de dag van ontvangst telt | R-025 |
| V-E6 | Registreren met een dag in de toekomst: geweigerd | R-025 |
| V-E7 | Een tweede aanvraag bij dezelfde melding: geweigerd (hangt af van PL2) | R-025 |
| V-E8 | Een andere inwoner, of de melder namens, vraagt aan: geweigerd | R-025 |
| V-E9 | Beslistermijn bij een aanvraag op een gewone maandag | R-026 |
| V-E10 | Het einde valt op een zaterdag of zondag: verschoven | R-026 |
| V-E11 | Het einde valt op eerste kerstdag 2026 of op nieuwjaarsdag 2027: verschoven | R-026 |
| V-E12 | Het einde valt op Goede Vrijdag of 5 mei: per dag wat de Atw zegt | R-026 |
| V-E13 | De termijnstatus van de beslistermijn op de grenzen: meer dan 5, 5, 1, 0 en -1 dag | R-027 |
| V-E14 | Een melding met een aanvraag komt in de werkvoorraad omhoog uit de groep `onderzoek uitgevoerd` | R-027, R-003 |
| V-E15 | De teamleider ziet de beslistermijn in de teamwerkvoorraad, zonder inhoud | R-027 |
| V-E16 | Voorbereiden in Vlietdorp: het concept gaat naar de toets; vaststellen vóór de toets wordt geweigerd | R-028, R-029 |
| V-E17 | Voorbereiden in Heuvelstad: geen toets, Hanna stelt vast | R-028, R-030 |
| V-E18 | Een conceptbeschikking zonder motivering: vaststellen geweigerd | R-028 |
| V-E19 | De voorbereider toetst de eigen zaak: geweigerd (hangt af van PL5) | R-029 |
| V-E20 | De toetser stuurt terug met een reden; de consulent past aan en biedt opnieuw aan | R-029 |
| V-E21 | Terugsturen zonder reden: geweigerd | R-029 |
| V-E22 | Wat de toetser ziet: aanvraag, verslag en concept, geen documenten; een auditregel met `besluit toetsen` | R-029, R-005 |
| V-E23 | Vaststellen en bekendmaken: dagtekening, bericht voor de inwoner, melding `afgerond`, uit de werkvoorraad | R-030, R-004 |
| V-E24 | Zonder instemming met het portaal: vaststellen geweigerd, de beslistermijn loopt door | R-030 |
| V-E25 | Een consulent of teamleider zonder de rol stelt vast: geweigerd | R-030 |
| V-E26 | Bekendmaken op de laatste dag en op de dag erna: binnen of buiten de termijn, afgeleid | R-026, R-030 |
| V-E27 | De inwoner leest de beschikking; een ander niet | R-030 |
| V-E28 | De ondertekening noemt de functie en het college, geen naam | R-030 |
| V-E29 | Na "ziet af" blijft de melding in de werkvoorraad met `onderzoek uitgevoerd` (besluit 4) | R-004 |
| V-K1 | Na bekendmaking in Vlietdorp: één toewijzing, één WMO301 in de wachtrij, een auditregel per verstrekking | R-031 |
| V-K2 | Vóór bekendmaking gaat er geen bericht uit | R-031 |
| V-K3 | "Niet via het berichtenverkeer" met een reden: geen bericht; zonder reden geweigerd | R-031 |
| V-K4 | Het bericht bevat de verplichte elementen en het product, niet het verslag of documenten | R-031 |
| V-K5 | Retourtermijn bij verzenden op maandag, op donderdag en vlak voor een feestdag | R-032 |
| V-K6 | Geen retourbericht na drie werkdagen: op de werkdag erna een taak voor de consulent van de zaak | R-032 |
| V-K7 | Een afkeurend retourbericht: een taak met de retourcode | R-032 |
| V-K8 | Een goedkeurend retourbericht: geen taak, een auditregel van de systeemactor | R-032 |
| V-K9 | Na herverdelen hoort de taak bij de nieuwe consulent | R-032 |
| V-K10 | Na een transportfout: hetzelfde bericht met dezelfde identificatie | R-033 |
| V-K11 | Na afkeur: een nieuw bericht met een nieuwe identificatie en hetzelfde toewijzingsnummer | R-033 |
| V-K12 | Twee keer tegelijk opnieuw versturen: één bericht | R-033 |
| V-K13 | De inwoner ziet de verstrekking in "wie zag mijn gegevens", als automatisch, met de aanbieder | R-031, R-024 |

[A] Elke case in `golden-cases/` van de nieuwe context krijgt een test met het GC-nummer vooraan;
`voorbeeldcasussen-dekking.test.ts` krijgt de tweede map erbij (stap A2).

## De ADR's

[P] Drie nieuwe ADR's, eerst als voorstel, met de skill `adr`. Niets wordt gebouwd voor Matthijs akkoord gaf op de
ADR die het raakt (CLAUDE.md: bij alles wat een ADR raakt eerst een plan en wachten op akkoord).

| ADR | Onderwerp | Wat erin beslist wordt | Uit |
| --- | --- | --- | --- |
| 0037 | Aanvraag en beschikking: een eigen context, de rollen `toetser` en `besluitvormer`, en de regel in de audit | De module en de tabellen (PL7); de aanvraag onveranderlijk; het concept, de toets en de vaststelling afleiden waar het kan (ADR-0029); autorisatie op rol en doel voor toetser en besluitvormer; de instelling per gemeente; de lock op de melding (ADR-0033); de nieuwe handelingen en objecttypen in de audit | Besluit 5, 6 en 11 |
| 0038 | De toewijzing door de systeemactor en de uitgaande wachtrij | `levering door aanbieder` bij de systeemactor (R-005, P6); de wachtrij in de gemeentedatabase, geschreven in de transactie van het bekendmaken; wie verstuurt (PL8); de identificatie en de unieke sleutels; de nagebootste keten als adapter | K1, K4 |
| 0039 | XML en XSD voor iWmo: de dependency | Welke bibliotheek de XML bouwt en tegen de XSD valideert; waar de XSD's staan en onder welke voorwaarden | K5 |

- [A] ADR-0038 en ADR-0039 zijn gesplitst omdat de dependency een eigen afweging is (CLAUDE.md: geen nieuwe
  dependency zonder ADR) en eerst onderzoek vraagt. De besluiten noemen ze samen; samenvoegen kan.
- [Q] Voor ADR-0039, nog niet onderzocht: welke bibliotheek in Node tegen een XSD valideert zonder dat het
  distroless-image een native bibliotheek nodig heeft. Dat onderzoek hoort bij de ADR, niet bij dit plan.
- [Q] De gebruiksvoorwaarden van iStandaarden lezen voordat een XSD in de repository komt (K5). Mag het niet, dan
  haalt een script de XSD's op bij het bouwen en testen, op een vaste checksum [P].
- [P] Aanvullingen op bestaande ADR's: ADR-0012 (grants op de nieuwe tabellen, en een rol voor de verzender bij
  PL8), ADR-0024 (de doelen), ADR-0029 (de taaksoort voor het retourbericht), ADR-0031 (de berichtsoorten) en
  ADR-0036 (de verstrekking aan de aanbieder).
- [P] Twee dreigingsmodellen: `docs/dreigingsmodel/besluit.md` en `docs/dreigingsmodel/ketenbericht.md`, in stap A4.

## Vragen aan Matthijs

Per vraag de opties en een voorstel [P]. Antwoorden kan per nummer, bijvoorbeeld "PL3: A".

### PL1: hoe nummeren de regels van de nieuwe context?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Doorlopend, R-025 tot en met R-033, in een eigen `wmo-aanvraag/regels.md` | Eén nummerreeks; code, tests en golden cases blijven één patroon (`R-\d{3}`) | Twee bestanden met één reeks: een nummer kan dubbel uitgegeven worden; `regel-ids.test.ts` moet beide lezen en dat bewaken |
| B | Een eigen reeks per context, bijvoorbeeld `RA-001` | Geen botsing tussen contexten | Een tweede patroon in de test, de code en elke verwijzing |

**Voorstel: A** [P], met de test die een dubbel nummer weigert.

### PL2: hoeveel aanvragen bij één melding, en hoeveel voorzieningen in één aanvraag?

[F] Besluit 1 spreekt van "de voorziening", enkelvoud. Geen besluit over een tweede aanvraag.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Eén aanvraag per melding, voor één voorziening; een tweede wordt geweigerd met `409` | De kleinste route van begin tot eind; één beslistermijn per zaak; past bij "na bekendmaken is de melding afgerond" | [A] In de praktijk vraagt iemand soms twee voorzieningen tegelijk aan; dat kan dan niet |
| B | Eén aanvraag per melding, met een of meer voorzieningen | Dichter bij de praktijk [A] | De beschikking en de toewijzing krijgen meer regels; K9 houdt het bij één toewijzing |

**Voorstel: A** [P]. De opslag van stap 9 is al per toewijzing (K9), dus B kan later.

### PL3: waaruit kiest de inwoner de voorziening?

[F] Besluit 1 zegt: "de inwoner kiest de voorziening uit de uitkomsten van het verslag". Het verslag heeft zeven
onderwerpen met vrije tekst en geen lijst van uitkomsten (R-012).

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | De inwoner kiest uit de korte synthetische lijst van de gemeente (dezelfde lijst als besluit 7 en K8) | Raakt het verslag niet; de aanvraag noemt "de gevraagde beschikking" (B-007 art. 4:2) | De inwoner kan iets vragen wat het verslag niet noemt; dat is toegestaan (GC-062), maar de consulent moet het dan zien |
| B | De consulent legt in het verslag vast welke voorzieningen uit de lijst passen; de inwoner kiest daaruit | Volgt het besluit letterlijk | Verandert R-012 en R-014 en het scherm van het verslag; een verslag van vóór de wijziging heeft de lijst niet; de inwoner die het oneens is, kan dan niets anders aanvragen |
| C | De inwoner kiest niets; hij vraagt "een maatwerkvoorziening" aan, de consulent kiest bij het voorbereiden | Het eenvoudigst | De aanvraag noemt de gevraagde beschikking dan niet concreet |

**Voorstel: A** [P]. Het voorbereidingsscherm toont wat is aangevraagd naast wat de consulent toekent.

### PL4: met welk doel en met welke toegang werkt de besluitvormer?

[F] Besluit 5 geeft de toetser het doel `besluit toetsen` en zegt wat hij ziet. Voor de besluitvormer is er geen doel
besloten. Elk doel hoort bij één rol (R-005, R-024).

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Een nieuw doel `besluit nemen`, met dezelfde grondslag als `besluit voorbereiden`; de besluitvormer ziet hetzelfde als de toetser | Eén doel per rol; de inwoner ziet in "wie zag mijn gegevens" wie waarvoor keek | Een derde doel rond het besluit |
| B | De besluitvormer gebruikt `besluit toetsen` | Geen nieuw doel | Breekt "elk doel hoort bij één rol"; in Heuvelstad, waar niet getoetst wordt, heet het dan toch toetsen |

**Voorstel: A** [P]. De grondslag is B-001 art. 5.1.1 lid 1 voor art. 2.3.5 [A: dezelfde lezing als bij
`besluit voorbereiden`]. Toegang op rol en doel, zonder toewijzing, zoals bij het contactmoment (ADR-0032).

### PL5: mag wie voorbereidde ook vaststellen, en mag de toetser ook vaststellen?

[F] Besluit 5: de toetser is nooit wie voorbereidde. Tara is in Vlietdorp toetser en besluitvormer; de besluiten
zeggen niet of zij dezelfde beschikking mag toetsen en vaststellen, en niet of een besluitvormer een zaak mag
vaststellen die hij zelf voorbereidde.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Wie voorbereidde stelt nooit vast (`422`, zoals bij de toets); toetsen en vaststellen door dezelfde persoon mag | In elke gemeente kijken twee mensen, ook in Heuvelstad; Tara kan in Vlietdorp beide doen, zoals besloten | In Heuvelstad is dat een vier-ogenregel die besluit 5 "nooit" noemde; geen bron verplicht het |
| B | Geen extra regel: alleen de rollen bepalen het | Volgt de besluiten letterlijk | Een consulent die ook besluitvormer is, kan dan alleen besluiten; in de testgegevens komt dat niet voor |

**Voorstel: B** [P], met een [Q] voor het klantpanel. De testgegevens geven Tara en Hanna geen rol `consulent`.

### PL6: waar vinden de toetser en de besluitvormer hun werk?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Eén scherm Besluiten (`/besluiten`, `GET /besluiten`): wat wacht op toetsen of vaststellen, met vaste velden zonder inhoud (zaaknummer, voorziening, uiterste datum), en een auditregel per getoonde zaak | Eén plek voor beide rollen; de teamwerkvoorraad blijft zoals ze is | Een negende scherm in de werkplek |
| B | In de teamwerkvoorraad, met een extra kolom | Geen nieuw scherm | Toetser en besluitvormer zijn een rol per gemeente, los van het team (T7); in de testgegevens zijn het toevallig teamleiders |

**Voorstel: A** [P].

### PL7: waar komt de code?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Een eigen module `apps/api/src/wmo-aanvraag/` met een eigen `domain/`, die de melding leest via wat `wmo-melding` aanbiedt | Volgt de eigen context in `docs/context/`; de domeinlaag van de melding groeit niet verder | De werkvoorraad en de status van de melding raken beide contexten; de grens moet in ADR-0037 scherp |
| B | Alles in `apps/api/src/wmo-melding/` | Geen grens te bewaken | De context sluit aanvraag en besluit uitdrukkelijk uit |

**Voorstel: A** [P]. De beslistermijn in de werkvoorraad (R-027) blijft een regel van de werkvoorraad en rekent met
een aanvraagdatum die de nieuwe module levert.

### PL8: wie verstuurt de toewijzing, en hoe is de keten nagebootst?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Een eigen proces naast de API, zoals de kennisgever (ADR-0031): leest de wachtrij per gemeente met een eigen databaserol, verstuurt, verwerkt het retourbericht en zet de taak. De keten is een adapter in dat proces, met gedrag per synthetische aanbieder (goedgekeurd, afgekeurd, technische fout, geen antwoord) | Een patroon dat er al is, met probe, afscherming en herstel; geen extra container | Een derde Deployment met het image van de API; een nieuwe rol per gemeente |
| B | Hetzelfde proces, met de keten als een eigen kleine HTTP-dienst in compose en het cluster | De XML gaat echt over de lijn | Een nieuw image, NetworkPolicies en scans voor iets wat alleen nabootst |
| C | De kennisgever doet het erbij | Geen nieuw proces | Mail en ketenbericht hebben een ander doel en een andere rol; een fout in het een houdt het ander op |

**Voorstel: A** [P], vast te leggen in ADR-0038.

### PL9: in welke volgorde, en hoeveel tegelijk?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Eerst alle documenten (fase A), dan stap 8 helemaal (fase B), dan stap 9 (fase C); ADR-0039 met het onderzoek naar de bibliotheek en de voorwaarden loopt tijdens fase B | Stap 9 bouwt op een bekendgemaakte beschikking die er dan is; één ding tegelijk in de gedeelde bestanden | Het ketenbericht komt het laatst |
| B | Fase B en C tegelijk in twee sporen, zoals de golven | Sneller klaar | Beide raken `rol-doel.ts`, de migraties, de taken en "wie zag mijn gegevens"; stap 9 heeft dan nog niets om op te bouwen |

**Voorstel: A** [P].

## Aannames om te bevestigen

Geen keuze met opties, wel iets wat Matthijs moet weten. Zonder bezwaar gaan ze zo de regels in.

- [A] De synthetische voorzieningen: twee per gemeente, bijvoorbeeld hulp bij het huishouden en begeleiding, in
  natura. De productcodes volgen uit K8 en de [Q] over de codelijst.
- [A] Bij het voorbereiden vult de consulent ook in wat de toewijzing nodig heeft: ingangsdatum, einddatum en
  omvang. [F] Een WMO301 bevat per product het toewijzingsnummer, het product, de ingangs- en einddatum en de omvang
  of het budget (B-002). Welke daarvan verplicht zijn, wordt in stap A1 nagelezen.
- [A] Stap 8 kent alleen de leveringsvorm natura. K7 zegt dat een besluit met een pgb geen WMO301 stuurt; een pgb
  toekennen vraagt eigen regels (B-001 art. 2.3.6) en is een eigen stap.
- [A] De toets gaat over het concept zoals het is aangeboden. Verandert de consulent het concept na het goedkeuren,
  dan vervalt de goedkeuring.
- [A] Een aanvraag intrekken hoort niet bij stap 8 (besluit 1: "een aanvraag niet zomaar").
- [A] De zin uit de flows "wil de consulent afwijken van de standaardroute, dan vraagt het systeem een motivering"
  vervalt in stap 8: de instelling is altijd of nooit (besluit 5).
- [A] De beschikking is een bericht in het portaal met de tekst uit het sjabloon, geen PDF in de objectopslag.
- [A] Tara krijgt naast `teamleider` de rollen `toetser` en `besluitvormer`, Hanna naast `teamleider` de rol
  `besluitvormer`. `token-controle.ts` weigert beide rollen samen met `inwoner` of `beheerder`.
- [A] De werkdagen voor het retourbericht (K2) en de beslistermijn gebruiken dezelfde feestdagentabel en dezelfde
  aanpak voor een jaar buiten de tabel (ADR-0015).

## Vragen voor anderen (niet voor Matthijs om te beantwoorden)

Uit de besluiten; dit plan bouwt met het besluit en houdt de vraag open.

- **Privacy officer:** wat de toetser ziet (besluit 5); namen op de beschikking (besluit 6); welke optionele
  gegevens naar de aanbieder mogen en de verstrekking in "wie zag mijn gegevens" (K6).
- **Klantpanel of Centric:** op welke kenmerken gemeenten laten toetsen (besluit 5); wie een afgekeurd bericht
  opvolgt (K3); of de voorbereider mag vaststellen (PL5).
- **Servicedesk iStandaarden:** wat een werkdag is (K2); de gebruiksvoorwaarden van de XSD's (K5); de codelijst
  (K8).

## Stappen voor de bouw

Eén pull request per stap, als draft geopend; `pnpm controle` groen bij elke stap en `pnpm controle:omgeving` bij
elke stap van fase B en C. Tests eerst. Nummers: ADR-0037 tot en met 0039, R-025 tot en met R-033, migraties vanaf
`0029` (wat het eerst op `main` komt, krijgt het eerstvolgende nummer).

### Fase A: documenten (na akkoord op dit plan)

1. **A1. Bronnen opnieuw lezen.** Wmo, Awb en Atw in de officiële tekst, ook per 2027-01-01; de verplichte elementen
   van de WMO301 (B-002); de voorwaarden van iStandaarden. Uitkomst in `bronnen-briefing-e.md`,
   `bronnen-briefing-e-ketenbericht.md` en het bronregister.
2. **A2. De regels.** `docs/context/wmo-aanvraag/regels.md` (R-025 tot en met R-033) en een woordenlijst;
   `regel-ids.test.ts` en `voorbeeldcasussen-dekking.test.ts` lezen ook de nieuwe context; de README van de context.
3. **A3. De concept-cases** in `docs/context/wmo-aanvraag/wacht-op-plan/`, met een README zoals bij `wmo-melding`.
4. **A4. De ADR's 0037, 0038 en 0039 als voorstel,** en de dreigingsmodellen `besluit.md` en `ketenbericht.md`.
5. **A5. Twee concept-specificaties** in `docs/ontwerp/concept-specificaties/`: `aanvragen-en-beschikken.feature` en
   `toewijzing-naar-aanbieder.feature`. Alleen Matthijs keurt goed en verplaatst.

Daarna wacht de bouw op Matthijs: akkoord op ADR-0037 voor fase B, op ADR-0038 en 0039 voor fase C, en de
concept-cases op zijn naam.

### Fase B: stap 8

1. **B1. Rollen, doelen en instellingen.** `doel.ts`, `rol-doel.ts` en hun tests; `token-controle.ts`; de realms met
   de rollen en Tara en Hanna; `controleer-realms.mjs` en een geval in `test-controles.sh`; de instelling voor de
   toets en de verwijzing naar het mandaatbesluit in de configuratie per gemeente; `scripts/lokaal.sh`; R-005.
2. **B2. Het domein van de termijn.** De aanvraagdatum, de beslistermijn, de termijnstatus en de sortering, zonder
   framework, met de unittests van V-E9 tot en met V-E15 en de test die 2026 en 2027 naloopt op Atw art. 2
   (besluit 3).
3. **B3. De migratie.** De tabellen voor aanvraag, conceptbeschikking, toets en vaststelling, met de grants voor de
   app-rol. Slaagt ook op een database uit een back-up en neemt geen eigen transactie (LES-0014);
   `test-herstel-schema.sh` en `oefen-herstel.sh`.
4. **B4. Aanvragen en registreren.** `POST /portaal/meldingen/:id/aanvraag` en de route voor de consulent; eerst de
   lock op de melding (ADR-0033), dan R-016, dan schrijven; de ontvangstbevestiging als bericht; de weigeringen met
   hun auditregel; integratietests met twee transacties tegelijk (LES-0015).
5. **B5. De werkvoorraad.** De lopende termijn met haar naam in werkvoorraad, teamwerkvoorraad en de zaak; R-002,
   R-003 en R-027.
6. **B6. Voorbereiden en toetsen.** Het sjabloon met de vaste blokken, de lijst met voorzieningen, het concept
   opslaan, aanbieden, goedkeuren en terugsturen; `GET /besluiten` (PL6).
7. **B7. Vaststellen en bekendmaken.** De toetsen (rol, toets, verplichte delen, instemming), de beschikking als
   bericht met een kennisgeving, de melding naar `afgerond` in dezelfde transactie; R-004 en R-021.
8. **B8. Het portaal.** Aanvragen bij "mijn zaak" met de bevestiging, en de beschikking lezen; componenttests,
   schermenboek en axe; `DOEL_TEKST` voor de nieuwe doelen (R-024).
9. **B9. De werkplek.** Een aanvraag registreren, het scherm Besluit voorbereiden (W6), het scherm Besluiten met
   toetsen en vaststellen; kop, doelbalk, schermenboek en axe.
10. **B10. De acceptatielaag en de demo.** DSL, drivers en stappen voor de goedgekeurde specificatie;
    `tests/scenarios.ts`; `docs/demo/werkplek-en-portaal.md`; de routes in `CLAUDE.md`.

### Fase C: stap 9

1. **C1. De dependency en de XML.** Na akkoord op ADR-0039: de bibliotheek, de XSD's volgens de voorwaarden, een
   WMO301 bouwen en valideren en een WMO302 lezen, in een adapter; de domeinlaag kent geen XML-bibliotheek.
2. **C2. De migratie.** De toewijzing, de uitgaande wachtrij en het retourbericht, met de unieke sleutels van K4; de
   grants voor de rol van de verzender; de aanbieder en de producten als synthetische configuratie per gemeente.
3. **C3. De toewijzing ontstaat.** Bij het bekendmaken, in dezelfde transactie: de systeemactor maakt de toewijzing
   en de rij in de wachtrij, met het doel `levering door aanbieder`; "niet via het berichtenverkeer" met een reden;
   R-005 en R-031.
4. **C4. De verzender en de nagebootste keten** (PL8): versturen, de vier antwoorden, het retourbericht verwerken;
   luistert op `error` van elke verbinding (LES-0012); een auditregel per verstrekking en per verwerkt retourbericht.
5. **C5. De termijn, de taak en opnieuw versturen.** De drie werkdagen, de taaksoort voor het retourbericht in mijn
   taken en de teamwerkvoorraad, opnieuw versturen als handeling; R-032 en R-033.
6. **C6. De schermen.** De status van het bericht in de zaak, de taak, opnieuw versturen; de verstrekking in "wie zag
   mijn gegevens" in het portaal.
7. **C7. Het cluster.** De Deployment van de verzender, de NetworkPolicies, `controleer-afscherming.sh`, de
   rooktest, back-up en herstel. Label `cluster` op de PR.
8. **C8. De acceptatielaag** voor `toewijzing-naar-aanbieder.feature`, en een stand in `docs/reviews/`.

## Gedeelde bestanden en nummers

- [P] Migraties: fase B krijgt `0029` (en zo nodig `0030`), fase C de volgende. Loopt er ander werk tegelijk, dan
  geldt de regel uit het sporenplan: wat het eerst op `main` komt, krijgt het eerstvolgende nummer.
- [P] `regels.md` van `wmo-melding`: alleen het blok van de regel die de stap verandert.
- [P] `tests/scenarios.ts`, `tests/dsl/`, `tests/stappen/` en de drivers: alleen in B10 en C8.
- [P] Het schermenboek: elke stap legt alleen de eigen schermen vast; de kop verandert in B9, dan alle schermen van
  de werkplek.

## Buiten dit plan

- Afwijzen, de zienswijze en de herhaalde aanvraag (besluit 7 en 10).
- Afronden op "ziet af" (besluit 4).
- Aanvragen namens een ander met een machtiging (besluit 1).
- Opschorten van de beslistermijn en de dwangsom (besluit 3).
- Bekendmaken per post (besluit 9).
- Een pgb (K7), wijzigen en intrekken van een toewijzing (K9), en aansluiten op VECOZO (K5).
- De eigen bijdrage en criteria uit een verordening (besluit 7, "Overkoepelend").
- Stap 10 van de flows (bewaren en vernietigen); de bronnen liggen in `bronnen-briefing-e-stap-10.md`.
