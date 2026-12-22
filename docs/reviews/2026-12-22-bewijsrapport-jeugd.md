# Bewijsrapport: Jeugd als tweede domein

- **Datum:** 2026-12-22
- **Opdracht en plan:** [`plan-jeugd-als-tweede-domein.md`](../ontwerp/plan-jeugd-als-tweede-domein.md), stap J10
- **Vergeleken met:** `main` op `d623f2f` (het begin van het onderzoek)
- **Opgesteld door:** Claude Code. Labels: [F] gemeten of in de code na te gaan, [P] voorstel, [A] aanname, [Q] open vraag.
- **Zelf nadoen:** [de demo](../demo/werkplek-en-portaal.md#jeugdhulp-aanvragen-voor-een-kind-portaal)

## Het antwoord

**Ja, voor de basis; nee, voor het proces.** [F] In dezelfde installatie loopt een Jeugdzaak van de aanvraag door een ouder tot een gesloten
dossier, naast de Wmo. Personen, toegang, audit, kennisgeving, berichtenverkeer, objectopslag en de rekenregel voor bewaren dragen beide
domeinen. De zaak zelf, de beoordeling en het besluit niet: die zijn van Jeugd, met eigen tabellen, regels en schermen.

- [F] Voor de Wmo is geen specificatie en geen golden case aangepast, en ze slagen allemaal.
- [F] Hergebruik was niet gratis. Zeven onderdelen zaten vast aan de Wmo en moesten eerst los: doelen en rollen, de kalender, het koppelen van
  personen, de kennisgeving, het verzendproces, de XML-code van iStandaarden en de controle van een bestand.
- [F] Wat overbleef is veel eigen code. De route van Jeugd telt in de API ongeveer 7.200 regels en in de schermen van de werkplek ongeveer 2.600,
  met commentaar en zonder tests.
- Vertegenwoordiging was het echte verschil. De Wmo gaat ervan uit dat wie inlogt de cliënt is. Bij Jeugd is dat nooit zo, en daar was niets voor.

## Hergebruik per onderdeel, voor en na de bouw

"Voor" is de inschatting uit het plan. Per onderdeel: techniek / proces / juridische regels.

| # | Onderdeel | Voor | Na | Wat bleek |
| --- | --- | --- | --- | --- |
| 1 | Personen en vertegenwoordiging | uitgebreid / eigen / eigen | uitgebreid / eigen / eigen | Eén persoon per BSN voor beide domeinen; wie namens wie mag handelen is van Jeugd |
| 2 | Zaken en taken | onbewezen / eigen / eigen | **eigen** / eigen / eigen | Alleen het patroon komt terug (eerst de lock, dan toetsen; de eigenaar van een taak afleiden) |
| 3 | Documenten | ongewijzigd / eigen / eigen | **uitgebreid** / eigen / eigen | De opslag bleef gelijk; de controle van het bestand moest uit de Wmo |
| 4 | Communicatie | uitgebreid / uitgebreid / gedeeld en eigen | uitgebreid / uitgebreid / gedeeld en eigen | Eén kennisgever met een bron per domein, die vlak voor elke mail mag weigeren |
| 5 | Teams en autorisaties | uitgebreid / uitgebreid / eigen | uitgebreid / uitgebreid / eigen | Eén toets op rol en doel; rollen en doelen per domein |
| 6 | Besluitvorming | onbewezen / eigen / deels gedeeld | **eigen** / eigen / alleen de kalender gedeeld | De opzet is gelijk, de code bijna niet |
| 7 | Berichtenverkeer | uitgebreid / uitgebreid / eigen | uitgebreid / uitgebreid / eigen | Het best herbruikbare onderdeel, nadat het los was |
| 8 | Auditing | uitgebreid / ongewijzigd / eigen | uitgebreid / **uitgebreid** / eigen | `namens` erbij; "wie zag mijn gegevens" kent Jeugd nog niet |
| 9 | Archivering | uitgebreid / uitgebreid / eigen | uitgebreid / **deels onbewezen** / eigen | De termijn werkt voor beide; een Jeugddossier vernietigen is niet gebouwd |

### Code en tests per onderdeel

| # | Gedeeld | Eigen Jeugd | Bewijs |
| --- | --- | --- | --- |
| 1 | [`koppel-op-bsn.ts`](../../apps/api/src/personen/application/koppel-op-bsn.ts), [`gezagsbron.ts`](../../apps/api/src/personen/application/gezagsbron.ts) | [`bevoegdheid.ts`](../../apps/api/src/jeugd/domain/bevoegdheid.ts), [`kinderen-toetsen.ts`](../../apps/api/src/jeugd/application/kinderen-toetsen.ts) | [`wmo-en-jeugd.integratie.test.ts`](../../apps/api/src/wmo-en-jeugd.integratie.test.ts), [`bevoegdheid.test.ts`](../../apps/api/src/jeugd/domain/bevoegdheid.test.ts) |
| 2 | [`lock-timeout.ts`](../../apps/api/src/bezet/lock-timeout.ts) | [`jeugdwerk-verdelen.ts`](../../apps/api/src/jeugd/application/jeugdwerk-verdelen.ts), [`taken.ts`](../../apps/api/src/jeugd/domain/taken.ts) | [`jeugdwerk.integratie.test.ts`](../../apps/api/src/jeugd/jeugdwerk.integratie.test.ts) (met twee transacties tegelijk) |
| 3 | [`objectopslag/`](../../apps/api/src/objectopslag/objectopslag.ts), [`documentinhoud/`](../../apps/api/src/documentinhoud) | [`jeugddocumenten-ouder.ts`](../../apps/api/src/jeugd/application/jeugddocumenten-ouder.ts) | [`ouderroute.test.ts`](../../apps/api/src/jeugd/application/ouderroute.test.ts) (V-J24) |
| 4 | [`kennisgever.ts`](../../apps/api/src/kennisgeving/application/kennisgever.ts), [`postvak.ts`](../../apps/api/src/berichten/postvak.ts) | [`jeugdkennisgeving.ts`](../../apps/api/src/jeugd/application/jeugdkennisgeving.ts) | [`jeugd-gezamenlijk-gezag.integratie.test.ts`](../../apps/api/src/jeugd/jeugd-gezamenlijk-gezag.integratie.test.ts) (V-J15) |
| 5 | [`rol-doel.ts`](../../apps/api/src/autorisatie/domain/rol-doel.ts), [`teamrollen.ts`](../../apps/api/src/autorisatie/domain/teamrollen.ts) | [`jeugd-doelen.ts`](../../apps/api/src/jeugd/domain/jeugd-doelen.ts) | [`jeugd-werkplek.integratie.test.ts`](../../apps/api/src/jeugd/jeugd-werkplek.integratie.test.ts), [`rol-doel.test.ts`](../../apps/api/src/autorisatie/domain/rol-doel.test.ts) |
| 6 | [`feestdagen.ts`](../../apps/api/src/kalender/domain/feestdagen.ts) | [`besluit.ts`](../../apps/api/src/jeugd/domain/besluit.ts), [`jeugdbesluiten.ts`](../../apps/api/src/jeugd/application/jeugdbesluiten.ts) | [`besluitroute.test.ts`](../../apps/api/src/jeugd/application/besluitroute.test.ts) |
| 7 | [`verzendproces.ts`](../../apps/api/src/berichtenverkeer/application/verzendproces.ts), [`istandaard/`](../../apps/api/src/berichtenverkeer/adapters/istandaard) | [`ijw-berichten.ts`](../../apps/api/src/jeugd/adapters/ijw/ijw-berichten.ts), [`jeugdverzender.ts`](../../apps/api/src/jeugd/application/jeugdverzender.ts) | [`standaarden-naast-elkaar.test.ts`](../../apps/api/src/ketenverzender/standaarden-naast-elkaar.test.ts), [`jeugdverzending.integratie.test.ts`](../../apps/api/src/jeugd/jeugdverzending.integratie.test.ts) |
| 8 | [`audittrail.ts`](../../apps/api/src/audit/audittrail.ts) | de doelen van Jeugd | [`audittrail.test.ts`](../../apps/api/src/audit/audittrail.test.ts), [`test-herstel-schema.sh`](../../scripts/ci/test-herstel-schema.sh) |
| 9 | [`bewaartermijn.ts`](../../apps/api/src/archief/domain/bewaartermijn.ts) | [`dossier-sluiten.ts`](../../apps/api/src/jeugd/application/dossier-sluiten.ts) | [`dossier.test.ts`](../../apps/api/src/jeugd/domain/dossier.test.ts), [`bewaring.integratie.test.ts`](../../apps/api/src/archief/bewaring.integratie.test.ts) |

[F] Dat de domeinen elkaar niet aanraken, bewaakt [`domeingrenzen.test.ts`](../../apps/api/src/domeingrenzen.test.ts): geen import en geen tabel
over de grens, in beide richtingen, en een gedeelde module kent geen van beide.

## Wat de route laat zien

[F] De specificatie [`jeugdhulp-aanvragen.feature`](../../tests/specificaties/jeugdhulp-aanvragen.feature) heeft zestien scenario's.
Matthijs keurde ze goed op 2026-12-22.

| Gevraagd | Scenario |
| --- | --- |
| De juiste vertegenwoordiger | Een ouder met gezag vraagt jeugdhulp aan |
| Een geweigerde poging | Een ouder zonder gezag ziet niets; Het gezag is niet te bepalen |
| Bevoegdheid die onderweg verandert | Het gezag eindigt terwijl de ouder is ingelogd; … voordat de ouder een document ophaalt |
| Het besluit | Een toekenning van jeugdhulp vaststellen en bekendmaken; Zonder uitkomst over de andere ouder komt er geen besluit; De andere ouder heeft bezwaar |
| Veilige communicatie | De e-mail over het besluit noemt het kind en Jeugd niet; De aanbieder krijgt alleen wat nodig is |
| Ketenherstel | Een afgekeurde toewijzing van jeugdhulp herstellen |
| Archivering | Het jeugddossier sluiten; Een jeugddossier met een open taak sluiten kan niet |
| Naast elkaar | De Wmo ziet niets van Jeugd; Jeugd ziet niets van de Wmo |
| Overdracht tijdens het werk | Een aanvraag jeugdhulp herverdelen terwijl iemand eraan werkt |

### Uitslagen

[F] Gedraaid op 2026-12-22 in een cloudcontainer zonder Docker: de gebouwde API, BFF's, werkplek, portaal, kennisgever en ketenverzender, met een
echte postgres en met een nagebootste Keycloak, objectopslag en mailserver.

| Wat | Uitslag |
| --- | --- |
| Jeugd via de API | 16 van 16 |
| Jeugd via de browser, onder de securityheaders van nginx | 5 van 5 |
| Wmo en Jeugd naast elkaar via de API | 199 van 199, in één run |
| Wmo en Jeugd naast elkaar via de browser | 127 van 127, in één run |

Dit zijn de laatste runs, op de code van stap J10 met J1 tot en met J9 op `main`. Eerdere runs waren niet in één keer groen, en dat lag aan de
opstelling. Eén scenario over een transportfout faalde doordat de verzender vijf minuten wachtte in plaats van de ene seconde van de omgevingstest.
Dertien browserscenario's faalden doordat tegelijk andere proeven liepen, die de wachtwoorden van dezelfde testgebruikers opnieuw zetten (LES-0011),
en doordat die run daarna is gestopt.

[F] In CI, met de echte Keycloak, SeaweedFS en Mailpit, waren de uitslagen gelijk: 199 van 199 via de API en 127 van 127 via de browser, in de
[volle run van PR 540](https://github.com/matthijsk-git1/uitvoeringsplatform-sd/actions/runs/51150991003). In het lokale cluster van die run slaagden
de 29 gekozen scenario's, waarvan één van Jeugd: een toekenning vaststellen en bekendmaken.

**Worden de scenario's ook rood?** [F] Zes keer is er met opzet een fout in een kopie van de build gezet, op een eerdere versie van stap J10:

| Fout | Scenario's die rood werden |
| --- | --- |
| Wie een nummer kent, mag de aanvraag zien | Een ouder zonder gezag ziet niets; de twee over gezag dat eindigt |
| Elke ouder telt als gezagsdrager | de twee over gezag dat eindigt |
| De andere ouder houdt niets tegen | Zonder uitkomst over de andere ouder; De andere ouder heeft bezwaar |
| Sluiten kijkt niet wat er openstaat | Een jeugddossier met een open taak sluiten kan niet |
| Een consulent mag ook na het herverdelen verder | Een aanvraag jeugdhulp herverdelen terwijl iemand eraan werkt |
| De mail noemt jeugdhulp in het onderwerp | De e-mail over het besluit noemt het kind en Jeugd niet |

Bij de tweede fout bleef "Een ouder zonder gezag ziet niets" groen. Dat klopt: die ouder is niet de aanvrager en heeft geen sleutel voor het kind, dus er
zitten nog twee sloten op de deur.

## Dubbel werk

[F] Gemeten op regels code die letterlijk gelijk zijn (zonder commentaar, imports en regels korter dan twintig tekens). De meting vindt geen code
die hetzelfde doet in andere woorden, en telt ook toevallig gelijke regels mee.

| Deel | Regels bij Jeugd | Ook letterlijk bij de Wmo |
| --- | --- | --- |
| API, domein | 689 | 17% |
| API, use cases | 1.732 | 15% |
| API, database | 643 | 24% |
| API, routes | 275 | 23% |
| Werkplek | 1.518 | 20% |
| Portaal | 186 | 29% |

De grootste stukken, en wat ik ermee zou doen:

- **Opslag van uitgaande berichten** (`jeugdverzend-opslag.ts`, `aanbiedertoewijzing-opslag.ts`). [P] Kandidaat om te delen bij een derde domein met
  berichtenverkeer: de tabellen zijn op de namen na gelijk.
- **Het scherm Documenten** in de werkplek (de helft van de regels). [P] Kandidaat: alleen de soorten verschillen.
- **De regels voor een concept-besluit** (een derde van `besluit.ts`). [P] Laten staan: dit is de controle op datums en de zin over bezwaar. De rest verschilt.
- **Toewijzen en herverdelen.** [P] Laten staan. De Wmo verdeelt ook automatisch, op wijk en caseload; Jeugd niet.

## Hoeveel er aan de Wmo veranderde

[F] Opgeteld over de commits van deze route:

| Deel | Erbij | Eraf | Wat |
| --- | --- | --- | --- |
| Code van de Wmo in de API | 476 | 1.560 | vooral verhuisd naar gedeelde modules |
| Tests van de Wmo in de API | 237 | 186 | paden van imports, verhuisde bestanden en een nieuwe vorm van een poort; geen andere uitkomst |
| Gedeelde modules in de API, zonder migraties | ongeveer 2.500 | ongeveer 250 | wat uit de Wmo kwam, en wat er voor Jeugd bij kwam |

[F] Vijf testbestanden verhuisden mee zonder één andere regel, of alleen met een ander pad: `xml`, `verzending`, `retourtermijn`, `feestdagen` en
`kalenderdatum`. Dat is het bewijs dat de code verhuisde en niet veranderde.

## Wat nog vastzit aan de Wmo

- [F] **Object Lock staat op vijftien jaar voor de hele bucket** ([`buckets.ts`](../../apps/api/src/objectopslag/buckets.ts)). Een document van Jeugd
  moet twintig jaar bewaard blijven en is de laatste jaren niet meer beschermd tegen verwijderen. De bewaartermijn zelf klopt wel.
- [F] **"Wie zag mijn gegevens"** kent alleen zaken van de Wmo. Het scherm zegt dat jeugdhulp er nog niet volledig in staat.
- [F] **Vernietigen** werkt alleen voor de Wmo. Een gesloten Jeugddossier krijgt een vroegste dag van vernietigen, en verder gebeurt er niets.
- [F] **De ondertekening** (functie en mandaatbesluit) staat één keer per gemeente ingesteld, voor beide domeinen.
- [F] **Elk nieuw soort auditregel** moet met de hand worden ingedeeld bij een zaak of bij "geen zaak". Een test dwingt dat af, dus vergeten kan niet.
- [F] **Automatisch verdelen, contactmomenten, correcties op een verslag en taken over dubbele personen** zijn van de Wmo gebleven; Jeugd heeft ze niet.

## Wat niet bewezen is

- **Echte aansluitingen.** De gezagsbron, de BRP, DigiD, VECOZO en de aanbieder zijn nagebootst achter een eigen interface. Bewezen is dat het
  platform goed omgaat met elk antwoord dat we konden bedenken, ook met geen antwoord. Niet bewezen is dat een echte bron zo antwoordt.
- **Of digitaal vertegenwoordigen van een kind kan en mag.** [Q] Zie de vragen aan de privacy officer in het plan.
- **De juridische keuzes.** Vooral het bezwaar van de andere ouder, aan wie het besluit bekend wordt gemaakt, en wanneer de twintig jaar begint. De
  voorstellen staan met [P] in [de regels](../context/jeugd/regels.md); de vragen liggen bij de jurist, de privacy officer en de archivaris.
- **Dat de hulp geleverd wordt.** Een geaccepteerd bericht zegt alleen dat de aanbieder het bericht goedkeurde.
- **Andere routes van Jeugd.** Geen verwijzing door een huisarts, geen kind vanaf twaalf, geen afwijzing, pgb, spoed of gedwongen kader.
- **Gebruik door mensen.** Geen medewerker of ouder heeft hiermee gewerkt, en er is geen schermlezer gebruikt.

## Vóór een derde domein

[P] In deze volgorde, en alleen wat het derde domein echt gebruikt:

1. **Bewaren afmaken per domein:** Object Lock per document in plaats van per bucket, en vernietigen met een bron per domein. Dit is de enige
   koppeling die gegevens raakt en later lastig te herstellen is. Vraagt een ADR (ADR-0030, ADR-0041).
2. **"Wie zag mijn gegevens" over domeinen heen**, na het antwoord van de privacy officer.
3. **De ondertekening per domein** in de instellingen van de gemeente.
4. **Een nieuw domein aansluiten kost nu werk op veel plekken:** rollen in de realms, de BFF, doelen, teamrollen, databaserechten, de bronnen voor mail,
   berichten, verzending, open werk en personen. Een korte handleiding met die lijst is genoeg; de tests vangen de meeste vergeten plekken.
5. **Pas na het derde domein** kijken of er een gemeenschappelijke zaak, taak of opslag voor berichten nodig is. Twee domeinen bewijzen dat niet: van
   de use cases van Jeugd is 15% letterlijk gelijk aan die van de Wmo.

Geen workflowmotor en geen universeel zaakmodel: niets in deze route vroeg erom.

## Hypothesen voor Participatie en Inkomen

[A] Niet onderzocht en niet gebouwd. Elke hypothese heeft een kleine proef.

| Hypothese | Proef |
| --- | --- |
| Berekenen past niet in het besluit zoals het nu is: een bedrag heeft een versie van de regels, de invoer en de peildatum nodig om later uit te leggen | Eén bedrag met twee peildatums, opnieuw te berekenen uit wat is vastgelegd |
| Een uitkering heeft geen eind zoals een toegekende voorziening; "afgerond" en de bewaartermijn hangen dan aan het laatste recht en niet aan het besluit | Eén recht dat wijzigt en stopt, tegen de rekenregel van `archief` |
| Betalen lijkt op het verzendproces (één keer weg, een antwoord, herstel zonder dubbel), maar een fout kost geld en vraagt terugvorderen | Het verzendproces met een nagebootste betaalopdracht, en een storting die terugkomt |
| Rechtmatigheid vraagt controle achteraf: een steekproef, vier ogen en een vastgelegde reden. De audit geeft wie en wanneer, niet of het klopte | Eén controle op een besluit, met alleen wat er nu is vastgelegd |
| Twee partners die samen aanvragen, lijkt op gezamenlijk gezag, maar beiden zijn zelf partij | De poort voor bevoegdheid met twee aanvragers in plaats van een ouder en een kind |
| Personen, audit, toegang, berichten en kennisgeving zijn opnieuw te gebruiken zoals bij Jeugd | De grenzentest met een derde domein en één kale aanvraag |
