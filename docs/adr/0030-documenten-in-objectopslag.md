# ADR-0030: Documenten: inhoud in S3-compatibele objectopslag per gemeente

- Status: voorgesteld
- Datum: 2026-10-23
- Beslisser: Matthijs (plan D4 met optie B akkoord op 2026-10-23; besluiten in
  `docs/context/wmo-melding/besluiten-briefing-d.md`, punt 6, 7 en 17)

## Context

Bouwstap D4 brengt documenten bij een melding (GC-067, GC-068): een offerte, een medisch advies, een
persoonlijk plan. Soort, herkomst en onderwerp liggen vast; een nieuw document is standaard niet zichtbaar
voor de inwoner, de consulent geeft het bewust vrij (punt 7) [F]. Een medisch advies is een
gezondheidsgegeven, een bijzonder persoonsgegeven (B-020, AVG art. 9) [F]. GC-069 (werkaantekeningen)
wacht op de toets door privacy of archief (punt 6) en valt buiten dit ADR [F].

De inhoud van een document is een bestand, geen tekstveld. Waar die inhoud staat, is een keuze die later
duur is om terug te draaien: tenancy, back-up en herstel, audit en infrastructuur hangen eraan [F].

- Het doel is S3-compatibele objectopslag, zoals in productie gangbaar (Matthijs, 2026-10-23) [F]. De
  inhoud in de gemeentedatabase zetten en later verhuizen, is dubbel werk aan infrastructuur, scheiding,
  back-up en tests, en bewijst niets over de opslag die het platform krijgt [P].
- MinIO valt af: de community-editie wordt alleen nog als broncode verspreid, ging op 2025-12-03 in
  onderhoudsmodus en is gearchiveerd; er komen geen releases of beveiligingsfixes meer, en de images zijn
  van Docker Hub verdwenen [F, secundaire bronnen; zie Bronnen].
- De lokale machine heeft 8 GB, waarvan 6 GB voor Docker; het kind-cluster draait al veel. De opslag moet
  licht zijn [F].

Wat de opslag moet kunnen, net als de database (ADR-0003, ADR-0012) [P]:

1. per gemeente een eigen bucket met een eigen sleutel, die niet bij een andere bucket kan;
2. "alleen toevoegen": de app kan een opgeslagen inhoud niet verwijderen of overschrijven;
3. TLS tussen de API en de opslag, met verificatie, zoals bij postgres (`verify-full`);
4. een image op een vaste digest, toe te laten door de policy-controller (ADR-0023);
5. zonder standaard open toegang.

## Opties

### Optie A: de inhoud in de gemeentedatabase

- Voor: geen nieuwe dependency; scheiding, back-up, herstel en "alleen toevoegen" werken zoals nu. [F]
- Tegen: niet het doel; later alsnog infrastructuur, scheiding, back-up en een migratie. [P]

### Optie B1: SeaweedFS

- Voor: Apache 2.0, actief (release 4.49 op 2026-10-23), licht (één proces kan master, volume, filer en
  S3 zijn). Identiteiten per bucket (`Read:bucket`, `Write:bucket`). Object Lock met versiebeheer, in
  `GOVERNANCE`- en `COMPLIANCE`-modus; `GOVERNANCE` alleen te omzeilen met `BypassGovernanceRetention`.
  Sinds 4.46 ondertekent het project zijn images met cosign. [F]
- Tegen: `Write` is geen apart recht voor verwijderen; "alleen toevoegen" rust dus op Object Lock en
  versies, niet op de rechten van de sleutel. Object Lock is jong: 4.45 t/m 4.48 bevatten nog fixes. De
  standaard is open toegang tot er een configuratie is. Of de S3-gateway zelf TLS spreekt, staat niet in
  de wiki. [F] Moet blijken in een proef. [P]

### Optie B2: Garage

- Voor: licht, gemaakt om zelf te hosten. [F]
- Tegen: geen Object Lock, geen versiebeheer, geen bucket policies; alleen eigen rechten per sleutel en
  bucket. "Alleen toevoegen" is dan niet af te dwingen in de opslag. AGPLv3. [F]

### Optie B3: RustFS

- Voor: Apache 2.0, IAM-policies zoals AWS, Object Lock. [F]
- Tegen: versies vóór 1.0.0-rc.1 lieten vergrendelde objecten verwijderen als de lock-configuratie niet te
  lezen was (CVE-2026-73288); een sleutel met alleen `s3:PutObject` kon nog verwijderen (issue #1299). Hoe
  volwassen het nu is, is betwist. [F]

### Optie B4: Ceph RGW

- Voor: de meest complete S3-implementatie. [F]
- Tegen: te zwaar voor de lokale machine en voor de doeltijd van `cluster:op`. [P]

## Besluit

- **Optie B1, SeaweedFS, onder voorbehoud van een proef** aan het begin van D4-1. Valt een van de vijf eisen
  daarin af, dan komt dit ADR terug, met de uitkomst; er wordt niet stil van server gewisseld. [P]
- **Per gemeente** een bucket met versiebeheer en Object Lock in `GOVERNANCE`-modus met een standaardtermijn.
  Twee identiteiten per gemeente, zoals de rollen in postgres (ADR-0012): de app (`Read` en `Write` op de
  eigen bucket, geen `Admin`, geen `BypassGovernanceRetention`) en beheer (wel omzeilen, voor vernietigen
  volgens de bewaartermijn; nu niet gebruikt). Een configuratie met `defaultEffect: Deny`, nooit open
  toegang.
- **Wat de database bewaart:** per document soort, herkomst, onderwerp, mediatype, grootte, het SHA-256 van
  de inhoud, de objectsleutel en de versie in de opslag. De app leest altijd die ene versie en controleert
  het SHA-256. Overschrijven of een delete-marker verandert dus niet wat de API teruggeeft.
- **Volgorde:** eerst het object, onder een willekeurige sleutel (UUID) zonder persoonsgegevens; dan, in
  één transactie, het document en de auditregel. Mislukt de transactie, dan blijft hoogstens een los object
  over; de database verwijst nooit naar iets wat er niet is.
- **Vrijgeven:** een eigen rij, alleen toevoegen; "zichtbaar voor de inwoner" wordt afgeleid (ADR-0029).
- **Bestanden:** PDF, JPEG of PNG, getoetst aan de eerste bytes, niet aan een naam of een opgegeven type;
  hoogstens 5 MB [P]. Geen bestandsnaam van de gebruiker opslaan (kan persoonsgegevens bevatten). Ophalen
  altijd als bijlage, met `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` en
  `Content-Security-Policy: sandbox`.
- **Transport:** base64 in JSON, door de bestaande BFF; de bodylimiet gaat alleen omhoog op de route om toe
  te voegen, in API, BFF en nginx. Multipart (multer of busboy) zou een extra dependency zijn en de BFF
  geeft nu alleen JSON door. [P]
- **Client:** `@aws-sdk/client-s3`, een nieuwe dependency. Officieel, werkt met elke S3-compatibele server,
  en kent versies en Object Lock. Niet `minio-js` (van hetzelfde bedrijf als het gearchiveerde MinIO); geen
  eigen implementatie van de S3-handtekening (SigV4). [P]
- **Infrastructuur:** een dienst in compose en in kind via Flux, image op digest, met `enableServiceLinks:
false`, grenzen aan geheugen en CPU, en een NetworkPolicy: alleen de API mag bij de opslag. De
  policy-controller laat het image toe op digest, of op de handtekening van het project als die in de proef
  te controleren is.
- **Back-up en herstel:** de back-up van een gemeente neemt de bucket mee, met alle versies. Herstel zet de
  database terug en vult ontbrekende objecten aan, maar verwijdert niets; de audittrail groeit alleen
  (LES-0009).
- **De proef** (D4-1, vóór de rest) toetst: Vlietdorp kan niet bij Heuvelstad; de app-sleutel kan geen
  versie verwijderen of een lock opheffen; een delete-marker laat de vastgelegde versie leesbaar; TLS met
  verificatie; zonder configuratie geen toegang; het geheugengebruik in kind.

## Gevolgen

- Positief: de opslag die het platform krijgt, wordt meteen bewezen, met dezelfde scheiding per gemeente en
  "alleen toevoegen" als de database. De database blijft de bron voor wat er bestaat en wie het zag.
- Negatief: een nieuwe dienst en een nieuwe dependency; meer geheugen lokaal en meer tijd in CI. Een los
  object na een mislukte transactie blijft liggen tot een opruimregel bestaat. Object Lock van SeaweedFS is
  jong; de proef en de integratietests moeten het blijven toetsen.
- Open vragen:
  - [Q] De termijn van Object Lock en de bewaartermijn van het dossier (B-001 art. 5.3.4: vijftien jaar na
    de laatste wijziging); vernietigen volgens een selectielijst (B-021).
  - [Q] Een virusscan op wat binnenkomt; ClamAV zou een nieuwe dependency en dienst zijn.
  - [Q] Versleuteling van de opslag (server-side encryption vraagt een sleutelbeheer).
  - [Q] Losse objecten opruimen, als beheer, met een auditregel.
  - [Q] Vrijgeven intrekken; het formele inzageverzoek (B-001 art. 5.3.2, punt 7).
- Omkeerbaarheid: hoog voor de server: de opslag zit achter een poort en spreekt S3; wisselen is
  configuratie en de objecten kopiëren, met hun SHA-256 als controle. Terug naar optie A kan ook, door de
  inhoud één keer in de database te zetten. De keuze voor S3 zelf terugdraaien kost de infrastructuur van
  D4-1.

## Bronnen

- MinIO: [MinIO Is Dead, Long Live MinIO](https://blog.vonng.com/en/db/minio-resurrect/),
  [MinIO images disappeared from Docker Hub](https://www.stablebuild.com/blog/minio-images-disappeared-from-docker-hub),
  [MinIO maintenance mode explained](https://alexandre-vazquez.com/minio-maintenance-mode-s3-open-source-alternatives/);
  in de proef te controleren tegen de README van MinIO zelf.
- SeaweedFS: [S3 Configuration](https://github.com/seaweedfs/seaweedfs/wiki/S3-Configuration),
  [S3 Object Lock and Retention](https://github.com/seaweedfs/seaweedfs/wiki/S3-Object-Lock-and-Retention),
  [releases](https://github.com/seaweedfs/seaweedfs/releases) (4.45 t/m 4.49), en
  [issue #2417](https://github.com/chrislusf/seaweedfs/issues/2417) (verwijderen onder `Write`).
- Garage: [S3 compatibility](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/).
- RustFS: [CVE-2026-73288](https://www.sentinelone.com/vulnerability-database/cve-2026-73288/),
  [issue #1299](https://github.com/rustfs/rustfs/issues/1299).
