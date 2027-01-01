# Regels: archief (bewaren en vernietigen)

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één golden case. Code verwijst naar het
regel-ID. De nummers lopen door na die van `docs/context/wmo-aanvraag/regels.md` (R-025 tot en met R-033); een test
weigert een nummer dat in twee bestanden staat.

Stand 2026-12-20: van R-034 zijn het domein en de afleiding gebouwd (stap B1 tot en met B4); R-035 en R-036 zijn niet gebouwd. De tekst volgt de besluiten in
`docs/ontwerp/plan-stap-10.md` ("ST1" tot en met "ST8" en de aannames, akkoord van Matthijs op 2026-12-20). De golden
cases GC-172 tot en met GC-191, GC-215, GC-216, GC-226, GC-227, GC-252, GC-267 en GC-268 staan in `golden-cases/`.
Waar deze regels een bestaande regel veranderen (R-005, R-017, R-018, R-019 en R-024 in
`wmo-melding`), verandert die tekst pas in de pull request van de bouwstap.

Geldigheid, voor alle regels hieronder: [A] de regel geldt in het product vanaf de dag dat hij gebouwd is. De
wettelijke delen gelden zoals de wet luidt vanaf 2027-01-01: de Wmo 2015 (versie `2026-07-01_0`), de Archiefwet 2026,
het Archiefbesluit 2026 en de Archiefregeling 2026 (B-022, B-039, B-038), en de selectielijst van 2020 als
selectiebesluit (B-052; B-022 art. 12.2). Tot en met 2026-12-31 gelden de Archiefwet 1995 en de Archiefregeling
(B-021, B-023); deze regels worden niet voor die datum gebouwd.

Labels: [F] feit met bron, [P] voorstel of eigen productregel, [A] aanname, [Q] open vraag.

## R-034 De bewaartermijn van een zaak

- Bron:
  - B-001, Wmo 2015 art. 5.3.4 lid 1 [F]: het college bewaart de persoonsgegevens vijftien jaar vanaf de laatste
    wijziging, of langer als dat redelijkerwijs nodig is voor de taak.
  - B-022, Archiefwet 2026 art. 5.1 en 5.3 [F]: bewaren en vernietigen volgens het selectiebesluit. Art. 12.2 [F]:
    een selectielijst van vóór 2027 geldt als selectiebesluit.
  - B-052, de selectielijst van 2020, procestype 8, resultaat 8.1.1 [F]: een verstrekte Wmo-voorziening wordt
    vernietigd na vijftien jaar, of zoveel langer als nodig, met als herkomst Wmo art. 5.3.4. Par. 1.4 [F]: de
    bewaartermijn begint na de afhandeling van de zaak. Par. 1.5 [F]: alles wat bij een zaak is vastgelegd, krijgt
    dezelfde waardering, op het resultaat van de zaak.
  - B-038, Archiefregeling 2026 art. 2.5 [F]: per document onder meer de categorie uit het selectiebesluit en de
    bewaartermijn.
  - B-020, AVG art. 15 lid 1 onder d [F]: de betrokkene heeft recht op de bewaartermijn of, als dat niet mogelijk
    is, de criteria daarvoor.
  - Per zaak rekenen, vanaf de laatste vastlegging; wat een vastlegging is; wat bij de zaak hoort; "geen
    categorie"; de vaste zin in het portaal: eigen productregel [P] (ST3, ST4, ST8; P9 in
    `docs/context/wmo-melding/besluiten-personen-en-doelen.md`).
- Geldig: zie boven.
- Regel:
  - De bewaartermijn hoort bij de **zaak**: de melding met alles wat erbij is vastgelegd (ST3). Bij de zaak horen
    de melding, de betrokkenheden, de toewijzingen aan een consulent, het verslag met alle versies, de reacties en
    de correctieverzoeken, de documenten met alle versies in de objectopslag, het persoonlijk plan, de taken, de
    berichten en hun kennisgevingen, de aanvraag, de conceptbeschikkingen, de toets, de beschikking, de toewijzing
    aan de aanbieder en de berichten in de uitgaande wachtrij.
  - Een zaak heeft een **categorie** uit het selectiebesluit van de gemeente zodra ze is afgehandeld met een
    resultaat waarvoor de gemeente een categorie heeft. Nu is er één: een melding die `afgerond` is door het
    bekendmaken van een toekenning (R-030; per post is dat het vastleggen van de verzending) heeft de categorie 8.1.1, "Wmo-voorziening verstrekt", met een
    bewaartermijn van vijftien jaar en de grondslag Wmo 2015 art. 5.3.4.
  - **De laatste wijziging** van een zaak is de kalenderdag in Nederlandse tijd (Europe/Amsterdam) van de laatste
    vastlegging bij die zaak, door wie ook: een medewerker, de inwoner of de systeemactor. Een raadpleging, een
    geweigerde poging, een back-up en een herstel zijn geen vastlegging. De controle en de uitzondering van R-035
    ook niet: ze gaan over het vernietigen, niet over de zaak.
  - **De vroegste dag van vernietigen** is dezelfde dag en maand, zoveel jaar na de laatste wijziging als de
    bewaartermijn van de categorie telt. Is de laatste wijziging 29 februari en heeft het jaar van afloop die dag
    niet, dan is het 1 maart [A]. De Algemene termijnenwet verschuift deze dag niet: het is geen termijn voor de
    inwoner [A].
  - Een categorie hoort bij één domein (migratie 0053). Deze regel gaat over de Wmo; voor Jeugd geldt R-046 in
    `docs/context/jeugd/regels.md`, met dezelfde rekenregel.
  - De laatste wijziging en de vroegste dag van vernietigen worden afgeleid op een peildatum, niet opgeslagen
    (ADR-0029, ADR-0015). Een latere vastlegging schuift de dag op. Ook het resultaat geldt op de peildatum: op een
    peildatum van vóór het bekendmaken heeft de zaak nog geen categorie [P].
  - Elk onderdeel van de zaak neemt de categorie, de grondslag en de vroegste dag van de zaak over; een document
    heeft geen eigen termijn (B-052 par. 1.5).
  - **Geen categorie** (ST4): een melding die nog loopt, een contactmoment zonder melding (R-019), en de
    geschiedenis van teams, medewerkers en lidmaatschappen (R-023) hebben geen categorie. Ze hebben geen vroegste
    dag van vernietigen en komen nooit op de vernietigingslijst. Het systeem verzint geen termijn.
  - De **persoon** heeft geen eigen termijn: hij blijft zolang er een zaak of een contactmoment van hem is (R-036).
  - In de werkplek staan bij de zaak de categorie, de grondslag, de laatste wijziging en de vroegste dag van
    vernietigen, en bij de documenten de categorie, de grondslag en de vroegste dag van de zaak (GC-177), of "geen
    categorie". Dat is geen nieuwe raadpleging: de auditregel van het inzien
    dekt het.
  - In het portaal staat bij "mijn zaak" een vaste zin met het criterium (hoe lang de gemeente bewaart, vanaf
    wanneer, en op grond van welke wet), zonder datum (ST8). De tekst stelt Matthijs vast.
- Open vragen:
  - [Q] Telt de termijn vanaf de laatste wijziging (de Wmo) of vanaf de afhandeling (de selectielijst)? Besloten is
    de laatste wijziging; die dag ligt nooit vóór de afhandeling, want afronden is zelf een vastlegging.
    Archiefcollega.
  - [Q] De categorie van een contactmoment zonder melding, van een melding die nooit wordt afgerond en van de
    geschiedenis van teams. Archiefcollega (`contactmoment.md` CA3, `beheer.md` BE-A5).
  - [Q] De categorieën voor afwijzen, intrekken en "ziet af" (B-052: 8.2 met vijf jaar, 8.4.1 met zes weken).
    Intrekken bestaat sinds R-048 van wmo-aanvraag en R-049 van jeugd; tot de archivaris antwoordt, heeft zo'n zaak geen
    categorie. Dat geldt ook voor een aanvraag die is afgewezen (R-088 van wmo-aanvraag, R-093 van jeugd) of niet is behandeld (R-090 van wmo-aanvraag, R-094 van jeugd), en voor een Wmo-zaak die is doorgestuurd of gesloten zonder besluit (R-091 en
    R-092 van wmo-aanvraag). Bij Jeugd zijn die twee besloten op 2026-12-31 (ADR-0055) en nog niet gebouwd; ook daar komt er geen categorie tot dat antwoord er is. 8.2 is korter dan de vijftien jaar van de Wmo.
  - [Q] "Of zoveel langer als nodig": wie bepaalt dat, en hoe? Nu alleen per zaak, met de uitzondering van R-035.
  - [Q] Is er een Selectiebesluit 2027 vastgesteld, en verandert het procestype 8? Archiefcollega.
  - [F] Een zaak blijft langer dan de feestdagentabel reikt. Opgelost op 2026-12-22 (#505; ADR-0015, aanvulling): elk
    scherm toont een termijn die niet te bepalen is als "onbekend", en een jaar gaat nooit uit de tabel.
  - [Q] De metadata voor documenten die langer dan tien jaar blijven (B-038 art. 2.7 en 2.8): de programmatuur, de
    uitkomst van integriteitscontroles en een permanent kenmerk. Niet in stap 10; ADR-0040.
- Golden cases: GC-172 tot en met GC-179.
- Code: `apps/api/src/archief/domain/bewaartermijn.ts` (het resultaat, de categorie, de laatste wijziging en de
  vroegste dag van vernietigen; stap B1); `application/bewaring-afleiden.ts` en
  `adapters/database/bewaring-opslag.ts` (de afleiding uit de audit per objecttype) en migratie
  `0037-bewaarcategorie` (stap B2); de poort `Bewaringlezer` en de vaste velden in
  `apps/api/src/wmo-melding/application/bewaring.ts`, bij `GET /meldingen/:id`, `GET /meldingen/:id/documenten` en
  `GET /portaal/meldingen/:id` (stap B3); de schermen in `apps/werkplek/src/ZaakScherm.tsx`,
  `DocumentenScherm.tsx` en `apps/portaal/src/ZaakScherm.tsx` (stap B4). [P] De zin in het portaal is een voorstel;
  een zaak zonder categorie krijgt daar geen zin.

## R-035 De vernietigingslijst en de controle

- Bron:
  - B-022, Archiefwet 2026 art. 5.3 [F]: vernietigen als de bewaartermijn voorbij is.
  - B-039, Archiefbesluit 2026 art. 4.1 [F] en B-038, Archiefregeling 2026 art. 4.1 [F]: vernietigen volgens een
    vastgestelde procesbeschrijving, met de rollen en hoe wordt vastgesteld dat er vernietigd is.
  - B-001, Wmo 2015 art. 5.3.4 lid 1 [F] en B-052, 8.1.1 [F]: langer bewaren als dat redelijkerwijs nodig is.
  - I-017 (praktijk, niet zelf nagelezen): een vernietigingslijst, controle door de vakafdeling, dan vernietigen;
    een dossier kan worden uitgezonderd.
  - Wie controleert, wat hij ziet, de uitzondering met reden en einddatum, en wanneer een akkoord vervalt: eigen
    productregel [P] (ST5).
- Geldig: zie boven.
- Regel:
  - **De vernietigingslijst** van een gemeente bevat op een peildatum elke zaak met een categorie waarvan de
    vroegste dag van vernietigen vóór de peildatum ligt, en die niet is uitgezonderd. Op de vroegste dag zelf
    staat de zaak er nog niet op; de dag erna wel. De lijst wordt afgeleid, niet opgesteld: niemand zet er een
    zaak op of haalt er een af.
  - Een zaak met een **toekenning die nog loopt** staat er niet op, tot en met de einddatum van de toekenning [P] (AUD-085, akkoord
    2026-12-24; GC-226). De vroegste dag van vernietigen verandert daar niet door (R-034). Ligt er geen einddatum vast, dan staat de zaak er wel
    op en zegt de lijst dat ze niet bekend is; de teamleider oordeelt [P].
  - **De teamleider** van het team van de zaak ziet de lijst van de eigen teams, met vaste velden zonder inhoud:
    het nummer van de zaak, de categorie, de grondslag, de laatste wijziging, de vroegste dag van vernietigen, tot en met
    wanneer de voorziening was toegekend (AUD-085), en de stand van de controle. Geen naam, geen BSN, geen tekst uit de zaak, zoals in de teamwerkvoorraad (R-005,
    ADR-0020). Elke getoonde zaak schrijft een auditregel.
  - De teamleider geeft per zaak **akkoord** of **zondert uit**. Uitzonderen vraagt een reden en een einddatum in
    de toekomst; zonder een van beide wordt het geweigerd met `422`. Een uitgezonderde zaak staat niet op de lijst
    tot en met de einddatum en komt daarna terug, zonder akkoord.
  - **Het overzicht van uitgezonderde zaken** [P] (akkoord 2026-12-28; GC-267). De teamleider ziet van de eigen teams welke zaken nu zijn uitgezonderd: het
    nummer, de laatste wijziging, tot en met wanneer, de reden, wie het vastlegde en wanneer. Van de zaak zelf staat er niet meer dan op de lijst. Elke getoonde
    zaak schrijft een auditregel.
  - De teamleider kan een uitgezonderde zaak een **andere einddatum** geven, eerder of later [P] (akkoord 2026-12-28; GC-268). Dat is een nieuw oordeel met een eigen
    reden en een dag na vandaag. Het verzoek noemt de uitzondering die de teamleider zag; geldt die niet meer, dan `409` met `uitzondering geldt niet meer`.
  - Een akkoord geldt voor de zaak zoals ze toen was. Komt er daarna een vastlegging bij de zaak, dan verschuift
    de vroegste dag (R-034), gaat de zaak van de lijst en **vervalt het akkoord**.
  - Een akkoord van tijdens de toekenning telt nooit, ook niet als de toekenning daarna afloopt [P]: de teamleider oordeelt dan opnieuw (AUD-085;
    GC-252).
  - Akkoord en uitzondering zijn vastleggingen met een auditregel en veranderen niet meer; een nieuw oordeel is een
    nieuwe rij. Het laatste oordeel telt.
  - Wie geen teamleider van het team is, krijgt `404` met een auditregel; zonder de rol `teamleider` `403`.
  - Het systeem vernietigt nooit uit zichzelf, ook niet met akkoord (R-036).
  - Bijzondere bijstand heeft een eigen lijst met dezelfde opzet, voor de inkomensteamleider (R-073 van inkomen). Een teamleider van de Wmo ziet daar niets van.
- Open vragen:
  - [Q] Begint de termijn van de Wmo pas na de einddatum van de toekenning, zoals bij Jeugd (R-046 van jeugd), of vanaf de laatste
    wijziging (R-034)? Nu het laatste. Archiefcollega.
  - [Q] Wie controleert en accordeert in de praktijk, en kan de teamleider oordelen zonder inhoud te zien?
    Klantpanel of Centric.
  - [Q] Welk doel schrijft de teamleider bij het controleren? [P] Een nieuw doel in R-005, vast te leggen in
    ADR-0041; `termijnen bewaken` past niet.
  - [Q] Een zaak zonder team (de toewijzing is geëindigd, het team bestaat niet meer): wie controleert dan?
    ADR-0041.
  - [Q] Mag de reden van een uitzondering in het overzicht van het team staan, en blijven als de zaak weg is? Nu wel, en het scherm vraagt om niets over de
    inwoner te schrijven. Nadeel: het is vrije tekst, dus het systeem kan het niet tegenhouden. Dezelfde vraag als P5 van inkomen. Privacy officer.
  - [Q] Moet de procesbeschrijving van B-038 art. 4.1 een document van de gemeente zijn, naast wat het systeem
    afdwingt? Archiefcollega.
- Golden cases: GC-180 tot en met GC-183, GC-185, GC-226, GC-252, GC-267 en GC-268.
- Code: `apps/api/src/archief/domain/vernietigingslijst.ts` (op de lijst of niet, de stand, de toets van een
  uitzondering), `application/vernietigingslijst.ts` (de lijst bekijken, akkoord geven en uitzonderen) en
  `adapters/http/vernietigingslijst.controller.ts`: `GET /vernietigingslijst`, `GET /vernietigingslijst/uitgezonderd`, `POST /vernietigingslijst/:zaak/akkoord`
  en `.../uitzonderen`. Het doel `bewaartermijn bewaken` staat in R-005; de tabel `vernietigingsoordeel` in migratie
  0038. Een auditregel met dat doel is geen vastlegging bij de zaak (R-034; ADR-0040, optie 2A).
  - [P] Een oordeel over een zaak die niet op de lijst staat, of een tweede akkoord: `409` met `reden`
    (`niet op de lijst`, `al akkoord`) en een auditregel. Een uitgezonderde zaak staat niet op de lijst; haar einddatum wijzigt
    vanuit het overzicht. Meteen intrekken kan niet: de vroegste nieuwe einddatum is morgen.
  - [P] De reden van een uitzondering is hoogstens 500 tekens.
  - Het scherm: `apps/werkplek/src/VernietigingslijstScherm.tsx` (`/vernietigingslijst`, rol `teamleider`), met de
    doelbalk `bewaartermijn bewaken`. [P] Akkoord met één klik, zonder vraag vooraf: een akkoord vernietigt niets en
    vervalt als de zaak verandert. Eronder staat het overzicht van uitgezonderde zaken (`Uitgezonderd.tsx`, gedeeld met bijzondere bijstand; het formulier in
    `ZaakUitzonderen.tsx`). [P] Geen link naar de zaak: het doel geeft geen toegang tot de inhoud. [P] Met een
    peildatum in het adres is de lijst alleen-lezen, want een oordeel geldt op de dag van vandaag.

## R-036 Vernietigen en de verklaring

- Bron:
  - B-022, Archiefwet 2026 art. 5.3 [F]: vernietigen als de bewaartermijn voorbij is, met passende maatregelen.
  - B-038, Archiefregeling 2026 art. 4.2 [F]: een verklaring van vernietiging, met welke documenten, uit welk
    systeem, onder welke artikelen van het selectiebesluit en hoe.
  - B-052, par. 1.4 [F]: bij het vernietigen van het origineel mogen ook digitale kopieën niet meer beschikbaar
    zijn.
  - B-020, AVG art. 5 lid 1 onder e [F]: niet langer bewaren dan nodig.
  - Vernietigen als beheercommando, wat er blijft, de auditregels, en wat een herstel doet: eigen productregel [P]
    (ST5, ST6, ST7; de harde regel over de audittrail in `CLAUDE.md`, LES-0009).
- Geldig: zie boven.
- Regel:
  - **Vernietigen** is een beheercommando, geen handeling in de werkplek of het portaal (ST5). Het draait per
    gemeente, als de beheerrol (actortype `beheer`), met een databaserol die mag verwijderen en met de sleutel van
    de objectopslag die de lock mag omzeilen; geen van beide heeft de API.
  - Het commando vernietigt een zaak alleen als op dat moment, op de echte klok, alle drie gelden: de zaak staat op
    de vernietigingslijst, het laatste oordeel is een akkoord, en dat akkoord is niet vervallen (R-035). Een
    peildatum in de toekomst kan de lijst tonen, maar nooit iets vernietigen. Anders wordt de zaak overgeslagen
    met een auditregel `vernietigen geweigerd` en de reden. Loopt de toekenning nog, dan is die reden `toekenning loopt nog`, ook als er
    een akkoord is van vóór die regel (AUD-085; GC-227). Na de einddatum is de reden `geen akkoord`, tot de teamleider opnieuw oordeelt (GC-252).
  - Vernietigen is verwijderen, niet onleesbaar maken: alles wat bij de zaak hoort (R-034) gaat weg, in de
    database en in de objectopslag, met alle versies. Eerst de lock op de melding (ADR-0033).
  - **De persoon** gaat mee als dit zijn laatste zaak was en er geen contactmoment van hem is; anders blijft hij
    (P9). Dat geldt over alle domeinen heen: kent een ander domein hem nog, dan blijft hij ook (ADR-0042; R-046 in
    `docs/context/jeugd/regels.md`). De uitvoer zegt niet waarom iemand blijft. Een bericht dat bij geen zaak hoort (het
    bericht na een herstel, R-021) houdt hem niet vast en gaat met hem mee [P].
  - Per zaak ontstaat een **verklaring van vernietiging**: het nummer van de zaak, de categorie en de grondslag, de
    laatste wijziging en de vroegste dag van vernietigen, het tijdstip, het systeem, hoe er vernietigd is, wie
    akkoord gaf (het ID van de medewerker) en het aantal documenten. Geen naam, geen BSN, geen adres en geen tekst
    uit de zaak.
  - **De auditregels van de zaak blijven** (ST6). De vernietiging schrijft er een bij, met het actortype `beheer`.
    De audit groeit alleen; de harde regel verandert niet.
  - De verklaringen groeien alleen, zoals de audit. **Een herstel** uit een back-up van vóór de vernietiging laat
    de verklaringen staan en vernietigt in dezelfde transactie opnieuw wat een verklaring heeft (ST7). Vernietigd
    blijft vernietigd.
  - Dat geldt ook als de hele database weg is. Elke echte run schrijft daarom **het vernietigingsregister** buiten de
    database: alle verklaringen en de objecten die nog weg moeten. Een herstel in een database die de back-up niet kent,
    gebruikt het. Ontbreekt het of is het onvolledig, dan weigert het herstel, tot de beheerder dat uitdrukkelijk opheft;
    de auditregel van het herstel noemt dat (ADR-0041, aanvulling 2026-12-24) [P].
  - Twee runs tegelijk maken één verklaring per zaak. De andere gemeente blijft ongemoeid.
  - De inwoner ziet een vernietigde zaak niet meer in het portaal. Wat "wie zag mijn gegevens" van de vernietiging
    toont, staat in R-024 zodra het gebouwd is.
- Open vragen:
  - [Q] Horen de auditregels bij de zaak, of hebben ze een eigen categorie en termijn? Ze bevatten ID's van de
    persoon en van medewerkers, geen inhoud. Tot er een antwoord is, blijven ze (ST6). Archiefcollega en privacy
    officer.
  - [Q] Wie ondertekent de verklaring, en moet ze naar de archivaris? Archiefcollega.
  - [Q] Een back-up van vóór de vernietiging bevat de zaak nog (B-052 par. 1.4). Hoe lang een back-up blijft, is
    geen deel van stap 10 (DOC8, VS3).
  - [Q] Als de database slaagt en de objectopslag niet: de volgorde en het opnieuw proberen. ADR-0041.
  - [Q] Vernietigen op verzoek van de inwoner (B-001 art. 5.3.5): niet in stap 10. De verklaring krijgt een
    aanleiding, zodat "op verzoek" er later bij kan [P].
  - [Q] Mogen oude versies van het concept van het verslag en van de conceptbeschikking, en werkaantekeningen,
    eerder weg dan de zaak (B-052 par. 1.4 en 1.5: concepten hoeven niet bewaard, opschonen mag)? Nu niet: ze gaan
    met de zaak mee (R-017, `besluit.md` BS-I6, GC-069). Privacy officer en archiefcollega.
- Bijzondere bijstand: hetzelfde commando vernietigt ook dossiers van Inkomen, na de zaken van de Wmo (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27). De verklaring noemt het domein, en een termijn in jaren of in
  weken. Een fout in het ene domein houdt het andere niet tegen.
- Golden cases: GC-184, GC-186 tot en met GC-191, GC-215, GC-216, GC-227 en GC-252.
- Code: `apps/api/src/archief/domain/vernietigen.ts` (het besluit per zaak en de verklaring),
  `application/vernietigen.ts` (de ronde: per zaak een transactie, eerst de lock, dan opnieuw toetsen),
  `adapters/database/vernietig-opslag.ts`, het commando in `apps/api/src/vernietiger/`
  (`pnpm --filter @uitvoeringsplatform/api vernietig <gemeente>`) en migratie `0039-vernietiger-verwijdert`, met `0069-vernietiger-leest-einddatum` (de
  rechten van de rol `vernietiger_<gemeente>`, met een test per tabel en per kolom); stap C4. De tabellen
  `vernietigingsverklaring` en `te_vernietigen_object` staan in migratie 0038. De objectopslag (stap C5):
  `application/objecten-opruimen.ts`, `adapters/database/object-wachtrij.ts` en
  `apps/api/src/objectopslag/objectvernietiger.ts` (elke versie en elke delete-marker, met de sleutel beheer;
  ADR-0030, aanvulling 2026-12-21). Het herstel (stap C6): `apps/api/src/database/herstel.ts`, stappen 9c en 9d,
  getoetst in `scripts/ci/test-herstel-schema.sh`, geval 7. Het cluster (stap C7): `scripts/cluster/vernietig.sh`
  (`pnpm cluster:vernietig`), het netwerkbeleid `vernietig` en de oefening in `scripts/cluster/oefen-herstel.sh`. Het
  vernietigingsregister: `application/vernietigingsregister.ts`, `adapters/objectopslag/registeropslag.ts` en
  `apps/api/src/database/herstel-register.ts`, getoetst in `scripts/ci/test-herstel-register.sh`.
- Keuzes bij het bouwen van het commando (stap C4), ter beoordeling:
  - [P] De auditregel bij een weigering heet `vernietigen geweigerd`; de reden (`geen akkoord`, `niet aan de
    beurt` of `toekenning loopt nog`) staat in de uitvoer van het commando en niet in de audit, want een auditregel heeft geen veld voor een
    reden. [Q] Moet de reden ook in de audit staan? Dan krijgt de handeling de reden in haar naam.
  - [P] Zonder `--voer-uit` is de run een proef: ze verandert niets en schrijft per bekeken zaak een auditregel
    `raadplegen`. Met `--zaak=<nummer>` (herhaalbaar) alleen die zaken.
  - [P] Een run vernietigt hoogstens 500 zaken; de rest meldt ze als uitgesteld, en een volgende run gaat verder
    (dreigingsmodel VN-D1).
  - [P] Een zaak die bezet is (de lock komt niet binnen `lock_timeout`, of er komt tijdens de run iets bij dat
    naar de zaak wijst) blijft staan, met een auditregel `vernietigen bezet`; een volgende run neemt haar mee.
  - [P] De persoon blijft ook als er nog een taak, een verslagversie, een reactie, een correctieverzoek of een
    bericht van een andere zaak naar hem wijst; dat is ruimer dan "geen zaak en geen contactmoment" en volgt uit
    de verwijzingen in de database. De herkomst van zijn gegevens gaat mee als er geen persoon meer naar wijst.
  - [Q] Het contactmoment waaruit de melding ontstond, blijft staan: het heeft geen categorie (R-034, open vraag).
    De persoon van zo'n contactmoment blijft dan ook. Archiefcollega.
  - [P] De rol `vernietiger_<gemeente>` kan een rij niet vergrendelen met `FOR UPDATE` (dat vraagt het recht om te
    wijzigen); ze neemt de lock via de functie `vergrendel_melding_voor_vernietigen`, die alleen zij mag
    uitvoeren (ADR-0012, aanvulling 2026-12-21 bij migratie 0039).
  - [A] Het ID van een vernietigde zaak komt niet terug: een melding krijgt een willekeurig ID (een UUID). De
    verklaring heeft dat ID als sleutel.
- Keuzes bij het bouwen van de objectopslag (stap C5), ter beoordeling:
  - [P] Als de database slaagt en de objectopslag niet, blijft het object op de lijst en de verklaring zonder het
    tijdstip "objecten verwijderd"; het commando eindigt met een fout en een volgende run maakt het af (het
    antwoord op de open vraag hierboven, ADR-0041 optie 4A).
  - [P] Is van een zaak elk object weg, dan krijgt de verklaring het tijdstip en komt er een auditregel
    `objecten vernietigen` bij (actortype `beheer`, doel `bewaartermijn bewaken`). Een zaak zonder documenten
    krijgt die ook: de verklaring is dan meteen compleet.
  - [P] Een object waar nog een document in de database naar wijst, gaat niet weg. Dat hoort niet voor te komen;
    de zaak staat dan als "niet gelukt" in de uitvoer.
  - [P] De uitvoer noemt nummers van zaken en aantallen, nooit de sleutel van een object.
- Keuzes bij het bouwen van het herstel (stap C6), ter beoordeling:
  - [P] Het herstel schrijft per zaak die het opnieuw vernietigt een auditregel `opnieuw vernietigen na herstel`
    (actortype `beheer`, doel `bewaartermijn bewaken`), naast de regel van het herstel zelf. De verklaring van de
    eerste vernietiging blijft de verklaring; er komt geen tweede.
  - [P] Een dossier bijzondere bijstand gaat op dezelfde manier opnieuw weg, met zijn betaling. Die auditregel heeft het doel `bewaartermijn inkomen bewaken` (R-073 van inkomen).
  - [P] De uitvoer van het herstel noemt het aantal zaken, niet hun nummers; die staan in de audit.
  - [P] De lijst van objecten die nog weg moeten, is na het herstel die van vóór het herstel: het herstel zet de
    objectopslag niet terug, dus wat daar al weg was, blijft weg.
