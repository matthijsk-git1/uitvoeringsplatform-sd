# ADR-0039: XML en XSD voor iWmo: de dependency en waar de XSD's staan

- Status: besloten
- Datum: 2026-12-10
- Beslisser: Matthijs, 2026-12-10 ("Akkoord op alle 3", op de samenvatting van de drie ADR's met hun open punten). De dependency komt er pas bij
  in stap C1; er is nog niets aan een `package.json` veranderd.

## Context

[F] K5 in `docs/context/wmo-aanvraag/besluiten-briefing-e.md`: het toewijzingsbericht is echte XML volgens de XSD van
iWmo 3.2, gevalideerd tegen die XSD. Het systeem moet dus een WMO301 maken, haar tegen de XSD valideren en een WMO302
lezen (R-031, R-032). Er staat geen XML- of XSD-bibliotheek in een `package.json`.

[F] Onderzocht op 2026-12-10:

- De XSD's van iWmo 3.2 (B-056): een zip van 37 kB met `Basisschema.xsd` en een XSD per bericht. `WMO301.xsd`
  importeert `basisschema.xsd`, in kleine letters; het bestand heet `Basisschema.xsd`. De bestanden bevatten geen
  licentie.
- De voorwaarden (B-055): het auteursrecht ligt bij Zorginstituut Nederland; verwijzen en in eigen woorden omschrijven
  mag, passages overnemen met bronvermelding. Over XSD's in een repository staat er niets. De releasepagina merkt ze
  als "Open data" (B-040), zonder uitleg van dat merk.
- De images `api` en `bff` zijn distroless (ADR-0022): geen shell, geen pakketbeheer, geen Java, geen `libxml2`.
- Kandidaten in het npm-register, op 2026-12-10:

  | Pakket | Versie | Wat het doet | Afhankelijkheden | Voor het image |
  | --- | --- | --- | --- | --- |
  | `libxml2-wasm` | 0.7.2 (2026-09-07), MIT | libxml2 als WebAssembly: lezen, XPath, valideren tegen XSD | Geen; geen installatiescript | Werkt zonder native code |
  | `xmllint-wasm` | 5.3.0 (2026-08-05), MIT | Het programma `xmllint` als WebAssembly: alleen valideren | Geen; geen installatiescript | Werkt zonder native code |
  | `libxmljs2` | 0.37.0 (2025-06-01), MIT | libxml2 als native module | `node-gyp`, `prebuild-install`; een installatiescript | Native code in een distroless image; de installatie draait scripts |
  | `xsd-schema-validator` | 0.11.0, MIT | Valideert via Java | Vraagt een JVM | Geen Java in het image |
  | `fast-xml-parser` | 5.12.1 (2026-11-13), MIT | Lezen en schrijven, geen XSD | Zes pakketten | Valideert niet tegen een XSD |

- Geprobeerd buiten de repository, met de echte `WMO301.xsd` en een onvolledig bericht: `xmllint-wasm` en
  `libxml2-wasm` laden beide het geïmporteerde basisschema uit het geheugen (onder de naam in kleine letters), keuren
  het bericht af en noemen het ontbrekende element. Geen van beide leest daarbij een bestand of het netwerk. Een
  volledig, geldig bericht is nog niet gemaakt; dat is stap C1.

[F] Twee dingen zijn te beslissen: welke bibliotheek, en waar de XSD's vandaan komen.

## Opties

### 1. De bibliotheek

- **A. `libxml2-wasm`, voor valideren en voor het lezen van de WMO302. De WMO301 schrijft een eigen, kleine schrijver
  in de adapter (elementen in de volgorde van de XSD, met escaping); de XSD-validatie toetst het resultaat.** [P]
  - Voor: één pakket zonder afhankelijkheden en zonder installatiescript, dat in een distroless image werkt.
  - Voor: de WebAssembly-module kan niet bij het bestandssysteem of het netwerk; een externe entiteit in een
    retourbericht (XXE) kan niets ophalen. De XSD's worden als buffers aangeboden.
  - Tegen: versie 0.x; de API kan nog veranderen. Documenten en validators moeten uitdrukkelijk worden vrijgegeven
    (`dispose`), anders lekt geheugen in een langlopend proces.
  - Tegen: Trivy ziet het npm-pakket, niet de libxml2 die erin gebakken is. Een lek in libxml2 komt pas binnen met een
    nieuwe versie van het pakket. Dat is hetzelfde gat als Node in distroless (ADR-0022, aanvulling 2026-12-05). [P]
    Dependabot houdt het pakket bij; een controle op de versie van libxml2 erin komt er als het pakket die prijsgeeft.
  - Tegen: een eigen schrijver is eigen code. Ze is klein (één bericht, vaste elementen) en elk bericht wordt
    gevalideerd voor het de wachtrij in gaat.
- B. `xmllint-wasm` voor valideren, en `fast-xml-parser` voor lezen en schrijven.
  - Voor: `xmllint-wasm` is ouder (versie 5) en heeft een kleinere API; `fast-xml-parser` is veel gebruikt.
  - Tegen: twee pakketten in plaats van één, met samen zes pakketten eronder; twee plekken waar XML wordt gelezen
    (de validator en de parser), die het oneens kunnen zijn over hetzelfde document.
- C. `libxmljs2`.
  - Tegen: native code en een installatiescript; de build en het image worden er afhankelijk van.
- D. Geen XSD-validatie; eigen controles op de verplichte elementen.
  - Tegen: tegen K5; de XSD is juist wat de keten echt eist.

Waar de bibliotheek komt: in de adapter van `wmo-aanvraag` (de domeinlaag kent geen XML), in `apps/api`. Bij ADR-0038
optie 3A gebruikt de API haar bij het bekendmaken en de nagebootste keten bij het aanbieden; bij 3B alleen de
verzender. In beide gevallen zit ze in hetzelfde image.

### 2. Waar de XSD's vandaan komen

- **A. Niet in de repository. Een script (`scripts/ci/iwmo-xsd.sh`) haalt de zip op bij istandaarden.nl, toetst de
  sha256 (B-056) en pakt uit in een map die in `.gitignore` staat. De build van het image van de API doet hetzelfde
  en neemt de XSD's op in het image.** [P]
  - Voor: de repository bevat niets waarvan de voorwaarden onduidelijk zijn.
  - Voor: de checksum maakt een stille wijziging bij de bron zichtbaar.
  - Tegen: de build en de tests hangen aan een download. De link op de releasepagina bevat een sleutel die kan
    veranderen; is de bron weg of veranderd, dan faalt de build. [P] De tests die de XSD nodig hebben, melden dan
    duidelijk dat het script eerst moet draaien; CI bewaart de zip in de cache op de checksum.
  - Tegen: `pnpm test` zonder netwerk kan de XML-tests niet draaien als de map leeg is. [P] Die tests slaan dan niet
    stil over maar falen met de aanwijzing; `pnpm controle` roept het script aan.
  - Het image bevat de XSD's wel. Dat is verspreiden in een image, niet in de repository; zolang het image de
    lokale omgeving niet verlaat (CLAUDE.md: nooit deployen), is dat gebruik en geen publicatie [A].
- B. De XSD's in de repository, met bronvermelding.
  - Voor: geen download; tests werken overal.
  - Tegen: de voorwaarden zeggen er niets over; "Open data" is niet uitgelegd. Pas doen na antwoord van de
    servicedesk.
- C. Een eigen XSD schrijven die hetzelfde eist.
  - Tegen: dan toetsen we tegen onze eigen lezing, niet tegen de standaard.

## Besluit

**1A en 2A** (besloten 2026-12-10, het voorstel): `libxml2-wasm` als dependency van `apps/api`, en de XSD's niet in
de repository maar opgehaald op checksum. Na een antwoord van de servicedesk van iStandaarden dat opnemen mag,
kan 2A naar 2B.

Nog open bij dit ADR:

- [Q] Aan de servicedesk van iStandaarden (via Matthijs): mag een leverancier de XSD's en de productcodelijst in een
  repository en in een image opnemen, en onder welke vermelding?

## Gevolgen

- Positief:
  - Echte XML, gevalideerd tegen de echte XSD, zonder native code en met één pakket erbij. [P]
  - Een retourbericht kan niets van buiten ophalen. [P]
- Negatief:
  - Een pakket met versie 0.x en een gebakken libxml2 die de scan niet ziet. [F]
  - De build hangt aan een download met een checksum. [F]
  - Een eigen schrijver voor de WMO301 om te onderhouden; bij een nieuwe release van iWmo verandert ze mee. [P]
- Omkeerbaarheid: hoog. De bibliotheek zit achter één adapter; wisselen naar optie B raakt alleen die adapter en
  haar tests. De XSD's verhuizen van het script naar de repository met één commit.

## Aanvulling bij de bouw (C1, 2026-12-12)

- [F] `libxml2-wasm` 0.7.2 staat als vaste versie in `apps/api/package.json`: een pakket met versie 0.x kan met elke
  nieuwe versie iets breken, dus Dependabot stelt elke versie apart voor.
- [F] `scripts/ci/iwmo-xsd.sh` leest de releasepagina (B-040), neemt de download bij het onderdeel "XSD's" en toetst
  de sha256 van B-056. Past die link niet, dan probeert het de andere downloads van de pagina; de checksum beslist.
  Het pakt alleen `Basisschema.xsd`, `WMO301.xsd` en `WMO302.xsd` uit, in `apps/api/iwmo-xsd/` (in `.gitignore`).
  `pnpm controle` roept het aan vóór de unittests; `scripts/ci/test-iwmo-xsd.sh` test het op een nagebootste site.
- [F] Het image: `scripts/ci/images.sh` draait het script vóór `docker build`; de Dockerfile kopieert de map en faalt
  met een aanwijzing als ze ontbreekt. De build zelf haalt dus niets op: één plek die de pagina leest, en de cache
  van CI werkt ook voor het image. De zip gaat niet mee (`.dockerignore`).
- [F] CI bewaart de zip met `actions/cache` (op commit vastgezet, zoals de andere actions), met het script als
  sleutel: een nieuwe checksum is een nieuwe sleutel. Nu alleen in de job `controles`; de jobs die de API bouwen of
  starten krijgen de stap zodra de API de XSD's bij de start leest (stap C3).
- [F] De adapter toetst elk bestand bij het laden nog eens op zijn eigen sha256 (`adapters/iwmo/xsd.ts`): de API
  toetst nooit tegen een ander schema dan het gelezen schema. Ontbreekt een bestand, dan zegt de fout welk commando
  het ophaalt; de unittests falen dan en slaan niet over.
- [F] Een document met een DTD wordt geweigerd, vóór de toets tegen de XSD. De proef bij de bouw liet zien dat
  libxml2 een eigen (interne) entiteit wel invult; zonder DTD bestaan er geen eigen entiteiten. Een bericht boven
  1 MB wordt niet gelezen.
- [F] Een fout uit de validatie noemt het element en de soort fout, nooit de waarde: libxml2 zet de waarde in zijn
  melding, en dat kan een BSN of een naam zijn (`.claude/rules/security.md`). Een test bewaakt dat.
- [F] De versies van de XSD's in de header van een bericht leest de adapter uit de XSD zelf.
