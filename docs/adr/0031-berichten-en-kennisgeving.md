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
- **Rechten (migratie 0020).** De migraties draaien als beheerrol (ADR-0012); het herstel ook, en die is eigenaar.
  De app-rol mag de markering alleen lezen (`SELECT`), voor `GET /portaal/kennisgeving`. De rol
  `kennisgever_<gemeente>` leest alleen `persoon` en `voorkeur` van de markering. Niemand anders dan de beheerrol
  voegt toe. [P]
- **Migratie 0020** haalt de checks eerst weg en maakt ze opnieuw, zoals 0019. Zo slaagt ze ook op een database
  die net uit een back-up van vóór 0020 is teruggezet (ADR-0012, aanvulling 2026-11-14). [F]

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
