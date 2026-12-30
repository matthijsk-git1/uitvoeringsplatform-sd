# Dreigingsmodel: bewaren en vernietigen

Stand 2026-12-24, bij ADR-0040 en ADR-0041 (beide besloten op 2026-12-20) en de regels R-034 tot en met R-036
(`docs/context/archief/regels.md`). Fase B en C van `docs/ontwerp/plan-stap-10.md` zijn gebouwd; de kolom Stand noemt per
dreiging de stap en de test. Wat nog openstaat, heeft daar [Q] of [A].

Kort dreigingsmodel voor stap 10: het systeem leidt per zaak een vroegste dag van vernietigen af, een teamleider
controleert de lijst, en een beheercommando vernietigt. Methode: STRIDE per vertrouwensgrens. Wat al in
`werkvoorraad.md`, `documenten.md`, `beheer.md` en `cluster.md` staat, geldt hier ook en wordt niet herhaald. Alleen
synthetische data. Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Elke zaak die nog bewaard moet worden: te vroeg of het verkeerde vernietigen is niet terug te draaien.
- Elke zaak die weg moet: gegevens over gezondheid en omstandigheden die langer blijven dan de wet toestaat.
- De verklaring van vernietiging en de audit: het bewijs van wat er is vernietigd, door wie en waarom.
- De scheiding van functies: wie controleert, vernietigt niet; wie vernietigt, kiest niet wat.
- De andere gemeente.

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 teamleider → API | De vernietigingslijst van de eigen teams, akkoord en uitzonderen | Iedere medewerker met de rol `teamleider` in de gemeente |
| G2 consulent en inwoner → API | De categorie en de vroegste dag bij de zaak; de vaste zin in het portaal | Wie de zaak al mag zien |
| G3 beheerder → cluster | `pnpm cluster:vernietig`: een kortlevende pod met de rol `vernietiger_<gemeente>` en de sleutel beheer van de objectopslag | Wie de kubeconfig en de wachtwoorden van het cluster heeft |
| G4 commando → database | Verwijderen uit de tabellen van een zaak; toevoegen aan de verklaring en de audit | De rol `vernietiger_<gemeente>` |
| G5 commando → objectopslag | Alle versies van de documenten van een zaak verwijderen, met omzeilen van de lock | De sleutel beheer |
| G6 herstel → database | Een back-up van vóór een vernietiging terugzetten | De beheerrol |
| G8 herstel → objectopslag | Het vernietigingsregister lezen | De sleutel `register`, die alleen dat leest |
| G7 beheerrol → `bewaarcategorie` | De termijn en de grondslag per categorie | Wie de wachtwoorden van de beheerrol heeft |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| VN-S1 | Iemand zonder de rol geeft akkoord | De rol `teamleider` in het token en het teamleiderschap van het team van de zaak; anders 403 of 404 met een auditregel (R-035) | Gebouwd in stap C2: `vernietigingslijst.test.ts`, `vernietigingslijst.controller.test.ts` (403, 404 en een andere gemeente) |
| VN-S2 | Het commando draait tegen een ander cluster of een andere gemeente | Alleen de context `kind-uitvoeringsplatform` (LES-0007, `test-contextcontrole.sh`); een rol en een bucket per gemeente (ADR-0012, ADR-0030) | Gebouwd in stap C7 (`vernietig.sh` met `controleer_context`; de pod krijgt het wachtwoord van één gemeente); GC-190 |
| VN-T1 | De termijn wordt korter gemaakt, zodat zaken te vroeg op de lijst komen | Alleen de beheerrol schrijft `bewaarcategorie`; de verklaring neemt de termijn over zoals ze gold; [Q] een auditregel bij elke wijziging van een categorie | Gebouwd in stap B2: de app-rol leest `bewaarcategorie` alleen (`migratie-0037.integratie.test.ts`), en de verklaring neemt de termijn over (stap C4); [Q] de auditregel, ADR-0040 |
| VN-T2 | De laatste wijziging is te vroeg, omdat een objecttype niet meetelt | Een test per objecttype en een test die elk objecttype uit de audit van de testruns eist (ADR-0040, optie 2A); het commando toetst opnieuw op het moment zelf | Gebouwd in stap B2 en C4: het commando toetst opnieuw na de lock |
| VN-T3 | Een akkoord wordt gebruikt voor een zaak die daarna veranderde | Het oordeel draagt de laatste wijziging van toen; wijkt die af, dan telt het akkoord niet (ADR-0041, optie 1A); GC-185 | Gebouwd in stap C2 en C4; GC-185 in `vernietigen.integratie.test.ts` |
| VN-T4 | Een verklaring of een oordeel wordt achteraf aangepast of verwijderd | De app-rol en de rol `vernietiger_` voegen alleen toe; het herstel bewaart ze zoals de audit (LES-0009) | Gebouwd in stap C1 en C6: `test-herstel-schema.sh`, geval 7 |
| VN-T5 | Twee runs tegelijk, of een run tegelijk met een schrijvende use case | Eerst de lock op de melding, dan opnieuw toetsen (ADR-0033, LES-0015); GC-191 | Gebouwd in stap C4; GC-191 met twee echte transacties |
| VN-T6 | Iemand past het register aan of haalt er een zaak uit, zodat een herstel haar terugbrengt | Alleen de sleutel beheer schrijft; elke versie blijft staan onder een lock; het commando overschrijft geen register dat meer weet dan de database | Gebouwd (AUD-038): `register.integratie.test.ts`, `vernietigingsregister.test.ts`. [A] Wie de sleutel beheer heeft, kan een nieuwe versie schrijven |
| VN-R1 | Niemand kan later zeggen wie akkoord gaf of wat er weg is | Het oordeel, de verklaring en de auditregel `vernietigen`, die alle drie de zaak overleven; de auditregels van de zaak blijven (ST6) | Gebouwd in stap C4; GC-186, GC-188 |
| VN-R2 | De teamleider zegt dat hij niet wist wat hij goedkeurde | Hij ziet vaste velden zonder inhoud, met sinds 2026-12-24 de einddatum van de toekenning; een toekenning die nog loopt, staat niet op de lijst en het commando weigert haar (AUD-085). Een akkoord van tijdens de toekenning telt ook daarna niet. [Q] Of dat genoeg is om te oordelen, is een vraag voor het klantpanel (R-035) | GC-226, GC-227 en GC-252; de rest [Q] |
| VN-I1 | De lijst lekt wie er een zaak had | Vaste velden zonder naam, BSN of tekst; alleen de eigen teams; een auditregel per getoonde zaak (ADR-0020) | Gebouwd in stap C2: GC-181 in `vernietigingslijst.test.ts` en `vernietigingslijst.integratie.test.ts` |
| VN-I2 | De verklaring of de uitvoer van het commando bevat persoonsgegevens | De verklaring heeft alleen ID's, datums en de categorie; de uitvoer telt en noemt redenen, geen namen; een test zoekt een BSN in de log, zoals bij de ketenverzender | Stap C4: de uitvoer en de verklaring getoetst, en `test-omgeving.sh` zoekt een BSN in de log; het cluster in C7 |
| VN-I3 | De reden van een uitzondering bevat gegevens over de inwoner en blijft na het vernietigen staan | Het scherm vraagt om niets over de inwoner te schrijven, met een grens op de lengte. De reden staat alleen in het overzicht van uitgezonderde zaken, voor de teamleider van het team en met een auditregel per zaak; niet op de lijst, niet in een auditregel en niet in het register. Rest: het is vrije tekst. [Q] Privacy officer (R-035) | Gebouwd: GC-267 in `vernietigingslijst.test.ts` en `vernietigingslijst.integratie.test.ts`; de rest [Q] |
| VN-I4 | Een vernietigde zaak staat nog in een back-up | Het herstel vernietigt opnieuw wat een verklaring heeft (ST7); de back-up zelf blijft bestaan | Gebouwd in stap C6 (GC-189; `test-herstel-schema.sh`, geval 7, en geval 7b voor bijzondere bijstand), zolang de database zelf er nog is. Niet gedekt: gaat de hele database verloren, dan is ook de verklaring weg en komt de zaak bij een herstel terug. Een register buiten de database is nodig vóór de eerste echte vernietiging [Q] (AUD-038); [Q] de bewaartermijn van back-ups, na de PoC (DOC8, VS3) |
| VN-I5 | Een object blijft liggen nadat de database is opgeschoond | `te_vernietigen_object` houdt bij wat nog moet; een volgende run maakt het af; de verklaring is pas compleet met het tijdstip "objecten verwijderd"; een controle die de lijst leest | Gebouwd in stap C5: de proef telt wat wacht, en het commando eindigt met een fout zolang er iets blijft staan |
| VN-I7 | De hele database is weg, en een oudere back-up brengt een vernietigde zaak terug in een nieuwe | Het vernietigingsregister in de objectopslag; zonder volledig register weigert het herstel tot de beheerder dat opheft, met een auditregel (ADR-0041, aanvulling 2026-12-24) | Gebouwd (AUD-038): GC-215 en GC-216 in `test-herstel-register.sh`. [A] Een ander volume, maar hetzelfde cluster: gaat alles tegelijk weg, dan ook het register |
| VN-I8 | Het register bevat gegevens over een inwoner | Alleen de velden van de verklaring, met een streng schema bij schrijven en lezen; geen oordelen, want daar staat vrije tekst | Gebouwd (AUD-038): `registeropslag.test.ts` en `test-herstel-register.sh` |
| VN-I6 | Auditregels houden ID's van een persoon vast na het vernietigen | Besloten: ze blijven (ST6). [Q] voor de archiefcollega en de privacy officer | [Q] R-036 |
| VN-D1 | Een grote lijst laat het commando of de API vastlopen | De lijst per team en per pagina; het commando per zaak een transactie, met een grens op het aantal per run | Gebouwd in stap C2 en C4: hoogstens 500 zaken per run, de rest uitgesteld |
| VN-D2 | Het commando houdt een lock vast terwijl een consulent werkt | `lock_timeout` zoals elke verbinding (ADR-0033); een bezette zaak wordt overgeslagen en gemeld | Gebouwd in stap C4: auditregel `vernietigen bezet` |
| VN-E1 | De sleutel die de lock omzeilt, of het wachtwoord van de rol die mag verwijderen, komt bij de API of blijft in het cluster | Beide alleen in de kortlevende pod; geen CronJob (ADR-0041, optie 6A); netwerkbeleid: de pod alleen naar postgres en de objectopslag; `controleer-afscherming.sh` | Gebouwd in stap C7: `controleer-afscherming.sh` toetst het netwerkbeleid en de geheimen van de pod |
| VN-E2 | De rol `vernietiger_` kan meer dan vernietigen | Geen recht op `audit` behalve toevoegen; geen recht op de tabellen van teams en medewerkers; de test op de scheiding van rollen (`gemeente-scheiding.integratie.test.ts`) | Gebouwd in stap C1 en C4: `migratie-0038.integratie.test.ts`, `migratie-0039.integratie.test.ts` en `migratie-0069.integratie.test.ts` (de einddatum van een toekenning) leggen elk recht van de rol vast |
| VN-E5 | Eén rol en één run verwijderen in twee domeinen: een fout bij het ene raakt het andere | Elk domein een eigen ronde, eigen tabellen, een eigen bucket en een eigen doel; een nummer van het andere domein doet niets (ADR-0041 en ADR-0050, aanvulling 2026-12-27) | Gebouwd: `vernietigen.test.ts` en `vernietigen.integratie.test.ts` van inkomen |
| VN-E3 | Een teamleider vernietigt alleen, door het commando zelf te starten | Het commando vraagt toegang tot het cluster, die een teamleider niet heeft [A]; in een echte omgeving twee verschillende personen. [Q] Afdwingen dat wie akkoord gaf niet ook de run start, kan niet: het commando kent geen medewerker | [Q] vóór echte gegevens |
| VN-E4 | De sleutel beheer van de objectopslag komt bij de bucket van elke gemeente; een fout in het commando vernietigt bij een andere gemeente | De klasse krijgt één gemeente mee en weigert elke andere; alleen objecten van de lijst `te_vernietigen_object` van die gemeente, en niet als een document er nog naar wijst (ADR-0030, aanvulling 2026-12-21). [Q] Een sleutel per gemeente die alleen mag verwijderen | Gebouwd in stap C5; [Q] vóór echte gegevens |

## Acties

| # | Actie | Moment |
| --- | --- | --- |
| VN-A1 | De [A]'s hierboven nalopen als het commando in het cluster draait (LES-0008) | Stap C7: nagelopen; VN-E3 blijft een [A] (wie toegang tot het cluster heeft, bepaalt de omgeving) |
| VN-A2 | De eerste echte vernietiging in het cluster is die van `oefen-herstel.sh`, op een zaak die de test zelf maakt | Gebouwd in stap C7: `oefen-herstel.sh` |
| VN-A3 | De vragen aan de archiefcollega en de privacy officer (VN-I3, VN-I6, VN-R2, de verklaring) | Voor gebruik met echte gegevens |
| VN-A4 | De bewaartermijn van back-ups en de back-up van de objectopslag | Na de PoC (besluit 1 in `plan-vervolg-in-sporen.md`) |

## Buiten dit model

- Vernietigen op verzoek van de inwoner (B-001 art. 5.3.5).
- Overbrengen naar een archiefdienst.
- De beheergebeurtenissen van Keycloak (`beheer.md` BE-A3).
