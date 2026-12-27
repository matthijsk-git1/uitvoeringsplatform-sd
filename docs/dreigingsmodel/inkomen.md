# Dreigingsmodel: inkomen

Stand 2026-12-26, bij ADR-0042 (aanvulling 2026-12-26), ADR-0047 tot en met ADR-0050 en de regels R-060 tot en met R-072 (`docs/context/inkomen/regels.md`). Een maatregel met "gebouwd" bij de stap staat in
de code met een test; elke andere is een voorstel [P], met de stap erbij uit `docs/ontwerp/plan-bijzondere-bijstand.md`.

Methode: STRIDE per vertrouwensgrens. Wat al in `portaal.md`, `documenten.md`, `kennisgeving.md`, `besluit.md`, `beheer.md` en `vernietigen.md` staat, geldt hier ook en wordt niet herhaald. Alleen
synthetische data. Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Dat iemand bijstand aanvraagt, ook tegenover collega's van de Wmo en Jeugd.
- Het inkomen, het vermogen en het rekeningnummer van de inwoner.
- Het besluit van de Raad voor Rechtsbijstand: daar kan uit blijken dat er een rechtszaak is, en waarover.
- Het geld van de gemeente: één toekenning is één betaling, naar de rekening van de inwoner.
- De uitleg achteraf: hoe het bedrag is berekend, en wie welke stap deed.

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 inwoner → portaal | Aanvraag, bewijsstukken, rekeningnummer, berichten | Elke inwoner die kan inloggen |
| G2 medewerker → API | Beoordeling, berekening, besluit, vrijgave | Elke medewerker van de gemeente, ook van de Wmo en Jeugd |
| G3 API → database | Alles, met de rol `inkomen_<gemeente>` | Code van een ander domein in hetzelfde proces |
| G4 betaalproces → financieel systeem | Naam, rekeningnummer, bedrag, kenmerk | Nagebootst; in het echt het financiële pakket van de gemeente |
| G5 beheerder → normen en rollen | Landelijke bedragen, beleid van de gemeente, wie welke rol heeft | Een beheerder die zich vergist, of een rol te veel geeft |
| G6 gedeelde modules → Inkomen | "Is er nog werk?", "wijst er nog iets naar deze persoon?" | Beheer en vernietigen, die ook voor de andere domeinen werken |

## Dreigingen en maatregelen

| # | Grens | Dreiging | Maatregel [P] | Stap | Test |
| --- | --- | --- | --- | --- | --- |
| IN-I1 | G2 | Een medewerker van de Wmo of Jeugd ziet dat iemand een inkomenszaak heeft | Eigen rollen met alleen eigen doelen; geen rol van een ander domein krijgt een doel van Inkomen | I3, I4 en I5, gebouwd | `rol-doel.test.ts`, `inkomen-werkplek.controller.test.ts`; V-I14 |
| IN-I2 | G3 | Een vergeten filter in code van de Wmo toont in de audit dat er een inkomenszaak is | De database laat elke andere rol die auditregels niet zien (ADR-0050) | I2, gebouwd | `migratie-0086.integratie.test.ts` |
| IN-I3 | G3 | Code van de Wmo of Jeugd leest een tabel van Inkomen | `app_<gemeente>` krijgt op geen tabel van Inkomen een recht | bij elke tabel; `parameter` in I3 en de aanvraag in I4, gebouwd | `migratie-0088.integratie.test.ts`, `migratie-0089.integratie.test.ts`, `inkomen-portaal.integratie.test.ts`; V-I14 punt 3 |
| IN-I8 | G3 | Code van de Wmo of Jeugd opent het besluit van de Raad, met iets over een rechtszaak, of een bewijs van inkomen | Een eigen bucket per gemeente met een eigen sleutel (ADR-0050, optie 3A); geen bestandsnaam en geen omschrijving in de database | I4, gebouwd | `objectopslag.integratie.test.ts`, `migratie-0090.integratie.test.ts` |
| IN-I9 | G1 | Wie meeleest in de mailbox van de inwoner, ziet dat die bijstand aanvraagt | De mail zegt alleen dat er een aanvraag is ontvangen en wanneer de gemeente beslist, of dat de gemeente stukken nodig heeft en tot wanneer, zonder welke, of dat er een besluit is en tot wanneer bezwaar kan, zonder de uitkomst. De teksten noemen geen bijstand | I4 en I6, gebouwd | `inkomensberichten.test.ts` |
| IN-I4 | G2 | De uitkeringsadministrateur ziet meer dan nodig is om te betalen | Een eigen rol met één doel; alleen naam, rekeningnummer, bedrag en kenmerk, en niet waarvoor het is. Daarnaast hoe het met het betalen staat, tot wanneer het kan, en of hij haar zelf niet mag vrijgeven | rol in I3 en de lijst in I7, gebouwd | `betaalroute.test.ts` (lijst van velden per antwoord) |
| IN-I5 | G2 | De teamleider leest de inhoud van een aanvraag | Vaste velden zonder inkomen, rekeningnummer of reden. Op wie een aanvraag wacht, zegt niet waarom | I5, gebouwd | `werkroute.test.ts` (lijst van velden per antwoord) |
| IN-I10 | G2 | Verbruikte draagkracht verraadt een andere aanvraag van dezelfde inwoner aan wie die niet mag zien | Zonder toegang alleen het bedrag dat over is, nooit door welke aanvraag. De herkomst alleen uit aanvragen die de consulent zelf mag zien, met een auditregel per aanvraag | I6, gebouwd | `draagkrachtroute.test.ts`; V-I22 |
| IN-I6 | G2, G4 | Een bedrag, rekeningnummer of het juridische probleem komt in de audit of een log | Nooit in een auditregel of foutmelding; vaste foutteksten | elke stap | een merkwoord in elk vrij veld, daarna zoeken in log en audit |
| IN-I7 | G6 | Beheer of vernietigen verraadt een inkomenszaak | Antwoord alleen ja of nee, zonder domein | de persoon in I4 en open werk in I5, gebouwd. Het teambeheer leest één view met team en consulent, en van Inkomen alleen de tabel met bedragen (`parameter`), waar niets van een inwoner in staat | `domeingrenzen.test.ts`, `migratie-0089.integratie.test.ts`, `migratie-0092.integratie.test.ts`, `migratie-0111.integratie.test.ts`, `inkomenswerk.integratie.test.ts`; V-I14 |
| IN-E1 | G2 | Een persoon beoordeelt, besluit en betaalt zelf | Drie verschillende mensen per besluit, getoetst op wie het deed en niet op de rol; de database weigert het ook | vaststellen in I6 en vrijgeven in I7, gebouwd | `besluitroute.test.ts`, `migratie-0097.integratie.test.ts`, `betaalroute.test.ts`, `migratie-0100.integratie.test.ts`; V-I11 |
| IN-E2 | G5 | Een rol van Inkomen komt in een team van de Wmo of Jeugd, of andersom | De code en een trigger op `teamlid`; de besluitvormer en de uitkeringsadministrateur kunnen in geen enkel team | I3, gebouwd | `migratie-0079.integratie.test.ts`, `migratie-0087.integratie.test.ts` |
| IN-E3 | G2 | Een inwoner of beheerder heeft ook een rol van Inkomen | Zo'n token is ongeldig, en de controle op de realms weigert zo'n account | I3, gebouwd | `token-controle.test.ts`, `controleer-realms.mjs` |
| IN-E4 | G2 | Wie in twee domeinen werkt, combineert gegevens | Elk scherm en elke query blijft binnen één domein; per domein een eigen toewijzing. De controle is achteraf, met de audit (P3) | verdelen en openen in I5, gebouwd; de schermen in I5 | `werkroute.test.ts`; V-I14 |
| IN-I11 | G4 | Het betaalproces lekt meer dan nodig is om te betalen, bijvoorbeeld waarvoor het geld is | De rol leest geen tabel, alleen twee views. Naam, rekeningnummer en bedrag alleen zolang de opdracht mag worden aangeboden | I7, gebouwd. In het cluster gaat het proces alleen naar postgres en het nagebootste systeem, en niet naar buiten | `migratie-0103.integratie.test.ts`, `gemeente-scheiding.integratie.test.ts`, `controleer-afscherming.sh` |
| IN-S1 | G1 | Iemand laat het geld naar een andere rekening gaan | De rekening staat op naam van de inwoner; een nieuw nummer na de toekenning laat een vrijgave vervallen, want een vrijgave hoort bij één nummer. Wie het nieuwe nummer vastlegt, geeft niet vrij, ook niet bij een vervangende opdracht. [Q] F6: hoe de gemeente nagaat dat het nummer van de inwoner is | I7, gebouwd | `betaalroute.test.ts`, `rekeningroute.test.ts`, `migratie-0100.integratie.test.ts`, `migratie-0104.integratie.test.ts`; V-I12, V-I23, V-I27 |
| IN-T1 | G4 | Een time-out of herstel geeft een tweede betaling | Vast kenmerk per opdracht, `onbekend` nooit vanzelf opnieuw, na een herstel staat betalen stil (ADR-0049) | I7: het proces legt een poging vast vóór het aanbieden, en de database weigert een tweede poging zonder beslissing van een mens, gebouwd. Een herstel houdt het journaal en legt het betalen stil, gebouwd. Was de hele database weg, dan leest het proces de betalingen uit het financiële systeem en koppelt een mens ze, gebouwd | `betaling.test.ts`, `betaalroute.test.ts`, `migratie-0102.integratie.test.ts`, `betaler.test.ts`, `betaler.integratie.test.ts`, `betaalstoproute.test.ts`, `migratie-0105.integratie.test.ts`, `migratie-0106.integratie.test.ts`, `test-herstel-schema.sh`; V-I9, V-I10, V-I20, V-I21 |
| IN-T2 | G5 | Een gewijzigde norm verandert een oude berekening | Een bedrag verandert nooit, ook niet door de beheerrol: een correctie is een nieuwe rij. De berekening bewaart invoer, normen en regelversie. Het commando `narekenen` vergelijkt elke bewaarde berekening | I1, I3, I5 en I6, gebouwd | `migratie-0088.integratie.test.ts`, `migratie-0094.integratie.test.ts`, `bijstandsberekening.test.ts`, `nareken-opdracht.test.ts`, `inkomenswerk.integratie.test.ts`; V-I7 |
| IN-T3 | G5 | Een ontbrekende norm geeft stil een verkeerd bedrag | Zonder norm geen berekening; het commando `normen` noemt dertig dagen vooruit wat er afloopt | I1, I3 en I5, gebouwd | V-I19; `normen-opdracht.test.ts`, `berekeningsroute.test.ts` |
| IN-T4 | G5 | Een typefout of eigen keuze van een gemeente verandert een landelijk bedrag | Landelijke bedragen komen uit één bestand in de repository, met een bron en een review. De database en het inrichtingsbestand weigeren een landelijke naam bij een gemeente | I3, gebouwd | `migratie-0088.integratie.test.ts`, `test-inrichten.sh` |
| IN-T5 | G2 | Tussen aanbieden en vaststellen verandert een feit, een bedrag of de ondertekening, en het besluit rust op iets anders dan er is bekeken | Een versie noemt haar beoordeling, berekening en laatste feit. Verandert er iets, dan vervalt de aanbieding vanzelf, en wie opslaat of vaststelt, stuurt mee wat hij zag. Het vaststellen leest alles opnieuw onder de lock, en de database weigert een besluit dat afwijkt van wat er is aangeboden | I6, gebouwd | `besluitroute.test.ts`, `migratie-0096.integratie.test.ts`, `migratie-0097.integratie.test.ts`, `inkomenswerk.integratie.test.ts` |
| IN-T6 | G2 | Twee besluiten over dezelfde inwoner gebruiken dezelfde draagkracht, of samen meer dan er is | Vaststellen neemt eerst een lock op de inwoner, dan op de aanvraag, en rekent daarna na. De database weigert overlappende perioden, een hogere draagkracht en meer verbruik dan er over is | I6, gebouwd | `draagkrachtroute.test.ts`, `migratie-0098.integratie.test.ts`, `inkomenswerk.integratie.test.ts`; V-I22 |
| IN-T7 | G1, G2 | De inwoner stemt in met het portaal terwijl de besluitvormer vaststelt, en het besluit komt op geen van beide manieren aan, of een brief gaat ook nog op de post | Instemmen en vaststellen nemen dezelfde lock op de aanvraag; na het vaststellen kan instemmen niet meer. De database laat één bekendmaking per besluit toe, en via het portaal alleen met instemming | I6, gebouwd | `bekendmaakroute.test.ts`, `migratie-0099.integratie.test.ts`, `inkomenswerk.integratie.test.ts` |
| IN-T8 | G2 | Iemand verandert achteraf waar een vastgesteld besluit op rust, of de inwoner moet terugbetalen wat hij nooit terugkreeg | Na het besluit komt een feit er alleen bij, ook in de database. Een correctie wijst alleen een feit van na het besluit aan. Het bedrag dat terug te vorderen is, is nooit hoger dan wat aantoonbaar terugkwam | I8, gebouwd | `vervolgroute.test.ts`, `vervolg.test.ts`, `vervolgbesluitroute.test.ts`, `migratie-0108.integratie.test.ts`, `inkomenswerk.integratie.test.ts`; V-I8, V-I26 |
| IN-T9 | G2 | Iemand legt vast dat er buiten het systeem is betaald terwijl de inwoner niets kreeg | Alleen een uitkeringsadministrateur die niet bij het besluit betrokken was, alleen na een weigering die niet te vervangen is, één keer, met een dag en een toelichting die niemand wijzigt. De consulent ziet beide voor hij sluit. Rest: bewijs uit het financiële systeem is er niet (F8, [Q] F4) | I9, gebouwd | V-I29: `betaalroute.test.ts`, `migratie-0112.integratie.test.ts` |
| IN-R1 | G2 | Achteraf is niet te zien wie een zaak bekeek of een betaling vrijgaf | Elke raadpleging en wijziging een auditregel met een eigen doel | elke stap | V-I14, V-I11 |
| IN-D1 | G4 | Het financiële systeem ligt stil | De opdracht wacht; de rest van de zaak gaat door, en andere domeinen merken niets | I7 | V-I9 |

## Wat blijft over

- [F] De API is één proces met de wachtwoorden van beide databaserollen. Wie dat proces overneemt, komt bij alles (ADR-0050, optie 1B).
- [F] `persoon` is gedeeld: code van de Wmo kan zien dát de gemeente iemand kent, niet waarvan.
- [F] Een objecttype van een zaak van Inkomen begint met `inkomen`; dat van een bedrag heet `parameter` en zegt niets over een inwoner. Heet er een anders, dan ziet de Wmo die auditregel wel. `aanvraagroute.test.ts` toetst de namen (ADR-0050).
- [F] Twee sporen blijven zichtbaar voor code van de Wmo: de auditregel dat het systeem een persoon koppelde (doel `persoon koppelen`), en een gat in de gedeelde reeks met zaaknummers. Zo is te zien dát de gemeente iemand op dat moment koppelde, niet voor welk domein. Een nummer valt ook uit als een transactie teruggaat.
- [Q] Mag een consulent in twee domeinen werken als dezelfde inwoner in beide bekend is (P3)? Tot de privacy officer antwoordt: ja, met controle achteraf.
- [Q] Een DPIA is nodig voor echt gebruik (B-020 art. 35 lid 3). Voor de PoC met verzonnen gegevens niet.
