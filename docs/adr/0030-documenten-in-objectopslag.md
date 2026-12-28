# ADR-0030: Documenten: inhoud in S3-compatibele objectopslag per gemeente

- Status: besloten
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
  Identiteiten zoals de rollen in postgres (ADR-0012): per gemeente de app (`Read`, `Write` en `List` op de
  eigen bucket, geen `Admin`, geen `BypassGovernanceRetention`), en één sleutel beheer (`Admin`, wel
  omzeilen), zoals de beheerrol: voor het inrichten van de buckets en later vernietigen volgens de
  bewaartermijn. Altijd een configuratie met identiteiten; zonder start de opslag niet, want dan is hij
  open.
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
  (LES-0009). _Bijgesteld in D4-2b: zie "Bij het bouwen (D4-2b)"._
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

## Uitkomst van de proef (2026-10-23)

SeaweedFS 4.48 (`chrislusf/seaweedfs@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d`),
één container met `weed server`, als gebruiker 65532, met de app-client `@aws-sdk/client-s3` 3.1156.0.
De vijf eisen zijn gehaald [F]:

1. De sleutel van Vlietdorp leest en schrijft niet bij Heuvelstad, en omgekeerd; de app maakt en
   verwijdert geen bucket.
2. De app verwijdert geen vastgelegde versie, ook niet met `BypassGovernanceRetention`, verkort de termijn
   niet, haalt de standaardtermijn niet weg en zet versiebeheer niet uit. Verwijderen zonder versie maakt
   een delete-marker; de vastgelegde versie blijft leesbaar met dezelfde SHA-256. Overschrijven maakt een
   nieuwe versie. De beheersleutel met omzeilrecht kan een versie wel verwijderen.
3. TLS op de S3-poort met een eigen CA; zonder die CA geen verbinding.
4. Het image is keyless ondertekend door de release-workflow van `seaweedfs/seaweedfs` op `refs/tags/4.48`
   (publieke Sigstore, `cosign verify` met die identiteit en de uitgever van GitHub Actions). In het
   cluster laat de policy-controller het toe op digest, zoals postgres en Keycloak (ADR-0023); de
   handtekening controleert het script dat het image binnenhaalt. _Aanvulling (2026-11-13): dat is nu de
   workflow `images-van-anderen`, op de pull request die het image wijzigt; `cluster:op` vertrouwt de
   digest (ADR-0023, aanvulling 2026-11-13)._
5. Zonder sleutel geen lijst en geen opslag.

Wat de configuratie daarom moet regelen [F]:

- **Telemetrie staat standaard aan** (naar `telemetry.seaweedfs.com`): altijd `-master.telemetry=false`.
- **Standaard luisteren veel poorten**, ook zonder authenticatie: master (HTTP, de topologie leesbaar),
  volume (HTTP, inhoud leesbaar met een interne ID), gRPC, Iceberg en Lance. Daarom: `-ip=127.0.0.1`
  `-ip.bind=127.0.0.1` voor alles intern, `-s3.ip.bind=0.0.0.0` alleen voor S3,
  `-s3.port.iceberg=0` `-s3.port.lance=0`, `-filer.disableHttp`, `-s3.iam=false`,
  `-s3.autoCreateBucket=false`, `-s3.allowDeleteBucketNotEmpty=false`. Dan luisteren naar buiten nog
  8443 (S3 met TLS), 8333 (S3 zonder TLS, wel met sleutel) en 18333 (gRPC van S3). In het cluster laat
  een NetworkPolicy alleen de API en de migratie toe, en alleen op 8443; `controleer-afscherming.sh`
  toetst dat.
- Geheugen: ongeveer 100 MiB in rust.
- SSE-S3 (versleuteling van de opslag) bestaat, met een sleutel-voor-sleutels (KEK) in de configuratie;
  zonder KEK staat die uit. Dat beantwoordt de [Q] over versleuteling nog niet: het beheer van de KEK is
  een eigen keuze.
- MinIO bevestigd in de README van MinIO zelf: gearchiveerd op 2026-04-25, "no longer maintained", de
  community-editie alleen als broncode.

## Bij het bouwen (D4-1, 2026-10-23)

- **Eén sleutel beheer** voor alle gemeenten, zoals de ene beheerrol van postgres, in plaats van een
  beheersleutel per gemeente. Alleen de migratie krijgt hem; de API nooit. [P]
- **Gebruiker 1000** (`seaweed` uit het image) in plaats van 65532: die is eigenaar van `/data` in het
  image, dus een nieuw volume in compose is meteen beschrijfbaar; in het cluster ook met `fsGroup`. [F]
- **Lokaal (compose) S3 zonder TLS**, alleen op `127.0.0.1:8333`, zoals postgres lokaal; in het cluster
  alleen https op 8443, zoals postgres met `verify-full`. [P]
- **Versiebeheer uitzetten** mag de app-sleutel proberen (`Write`), maar S3 staat dat bij een bucket met
  Object Lock niet toe (409). Dat houdt de opslag tegen, niet de rechten; de integratietest toetst het. [F]
- **Standaardtermijn**: `GOVERNANCE`, vijftien jaar, naar de bewaartermijn van het dossier (B-001
  art. 5.3.4); de lock telt vanaf het opslaan, dus nooit langer dan de wet vraagt. De [Q] over vernietigen
  blijft. [P]
- **Client** `@aws-sdk/client-s3` 3.1155.0: de nieuwste die de wachttijd van één dag haalt (ADR-0009). [F]

## Bij het bouwen (D4-2b, 2026-10-23)

- **Een object terugzetten geeft altijd een nieuwe versie-ID**, ook met dezelfde sleutel en inhoud; een
  opgegeven versie-ID negeert de opslag (getoetst tegen SeaweedFS 4.48) [F]. Objecten terugzetten bij een
  herstel breekt dus de verwijzingen in de database.
- **Daarom zet herstel alleen de database terug** (besloten in plan D4-2b, 2026-10-23). Objecten worden
  nooit verwijderd (Object Lock), dus elke verwijzing uit een oudere back-up blijft kloppen.
  Achterhaald sinds 2026-12-21: vernietigen verwijdert objecten wel (ADR-0041, optie 4A; de aanvulling van die dag
  hieronder). De verwijzing van een vernietigde zaak klopt dan niet meer; het herstel vernietigt zo'n zaak opnieuw,
  zolang de database zelf er nog is (AUD-038).
  `oefen-herstel.sh` toetst dat met een echt object: na het herstel is het document terug, de inhoud is op
  te halen met dezelfde versie en hetzelfde SHA-256, en de opslag verloor niets. [F]
- [Q] **Het volume van de objectopslag kwijt** (dreigingsmodel documenten, DOC8): geen herstel. Een
  back-up op volumeniveau met de gereedschappen van SeaweedFS is een eigen stap.
- De testgegevens van de axe-run van het portaal hebben een document-rij zonder object; de check volgt die
  link niet. Alleen in testgegevens. [P]

## Aanvulling (2026-11-12): de grote body en de headers in de BFF

- **Een tweede grote route:** het persoonlijk plan indienen (R-020) heeft ook een body tot 7 MB, in API, BFF
  en nginx. Het besluit hierboven noemde alleen de route om een document toe te voegen. [F]
- **Per app één grote route in de BFF** (dreigingsmodel documenten, DOC4): de werkplek alleen documenten
  toevoegen, het portaal alleen het persoonlijk plan. Op de route van de andere app geldt 100 kB, dus 413.
  nginx deelt één template en laat op beide paden 7 MB toe; de grens per app bewaakt de BFF. De API laat op
  beide routes 7 MB toe; alleen de twee BFF's bereiken haar (NetworkPolicy). [F]
- **Sessie en CSRF vóór de body:** de BFF toetst eerst de CSRF-header (403) en de sessie (401), met dezelfde
  controles als op elke route, en leest de grote body pas daarna. Daarvoor las hij tot 7 MB van wie dan ook.
  [F]
- **`nosniff` door de BFF:** de BFF geeft `X-Content-Type-Options` van de API door naar de browser, naast
  `Content-Disposition`, `Content-Security-Policy` en `Cache-Control`. Daarvoor kwam `nosniff` alleen van
  nginx of `vite preview`, niet via de devserver. [F]
- Getest in `apps/bff/src/api-proxy/api-proxy.controller.test.ts`. [F]

## Aanvulling (2026-11-13): het verslag tot 1 MB

- **Twee routes van het verslag met een grotere body** (dreigingsmodel verslag D2, VS4): het concept bijwerken
  (`PUT /meldingen/:id/verslag`) en een correctie verwerken nemen in de API en in de BFF van de werkplek tot
  1 MB aan. Een vol concept in tekens van meer bytes kwam boven 100 kB en gaf dan 413. [F]
- **De grens:** zeven onderwerpen op de grenzen van Zod, elk teken als `\uXXXX` (6 bytes), is 941.664 bytes.
  1 MB is ook de standaard van nginx buiten de documenten en het persoonlijk plan; daar verandert niets. [F]
- **Dezelfde weg:** `groteJsonOp` met een eigen grens en methode. In de BFF eerst de CSRF-header en de sessie,
  dan de body, zoals hierboven. "Per app één grote route" blijft voor 7 MB; de werkplek heeft daarnaast deze
  twee routes van 1 MB, het portaal niet. [F]
- Getest in `apps/api/src/app-instellingen.test.ts`, `apps/bff/src/api-proxy/api-proxy.controller.test.ts` en
  `apps/api/src/wmo-melding/verslag.integratie.test.ts`. [F]

## Aanvulling (2026-11-25): SeaweedFS 4.54 weigert versiebeheer uitzetten al op de rechten

- [F] Met SeaweedFS 4.54 (Dependabot, #295) geeft `PutBucketVersioning` met status `Suspended` met de sleutel van de
  app 403 in plaats van 409. Tot en met 4.52 liet de sleutel (`Write`) het toe en hield Object Lock het tegen (409);
  sinds 4.54 weigeren de rechten van de sleutel het al. De release notes van 4.53 en 4.54 noemen veel wijzigingen in
  de autorisatie van S3, maar deze niet met name [Q].
- [F] Wat ADR-0030 eist, blijft gelden: de app zet versiebeheer niet uit. De integratietest
  (`objectopslag.integratie.test.ts`) toetst nu dat het geweigerd wordt (403 of 409) en dat versiebeheer daarna nog
  aan staat, niet meer welke laag weigert.

## Aanvulling (2026-12-04): een ruimere time-out van de BFF op de grote routes

- **Wat:** de BFF wacht op `POST /meldingen/:id/documenten` (werkplek) en `POST /portaal/meldingen/:id/persoonlijk-plan`
  (portaal) 45 seconden op de API in plaats van 10; daarna 504. Elders blijft het 10 seconden (ADR-0018).
  `timeoutVoor` in `api-proxy.controller.ts` van de BFF. [F]
- **Waarom:** een document van 5 MB kan langer dan 10 seconden duren. Na een 504 werkt de API door; probeert de
  consulent het opnieuw, dan staat er een tweede document dat door Object Lock niet weg kan (#265). Besluit B3 van
  Matthijs (2026-12-03): nu een ruimere time-out op de twee grote routes. [F]
- **De grens:** 45 seconden, onder de 60 seconden die nginx standaard op de BFF wacht; het template van werkplek en
  portaal zet geen `proxy_read_timeout`. Zo geeft de BFF de 504 en niet nginx. [F] Of 45 seconden genoeg is bij een
  trage verbinding naar de objectopslag, is niet gemeten. [A]
- **Wat niet verandert:** een 504 blijft "niet zeker" in werkplek en portaal; het scherm haalt de lijst opnieuw.
- **Een sleutel bij toevoegen**, zodat een tweede poging na een 504 geen tweede document maakt: bij besluit B3 nog open, beantwoord
  op 2026-12-24 met ADR-0046. Een document toevoegen in de werkplek heeft de sleutel. [F] Het persoonlijk plan ook (GC-217).
- Getest in `apps/bff/src/api-proxy/api-proxy.controller.test.ts`. [F]

## Bronnen

- MinIO: [MinIO Is Dead, Long Live MinIO](https://blog.vonng.com/en/db/minio-resurrect/),
  [MinIO images disappeared from Docker Hub](https://www.stablebuild.com/blog/minio-images-disappeared-from-docker-hub),
  [MinIO maintenance mode explained](https://alexandre-vazquez.com/minio-maintenance-mode-s3-open-source-alternatives/);
  en de [README van MinIO](https://github.com/minio/minio) zelf.
- SeaweedFS: [S3 Configuration](https://github.com/seaweedfs/seaweedfs/wiki/S3-Configuration),
  [S3 Object Lock and Retention](https://github.com/seaweedfs/seaweedfs/wiki/S3-Object-Lock-and-Retention),
  [releases](https://github.com/seaweedfs/seaweedfs/releases) (4.45 t/m 4.49), en
  [issue #2417](https://github.com/chrislusf/seaweedfs/issues/2417) (verwijderen onder `Write`).
- Garage: [S3 compatibility](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/).
- RustFS: [CVE-2026-73288](https://www.sentinelone.com/vulnerability-database/cve-2026-73288/),
  [issue #1299](https://github.com/rustfs/rustfs/issues/1299).

## Aanvulling (2026-12-21): vernietigen met de sleutel beheer (R-036, ADR-0041 optie 4A)

- Het beheercommando dat vernietigt, verwijdert van elk document van een vernietigde zaak **elke versie en elke
  delete-marker**, in de bucket van die ene gemeente, met de sleutel beheer en `BypassGovernanceRetention`
  (`apps/api/src/objectopslag/objectvernietiger.ts`). Daarna leest het de versies opnieuw: staat er nog een, dan is
  het object niet vernietigd en blijft het op de lijst `te_vernietigen_object`. [F]
- De lijst van versies werkt op een voorvoegsel; alleen wat precies de sleutel van het object heeft, gaat weg. Een
  object dat er al niet meer is, geeft nul en geen fout: zo maakt een volgende run af wat een eerdere liet liggen. [F]
- **De sleutel beheer komt bij elke bucket.** Het commando draait voor één gemeente en de klasse weigert elke andere
  gemeente; er is geen code-pad naar een andere bucket. [Q] Een eigen sleutel per gemeente die alleen mag
  verwijderen, zou de opslag zelf laten afdwingen wat nu de code doet. SeaweedFS kent het omzeilrecht alleen bij
  `Admin` [A]; uitzoeken vóór gebruik met echte gegevens (dreigingsmodel `vernietigen.md`,
  VN-E4).
- De API krijgt de sleutel nog steeds niet, en de app-sleutel kan dit niet: `objectvernietiger.integratie.test.ts`
  toetst het tegen de echte SeaweedFS, samen met "alle versies", "alleen dit object" en "een andere gemeente". [F]
- De standaardtermijn van de lock (vijftien jaar vanaf het opslaan) is nooit langer dan de bewaartermijn van de
  zaak, die telt vanaf de laatste wijziging. Bij het vernietigen kan een versie van een later toegevoegd document
  dus nog onder de lock staan; daarom het omzeilrecht. [F]

## Aanvulling (2026-12-24): een bucket voor het vernietigingsregister (ADR-0041)

- Per gemeente een tweede bucket, `register-<gemeente>`, met hetzelfde versiebeheer en dezelfde lock. De migratie maakt hem aan. De
  app-sleutels komen er niet bij; de sleutel `register` leest alleen deze buckets. `register.integratie.test.ts` toetst dat tegen de
  echte SeaweedFS. [F]
- `-volume.max` gaat van 20 naar 40: SeaweedFS geeft elke bucket eigen volumes. [A] Zeven per bucket, de standaard; bij twee
  gemeenten met twee buckets is dat meer dan 20.
