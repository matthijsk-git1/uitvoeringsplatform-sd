# Plan: stap 10 (bewaren en vernietigen)

- Datum: 2026-12-20
- **Status: besloten** (2026-12-20). Matthijs gaf akkoord op het plan en alle voorstellen erin ("akkoord op alle
  voorstellen"), gelezen als het voorstel [P] bij elke vraag en als akkoord op de aannames. Het antwoord per vraag
  staat onder "Besluit van 2026-12-20". Er is nog niets gebouwd; de ADR's 0040 en 0041 zijn nog niet geschreven en
  vragen elk een eigen akkoord.
- Onderzochte commit: `8f25d58` (`main` na #477).
- Hoort bij `docs/ontwerp/plan-stap-8-en-9.md` ("Buiten dit plan: stap 10 van de flows") en bij stap 10 in
  `docs/ontwerp/flows-walking-skeleton.md` (status "voorstel", 2026-10-20). De bronnen staan in
  `docs/context/wmo-aanvraag/bronnen-briefing-e-stap-10.md` (2026-12-05).
- Opgesteld in een cloudcontainer zonder Docker en zonder kubectl; gelezen uit de repository, niets gedraaid.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Waarom

[F] Stap 10 van de walking skeleton heeft twee helften. De eerste, "de inwoner ziet wie de eigen gegevens
raadpleegde", is gebouwd (R-024, ADR-0036, scherm P5). De tweede is nog niet begonnen: "bij elke zaak en elk
document staan de bewaartermijn en de grondslag ervoor, vanaf het begin", en het vernietigen dat daarbij hoort.

[F] Op tien plekken in de repository staat een open vraag die naar stap 10 wijst. Er wordt nu nergens iets
verwijderd, en geen zaak of document heeft een categorie of een bewaartermijn.

[F] Per 2027-01-01 gelden de Archiefwet 2026, het Archiefbesluit 2026 en de Archiefregeling 2026 (B-022, B-039,
B-038). Die vragen per document de categorie uit het selectiebesluit en de bewaartermijn, en een verklaring bij
elke vernietiging.

## Besluit van 2026-12-20

[F] Akkoord van Matthijs op 2026-12-20: "akkoord op alle voorstellen". Per vraag:

| Vraag | Antwoord |
| --- | --- |
| ST1 | A: een eigen context `docs/context/archief/` en een eigen module `apps/api/src/archief/` |
| ST2 | A: bewaren (fase B) en vernietigen (fase C), met een eigen akkoord ertussen, op ADR-0041 |
| ST3 | A: per zaak, vanaf de laatste vastlegging bij die zaak; de persoon gaat mee met zijn laatste zaak |
| ST4 | A: wat geen categorie heeft, blijft staan en komt nooit op de lijst |
| ST5 | A: het systeem leidt de lijst af, de teamleider controleert, vernietigen is een beheercommando |
| ST6 | A: de auditregels blijven; de harde regel verandert niet |
| ST7 | A: de verklaringen blijven bij een herstel staan en het herstel vernietigt opnieuw |
| ST8 | A: een vaste zin met het criterium bij "mijn zaak", zonder datum; de tekst stelt Matthijs vast |
| Aannames | Alle onder "Aannames om te bevestigen" gaan zo de regels in |

## Wat er al ligt

Alles [F], nagelezen op `8f25d58`.

- **Wie zag mijn gegevens** is klaar: `GET /portaal/raadplegingen`, afgeleid uit de audit (R-024). De open vraag
  daar: hoe lang auditregels bewaard blijven.
- **De feestdagen van 2028** zijn klaar: `GEDEKTE_JAREN` is 2026 tot en met 2028 (GC-128). Vraag 6 uit de bronnen
  is daarmee afgehandeld en hoort niet meer bij dit plan.
- **P9** in `besluiten-personen-en-doelen.md` [P]: de bewaartermijn hoort bij de zaak, met de grondslag; een persoon
  zonder zaken en zonder bewaarplicht wordt vernietigd; vernietigen op verzoek wordt een handeling met een
  auditregel, nu niet gebouwd.
- **Documenten** (R-018, ADR-0030): elk document heeft een ID, soort, herkomst, mediatype, grootte en een sha256,
  en ligt in een bucket per gemeente met versiebeheer en Object Lock: `GOVERNANCE`, vijftien jaar vanaf het opslaan.
  Alleen de sleutel beheer kan de lock omzeilen; de API heeft die sleutel niet.
- **De audit** groeit alleen (harde regel in `CLAUDE.md`, LES-0009). Een herstel bewaart de auditregels van na de
  back-up; `oefen-herstel.sh` toetst dat. Het actortype `beheer` bestaat voor back-up en herstel.
- **De status `afgerond`** bestaat sinds stap 8, alleen via vaststellen en bekendmaken van een toekenning (R-030).
  Afwijzen, intrekken en afronden op "ziet af" zijn niet gebouwd.
- **De databaserollen** voegen op de meeste tabellen alleen toe (ADR-0012). Geen rol mag nu verwijderen.
- **Nummers:** migraties tot en met `0034`, ADR's tot en met `0039`, regels tot en met R-033, lessen tot en met
  LES-0019.

De open vragen die naar stap 10 wijzen:

| Waar | Vraag |
| --- | --- |
| R-017 | Hoe lang vervangen versies van het verslag blijven |
| R-018, ADR-0030 | De bewaartermijn van documenten, en de termijn van Object Lock tegenover die van het dossier |
| R-019, `contactmoment.md` CA3 | De bewaartermijn van een contactmoment |
| R-024 | Hoe lang auditregels blijven |
| GC-069 (`wacht-op-plan/`) | Werkaantekeningen: gebouwd wordt pas na de toets door privacy of archief |
| ADR-0037, `besluit.md` BS-I6 | Oude versies van de conceptbeschikking |
| ADR-0038, `ketenbericht.md` KB-I4 | De bewaarde XML met BSN en adres |
| `beheer.md` BE-A5 | De geschiedenis van namen en lidmaatschappen |
| P9 | Wmo art. 5.3.4 tegenover de selectielijst |

## Nieuw gelezen op 2026-12-20: de selectielijst

[F] De bronnen van 2026-12-05 noemen de Selectielijst gemeenten en intergemeentelijke organen 2020 als "niet
gelezen". Ze is op 2026-12-20 gelezen als pdf bij de VNG, die de lijst opstelt (B-052; vindplaats, versie en
checksum in het bronregister en in `docs/context/wmo-aanvraag/bronnen-briefing-e-stap-10.md`, "Aanvulling
2026-12-20"). [Q] De pagina van het Nationaal Archief, waar het vaststellingsbesluit naar verwijst, gaf op
2026-12-05 een 404; of het exemplaar van de VNG als "de officiële plek" telt (spelregel 9 in
`plan-vervolg-in-sporen.md`), is aan Matthijs.

Wat erin staat, in eigen woorden, voor procestype 8 "Voorzieningen verstrekken":

| Nummer | Resultaat | Waardering | Procestermijn | Bewaartermijn | Herkomst |
| --- | --- | --- | --- | --- | --- |
| 8.1.1 | Wmo-voorziening verstrekt | Vernietigen | Nihil | 15 jaar, of zoveel langer als redelijkerwijs nodig is voor de taak; binnen drie maanden op verzoek van de betrokkene | Wmo 2015 art. 5.3.4 en 5.3.5 |
| 8.2 | Geweigerd (generiek) | Vernietigen | Nihil | 5 jaar | Risicoanalyse |
| 8.3.1 | Wmo-voorziening beëindigd | Vernietigen | Nihil | 15 jaar, of zoveel langer als nodig | Wmo 2015 art. 5.3.4 |
| 8.4 | Afgebroken (generiek) | Vernietigen | Nihil | 1 jaar | Risicoanalyse |
| 8.4.1 | Afgebroken, voorziening in het sociaal domein | Vernietigen | Nihil | 6 weken | Risicoanalyse; toegevoegd voor ingetrokken aanvragen, omdat het om veel bijzondere persoonsgegevens gaat |

- [F] "Procestermijn nihil" betekent in de lijst: de bewaartermijn begint direct na de procesfase, dus als de
  zaak is afgehandeld. De Wmo telt vanaf de laatste wijziging (B-001 art. 5.3.4 lid 1). Beide zeggen vijftien jaar.
- [F] Ook 3.1.5 (plan van aanpak Wmo-cliënt, 15 jaar), 12.1.2 (hercontrole) en 12.2.6 (sanctie) noemen art. 5.3.4.
- [F] De lijst noemt de audittrail en een contactmoment zonder melding niet bij naam. Welke categorie daarvoor
  geldt, is niet vastgesteld. [Q] voor de archiefcollega.
- [Q] 8.2 (geweigerd, 5 jaar) is korter dan de vijftien jaar van de Wmo. Afwijzen is niet gebouwd; de vraag hoort
  bij die stap.
- [F] De lijst waardeert alles wat bij een zaak is vastgelegd gelijk, op het resultaat van de zaak. Concepten zonder
  rol in het proces hoeven niet bewaard te worden; opschonen van kladversies en dubbelen mag, maar hoeft niet. Bij
  het vernietigen van het origineel mogen ook digitale kopieën niet meer beschikbaar zijn.
- [A] De VNG noemt op haar site een ontwerp-Selectiebesluit gemeenten en intergemeentelijke organen 2027. Dat is
  niet zelf gelezen: de pagina weigert de cloudomgeving, en ik ken haar alleen uit een samenvatting van 2026-12-20.
  Geen vaststelling gevonden. [Q] Is het vastgesteld, en wat verandert het voor procestype 8? Tot dan geldt de
  lijst van 2020 als selectiebesluit (B-022 art. 12.2).

## Wat er komt (samengevat)

[P] Bij de voorstellen hieronder:

- Bij elke zaak en elk document: de categorie uit het selectiebesluit, de grondslag, de datum van de laatste
  wijziging en de vroegste dag van vernietigen. Afgeleid, niet opgeslagen (ADR-0029).
- In de werkplek zichtbaar bij de zaak en bij de documenten; in het portaal een vaste zin bij "mijn zaak".
- Een vernietigingslijst die het systeem afleidt, een controle door de teamleider (akkoord of uitzonderen met een
  reden), en het vernietigen zelf als beheercommando, met een verklaring van vernietiging.
- De audit blijft alleen groeien; een herstel uit een oudere back-up brengt vernietigde gegevens niet terug.
- Drie nieuwe regels, twee ADR's, één dreigingsmodel en één concept-specificatie.

## De regels (voorstel voor de indeling)

[P] Doorlopende nummers, zoals bij stap 8 en 9 (PL1). De tekst komt in stap A2.

| Regel | Onderwerp | Belangrijkste bron |
| --- | --- | --- |
| R-034 | De bewaartermijn van een zaak: de categorie, de grondslag, de laatste wijziging, de vroegste dag van vernietigen; wat bij de zaak hoort | B-001 art. 5.3.4; B-022 art. 5.1 en 5.3; B-052 (8.1.1); B-038 art. 2.5 |
| R-035 | De vernietigingslijst en de controle: wat erop komt, wie controleert, uitzonderen met reden en einddatum | B-039 art. 4.1; B-038 art. 4.1; I-017 als praktijk; verder eigen productregel [P] |
| R-036 | Vernietigen en de verklaring: wat weggaat, wat blijft, wat de verklaring noemt, en wat een herstel doet | B-022 art. 5.3; B-038 art. 4.2; B-020 art. 5 lid 1 onder e |

[P] Wijzigingen in bestaande regels, elk in de PR van de bouwstap: R-005 (een doel voor bewaren en vernietigen),
R-017, R-018 en R-019 (de open vraag wordt een verwijzing naar R-034), R-024 (wat de inwoner ziet van een
vernietiging), en de flows (B-021 en B-023 vervallen per 2027-01-01 en worden B-022, B-038 en B-039).

## De concept-cases

[P] Concepten met een voorlopig nummer (`V-B<n>` voor bewaren, `V-V<n>` voor vernietigen) in `wacht-op-plan/` van
de context uit ST1. Matthijs beoordeelt en verplaatst ze.

| Concept | Wat de case toetst | Regel |
| --- | --- | --- |
| V-B1 | Een bekendgemaakte toekenning: categorie 8.1.1, grondslag art. 5.3.4, vroegste dag vijftien jaar na de laatste wijziging | R-034 |
| V-B2 | Een latere wijziging (een taak afgehandeld, een retourbericht verwerkt) schuift de dag op | R-034 |
| V-B3 | Een raadpleging, een back-up of een herstel schuift de dag niet op | R-034 |
| V-B4 | Laatste wijziging op 29 februari: welke dag is "vijftien jaar later" | R-034 |
| V-B5 | Een melding die nog loopt: geen categorie, geen dag, staat nooit op de lijst | R-034 |
| V-B6 | Een document, een verslag en een bericht nemen de categorie en de dag van hun zaak over | R-034 |
| V-B7 | Een contactmoment zonder melding: "geen categorie", wordt niet vernietigd (ST4) | R-034 |
| V-B8 | De inwoner ziet bij de eigen zaak hoe lang de gemeente bewaart, zonder datum | R-034 |
| V-V1 | De dag na de vroegste dag staat de zaak op de lijst; op de dag zelf nog niet | R-035 |
| V-V2 | De teamleider ziet vaste velden zonder inhoud, alleen van de eigen teams | R-035 |
| V-V3 | Uitzonderen zonder reden of zonder einddatum: geweigerd | R-035 |
| V-V4 | Een uitgezonderde zaak komt na de einddatum terug op de lijst | R-035 |
| V-V5 | Vernietigen zonder akkoord: geweigerd | R-036 |
| V-V6 | Na het akkoord verandert de zaak: het akkoord vervalt, de zaak gaat van de lijst | R-035, R-036 |
| V-V7 | Na vernietigen: de zaak, het verslag, de documenten en hun objecten zijn weg; de verklaring noemt wat, wanneer, uit welk systeem, onder welke categorie en hoe; geen naam en geen BSN | R-036 |
| V-V8 | De persoon gaat mee als het de laatste zaak was; anders blijft hij | R-036 |
| V-V9 | De auditregels van de zaak staan er nog, en er is een regel van de vernietiging bij (ST6) | R-036 |
| V-V10 | Een herstel uit een back-up van vóór de vernietiging: de zaak komt niet terug | R-036 |
| V-V11 | De andere gemeente blijft ongemoeid | R-036 |
| V-V12 | Twee keer tegelijk vernietigen: één verklaring | R-036 |

## De ADR's

[P] Twee nieuwe ADR's, eerst als voorstel, met de skill `adr`. Niets wordt gebouwd voor Matthijs akkoord gaf op de
ADR die het raakt.

| ADR | Onderwerp | Wat erin beslist wordt |
| --- | --- | --- |
| 0040 | Bewaren: categorie en termijn afleiden | Waar de categorieën staan (een tabel per gemeente, of vast in het domein); hoe "laatste wijziging" wordt afgeleid en uit welke tabellen; wat bij een zaak hoort; de peildatum (ADR-0015); welke metadata van B-038 art. 2.5 er al zijn en welke ontbreken |
| 0041 | Vernietigen: het proces, de rollen en wat blijft | Het akkoord en de uitzondering als rijen; wie vernietigt en met welke databaserol en welke sleutel van de objectopslag (ST5); de verklaring; de audit (ST6); het herstel (ST7); de lock op de melding (ADR-0033); de volgorde database en objectopslag |

- [P] Aanvullingen: ADR-0012 (een rol die mag verwijderen), ADR-0024 (het doel), ADR-0029 (afleiden), ADR-0030
  (Object Lock: vijftien jaar vanaf het opslaan is korter dan vijftien jaar vanaf de laatste wijziging; omzeilen
  alleen bij vernietigen), ADR-0036 (de vernietiging in "wie zag mijn gegevens").
- [P] Eén dreigingsmodel: `docs/dreigingsmodel/vernietigen.md`. Het zwaarste risico is te vroeg of het verkeerde
  vernietigen; dat is niet terug te draaien.
- [A] Geen nieuwe dependency.

## Vragen aan Matthijs

Per vraag de opties en een voorstel [P]. Antwoorden kan per nummer, bijvoorbeeld "ST3: A".

### ST1: waar komen de regels en de code?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Een eigen context `docs/context/archief/` en een eigen module `apps/api/src/archief/` | Bewaren geldt voor melding én aanvraag, en later voor Jeugd; geen van beide contexten groeit verder | Een derde context: `regel-ids.test.ts` en de dekkingstest moeten haar ook lezen |
| B | In `wmo-aanvraag`, waar de bronnen al staan | Geen nieuwe context | De termijn hangt aan de melding; bewaren is geen aanvraag |

**Voorstel: A** [P].

### ST2: hoeveel bouwen we in stap 10?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Bewaren en vernietigen: eerst de metadata (fase B), dan de lijst, de controle en het vernietigen (fase C), met een eigen akkoord tussen B en C | De hele route van begin tot eind, klein; alle tien open vragen krijgen een antwoord in code | Fase C is het enige in het platform dat niet terug te draaien is; ongeveer acht PR's met de zware CI-jobs |
| B | Alleen bewaren (fase B); vernietigen blijft een plan | Klein en zonder risico; voldoet aan "de bewaarmetadata zijn gezet" uit de flows | De vraag wat vernietigen doet met de audit, de back-up en Object Lock blijft liggen, en het datamodel groeit door zonder die toets |

**Voorstel: A** [P], met het akkoord op ADR-0041 als het moment om fase C alsnog uit te stellen.

### ST3: vanaf wanneer telt de vijftien jaar, en waar hangt de termijn aan?

[F] De Wmo: vanaf de laatste wijziging van de gegevens. De selectielijst: na de afhandeling van de zaak.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Per zaak (de melding met alles wat erbij hoort), vanaf de laatste vastlegging bij die zaak. De persoon gaat mee met zijn laatste zaak (P9) | Volgt de Wmo letterlijk; nooit eerder dan de selectielijst toelaat, want afronden is zelf een wijziging; werkt ook als afronden later verandert | Een late wijziging (een retourbericht, een taak) schuift de dag op; een tweede zaak van dezelfde persoon verlengt de eerste niet |
| B | Per zaak, vanaf de dag dat de melding `afgerond` werd | Volgt de selectielijst letterlijk; één vaste dag | Een wijziging na het afronden telt niet mee, terwijl de Wmo dat wel zegt |
| C | Per persoon: het hele dossier in één keer, vanaf de laatste wijziging in welke zaak ook | Dichter bij "het dossier" uit de Wmo | Eén nieuwe melding houdt alles van vijftien jaar terug vast; botst met P9 |

**Voorstel: A** [P]. Een raadpleging, een back-up en een herstel tellen niet als wijziging [A]. [Q] voor de
archiefcollega blijft: of zij A of B wil.

### ST4: wat doen we met wat geen categorie heeft?

[F] Nu kan alleen een toekenning een zaak afronden (8.1.1). Een melding die blijft lopen, een contactmoment zonder
melding en de geschiedenis van teams hebben geen categorie die ik uit een bron kan halen.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Het blijft staan en heet "geen categorie"; het komt nooit op de lijst. De vraag gaat naar de archiefcollega | Verzint geen termijn (harde regel); niets gaat weg zonder bron | Gegevens zonder einde, tot er een antwoord is |
| B | Alles krijgt de vijftien jaar van de Wmo | Elk gegeven heeft een einde | Voor een anoniem contactmoment of een teamlidmaatschap is art. 5.3.4 niet de bron |

**Voorstel: A** [P].

### ST5: wie controleert en wie vernietigt?

[F] I-017 (praktijk): een lijst, controle door de vakafdeling, dan vernietigen; een dossier kan worden
uitgezonderd. Wie lokaal accordeert, staat er niet. [F] Verwijderen uit de objectopslag kan alleen met de sleutel
beheer, die de API niet heeft.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Het systeem leidt de lijst af. De teamleider van het team controleert in de werkplek (akkoord of uitzonderen), met vaste velden zonder inhoud. Vernietigen is een beheercommando zoals het herstel: een kortlevende pod, alleen wat akkoord heeft en nog aan de beurt is, met het actortype `beheer` | Twee partijen; geen nieuwe rol en geen nieuwe testgebruiker; de sleutel die mag verwijderen is er alleen tijdens de run; het patroon van back-up en herstel bestaat al | Geen knop "vernietigen" in de werkplek; de teamleider oordeelt zonder inhoud te zien |
| B | Een nieuwe rol `archiefbeheerder` met een eigen scherm, die de lijst opstelt en vernietigt; de teamleider controleert | Een herkenbare rol uit de praktijk [A] | Een nieuwe rol in de realms, nieuwe testgebruikers, en de API krijgt een sleutel die Object Lock omzeilt |
| C | De beheerder (Bram, Lotte) doet alles in `/beheer` | Het kleinst | Eén persoon; geen controle door de vakafdeling |

**Voorstel: A** [P], met een [Q] voor het klantpanel: wie accordeert in de praktijk.

### ST6: wat gebeurt er met de auditregels van een vernietigde zaak?

[F] Harde regel: de audit groeit alleen. [F] Een auditregel bevat ID's, de actor, het doel en de handeling, geen
inhoud. [Q] Of de audit een eigen categorie heeft of bij de zaak hoort, is een vraag voor de archiefcollega.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | De auditregels blijven. De vernietiging schrijft er een bij. De harde regel verandert niet | Niets onomkeerbaars zonder antwoord van de archiefcollega; later alsnog vernietigen kan altijd; de inwoner kan blijven zien wie er keek | ID's van een persoon en van medewerkers blijven langer dan de zaak (B-020 art. 5 lid 1 onder e) |
| B | De auditregels van de zaak gaan mee; alleen de verklaring blijft. De harde regel krijgt een uitzondering | Niets blijft langer dan nodig | Verandert een harde regel, LES-0009 en `oefen-herstel.sh`, op een vraag die nog open staat |

**Voorstel: A** [P], en de vraag uitdrukkelijk bij de archiefcollega en de privacy officer.

### ST7: wat doet een herstel uit een back-up van vóór de vernietiging?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | De verklaringen blijven bij een herstel staan, zoals de audit. Het herstel vernietigt in dezelfde transactie opnieuw wat een verklaring heeft; `oefen-herstel.sh` toetst het | Vernietigd blijft vernietigd | Het herstel wordt ingewikkelder; een tweede ding dat "alleen groeit" |
| B | Het herstel meldt alleen welke vernietigde zaken terug zijn | Eenvoudig | Vernietigde gegevens staan er weer, tot iemand opnieuw vernietigt |

**Voorstel: A** [P]. [Q] Hoe lang een back-up zelf blijft, is geen deel van dit plan (zie "Buiten dit plan").

### ST8: wat ziet de inwoner?

[F] De inwoner heeft recht op de bewaartermijn of de criteria daarvoor, "indien mogelijk" (B-020 art. 15 lid 1
onder d).

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Bij "mijn zaak" een vaste zin met het criterium (vijftien jaar na de laatste wijziging, met de wet erbij), zonder datum | De datum schuift; een criterium klopt altijd | De inwoner moet zelf rekenen |
| B | De vroegste dag van vernietigen als datum | Concreet | Wekt de verwachting dat het op die dag gebeurt; de dag verandert bij elke wijziging |
| C | Niets | Geen werk | Het recht blijft dan bij een verzoek per brief |

**Voorstel: A** [P]. De tekst stelt Matthijs vast.

## Aannames om te bevestigen

Zonder bezwaar gaan ze zo de regels in.

- [A] "Vijftien jaar later" is dezelfde dag en maand vijftien jaar later; de zaak staat op de lijst vanaf de dag
  daarna. De Algemene termijnenwet verschuift deze dag niet: het is geen termijn voor de inwoner. 29 februari
  krijgt een eigen case (V-B4).
- [A] Bij een zaak horen: de melding, de betrokkenheden, de toewijzingen, het verslag met alle versies, de
  reacties en correcties, de documenten met alle versies in de objectopslag, het persoonlijk plan, de taken, de
  berichten en hun kennisgevingen, de aanvraag, de conceptbeschikkingen, de toets, de beschikking, de toewijzing
  en de berichten in de uitgaande wachtrij met hun XML.
- [A] Vernietigen is echt verwijderen, niet onleesbaar maken. De verklaring bevat geen persoonsgegevens.
- [A] De vernietigingslijst en het vernietigen rekenen met de echte klok. Een peildatum in de toekomst kan de
  lijst tonen, maar nooit iets vernietigen. Tests zetten een zaak met een laatste wijziging van ruim vijftien jaar
  geleden klaar via de databasedriver.
- [A] De categorieën staan als synthetische instelling per gemeente, gevuld met 8.1.1 uit de lijst van 2020. Het
  definitieve voorstel staat in ADR-0040.
- [A] Het systeem vernietigt nooit uit zichzelf. Er komt geen proces dat op een tijdstip zelf vernietigt.
- [A] De metadata van de Archiefregeling voor documenten die langer dan tien jaar blijven (de programmatuur, de
  uitkomst van integriteitscontroles, een permanent kenmerk; B-038 art. 2.7 en 2.8) loopt stap A1 na. De sha256 is
  er al; een periodieke controle ervan niet.

## Vragen voor anderen (niet voor Matthijs om te beantwoorden)

- **Archiefcollega:** telt de termijn vanaf de laatste wijziging of vanaf de afhandeling (ST3); de categorie van
  een contactmoment, van een melding zonder vervolg en van de audittrail (ST4, ST6); of het Selectiebesluit 2027 is
  vastgesteld; wie de verklaring van vernietiging ondertekent.
- **Privacy officer:** de auditregels na vernietiging (ST6); werkaantekeningen (GC-069); oude versies van verslag
  en conceptbeschikking (BS-I6); de XML met BSN (KB-I4); vernietigen op verzoek en de leeftijdsgrenzen.
- **Klantpanel of Centric:** wie in de praktijk controleert en accordeert (ST5).

## Stappen voor de bouw

Eén pull request per stap, als draft geopend; `pnpm controle` groen bij elke stap, en `pnpm controle:omgeving` bij
elke stap van fase B en C (alleen in CI: de cloudomgeving heeft geen Docker). Tests eerst. Nummers: ADR-0040 en
0041, R-034 tot en met R-036, migraties vanaf `0035`; wat het eerst op `main` komt, krijgt het eerstvolgende
nummer.

### Fase A: documenten (na akkoord op dit plan)

1. **A1. Bronnen.** De selectielijst in het bronregister (B-052: gelezen, waar en welke versie); de status van het
   Selectiebesluit 2027; B-038 art. 2.5 tot en met 2.8 tegen wat een document nu heeft; de flows van B-021 en
   B-023 naar B-022, B-038 en B-039. Dit plan en de besluiten in `docs/ontwerp/` en de context.
2. **A2. De regels.** R-034 tot en met R-036 en een woordenlijst; de tests lezen de nieuwe context (ST1).
3. **A3. De concept-cases** in `wacht-op-plan/`, met de datums uitgerekend en met een test nagelopen.
4. **A4. ADR-0040 en ADR-0041 als voorstel,** en `docs/dreigingsmodel/vernietigen.md`.
5. **A5. Eén concept-specificatie:** `bewaren-en-vernietigen.feature`. Alleen Matthijs keurt goed en verplaatst.

Daarna wacht de bouw op Matthijs: akkoord op ADR-0040 voor fase B en op ADR-0041 voor fase C.

### Fase B: bewaren

1. **B1. Het domein.** De categorie, de laatste wijziging en de vroegste dag van vernietigen, zonder framework,
   met de unittests van V-B1 tot en met V-B7.
2. **B2. De migratie en de afleiding.** De categorieën per gemeente; de laatste wijziging afgeleid uit de tabellen
   van de zaak. De migratie slaagt ook op een database uit een back-up (LES-0014).
3. **B3. De API.** De velden bij `GET /meldingen/:id` en bij de documenten; de vaste zin bij
   `GET /portaal/meldingen/:id`. Geen nieuwe raadpleging: de bestaande auditregel dekt het.
4. **B4. De schermen.** De zaak en de documenten in de werkplek, "mijn zaak" in het portaal; componenttests,
   schermenboek en axe voor de eigen schermen.

### Fase C: vernietigen (na akkoord op ADR-0041)

1. **C1. Doel, rol en migratie.** Het doel in R-005; de tabellen voor het akkoord, de uitzondering en de
   verklaring; een databaserol die mag verwijderen, alleen voor het beheercommando.
2. **C2. De lijst en de controle.** `GET /vernietigingslijst` voor de teamleider en de handelingen akkoord en
   uitzonderen; eerst de lock op de melding (ADR-0033); de weigeringen met hun auditregel; gelijktijdigheid met twee
   echte transacties (LES-0015).
3. **C3. Het scherm** in de werkplek, met de kop, de doelbalk, het schermenboek en axe.
4. **C4. Vernietigen in de database.** Het beheercommando: alleen met akkoord, alleen wat nog aan de beurt is, in
   één transactie per zaak, met de verklaring en de auditregel. Getest op wat het moet weigeren (LES-0007).
5. **C5. Vernietigen in de objectopslag.** Alle versies van elk document, met de sleutel beheer; wat er gebeurt
   als de database slaagt en de opslag niet; aanvulling op ADR-0030.
6. **C6. Het herstel.** De verklaringen blijven staan en het herstel vernietigt opnieuw (ST7);
   `test-herstel-schema.sh`, `test-herstel-audit.sh` en `oefen-herstel.sh`.
7. **C7. Het cluster.** `pnpm cluster:vernietig` als kortlevende pod, het netwerkbeleid en
   `controleer-afscherming.sh`. Label `cluster` op de PR.
8. **C8. De acceptatielaag en de stand.** DSL, drivers en stappen voor de goedgekeurde specificatie;
   `tests/scenarios.ts`; "wie zag mijn gegevens" (R-024); de demo, `CLAUDE.md` en een stand in `docs/reviews/`.

[A] Kosten van Actions: fase A raakt alleen documenten en slaat de zware jobs over. Fase B en C zijn samen twaalf
PR's met de job `omgeving`; C5 tot en met C7 ook met `cluster`.

## Gedeelde bestanden en nummers

- [F] Tegelijk worden de open punten van fase B en C afgehandeld. Dat raakt code en kan migraties maken; fase A van
  dit plan raakt alleen documenten. Vóór fase B: de nummers opnieuw nakijken op `main`.
- [P] `regels.md` van `wmo-melding` en `wmo-aanvraag`: alleen het blok van de regel die de stap verandert.
- [P] `tests/scenarios.ts`, `tests/dsl/`, `tests/stappen/` en de drivers: alleen in C8.
- [P] `CLAUDE.md`: alleen de regels van de eigen routes en het eigen commando. De harde regel over de audit
  verandert niet bij ST6 A.

## Buiten dit plan

- Vernietigen op verzoek van de inwoner (B-001 art. 5.3.5): vraagt eigen regels voor het verzoek, de
  weigergronden en de leeftijd. Het vernietigen van fase C wordt zo gebouwd dat "op verzoek" er later als
  aanleiding bij kan.
- Blijvend bewaren en overbrengen naar een archiefdienst (B-022 art. 5.4): de Wmo-categorieën zijn alle
  "vernietigen".
- De categorieën voor afwijzen, intrekken en "ziet af" (8.2, 8.4.1): die uitkomsten bestaan nog niet.
- De bewaartermijn van back-ups en van de objectopslag buiten de database (DOC8, VS3): na de PoC (besluit 1 in
  `plan-vervolg-in-sporen.md`).
- Opslag binnen de EU (B-038 art. 2.1): een eis aan de uitrol, niet aan de lokale omgeving.
- Een export met metadata op verzoek (B-038 art. 2.4).
- De beheergebeurtenissen van Keycloak (BE-A3).
