# ADR-0031: Berichten in het portaal en de kennisgeving per e-mail

- Status: besloten
- Datum: 2026-10-23
- Beslisser: Matthijs (briefing B, vraag 3 en R-VB1; besluiten voor de bouw punt 11, 2026-10-23)

## Context

GC-051 vraagt twee dingen [F]:

1. de ontvangstbevestiging staat als **bericht** voor de inwoner in het portaal (R-VB1: het portaal is het
   officiële kanaal, mits de inwoner daarmee instemde, B-007 art. 2:8);
2. binnen **48 klokuren** nadat het bericht toegankelijk werd, krijgt de inwoner een **e-mail** dat er een
   bericht klaarstaat, op het adres dat hij opgaf, tenzij hij zich afmeldde (B-007 art. 2:10 lid 1). De 48
   uren lopen door het weekend; de Algemene termijnenwet geldt niet voor uren (B-006 art. 4 onder a).

Verder geldt [F]:

- een bericht in het portaal geldt als verzonden zodra het toegankelijk wordt (B-007 art. 2:19 onder b), en
  het bestuursorgaan moet kunnen bewijzen wanneer berichten zijn verzonden en ontvangen (art. 2:25);
- nu toont het portaal de bevestiging alleen op het scherm na het melden; er is geen bericht en geen
  e-mailadres. De instemming met het portaal bestaat al (`instemming_portaal`, ADR-0028);
- er mag niets naar buiten: lokaal en in CI geen echte mail (CLAUDE.md);
- het geheugen op de lokale machine is krap (zie het plan D4).

Dit raakt meerdere dingen die later duur zijn om terug te draaien: een nieuw persoonsgegeven (het
e-mailadres), een wachtrij met een termijn, een proces dat mail verstuurt, een nieuwe dienst en een nieuwe
dependency. Daarom eerst dit ADR.

## Opties

### 1. Waar het bericht staat

- **A. Een tabel `bericht` in de gemeentedatabase**, per persoon, met de soort, de melding, het tijdstip
  van toegankelijk worden en de inhoud als momentopname. Alleen toevoegen. [P]
  - Voor: het bewijs van art. 2:25 staat bij de rest; scheiding per gemeente zoals altijd.
  - Tegen: de inhoud staat er twee keer (de bevestiging is ook af te leiden uit de melding).
- B. Alleen afleiden uit de melding, zonder eigen bericht.
  - Tegen: een bericht moet zijn zoals het verzonden is (art. 2:25); een latere regelwijziging zou het
    verleden veranderen.

### 2. Het e-mailadres en afmelden

- **A. Eigen tabellen, alleen toevoegen:** `kennisgevingsadres` (persoon, adres, tijdstip; het laatste
  telt) en `kennisgevingafmelding` (persoon, tijdstip; aan- en afmelden als rijen, de laatste telt). De
  inwoner zet het adres in het portaal, bij "mijn gegevens" en optioneel bij het melden. [P]
- B. Het adres in de tabel `persoon`.
  - Tegen: `persoon` komt uit de BRP en wordt niet bijgewerkt (ADR-0024 P4); het adres is van de inwoner
    zelf, met eigen herkomst.

### 3. De wachtrij en het versturen

- **A. Een wachtrij in de gemeentedatabase en een apart proces, de kennisgever** (hetzelfde image als de
  API, een eigen ingang en een eigen Deployment). [P]
  - Bij het bericht ontstaat een rij `kennisgeving` met `uiterlijk` = toegankelijk + 48 uur. De
    kennisgever loopt elke minuut per gemeente de open kennisgevingen af, verstuurt, en legt elke poging
    vast als rij in `kennisgevingverzending`; alleen toevoegen, de status wordt afgeleid (ADR-0029).
  - Twee kennisgevers tegelijk: elk neemt een kennisgeving pas na `pg_try_advisory_xact_lock`, dus nooit
    dubbel. Geen UPDATE-recht nodig.
  - Voor: de API maakt geen verbinding naar buiten; alleen de kennisgever mag naar de mailserver
    (NetworkPolicy). Valt hij even weg, dan verstuurt hij bij de volgende ronde; de 48 uur zijn dan nog ruim.
  - Tegen: een extra pod (ongeveer 80 MiB).
- B. Hetzelfde, maar binnen het API-proces (een timer).
  - Voor: geen extra pod.
  - Tegen: de API krijgt verbinding naar de mailserver; bij meer replica's draait de timer meermaals.
- C. Direct versturen bij het melden.
  - Tegen: mislukt de mail, dan is er niets dat het opnieuw probeert; de 48 uur zijn niet te bewaken.

### 4. Hoe de mail weggaat

- **A. SMTP met `nodemailer`** (nieuwe dependency; MIT-0, geen eigen dependencies, gangbaar). [P]
- B. Zelf SMTP schrijven over een socket.
  - Tegen: TLS, authenticatie en foutafhandeling zelf bouwen; geen reden om dat risico te nemen.
- C. De HTTP-API van een mailvanger of mailprovider.
  - Tegen: bindt aan één leverancier; SMTP werkt met elke server.

### 5. De mailvanger lokaal, in CI en in kind

- **A. Mailpit** (MIT; `axllent/mailpit:v1.31.6` op digest). Vangt alle mail op, stuurt niets door; de
  tests lezen de mail via de HTTP-API van Mailpit. Niet ondertekend, dus de policy-controller laat het
  alleen op digest toe, zoals Keycloak en postgres (ADR-0023). Ongeveer 20 MiB. [P]
- B. Een eigen nep-SMTP-server in de tests.
  - Tegen: toetst niet wat een echte SMTP-server terugzegt.

## Besluit (voorstel)

Bij elk punt optie A:

- **Bericht:** tabel `bericht` met een momentopname van de bevestiging; geen vrije tekst van de inwoner (de
  hulpvraag staat er niet in). Het ontstaat in de handeling `melding indienen`, alleen als de inwoner met
  het portaal instemde; geen eigen auditregel (zoals de instemming, ADR-0028). Lezen in het portaal is
  `raadplegen` op het bericht, doel `eigen zaak volgen`.
- **E-mailadres:** `kennisgevingsadres` en `kennisgevingafmelding`, alleen toevoegen. Zetten en afmelden is
  een handeling van de inwoner met een auditregel, doel `eigen zaak volgen` [P]; het adres staat nooit in
  een log, een foutmelding of de audit.
- **Kennisgeving:** wachtrij in de gemeentedatabase, de kennisgever als eigen proces en Deployment, met
  een nieuwe systeemactor `kennisgever` en een nieuw doel `kennisgeving sturen`, grondslag B-007 art. 2:10
  lid 1. Elke verzending een auditregel `kennisgeving sturen` op het bericht. Geen adres of afgemeld: een
  rij `niet verstuurd` met de reden, en geen mail.
- **De mail zelf:** geen persoonsgegevens en geen gegevens over de zaak: "Er staat een bericht voor u
  klaar in Mijn Wmo van gemeente Vlietdorp", met de link naar het portaal.
- **SMTP:** `nodemailer`; lokaal, in CI en in kind naar Mailpit. Alleen de kennisgever mag naar Mailpit.

## Gevolgen

- Positief: het bewijs van art. 2:25 staat in de database (toegankelijk, verstuurd, niet verstuurd met
  reden); de 48 uur zijn per kennisgeving te controleren; de API blijft zonder verbinding naar buiten.
- Negatief: twee nieuwe pods in kind (de kennisgever en Mailpit, samen ongeveer 100 MiB), een nieuwe
  dependency, en een proces dat in de omgevingstest naast de API moet draaien.
- Open vragen:
  - [Q] Post als de inwoner niet instemde (art. 2:8); nu ontstaat er dan geen bericht.
  - [Q] De berichtenbox van MijnOverheid (art. 2:19 onder c; art. 2:10 lid 3).
  - [Q] De aangekondigde wijziging van art. 2:10 per 2027-01-01 is niet nagelezen.
  - [Q] Een bericht ook bij registreren als melding (R-019), als de cliënt met het portaal instemde.
  - [Q] Hoe lang een verzending wordt opnieuw geprobeerd, en wie een kennisgeving ziet die de 48 uur
    dreigt te halen.
- Omkeerbaarheid: hoog. De kennisgever is een los proces; SMTP werkt met elke server. Het bericht en het
  adres zijn eigen tabellen; schrappen kost een migratie, niets anders hangt eraan.

## Bouw (na besluit)

- **B3a:** het bericht en de berichten in het portaal (GC-051 verwachting 1), het e-mailadres en afmelden.
- **B3b:** de kennisgever, Mailpit in compose en kind, en de mail (GC-051 verwachting 2).

## Aanvulling bij de bouw (B3b, 2026-10-23)

Met akkoord van Matthijs op het plan voor B3b (2026-10-23). Het besluit blijft staan; dit is hoe het gebouwd
is, en waar het afwijkt.

- **Geen tabel `kennisgeving` als wachtrij.** De wachtrij volgt uit de berichten zonder afgeronde poging in
  `kennisgevingverzending`; `uiterlijk` (toegankelijk + 48 uur) wordt berekend, niet opgeslagen. Hetzelfde
  gedrag met één tabel minder, zoals ADR-0029 (afleiden in plaats van bijwerken) [P]. Een unieke index staat
  hoogstens één afgeronde poging per bericht toe.
- **Eén tabel voor adres en afmelden.** `kennisgevingvoorkeur` (al in B3a) in plaats van
  `kennisgevingsadres` en `kennisgevingafmelding`: elke keuze een rij, de laatste telt. Gelijkwaardig en
  eenvoudiger [P].
- **Een eigen databaserol `kennisgever_<gemeente>`.** De kennisgever is het enige onderdeel met een
  verbinding naar buiten. Hij leest van een bericht alleen ID, persoon en tijdstip (kolomrechten, niet de
  inhoud), leest de voorkeur, en voegt alleen een poging en een auditregel toe. Het init-script van postgres
  maakt de rol; een bestaand volume vraagt één keer `pnpm infra:down` [P].
- **Opnieuw proberen** (open vraag hierboven, deels beantwoord): na een mislukte poging opnieuw na 5 minuten,
  zonder maximum, ook na de 48 uur; dan een waarschuwing in de log met het ID van het bericht [P]. Wie dat in
  de werkplek ziet, blijft [Q].
- **Liever dubbel dan geen mail** [A]: mislukt de commit nadat de mail weg is, of zet beheer een back-up van
  daarvoor terug, dan gaat de mail nog eens. De mail zegt niets over de zaak (dreigingsmodel KG8).
- **De 48 uur als verstreken tijd** [A], ook bij de overgang naar wintertijd.
- **SMTP:** `nodemailer` 10 heeft eigen types; `@types/nodemailer` is niet nodig. In kind SMTP met TLS vanaf de
  verbinding naar Mailpit (`--smtp-require-tls`), met het certificaat van de eigen CA; lokaal en in CI zonder
  TLS op 127.0.0.1.
- **Ritme:** elke minuut; in kind elke 15 seconden en bij `pnpm lokaal` elke 10, zodat de rooktest en een demo
  niet lang wachten [P].
- **Dreigingsmodel:** `docs/dreigingsmodel/kennisgeving.md`.

## Aanvulling (2026-11-14): na een herstel geen e-mail tot de voorkeur opnieuw is ingesteld (KG9)

- Status: besloten (Matthijs, 2026-11-13).

### Aanleiding

- [F] Een herstel uit een back-up zet ook `kennisgevingvoorkeur` terug naar de stand van de back-up, ook over een
  latere afmelding of een nieuw adres heen (dreigingsmodel `kennisgeving.md`, KG9). De auditregels van na de
  back-up blijven staan (LES-0009).
- [F] `herstel` (`apps/api/src/database/herstel.ts`) weet al wie het betreft: de personen met een auditregel
  `kennisgeving instellen` die niet in de back-up staat. `herstel.sh` meldt alleen hun persoons-ID.
- [F] De kennisgever beslist op de laatste voorkeur. Na een herstel is dat de voorkeur uit de back-up. Hij kan dus
  mailen naar iemand die zich had afgemeld, of naar een oud adres.
- [F] De open vraag in KG9 was: wie vraagt die inwoners de voorkeur opnieuw in te stellen, en wat doet de
  kennisgever tot dan?

### Besluit van de eigenaar (2026-11-13)

1. Na een herstel stuurt de kennisgever geen e-mail aan de betrokken personen, tot de persoon de voorkeur opnieuw
   heeft ingesteld via `PUT /portaal/kennisgeving`.
2. Elke betrokken persoon krijgt een bericht in het portaal: de instelling voor e-mail is teruggezet en moet
   opnieuw. Het herstel maakt dat bericht, in naam van de beheerder.

### Vorm

- **Een markering als rij, niet als vlag.** Een nieuwe tabel `kennisgeving_opnieuw_instellen` (persoon, voorkeur,
  bericht, tijdstip). `voorkeur` is de laatste voorkeur van de persoon op het moment van het herstel, dus de
  voorkeur uit de back-up; null als die er niet is. Alleen toevoegen, zoals de rest van de kennisgeving. [P]
- **Afgeleid, niet gewist.** Een persoon moet de voorkeur opnieuw instellen zolang er een markering is waarvan
  `voorkeur` gelijk is aan zijn laatste voorkeur (`is not distinct from`, dus ook beide null). `PUT
  /portaal/kennisgeving` voegt een nieuwe voorkeur toe; die is dan de laatste, en de markering geldt niet meer.
  Er is geen DELETE of UPDATE nodig, en geen extra stap in `PUT`. Zo ook ADR-0029 (afleiden in plaats van
  bijwerken). [P]
  - Waarom de voorkeur en niet het tijdstip: het tijdstip van de markering komt van de klok van de database bij
    het herstel, dat van de voorkeur van de klok van de API. Een verwijzing hangt niet van klokken af. [P]
  - Een tweede herstel uit een nog oudere back-up: de markering staat niet in die back-up, maar het herstel
    leidt de personen opnieuw af uit de audit, en die groeit alleen. Wie in de tussentijd iets veranderde, wordt
    weer gemarkeerd. [F] (zie `herstel.ts`)
- **Gezet door het herstel, in dezelfde transactie.** Na het terugzetten van de auditregels: per persoon uit de
  lijst die als `persoon` bestaat een bericht, een markering en een auditregel. Een persoon die pas na de back-up
  ontstond, bestaat na het herstel niet meer; die heeft dan ook geen voorkeur en geen berichten. Het herstel
  telt hem en slaat hem over. [P]
- **De kennisgever.** Een gemarkeerde persoon krijgt geen mail. De poging wordt `niet verstuurd` met de nieuwe
  reden `opnieuw instellen`, en de auditregel `kennisgeving niet sturen`. Dat is een afgeronde poging: dat bericht
  krijgt later ook geen mail meer. Berichten na het opnieuw instellen krijgen weer gewoon mail. [P]
  - Waarom niet wachten tot de persoon de voorkeur opnieuw instelt: dan blijft het bericht in de wachtrij. De
    wachtrij neemt de oudste 100 per ronde (`PER_RONDE`); wachtende berichten kunnen dan de rest tegenhouden.
    En een mail lang na het bericht helpt de inwoner weinig. [P]
  - De markering gaat vóór afgemeld en geen adres: die voorkeur is juist niet te vertrouwen. [P]
- **Het bericht.** In de bestaande tabel `bericht` (R-021), met een nieuwe soort `voorkeur opnieuw instellen`.
  Zo'n bericht hoort bij geen melding: `bericht.melding` mag daarom leeg zijn, alleen niet bij een
  ontvangstbevestiging (een check). De inhoud is een momentopname van een vaste tekst (art. 2:25, B-007),
  zonder wettelijke claim:

  > We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. Stel die
  > opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". Tot u dat doet, sturen we u geen
  > e-mail als er een nieuw bericht voor u klaarstaat.

  De tekst staat in `apps/api/src/wmo-melding/domain/bericht.ts`. Het portaal toont het bericht, en bij de
  voorkeur een melding zolang die opnieuw moet. `GET /portaal/kennisgeving` geeft `opnieuwInstellen`. [P]
- **Audit: één regel per bericht.** Het herstel schrijft per bericht een auditregel: actor de databaserol
  (`current_user`), actortype `beheer`, handeling `voorkeur opnieuw instellen gevraagd`, objecttype `bericht`, het
  ID van het bericht, en als doel hetzelfde doel als de auditregel van het herstel (`herstel uit <bestand>, ...`).
  Waarom niet één regel met de aantallen: een inwoner die vraagt wie wat met zijn gegevens deed (B-001 art.
  5.3.2), vindt zijn eigen regel; een aantal zegt niet wie. Het aantal staat in de uitvoer van het herstel. [P]
  Het doel volgt de beheerscripts (regels.md R-005, de [Q] over een doel voor beheer).
- **Rechten (migratie 0021).** De migraties draaien als beheerrol (ADR-0012); het herstel ook, en die is eigenaar.
  De app-rol mag de markering alleen lezen (`SELECT`), voor `GET /portaal/kennisgeving`. De rol
  `kennisgever_<gemeente>` leest alleen `persoon` en `voorkeur` van de markering. Niemand anders dan de beheerrol
  voegt toe. [P]
- **Migratie 0021** haalt de checks eerst weg en maakt ze opnieuw, zoals 0019. Zo slaagt ze ook op een database
  die net uit een back-up van vóór 0021 is teruggezet (ADR-0012, aanvulling 2026-11-14). [F]

### Aannames en open vragen

- [A] Wie een voorkeur instelde, gebruikt het portaal. Het bericht is informatie over een instelling, geen
  besluit; de eis van instemming (art. 2:8, B-007) voor de ontvangstbevestiging passen we hier niet toe.
- [Q] Art. 2:10 lid 1 (B-007) vraagt een kennisgeving, tenzij de inwoner liet weten die niet te willen. Na een
  herstel weten we zijn laatste keuze niet meer. Mailen naar het adres uit de back-up kan tegen een afmelding
  ingaan; niet mailen kan tegen de wens van een inwoner ingaan die wel mail wilde. De eigenaar koos voor niet
  mailen tot de inwoner kiest. Of dat juridisch past, is niet getoetst.
- [Q] Een inwoner die het portaal niet opent, ziet het bericht niet en krijgt ook geen mail. Een brief of een
  taak in de werkplek is niet gebouwd.
- [A] Het herstel slaat een persoon over die na de back-up ontstond: die persoon bestaat dan niet meer.

### Toetsen (eerst rood)

- Unit: `besluit` met een markering geeft `niet verstuurd`, reden `opnieuw instellen`, ook bij afgemeld; de
  kennisgever mailt dan niet; na een nieuwe voorkeur weer wel. `GET /portaal/kennisgeving` geeft
  `opnieuwInstellen`.
- Integratie (postgres): de markering vervalt door `PUT`; de kennisgever-rol kan de markering lezen maar niet
  toevoegen.
- `scripts/ci/test-herstel-schema.sh`: na het herstel is de persoon gemarkeerd, staat er een bericht met de vaste
  tekst, een auditregel per bericht, en de audit is alleen gegroeid.
- `scripts/cluster/oefen-herstel.sh`: na het herstel staat er een bericht, de kennisgever stuurt `niet
  verstuurd` met reden `opnieuw instellen`, en na het opnieuw instellen geldt de markering niet meer.

### Gevolgen

- Positief: na een herstel gaat geen mail naar een adres dat de inwoner misschien niet meer wil. [P]
- Negatief: een inwoner die wel mail wilde, mist die tot hij de voorkeur opnieuw instelt. [P]
- Raakt R-021 (een nieuwe soort bericht, een nieuwe reden) en KG9. Een migratie, geen nieuwe dependency.
- Omkeerbaarheid: hoog. De tabel en de reden weghalen; de berichten blijven staan (alleen toevoegen). [F]

## Aanvulling (2026-12-05): de kennisgeving vanaf 2027-01-01 (Awb art. 2:10 lid 2)

- Status: optie a besloten (Matthijs, 2026-12-05, besluit 15 in `docs/ontwerp/plan-vervolg-in-sporen.md`) en gebouwd.
  Het landen op het bericht na het inloggen: V1 besloten (Matthijs, 2026-12-05) en gebouwd (zie onder; ADR-0018 en
  ADR-0026, aanvulling 2026-12-05). Optie b: besloten (Matthijs, 2026-12-05: erbij bouwen, zonder op de juridische
  toets te wachten; de link blijft) en gebouwd, met migratie 0024 (spoor 8, stap A). De teksten stelt Matthijs vast in
  de pull request. De vragen 2, 3 en 4 voor de juridische toets blijven open; wie toetst, is open.

### Aanleiding

- [F] Per 2027-01-01 treedt art. 2:10 lid 2 Awb (B-007) in werking: "De kennisgeving ontsluit het bericht of bevat
  informatie over de aard en de rechtsgevolgen van het bericht en vermeldt, voor zover van toepassing, de termijn
  voor het verrichten van een handeling door de geadresseerde." Gelezen op 2026-12-05 in de wet zelf (Stb. 2023, 183,
  art. I onderdeel D, https://zoek.officielebekendmakingen.nl/stb-2023-183.xml) en in het inwerkingtredingsbesluit
  (Stb. 2024, 321, punt 4: art. 2:10 lid 2 per 2027-01-01, https://zoek.officielebekendmakingen.nl/stb-2024-321.xml).
  Zie ook `docs/context/wmo-melding/wetswijzigingen-2027-01-01.md`, onderdeel 1.
- [F] Tot nu toe noemde de mail alleen dat er een bericht klaarstaat, met een link naar de lijst met berichten
  (`PORTAAL_URL` met `/berichten`).
- [F] Het ID van een ontvangstbevestiging was `B-<ID van de melding>` (`melding-indienen.ts`). Een link naar het
  bericht zou dus het ID van de melding in de mailbox zetten.

### Besluit en vorm (optie a)

- **De link gaat naar het bericht zelf**: `PORTAAL_URL` + `/berichten/<ID>`, met het ID gecodeerd
  (`linkNaarBericht` in `domain/kennisgeving.ts`). Verder blijft de mail gelijk: de gemeente, dat er een bericht
  klaarstaat, en de link. Geen inhoud, geen naam, geen datum. [P]
- **Een eigen ID voor elk nieuw bericht**: `B-<willekeurig ID>`, niet meer afgeleid van de melding. Zo staat er
  niets over de zaak in de link (KG11). Berichten die al bestonden, houden hun ID; een bericht van een herstel had al
  een eigen ID (`B-HERSTEL-<uuid>`). [P]
- **Geen nieuwe rechten en geen migratie**: de rol `kennisgever_<gemeente>` leest van een bericht al ID, persoon en
  tijdstip (kolomrechten, migratie 0017). Meer heeft de link niet nodig; de inhoud en de soort blijven buiten
  zijn bereik. [F]
- **Eén vorm van de mail, ook vóór 2027-01-01**: de link naar het bericht kan onder lid 1 ook, en zo is er geen
  wissel op de datum en geen peildatum in `kennisgevingsmail`. Een kennisgeving op of na 2027-01-01 bij een bericht
  van eind 2026 krijgt dezelfde mail. [P] Komt optie b, dan krijgt de mail wel een peildatum (zie onder).
- **Instellingen**: de kennisgever leest `PORTAAL_URL` zoals voorheen; `leesKennisgeverInstellingen` geeft nu
  `portaalUrl` (zonder `/` aan het eind) in plaats van `berichtenUrl`. Geen nieuwe variabele.

### Na het inloggen bij het bericht uitkomen (V1 besloten en gebouwd)

[F] Wie de link opent zonder sessie, ziet het startscherm, kiest de gemeente en logt in. De BFF stuurt na
`/auth/terug` altijd naar `PORTAAL_URL` + `/` (`auth.controller.ts`); de inwoner komt dan op "mijn zaken", niet op het
bericht. Met een sessie opent de link het bericht meteen. Een doel na het inloggen raakt ADR-0018 en ADR-0026, en een
open redirect is dan een dreiging. Daarom eerst dit voorstel. [F] Matthijs gaf op 2026-12-05 akkoord op V1; gebouwd
zoals hieronder, met de vorm in ADR-0018 en ADR-0026 (aanvulling 2026-12-05).

- **V1 (voorstel): het doel in de BFF, als ID en niet als adres.** Het portaal geeft op `/berichten/:id` het ID mee bij
  het inloggen: `GET /auth/inloggen/:gemeente?bericht=<ID>`. De BFF van het portaal (alleen met `BFF_APP=portaal`)
  neemt het alleen aan als het past bij `^[A-Za-z0-9-]{1,100}$`, anders laat hij het weg en logt hij gewoon in. Het
  ID gaat mee in de inlogpoging in de opslag van de BFF (`InlogPoging`, naast de PKCE-verifier), niet in een cookie of in de state
  naar Keycloak. Na een geslaagde `/auth/terug` stuurt de BFF naar `PORTAAL_URL` + `/berichten/` + het gecodeerde ID;
  na een fout of een weigering naar `/?inloggen=...` zoals nu. Het adres bouwt de BFF dus altijd zelf uit de vaste
  basis, een vast pad en een getoetst ID: er is geen invoer die naar een andere site kan leiden. Of het bericht van
  de inwoner is, beslist de API (404, met een auditregel). De werkplek negeert de parameter.
  - Toetsen (eerst rood): unittests op de BFF met een geldig ID, `https://elders.example`, `//elders.example`,
    `/\elders`, `../x`, een te lang ID, een ID met `%2F`, en de werkplek; een integratietest in
    `inloggen.integratie.test.ts` die na het inloggen op `/berichten/<ID>` uitkomt; een portaaltest voor de link op
    het startscherm. Dreigingsmodel: KG12 in `kennisgeving.md`.
  - Raakt `apps/bff/src/auth/`, `apps/bff/src/sessie/sessie-opslag.ts`, `apps/portaal/src/Startscherm.tsx` en `App.tsx` (voor het ID uit het pad). Aanvulling
    op ADR-0018 en ADR-0026.
- **V2: het doel in de browser.** Het portaal bewaart het pad in `sessionStorage` vóór het inloggen en gaat er na het
  inloggen heen, alleen als `paginaUitPad` er een bericht in leest. Geen wijziging in de BFF, maar wel opslag in de
  browser, een stap die alleen in een echte browser te toetsen is, en een pad dat blijft staan als het inloggen
  mislukt. [P] Niet gekozen: V1 houdt het doel op de server en is met een unittest te toetsen.
- Zonder V1 of V2 ontsluit de link het bericht alleen voor wie al is ingelogd. [A] Dat is voor de toets van lid 2
  zwakker; daarom moest een van beide vóór 2027-01-01 op `main` staan. Gekozen: V1.

### Optie b (besloten en gebouwd)

De mail noemt per soort bericht wat het is, wat het betekent en, als er een termijn is, de datum. De link naar het
bericht blijft. [F] Matthijs besloot op 2026-12-05 dit erbij te bouwen, zonder op de juridische toets te wachten: met
de link én de tekst voldoet de mail in beide lezingen van "ontsluiten". Gebouwd zoals hieronder voorgesteld; wat bij
de bouw bijkwam, staat onder "Bij de bouw".

| Soort | Wat het is | Wat het betekent | Termijn |
| --- | --- | --- | --- |
| `ontvangstbevestiging` | "Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen" | "De gemeente onderzoekt uw situatie. Dat onderzoek is uiterlijk op [datum] klaar (Wmo 2015, art. 2.3.2 lid 1)." | "U kunt een persoonlijk plan indienen, in elk geval tot en met [datum] (Wmo 2015, art. 2.3.2 lid 2)." |
| `voorkeur opnieuw instellen` | "Uw keuze voor e-mail moet opnieuw worden ingesteld" | "Tot u dat doet, krijgt u geen e-mail als er een nieuw bericht klaarstaat." | Geen |

- De zinnen bij de ontvangstbevestiging volgen R-008 en de uitleg die het portaal al toont (R-VB1, R-VB3: "in elk
  geval tot en met"). Matthijs stelt de tekst vast; een nieuwe soort bericht krijgt pas een kennisgeving als die een
  rij in deze tabel heeft (een unittest over `BERICHTSOORTEN`).
- **Domein**: `kennisgevingsmail(gemeente, link, bericht, peildatum)` met `bericht = { soort, onderzoekTot, planTot }`;
  vóór 2027-01-01 de mail van nu, vanaf die datum de tekst uit de tabel. De datums komen uit de momentopname van het
  bericht (art. 2:25), niet opnieuw berekend.
- **Rechten**: de rol `kennisgever_<gemeente>` moet dan de soort en de twee datums lezen, niet de rest van de inhoud.
  Voorstel: een migratie met twee kolommen `onderzoek_tot` en `plan_tot` op `bericht`, gevuld bij het ontstaan en voor
  bestaande berichten uit `inhoud`, en `GRANT SELECT (id, persoon, toegankelijk_op, soort, onderzoek_tot, plan_tot)`.
  [F] Opgelost: migratie `0024` (wat het eerst op `main` komt, krijgt het eerstvolgende nummer; spoor 9 krijgt `0025`
  en `0026`, spoor 10 `0027`, zie het plan).
- **Dreigingsmodel**: KG1 en KG6 veranderen. In de mailbox staat dan dat de inwoner een melding voor ondersteuning
  deed, met twee datums. Dat zegt iets over iemands hulpvraag aan de gemeente, ook voor wie de mail onderschept of
  bij een tikfout in het adres. Daarom wordt KG6 (het adres laten bevestigen) dan dringender. [P]
- Werk: één PR met de migratie, de opslag van de kennisgever, het domein met de tabel, de tests (unit, integratie
  tegen Mailpit), R-021, de concept-case en het dreigingsmodel. [A] Twee dagen.

#### Bij de bouw (2026-12-05)

- **Vorm van de mail vanaf 2027-01-01** [P]: na "Er staat een bericht voor u klaar in Mijn Wmo van gemeente X." drie
  regels `Wat het is:`, `Wat het betekent:` en `Termijn:` (alleen als er een termijn is), dan de link. Het onderwerp
  blijft gelijk ("Er staat een bericht voor u klaar bij gemeente X"): daar staat niets over het bericht in, ook niet
  in een voorbeeld van de mailbox. De zinnen uit de tabel krijgen een punt aan het eind.
- **Peildatum** [P]: de dag van de kennisgeving in Nederlandse tijd (zoals de meldingsdatum, R-001), niet de dag van
  het bericht. Een kennisgeving op of na 2027-01-01 bij een bericht uit 2026 krijgt dus de tekst ([A] bij vraag 4;
  concept V-KG2).
- **Domein**: `KENNISGEVINGSTEKST` in `domain/kennisgeving.ts` is per soort een functie; het type eist een rij voor elke
  soort uit `BERICHTSOORTEN`, en `kennisgeving.test.ts` toetst dat. `BerichtVoorDeMail` is de soort met, alleen bij
  een ontvangstbevestiging, de twee datums.
- **Migratie 0024** [F]: de kolommen `onderzoek_tot` en `plan_tot` (`date`), gevuld uit `inhoud` (`onderzoek.einddatum`
  en `persoonlijkPlan.totEnMet`); een check `bericht_datums_bij_soort`: een ontvangstbevestiging heeft beide datums,
  een andere soort geen. Heeft een bestaande ontvangstbevestiging geen datums in de inhoud, dan weigert de migratie,
  zonder ID's, zoals 0022 en 0023. Herhaalbaar (`if not exists`, de check eerst weg), zodat ze ook slaagt op een
  database die net uit een back-up is teruggezet, van vóór of na 0024 (LES-0014). Het bericht `voorkeur opnieuw
  instellen` dat het herstel daarna maakt (KG9), heeft geen datums en past in de check; het herstel hoefde niet te
  veranderen. `test-herstel-schema.sh` neemt de back-up op de één-na-laatste migratie en laat de kennisgever na het
  herstel een ronde draaien: zo toetst het 0024 en de nieuwe kolomrechten bij een herstel.
- **Opslag**: een nieuwe ontvangstbevestiging krijgt de datums bij het ontstaan, uit de momentopname
  (`zaak-opslag.ts`); `NieuwBericht` is daarvoor alleen nog een ontvangstbevestiging met haar inhoud. De kennisgever
  leest soort en datums (`kennisgeving-opslag.ts`) en weigert een rij waarin ze niet kloppen.
- **Bevinding bij `voorkeur opnieuw instellen`** [A]: een mail bij dit bericht gaat alleen als de inwoner de voorkeur
  al opnieuw instelde voordat de kennisgever het bericht zag (anders `niet verstuurd`, reden `opnieuw instellen`). De
  tekst "moet opnieuw worden ingesteld" komt dan aan bij iemand die dat net deed. Voorgelegd in de pull request, bij
  de teksten; niets anders gebouwd.

#### Toetsen van optie b

- Unit: de mail vóór en vanaf 2027-01-01, per soort, zonder naam, kenmerk of hulpvraag, en een rij per soort
  (`kennisgeving.test.ts`); de kennisgever met de datums uit de momentopname (V-KG1) en de peildatum rond middernacht
  (V-KG2) (`kennisgever.test.ts`).
- Integratie: de mail in Mailpit bij een kennisgeving in 2027, gelezen als `kennisgever_<gemeente>`, met de datums van
  het bericht; de rol leest soort en datums, niet de inhoud of de melding (`kennisgeving.integratie.test.ts`); de
  migratie vult, weigert en is herhaalbaar (`migratie-0024.integratie.test.ts`).

### Vragen voor de juridische toets

1. Ontsluit een link naar het bericht in het portaal, dat de inwoner pas na inloggen met DigiD leest, het bericht in
   de zin van lid 2?
2. Geldt "vermeldt, voor zover van toepassing, de termijn" ook bij ontsluiten, of alleen bij de tweede mogelijkheid
   (aard en rechtsgevolgen)? De zin laat beide lezingen toe. In de eerste lezing moet de mail bij een
   ontvangstbevestiging ook bij optie a de datum van de plangelegenheid noemen.
3. Is het einde van de plangelegenheid (art. 2.3.2 lid 2 Wmo, R-008) een "termijn voor het verrichten van een
   handeling door de geadresseerde", als het product een later plan nooit weigert (R-VB3)?
4. Welk recht geldt voor een kennisgeving die op of na 2027-01-01 gaat over een bericht dat in 2026 toegankelijk werd?
   [A] Het recht op het moment van de kennisgeving; met optie a maakt het voor de mail niet uit. Met optie b wel: het product kiest de vorm op de dag van de kennisgeving (concept V-KG2).

### Toetsen

- Unit: `linkNaarBericht` (een `/` aan het eind, een ID met vreemde tekens) en de mail met de link
  (`kennisgeving.test.ts`); de kennisgever zet de link naar het eigen bericht in de mail (`kennisgever.test.ts`); het
  ID van een nieuwe ontvangstbevestiging bevat het ID van de melding niet (`berichten.test.ts`); de instellingen
  (`instellingen.test.ts`).
- Integratie: de mail in Mailpit bevat de link naar het eigen bericht en niet het ID van de melding
  (`kennisgeving.integratie.test.ts`); het bericht is op te halen met het eigen ID (`berichten.integratie.test.ts`).
- Het landen op het bericht (V1): zie ADR-0018, aanvulling 2026-12-05.
- Concept-case V-KG1 (een kennisgeving in 2027) in `docs/context/wmo-melding/wacht-op-plan/`; de golden case schrijft
  Matthijs.

### Gevolgen

- Positief: de inwoner komt met één klik bij het bericht; in de mail staat nog steeds niets over de zaak. [P]
- Negatief: het ID van een bericht staat in de mailbox (KG11), en de BFF van het portaal neemt bij het inloggen een
  parameter aan (KG12). [F]
- Raakt R-021, ADR-0018 en ADR-0026 (aanvulling 2026-12-05) en het dreigingsmodel `kennisgeving.md` (KG1, KG11, KG12).
  Optie a: geen migratie. Optie b: migratie 0024, en KG1, KG2 en KG6 veranderen. Geen nieuwe dependency.
- Negatief, optie b: vanaf 2027-01-01 staat in de mailbox dat de inwoner een melding voor ondersteuning deed, met twee
  datums; ook bij een tikfout in het adres (KG6, niet gebouwd). [F]
- Omkeerbaarheid: hoog. Terug naar de link naar de lijst is één regel; de nieuwe ID's werken met beide links. Optie b
  terug: de mail zonder de drie regels is de vorm van vóór 2027; de kolommen kunnen blijven of weg (down van 0024),
  de datums staan ook in `inhoud`. [F]

## Aanvulling (2026-12-05): een probe voor de kennisgever

- Status: besloten (Matthijs, 2026-12-05: spoor 2, stap 2 van `docs/ontwerp/plan-vervolg-in-sporen.md`).
- Aanleiding [F]: de Deployment `kennisgever` had geen probe. Een lus die blijft hangen, bijvoorbeeld op een
  verbinding die niet antwoordt, bleef onopgemerkt: er gaat dan geen kennisgeving meer uit, en de termijn van 48 uur
  loopt.
- Waarom geen HTTP-probe [F]: de kennisgever heeft geen poort en geen Service, en het netwerkbeleid laat niemand bij
  hem (`infra/k8s/base/basis/netwerkbeleid.yaml`). Een poort alleen voor een probe zou dat openbreken.
- Besluit [F]: een hartslag in een bestand. Met `KENNISGEVER_HARTSLAG` schrijft de kennisgever na de start, na elk
  bericht en na elke ronde per gemeente het tijdstip in dat bestand, ook als het mislukte
  (`apps/api/src/kennisgever/hartslag.ts`; `naElkBericht` in `Kennisgever.ronde`). Na elk bericht, omdat een ronde
  tot 100 berichten neemt en een mailserver die niet antwoordt per bericht een time-out kan kosten: dan zou een
  werkende kennisgever anders als hangend tellen (bevinding van de review op #361).
  Een exec-probe (`dist/kennisgever/probe.js`, met de node van het image) slaagt als de hartslag niet ouder is dan
  drie keer het interval plus twee minuten. Het bestand bevat alleen een getal; de probe leest geen database en geen
  netwerk. Zonder `KENNISGEVER_HARTSLAG` (`pnpm lokaal`) geen bestand.
- In het cluster: een `emptyDir` in het geheugen op `/var/run/kennisgever` (het root-filesystem is alleen-lezen) en een
  livenessProbe elke 30 seconden, na drie keer mislukken een herstart. Geen readinessProbe: zonder Service betekent
  die niets. [F]
- Bewust zo [P]: een database of mailserver die weg is, laat de kennisgever niet herstarten, want ook een mislukte
  ronde geeft een hartslag; een herstart helpt daar niet en de volgende ronde probeert het opnieuw. Dat staat al in
  de log ("ronde mislukt") en in de waarschuwing na 48 uur.
- [A] De ruimte van drie keer het interval plus twee minuten is een schatting, zonder meting.
- Borging [F]: `hartslag.test.ts` (grens, geen getal, geen bestand); `kennisgever.test.ts` (een hartslag na elk
  bericht); de omgevingstest start de gebouwde kennisgever
  met een hartslag en laat de probe slagen, en daarna falen met een hartslag van tien minuten oud.
- Omkeerbaarheid: hoog. De probe en de variabele weghalen. [F]

## Aanvulling (2026-12-06, voorgesteld): een bericht bij elke verstrekte versie van het verslag

- Status: besloten (Matthijs, 2026-12-06: akkoord op het voorstel en op de voorgestelde tekst; de vragen 1 tot en met
  6 volgens de [P] van `docs/ontwerp/voorstel-bericht-bij-het-verslag.md`). Gebouwd in stap 1: migratie 0025, de
  rij `verslag` in `KENNISGEVINGSTEKST`, het bericht in `verslag-verstrekken.ts` en `correctie-afhandelen.ts`, en het
  bericht in het portaal.

### Aanleiding

- [F] Bij het verstrekken van een verslag (R-014) en bij een nieuwe versie na een correctie (R-017) ontstaat geen
  bericht, dus gaat er geen kennisgeving uit. `BERICHTSOORTEN` kent alleen `ontvangstbevestiging` en `voorkeur opnieuw
  instellen`. Open vraag in R-014 (stand 2026-12-05).
- [F] R-014 behandelt verstrekken al als elektronisch verzenden: instemming op grond van art. 2:8, verzonden zodra
  toegankelijk (art. 2:19 onder b). Art. 2:10 lid 1 (gelezen op 2026-12-06, versie `2026-11-10_0`): plaatst het
  bestuursorgaan een bericht in een systeem waarin de geadresseerde er toegang toe heeft, dan krijgt die binnen 48 uur
  een elektronische mededeling, tenzij hij die niet wil.
- [F] Matthijs koos op 2026-12-06 de richting ("Graag"): het verslag wordt geen bericht; bij elke verstrekte versie een
  bericht dat ernaar verwijst; de kennisgever doet de rest.

### Opties

- **A. Een bericht dat naar de versie verwijst** (soort `verslag`, met verslag en versienummer, geen inhoud). [P]
  - Voor: de inhoud staat één keer, in de onveranderlijke versie (ADR-0028); het bericht is klein; de kennisgever,
    het herstel en de 48 uur werken zoals bij elk bericht.
  - Tegen: een bericht over versie 1 blijft staan als er versie 2 is; het portaal moet dat zeggen (afgeleid).
- **B. Het verslag zelf als bericht** (de zeven onderwerpen in `bericht.inhoud`).
  - Voor: één plek voor alles wat de inwoner kreeg.
  - Tegen: de inhoud (mogelijk gezondheidsgegevens) twee keer opgeslagen; twee bronnen voor dezelfde versie die
    uiteen kunnen lopen; niet gekozen in de richting van 2026-12-06.
- **C. Geen bericht, alleen een kennisgeving bij verstrekken.**
  - Tegen: de kennisgever, de wachtrij, de pogingen en het bewijs (KG10) hangen aan een bericht; dit zou een tweede
    wachtrij vragen. En de inwoner ziet in de berichten niet dat het verslag kwam.

### Besluit (voorstel)

- **Soort** `verslag` in `BERICHTSOORTEN`. Een bericht per verstrekte versie, voor `verstrektAan`, toegankelijk op
  `verstrektOp`, met een eigen willekeurig ID (KG11). `inhoud`: `{ verslag, versie, verstrektOp }`. Hoort bij
  `verstrekken` of `corrigeren`; geen eigen auditregel. Het ontstaan: ADR-0028, aanvulling 2026-12-06.
- **Opslag (migratie 0025)**: kolommen `verslag` en `versie` op `bericht` met een foreign key naar
  `verslagversie`; een check die ze bij soort `verslag` eist en bij een andere soort leeg houdt; een unieke index op
  (`verslag`, `versie`) voor deze soort; `bericht_soort_geldig` met de nieuwe soort. Herhaalbaar (LES-0014). Geen
  vulling van bestaande verslagen (vraag 1 in het voorstel).
- **Rechten**: de rol `kennisgever_<gemeente>` leest daarnaast alleen `versie`, als de mail per versie verschilt
  (vraag 4 in het voorstel); niet `verslag`, `inhoud` of `melding` (KG2).
- **Kennisgeving**: zoals bij elk bericht (48 uur, voorkeur, pogingen, KG9). Vanaf 2027-01-01 een rij `verslag` in
  `KENNISGEVINGSTEKST` met `termijn: null`; `BerichtVoorDeMail` krijgt `{ soort: 'verslag', versie }`. De teksten
  stelt Matthijs vast.
- **Portaal**: titel en kop per versie; een link naar het verslag. Bij het openen staat in het antwoord het veld `nieuwereVersie` (afgeleid,
  ADR-0029); het bericht zelf verandert niet (art. 2:25).

### Vraag voor de juridische toets

5. Is het verstrekken van de schriftelijke weergave van het onderzoek (art. 2.3.2 lid 8 Wmo) in het portaal een bericht
   dat elektronisch wordt verzonden door het te plaatsen in een systeem waarin de geadresseerde er toegang toe heeft
   (art. 2:10 lid 1 Awb), zodat binnen 48 uur een kennisgeving moet volgen? En geldt dat ook voor een nieuwe versie na
   een correctieverzoek? Eigen lezing [P]: ja, omdat R-014 het al als elektronisch verzenden behandelt (art. 2:8 en
   2:19 onder b).

### Gevolgen

- Positief: de cliënt hoort binnen 48 uur dat het verslag er is, waarop reageren (R-015) en aanvragen (R-016) volgen.
  [P]
- Negatief: per zaak twee of meer mails naar hetzelfde adres; vanaf 2027-01-01 staat in de mailbox dat het onderzoek
  is uitgevoerd (en bij een nieuwe versie dat er een correctie was). Geen inhoud. KG6 (het adres laten bevestigen) wordt
  dringender. [F]
- Raakt R-014, R-017, R-021, ADR-0028 en de dreigingsmodellen `kennisgeving.md` (KG1, KG2, KG6) en `verslag.md` (R1,
  I2, T3). Geen nieuwe dependency.
- Omkeerbaarheid: hoog. Geen bericht meer maken is één regel in twee use cases; de kolommen kunnen blijven of weg (down
  van de migratie), zolang er geen berichten van de soort zijn. Berichten die er al zijn, blijven (alleen toevoegen).
  [F]

## Aanvulling (2026-12-10): de ontvangstbevestiging van de aanvraag (R-025, migratie 0030)

- [F] Een vierde soort bericht: `ontvangstbevestiging aanvraag`. De inhoud is de momentopname van de aanvraag: de
  aanvraagdatum, de weg, de gevraagde voorziening en de uiterste beslisdatum met de uitleg (R-026). `wmo-aanvraag`
  schrijft het bericht via de poort van `wmo-melding` (ADR-0037), in de transactie van de aanvraag.
- [F] Migratie 0030 laat de soort toe en geeft `bericht` de kolom `beslissing_tot`, verplicht bij deze soort en
  verboden bij elke andere, zoals `onderzoek_tot` bij de ontvangstbevestiging van de melding. De kennisgever leest
  alleen die kolom, niet de inhoud.
- [P] De kennisgeving vanaf 2027-01-01 (Awb art. 2:10 lid 2) noemt bij deze soort wat het is ("Bevestiging dat wij uw
  aanvraag voor ondersteuning hebben ontvangen.") en wat het betekent ("De gemeente beslist uiterlijk op <datum> op uw
  aanvraag (Wmo 2015, art. 2.3.5 lid 2)."), zonder termijn voor de inwoner en zonder de voorziening. De teksten zijn
  een voorstel; Matthijs stelt ze vast, zoals de teksten van 2026-12-05.
- [F] Het portaal toont het bericht in de lijst en als bericht, met een link naar de melding.

## Aanvulling (2026-12-10): de beschikking als bericht (R-030, migratie 0031)

- [F] Een vijfde soort bericht: `beschikking`. De inhoud is de volledige tekst van de beschikking zoals ze is
  vastgesteld, als momentopname, met de laatste dag van de bezwaartermijn. `wmo-aanvraag` schrijft het bericht via de
  poort van `wmo-melding` (ADR-0037), in de transactie van het bekendmaken. Het bericht is de bekendmaking (Awb art.
  3:41 lid 1, 2:8 en 2:19 onder b); zonder instemming met het portaal wordt er niet bekendgemaakt.
- [F] Migratie 0031 laat de soort toe en geeft `bericht` de kolom `bezwaar_tot`, verplicht bij deze soort en verboden
  bij elke andere, en een unieke index: hoogstens één beschikking als bericht per melding. De kennisgever leest alleen
  die kolom, niet de inhoud.
- [P] De kennisgeving vanaf 2027-01-01 (Awb art. 2:10 lid 2) noemt bij deze soort wat het is ("Een beschikking: het
  besluit van de gemeente op uw aanvraag voor ondersteuning."), wat het betekent ("In het bericht leest u wat de
  gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar maken; in het bericht staat hoe.") en de
  termijn ("Bezwaar maken kan binnen zes weken na de dag waarop het besluit is bekendgemaakt: tot en met <datum> (Awb,
  art. 6:7 en 6:8)."). Niet de voorziening, de uitkomst of een naam (dreigingsmodel `besluit.md` BS-I4). De teksten
  zijn een voorstel; Matthijs stelt ze vast.
- [A] De laatste dag: de dagtekening plus 42 dagen, verschoven volgens Atw art. 1. [Q] voor de juridische toets of de
  mail een datum moet noemen of alleen "zes weken" (R-030).
- [F] Het portaal toont het bericht in de lijst en als bericht: het besluit, de motivering, de rechtsmiddelen met de
  laatste dag, en namens wie.


## Aanvulling (2026-12-22): berichten en mail bij Jeugd (R-039 en R-043 van jeugd)

- Status: besloten (Matthijs, 2026-12-22: akkoord op het voorstel, opties 1A, 2A, 3A en 4A).

### Aanleiding

- [F] ADR-0042 geeft Jeugd eigen tabellen, dus ook eigen berichten. R-039 van jeugd (JB4) eist dat het gezag vlak voor elke poging om te
  mailen opnieuw wordt getoetst. De kennisgever kent nu één domein en toetst alleen de voorkeur van de inwoner.
- [F] De gezagsbron vraagt om het BSN van de ouder en het kind. De kennisgever mag nu geen BSN lezen, omdat hij als enige proces een
  verbinding naar buiten heeft (dreigingsmodel `kennisgeving.md` KG2). Die twee botsen.
- [F] Vanaf 2027-01-01 ontsluit de kennisgeving het bericht, of ze noemt de aard, de rechtsgevolgen en zo nodig de termijn (B-007 art.
  2:10 lid 2). De mail kan in een gedeelde mailbox komen (dreigingsmodel `jeugd.md` JG-I4).

### Opties

**1. Wie de mail van Jeugd verstuurt**

- **1A. Dezelfde kennisgever, met per domein een bron** [P]. Een bron levert de open berichten, de tekst en het antwoord op de vraag "mag
  dit nog?". Voor: de 48 uur, de pogingen, de voorkeur en het herstel bestaan één keer. Tegen: de code verhuist uit `wmo-melding`.
- **1B. Een eigen kennisgever voor Jeugd.** Voor: de Wmo verandert niet. Tegen: een tweede proces, met dezelfde regels nog een keer.

**2. Hoe de kennisgever het gezag toetst**

- **2A. Zelf vragen, met een view die alleen de open berichten toont** [P]. De view geeft per Jeugdbericht zonder afgeronde poging het BSN
  van de ouder en het kind, de geboortedatum en of er een blokkade is. Is de mail weg, dan is de rij uit de view. Voor: de toets is vers en
  de rechten zijn klein. Tegen: de kennisgever ziet kort een BSN, en een echte gezagsbron vraagt later een tweede verbinding.
- **2B. De API toetst en zet een vlag.** Voor: de kennisgever ziet geen BSN. Tegen: tussen de vlag en de mail kan het gezag eindigen; dat
  past niet bij JB4.
- **2C. Niet toetsen bij het mailen.** De mail zegt niets over het kind en openen toetst wel. Voor: het eenvoudigst. Tegen: past niet bij JB4,
  en iemand zonder gezag krijgt een mail over een besluit.

**3. De voorkeur voor e-mail**

- **3A. Eén adres en één keuze per persoon, voor beide domeinen** [P]. Voor: de inwoner stelt het één keer in. Tegen: wie voor de Wmo een
  gedeeld adres opgaf, krijgt daar ook de mail van Jeugd; daarom optie 4A.
- **3B. Per domein.** Voor: een apart adres kan. Tegen: twee keer instellen, en een vergeten keuze is geen mail.

**4. Wat de mail zegt**

- **4A. Zonder het kind, het nummer en het woord Jeugd** [P]. Tekst hieronder.
- **4B. Zoals bij de Wmo, met de wet en het soort hulp.** Voor: concreter. Tegen: een huisgenoot of ex leest dat er jeugdhulp speelt.

### Besluit

1A, 2A, 3A en 4A.

- Zegt de bron dat de ouder niet meer bevoegd is, of geldt er een blokkade, dan gaat er geen mail. De uitkomst is `niet verstuurd` met de
  reden `niet meer bevoegd`, en dat is definitief. De consulent krijgt één taak `bevoegdheid veranderd` (V-J15).
- Zwijgt de bron, dan gaat er geen mail en telt dat als `mislukt`, met de reden `gezagsbron`. De kennisgever probeert het later opnieuw,
  zoals bij een mailserver die weg is.
- De link is dezelfde als bij de Wmo: `/berichten/<ID>`, met een willekeurig ID. Een pad met `jeugd` erin zou het domein verraden. Het
  portaal toont de berichten van beide domeinen in één lijst; elk domein beslist zelf of de inwoner het bericht nu mag openen.
- De tekst [P], vast te stellen door Matthijs. Het onderwerp blijft "Er staat een bericht voor u klaar bij gemeente <naam>". In plaats van
  "in Mijn Wmo" staat er "in het portaal". Vanaf 2027-01-01 staat er ook:

| Bericht | Wat het is | Wat het betekent | Termijn |
| --- | --- | --- | --- |
| Ontvangstbevestiging | Bevestiging dat wij een aanvraag van u hebben ontvangen. | De gemeente beslist uiterlijk op <datum>. | geen |
| Beschikking | Een besluit van de gemeente op een aanvraag van u. | In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar maken; in het bericht staat hoe. | Bezwaar maken kan tot en met <datum> (Awb, art. 6:7 en 6:8). |

### Gevolgen

- Positief: een derde domein met berichten levert een bron en een tekst.
- Negatief: de kennisgever leest voor het eerst een BSN, al is het alleen van open Jeugdberichten. KG2 verandert daarmee. Een BSN komt nooit
  in de log, de mail of de audit.
- Voor de Wmo verandert er niets: geen andere mail, geen andere rechten op de Wmo-tabellen.
- Omkeerbaarheid: hoog. Zonder de bron van Jeugd mailt de kennisgever weer alleen voor de Wmo; de berichten blijven in het portaal staan.

### Open punten

- [Q] Noemt "een besluit op een aanvraag van u" genoeg over de aard en de rechtsgevolgen (B-007 art. 2:10 lid 2)? Jurist en privacy officer
  (vraag 6 in het plan). De link gaat naar het bericht zelf; dat is de andere lezing van hetzelfde lid.
- [Q] Een echte gezagsbron vraagt een verbinding vanuit het proces dat ook mail verstuurt. Voor echt gebruik opnieuw bekijken.

## Aanvulling (2026-12-23): een besluit van Jeugd per post (AUD-004, migratie 0058)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 op het plan "besluit per post", in twee handelingen. De Wmo volgt in een eigen
  wijziging (ADR-0037).

### Aanleiding

- [F] Zonder instemming mag een besluit niet via het portaal (B-007 art. 2:8). Het systeem kende geen andere weg: vaststellen weigerde, en de
  zaak kon niet verder. Dat er geen instemming is, zegt niets over de hulp.
- [F] Een besluit werkt pas na bekendmaking, door toezending of uitreiking (art. 3:40 en 3:41 lid 1). De termijn voor bezwaar begint de dag
  daarna (art. 6:8 lid 1).

### Opties

- **Eén handeling:** vaststellen telt meteen als bekendgemaakt. Eenvoudig, maar dan begint de termijn voordat er een brief weg is.
- **Twee handelingen** [P]: de besluitvormer stelt vast, de consulent verstuurt en legt de dag vast. Een taak erbij, maar de termijn klopt met
  wat er gebeurde.
- **Het systeem verstuurt zelf** via een postdienst. Vraagt een nieuwe koppeling en het adres van de ouder; niet nodig voor de PoC.

### Besluit

- Twee handelingen. `jeugdbesluit` krijgt een `kanaal` (`portaal` of `post`). Bij `portaal` staat `bekendgemaakt_op` er altijd, bij `post` nooit:
  de bekendmaking is dan de rij in `jeugdbesluit_verzending`, hoogstens één per aanvraag. De stand is afgeleid (ADR-0029), en geen van beide
  rijen verandert nog.
- De tekst staat vast bij het vaststellen, zonder laatste dag voor bezwaar. Die volgt uit de verzenddag.
- De toewijzing aan de aanbieder ontstaat bij het vastleggen van de verzending, in dezelfde transactie.
- De verzenddag kan niet vóór de dag liggen waarop de brief voor het eerst met gezag is geopend. Zo staat vast dat het gezag is getoetst
  voordat er iets wegging.
- Vaststellen, de brief openen en de verzending vastleggen schrijven elk een auditregel, ook bij een weigering.
- Het systeem drukt niets af en verstuurt niets. De brief heeft geen adres.

### Gevolgen

- Positief: een ouder zonder instemming krijgt een besluit, en de termijn voor bezwaar begint op de echte dag.
- Negatief: de verzenddag rust op wat de consulent vastlegt. Een vergissing is niet te herstellen in het systeem.
- Negatief: een brief die is afgedrukt, is buiten het systeem. Verandert het gezag daarna, dan haalt niemand hem terug.
- Omkeerbaarheid: hoog zolang er geen besluit per post is. Daarna weigert het terugdraaien van de migratie.

### Open punten

- [Q] Aangetekend versturen of ander bewijs van verzending: jurist.
- [Q] Het adres op de brief, ook bij een geheim adres: privacy officer.

## Aanvulling (2026-12-23): later alsnog instemmen bij Jeugd (AUD-004, migratie 0060)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 op het plan "alsnog instemmen en intrekken", deel 1. De aanleiding, de opties en de open
  vraag over intrekken staan in ADR-0037, aanvulling "Later alsnog instemmen"; hier staat wat bij Jeugd anders is.
- [P] Alleen de ouder die aanvroeg, na dezelfde toets als bij elke handeling (ADR-0043). Vanaf de twaalfde verjaardag kan het dus niet: de ouder
  zou het besluit in het portaal niet kunnen openen.
- De instemming geldt voor één aanvraag, zoals die bij het aanvragen (optie 3A hierboven). Ze staat in de nieuwe tabel `jeugdinstemming`,
  hoogstens één rij per aanvraag, alleen toevoegen. `jeugdaanvraag.instemming_portaal_op` blijft wat de ouder bij het aanvragen koos: die
  tabel verandert niet achteraf.
- Wie de instemming leest, neemt het tijdstip uit een van beide. Instemmen en vaststellen nemen dezelfde lock op de aanvraag.
- Een herstel van de gemeentedatabase neemt de tabel mee zoals de andere van Jeugd (ADR-0041); vernietigen haalt de rij weg met de aanvraag.
- Omkeerbaarheid: hoog zolang er geen rij is. Daarna weigert het terugdraaien van de migratie.

## Aanvulling (2026-12-25): het e-mailadres bij de eerste melding of aanvraag (AUD-046)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "inwoner en consulent".

### Aanleiding

- [F] De gemeente stuurt binnen 48 uur een kennisgeving, tenzij de inwoner die niet wil (B-007 art. 2:10 lid 1).
- [F] Een voorkeur hoort bij een persoon, en een persoon ontstaat pas bij de eerste melding of aanvraag. Wie nog geen zaak had, kreeg onder
  Berichten "Probeer het later opnieuw" en kon geen adres opgeven. De mail over de ontvangstbevestiging kwam dan nooit.

### Opties

- **Het adres vragen bij de eerste melding of aanvraag** [P]: het wordt samen met de zaak opgeslagen. Eén vraag erbij in het formulier.
- **Een adres opslaan zonder zaak**: de pagina Berichten werkt dan altijd. Maar een persoon zonder zaak heeft geen bewaartermijn en gaat dus
  nooit weg.
- **Alleen de tekst onder Berichten verbeteren**: eerlijker, maar de eerste mail komt er nog steeds niet.

### Besluit

- Het adres vragen bij de eerste melding of aanvraag, bij de Wmo en bij Jeugd. Niet verplicht. Het veld staat bij het vakje voor berichten via het
  portaal en verschijnt pas als dat is aangekruist: zonder berichten komt er geen mail.
- De tekst: "E-mailadres (niet verplicht). Wij mailen u als er een bericht voor u klaarstaat. Dat geldt voor al uw berichten van de gemeente in
  dit portaal."
- Het portaal vraagt het alleen als de inwoner nog niets koos. De API bewaakt dat zelf: is er al een voorkeur, ook een afmelding, dan blijft die
  gelden. Twee inzendingen tegelijk wachten daarvoor op elkaar, met een lock per persoon; kiezen onder Berichten neemt dezelfde lock en
  telt dus altijd als laatste. Duurt het wachten te lang, dan 503 met een auditregel `... bezet` (ADR-0033).
- De voorkeur komt er in dezelfde transactie bij als de melding of de aanvraag, met het tijdstip van ontvangst en een eigen auditregel
  `kennisgeving instellen` zonder het adres. Geen nieuwe tabel of kolom.
- Een ongeldig adres geeft 422 en er ontstaat niets. De inwoner staat nog in het formulier en kan het meteen verbeteren.
- Het adres hoort bij de inhoud van een inzending (ADR-0046). Een nieuwe poging met een ander adres krijgt 409, zodat een verbeterd adres niet
  ongemerkt verdwijnt. Het adres van de eerste poging is te herkennen aan het tijdstip van ontvangst. Bleef er een eerdere keuze gelden, dan is
  er geen adres vastgelegd en telt het bij een herhaling niet mee: de inwoner krijgt het eerste antwoord.
- De pagina Berichten zegt bij iemand zonder zaak dat het adres bij de eerste melding of aanvraag wordt gevraagd.

### Gevolgen

- Positief: de ontvangstbevestiging van de eerste zaak geeft al een mail.
- Negatief: de eerste mail gaat meteen naar een adres dat niemand heeft bevestigd (dreigingsmodel KG6, open).
- Negatief: gaf iemand in een ander tabblad net een ander adres op, dan vervalt het tweede adres zonder melding. De geldende keuze staat onder
  Berichten.
- Omkeerbaarheid: hoog. Het veld kan weg; de voorkeuren die er zijn, blijven gewone voorkeuren.

## Aanvulling (2026-12-25): een signaal voor de teamleider na 48 uur (AUD-045, migratie 0074)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "inwoner en consulent".

### Aanleiding

- [F] De kennisgeving hoort binnen 48 uur weg te zijn (B-007 art. 2:10 lid 1). Lukt dat niet, dan blijft de kennisgever het proberen, maar dat stond
  alleen in de log. Niemand in de gemeente zag dat inwoners niet wisten dat er een bericht of besluit klaarstond.

### Opties

- **Bij de teamleider** [P]: een storing raakt vaak veel zaken tegelijk, en de teamleider bewaakt de termijnen van het team.
- **Bij de consulent op de zaak**: dichter bij de inwoner, maar elke consulent ziet dan een stukje van dezelfde storing.
- **Als taak**: een taak moet iemand afhandelen, terwijl dit vanzelf overgaat.

### Besluit

- Boven de teamwerkvoorraad van de Wmo en van Jeugd staat één signaal met de nummers van de zaken waarbij de e-mail na 48 uur nog niet weg is.
- De API rekent het bij elk ophalen uit: een bericht dat langer dan 48 uur toegankelijk is, zonder poging met de uitkomst `verstuurd` of `niet
  verstuurd`. Er is geen tabel, geen taak en niets om weg te klikken.
- Ook een zaak die niet meer in de lijst staat, telt mee: juist bij het besluit is de Wmo-melding afgerond.
- Alleen nummers. Het adres, de inwoner, de soort bericht en de reden staan er niet bij. Elke getoonde zaak geeft een auditregel.
- De app-rol krijgt voor de Wmo het leesrecht op twee kolommen van `kennisgevingverzending`: `bericht` en `uitkomst` (migratie 0074). Bij Jeugd had
  ze dat al (migratie 0053). [F] Het voorstel noemde geen wijziging van het datamodel; er komt geen tabel of kolom bij, alleen dit recht.

### Gevolgen

- Positief: een storing bij het versturen valt op bij wie er iets mee kan.
- Negatief: de teamleider kan de storing zelf niet oplossen; het scherm verwijst naar het beheer van het platform.
- Omkeerbaarheid: hoog. Het signaal en het recht kunnen weg zonder gegevens te verliezen.
