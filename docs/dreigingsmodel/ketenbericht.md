# Dreigingsmodel: de toewijzing naar de aanbieder

Stand 2026-12-12 (na stap C1 tot en met C6 van de bouw), bij ADR-0038 en ADR-0039 (beide besloten op 2026-12-10) en de regels R-031 tot en met R-033
(`docs/context/wmo-aanvraag/regels.md`). Gebouwd zijn stap C1 (de XML en de XSD), C2 (migratie 0032), C3 (de toewijzing bij het bekendmaken) C4 (de verzender en de nagebootste keten), C5 (de retourtermijn, de taak en opnieuw versturen) en C6 (de schermen: de stand van de toewijzing bij het besluit zonder XML of BSN, en de verstrekking met de aanbieder in "wie zag mijn gegevens"): die maatregelen staan als [F], met de test erbij. De
rest is een voorstel [P] voor fase C van `docs/ontwerp/plan-stap-8-en-9.md`, met de stap erbij.

Kort dreigingsmodel voor stap 9: na een bekendgemaakte toekenning in natura maakt de systeemactor een toewijzing en
zet een WMO301 in de uitgaande wachtrij; de ketenverzender biedt haar aan een nagebootste keten aan en verwerkt het
retourbericht. Dit is, na de kennisgever, het tweede onderdeel dat gegevens aan een partij buiten de gemeente geeft,
en het eerste dat een BSN verstuurt. In de PoC gaat er niets echt naar buiten: de keten is een adapter in het proces.
Methode: STRIDE per vertrouwensgrens. Wat in `werkvoorraad.md`, `kennisgeving.md`, `cluster.md` en `besluit.md` staat,
geldt hier ook. Alleen synthetische data.
Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- De gegevens in het bericht: BSN, naam, geboortedatum, geslacht en adres van de cliënt, en welke voorziening hij
  krijgt. Samen zeggen ze iets over iemands gezondheid.
- Alles wat de aanbieder niet nodig heeft: het verslag, de motivering, documenten, de hulpvraag (B-001 art. 5.2.1 lid
  2 onder a).
- De opdracht zelf: één toewijzing per toekenning, met één toewijzingsnummer; niet dubbel, niet naar de verkeerde
  aanbieder, niet vóór de bekendmaking.
- Het bewijs van de verstrekking: wat, aan wie, wanneer (B-020 art. 15 lid 1).
- De cliënt voor wie overdracht gevaarlijk is (B-002 OP003).

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 API → wachtrij | Bij het bekendmaken: de toewijzing en het bericht met de XML, in één transactie | De app-rol van de gemeente |
| G2 wachtrij → ketenverzender | De verzender leest de berichten en schrijft pogingen, retourberichten, taken en de audit | De rol `ketenverzender_<gemeente>` |
| G3 ketenverzender → keten | De XML naar de aanbieder; het retourbericht terug. In de PoC een adapter in hetzelfde proces | Later: VECOZO, het schakelpunt en de aanbieder (B-046) |
| G4 consulent → API | De taak bekijken, opnieuw versturen, "niet via het berichtenverkeer" zetten | Iedere medewerker met de rol `consulent` en een toewijzing |
| G5 inwoner → API | De verstrekking in "wie zag mijn gegevens" | De cliënt zelf |
| G6 build → XSD's | Het script haalt de XSD's op bij istandaarden.nl | De bron buiten de repository (ADR-0039 optie 2A) |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| KB-S1 | Het bericht gaat naar de verkeerde aanbieder | De aanbieder en de AGB-code komen uit de configuratie van de gemeente, niet uit invoer van een medewerker; één aanbieder per gemeente in de PoC | [F] stap C2: `aanbieder` en `voorziening_product` schrijft alleen de beheerrol (migratie 0032; `gemeente-scheiding.integratie.test.ts`). [Q] Met meer aanbieders: wie kiest, en hoe wordt dat getoetst |
| KB-S2 | Een vervalst retourbericht keurt een toewijzing goed of af | In de PoC komt het retourbericht uit de adapter in het eigen proces. Een retourbericht wordt alleen verwerkt als het verwijst naar een eigen bericht dat op retour wacht, en hoogstens één keer (uniek, IV028) | [F] stap C4: binnen het slot alleen een bericht met een poging `aangenomen` en zonder retourbericht; het retourbericht moet de identificatie en de dagtekening van het eigen bericht noemen, anders wordt het geweigerd en gemeld in de log (`ketenverzender.test.ts`); de sleutel van `retourbericht` weigert een tweede (`ketenverzender.integratie.test.ts`). [Q] Bij een echte aansluiting: de authenticatie van VECOZO (certificaten); buiten de PoC |
| KB-S3 | Iemand geeft zich uit voor de systeemactor | Een token met de rol `systeem` is ongeldig; de verzender heeft geen token en geen route, alleen een databaserol | [F] het patroon (kennisgever). [F] stap C4: `apps/api/src/ketenverzender/main.ts` heeft geen poort en geen token; alleen de rol `ketenverzender_<gemeente>` |
| KB-T1 | Twee berichten of twee toewijzingsnummers voor één toekenning | Uniek op de beschikking; het toewijzingsnummer en de berichtidentificatie uit een reeks van de gemeente, uniek; een slot per bericht en hoogstens één poging `aangenomen`; `opnieuw versturen` neemt de lock op de melding (R-033, V-K12) | [F] stap C2: de unieke sleutels en de twee reeksen (migratie 0032, `migratie-0032.integratie.test.ts`). [F] stap C4: een slot per bericht (`pg_try_advisory_xact_lock`) en binnen het slot opnieuw kijken; de database weigert een tweede `aangenomen` (`ketenverzender.integratie.test.ts`). [F] stap C5: `opnieuw versturen` neemt eerst de lock op de melding en weigert met `409` als de taak al is afgehandeld of er al een later bericht van de toewijzing is; getoetst met twee transacties en `pg_blocking_pids` (`beschikking.integratie.test.ts`, V-K12; LES-0015) |
| KB-T2 | De XML in de wachtrij wordt veranderd tussen maken en versturen | `uitgaand_bericht` is alleen toevoegen; de verzender heeft geen UPDATE. Bij ADR-0038 optie 3A is de XML een momentopname | [F] stap C2: geen rol heeft UPDATE of DELETE op `uitgaand_bericht` (`migratie-0032.integratie.test.ts`, als de rol zelf geprobeerd) |
| KB-T3 | Een kwaadaardig of kapot retourbericht (XXE, een XML-bom, een veel te groot bericht) | De parser draait als WebAssembly zonder bestandssysteem of netwerk (ADR-0039 optie 1A); een grens aan de grootte vóór het lezen; het retourbericht wordt eerst tegen de XSD van de WMO302 gevalideerd; alleen de verwachte velden worden overgenomen | [F] stap C1: een DTD wordt geweigerd (libxml2 vult een eigen entiteit anders in), een grens van 1 MB, eerst de XSD (`adapters/iwmo/xsd.ts`, `iwmo-berichten.test.ts`). [F] stap C4: een retourbericht dat niet in het formaat past wordt geweigerd en niet bewaard (`ketenverzender.test.ts`). [A] In de PoC komt het retourbericht uit eigen code; de maatregelen zijn voor de echte aansluiting, en worden nu al getest |
| KB-T4 | De XSD's zijn bij de bron vervangen | Een vaste sha256 op de zip (B-056); bij een afwijking faalt het script en de build | [F] stap C1: `scripts/ci/iwmo-xsd.sh` (getest in `test-iwmo-xsd.sh`); de adapter toetst elk bestand nog eens op zijn sha256 |
| KB-T5 | Tekst van een medewerker komt in de XML terecht en breekt haar, of smokkelt gegevens mee | Het bericht bevat geen vrije tekst: geen commentaar (OP191, K6). Namen en adressen komen uit de BRP en worden bij het schrijven ge-escaped; elk bericht wordt tegen de XSD gevalideerd | [F] stap C1: `adapters/iwmo/xml.ts` en `iwmo-berichten.ts`; een stuurteken wordt geweigerd; een fout noemt het element, niet de waarde |
| KB-R1 | De gemeente kan niet aantonen wat ze aan de aanbieder gaf, of wanneer | De bewaarde XML, elke poging als rij, en een auditregel per verstrekking met de systeemactor, het doel, de persoon, de aanbieder en de berichtidentificatie (K6) | [F] stap C4: elke poging een rij in `verzendpoging`; de auditregel `verstrekken aan aanbieder` (bij een transportfout `verstrekken aan aanbieder mislukt`) op het uitgaande bericht, waar de toewijzing, de aanbieder en de identificatie bij staan; de persoon volgt uit de melding van de toewijzing. Alleen interne ID's in de audit |
| KB-R2 | Niemand merkt dat het retourbericht uitblijft | De verzender signaleert het zelf (OP090): een taak op de werkdag na de retourtermijn (R-032, V-K6) | [F] stap C5: de verzender maakt de taak `retourbericht` met de aanleiding `uitgebleven` op de eerste werkdag na de retourtermijn, hoogstens één per bericht, met de auditregel `retourbericht uitgebleven` (`retourtermijn.test.ts`, `ketenverzender.test.ts`, `ketenverzender.integratie.test.ts`). [F] In de praktijk wordt dit nu niet bewaakt (I-004) |
| KB-R3 | Een consulent ontkent "niet via het berichtenverkeer" of opnieuw versturen | Een verplichte reden en een auditregel per handeling, met de consulent als actor | [F] stap C3: `niet via het berichtenverkeer` vraagt een reden (422) en schrijft een auditregel met de consulent als actor, zonder de reden. [F] stap C5: `opnieuw versturen` schrijft één auditregel op de toewijzing met de consulent als actor; een weigering `opnieuw versturen geweigerd` (`opnieuw-versturen.test.ts`) |
| KB-I1 | Meer gegevens naar de aanbieder dan nodig | Alleen de verplichte elementen en het product; een test die de elementen van het bericht tegen een vaste lijst legt, en die faalt op relaties, juridische status, vertegenwoordiging of commentaar (V-K4) | [F] stap C1: `iwmo-berichten.test.ts` (V-K4) faalt op elk optioneel element. [Q] voor de privacy officer: het adres en het geslacht zijn verplicht in de standaard (TR061); de optionele gegevens blijven weg |
| KB-I2 | Via de verzender, een weg naar buiten, gegevens uit de database weglekken | Bij ADR-0038 optie 3A leest de rol `ketenverzender_<gemeente>` alleen de wachtrij: geen `persoon`, `melding`, `verslag`, `beschikking` of `document`; geen sleutels van de objectopslag; NetworkPolicy: alleen naar postgres | [F] stap C2: de rechten van de rol per tabel en per kolom (`migratie-0032.integratie.test.ts`), en geen verbinding met een andere gemeente (`test-omgeving.sh`). [F] stap C4: het proces leest alleen de wachtrij, de toewijzing en de aanwijzing voor de nagebootste keten; `ketenverzender.integratie.test.ts` toetst dat de rol geen persoon, melding, aanvraag, beschikking of audit leest. [P] stap C7: `controleer-afscherming.sh`. Bij optie 3B vervalt dit grotendeels |
| KB-I3 | Het BSN of het adres in een log, de audit, een taak of een foutmelding | De log noemt alleen gemeenten, aantallen en ID's van berichten; een mislukte poging krijgt een vaste reden, nooit de fout van de keten; de taak noemt de retourcode, niet de cliënt; de omgevingstest zoekt een BSN in de log van de verzender | [F] stap C4: de fout van de keten komt nergens terecht (`ketenverzender.test.ts`); de stopregel noemt alleen de soort en de plek; `test-omgeving.sh` zoekt negen cijfers op een rij in de log. [F] stap C5: de taak noemt het bericht, de aanleiding en de retourcodes, niets van de cliënt (migratie 0034; `taak.test.ts`, `ketenverzender.integratie.test.ts`) |
| KB-I4 | Het BSN staat nu ook in de wachtrij, en dus in elke back-up | Dezelfde database en dezelfde back-up als `persoon`, waar het BSN al staat; de app-rol krijgt geen SELECT op de XML. Bewaren en vernietigen: stap 10 | [F] stap C2: de app-rol heeft geen SELECT op de kolom `inhoud` (`gemeente-scheiding.integratie.test.ts`). [Q] Hoe lang de XML blijft: met P9 |
| KB-I5 | Een cliënt voor wie overdracht gevaarlijk is, krijgt toch een bericht | "Niet via het berichtenverkeer" wordt gezet vóór het aanbieden van het concept, dus vóór de bekendmaking; er komt dan niets in de wachtrij (R-031, V-K3) | [F] stap C3: het staat in de versie van het concept; bij het bekendmaken ontstaat dan een toewijzing zonder bericht en wordt de BRP niet bevraagd. Het veld op het scherm volgt in C6. [Q] Wordt het risico pas na de bekendmaking duidelijk, dan is het bericht mogelijk al weg; intrekken hoort niet bij stap 9 (K9) |
| KB-I6 | De inwoner weet niet dat zijn gegevens naar de aanbieder gingen | De verstrekking staat in "wie zag mijn gegevens" als automatisch, met het doel en de naam van de aanbieder (V-K13) | [P] stap C6 |
| KB-I7 | Het retourbericht bij afkeur bevat de cliënt (OP065) en blijft liggen | Alleen de uitkomst en de retourcodes worden bewaard, niet de teruggestuurde cliëntgegevens | [F] stap C4: `retourbericht` heeft alleen de uitkomst, de codes, het kenmerk en de dagtekening van het retourbericht (migratie 0032; `ketenverzender.integratie.test.ts`) |
| KB-D1 | De keten is traag of weg, en het besluit of de API hangt | De API praat niet met de keten; de verzender is een eigen proces. Een time-out per poging; opnieuw na vijf minuten; een taak als het te lang duurt (ADR-0038 optie 4A) | [F] stap C4: tien seconden per antwoord van de keten, daarna een transportfout; opnieuw na vijf minuten (`KETENVERZENDER_OPNIEUW_NA_SECONDEN`). [F] stap C5: de taak `uitgebleven` na de retourtermijn van een aangenomen bericht. [Q] Een bericht dat alleen transportfouten geeft, krijgt geen taak (R-032) |
| KB-D2 | De verzender stopt door een weggevallen verbinding | Luistert op `error` van de pool (LES-0012); een hartslag met een exec-probe; Kubernetes herstart | [F] stap C4: de pool uit `maakPool` (LES-0012), de hartslag en `dist/ketenverzender/probe.js`, getoetst in `test-omgeving.sh`. [P] stap C7: de Deployment met de probe |
| KB-D3 | De XSD's zijn niet op te halen en de build faalt | De zip in de cache van CI op de checksum; een duidelijke melding. [Q] Blijft de bron weg, dan kan er niet gebouwd worden tot optie 2B van ADR-0039 mag | [F] stap C1: `actions/cache` in de job `controles`; de fout van het script noemt de pagina en de checksum |
| KB-D4 | De validatie van de XML faalt bij het bekendmaken en blokkeert het besluit | Alles wat de XML nodig heeft, is bij het aanbieden getoetst; een unittest valideert de XML van elk product | [F] stap C1: de adapter toetst elk bericht en geeft de fout per element. [F] stap C3: een unittest maakt voor elke persoon uit de gesimuleerde BRP een geldig bericht, de integratietest voor een product van elke gemeente; faalt de toets toch, dan mislukt de hele transactie en blijft er niets staan. De eenheid en de frequentie zijn beperkt tot de lijsten van de standaard. [Q] Een straatnaam van meer dan 24 posities en een cliënt zonder BSN (R-031). [Q] in ADR-0038 (3A of 3B, of een taak in plaats van een fout) |
| KB-E1 | De systeemactor krijgt met het nieuwe doel meer dan bedoeld | `levering door aanbieder` alleen bij de systeemactor `ketenverzender`; `rol-doel.test.ts` legt de lijst naast R-005 | [F] stap C3: het doel staat alleen bij `systeem`; de test weigert het voor elke andere rol |
| KB-E2 | Een lek in de XML-bibliotheek of de gebakken libxml2 | Eén pakket zonder afhankelijkheden, als WebAssembly zonder IO; Dependabot. Trivy ziet de gebakken libxml2 niet | [F] stap C1: `libxml2-wasm` 0.7.2 op een vaste versie. [Q] Een controle op de versie van libxml2 in het pakket, zoals voor Node in distroless (ADR-0022) |
| KB-E3 | Na een herstel uit een back-up gaat een bericht opnieuw uit | Dezelfde identificatie; de keten keurt een dubbele af (TR056) en dat geeft een taak; `herstel.sh` meldt berichten zonder poging die vóór de back-up zijn gemaakt | [P] stap C7; `oefen-herstel.sh` oefent het |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| KB-A1 | Akkoord op ADR-0038 en ADR-0039, met de vragen daarin | Gedaan: Matthijs, 2026-12-10 |
| KB-A2 | De servicedesk van iStandaarden: wat een werkdag is (K2), de voorwaarden voor de XSD's en de codelijst (K5, K8) | Tijdens fase B |
| KB-A3 | De privacy officer: de optionele gegevens, het adres in het bericht en de verstrekking in "wie zag mijn gegevens" (K6) | Vóór echte gegevens |
| KB-A4 | Dit model nalopen na elke stap van fase C, en de [A]'s opnieuw bij de uitrol in het cluster (LES-0008) | Bij elke pull request van fase C; stap C7 |
| KB-A5 | Een echte aansluiting (VECOZO): een eigen dreigingsmodel voor certificaten, het transport en de authenticatie van retourberichten | Buiten de PoC |

## Buiten dit model

- Wijzigen en intrekken van een toewijzing, een pgb, declaraties en de andere berichten van iWmo: buiten stap 9.
- De beschikking zelf: `besluit.md`.
