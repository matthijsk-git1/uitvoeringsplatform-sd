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
