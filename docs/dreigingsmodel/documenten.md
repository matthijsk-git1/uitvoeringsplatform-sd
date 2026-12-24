# Dreigingsmodel: documenten bij een melding

Bouwstap D4 (R-018; ADR-0030). Een consulent voegt een document toe (offerte, medisch advies), de inhoud
staat in de objectopslag per gemeente, de gegevens in de gemeentedatabase. De consulent geeft het vrij; de
cliënt haalt het op in het portaal. De cliënt dient ook zelf een persoonlijk plan in (R-020). Alleen
synthetische data. Verwijzingen naar code en tests staan op naam (een functie, klasse of testnaam), niet op
regelnummer, dat verloopt (2026-12-03, zoals #316 in `verslag.md`).

## Wat er beschermd wordt

- De inhoud: kan gezondheidsgegevens bevatten, bijzondere persoonsgegevens (B-020, AVG art. 9).
- Het onderwerp: korte vrije tekst, kan persoonsgegevens bevatten.
- De scheiding tussen gemeenten, ook in de objectopslag.

## Dreigingen en maatregelen

| ID | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| DOC1 | De inhoud van een andere gemeente lezen of schrijven | Per gemeente een bucket en een eigen sleutel `app_<gemeente>`; de API kiest de client met de gemeente uit het token. Getest in `objectopslag.integratie.test.ts` | [F] gedekt |
| DOC2 | Een vastgelegde inhoud veranderen of verwijderen | Object Lock (GOVERNANCE, vijftien jaar) met versies; de app kan geen versie verwijderen of een lock opheffen. De database bewaart versie en SHA-256; de API leest precies die versie en controleert het SHA-256 | [F] gedekt; [A] de beheersleutel kan de lock omzeilen (M6 in `werkvoorraad.md`) |
| DOC3 | De objectopslag rechtstreeks bereiken, buiten de API om | Alles intern op 127.0.0.1 in de pod; NetworkPolicy: alleen de API en de migratie, alleen op 8443. Getest in `controleer-afscherming.sh` | [F] gedekt in het cluster; [A] lokaal (compose) S3 zonder TLS op 127.0.0.1 |
| DOC4 | De API of de BFF laten vastlopen met grote bodies | Per app één route met een grote body (7 MB): een document toevoegen in de werkplek, een persoonlijk plan indienen in het portaal (R-020). Elders 100 kB in de BFF, ook op de grote route van de andere app (`app-instellingen.ts`, `grote-json.ts`). De BFF toetst eerst de CSRF-header (403) en de sessie (401), met dezelfde controles als op elke route, en leest de grote body pas daarna. nginx laat op beide paden 7 MB toe (één template voor beide apps) en elders 1 MB; de grens per app bewaakt de BFF. De API laat op beide routes 7 MB toe, elders 100 kB; alleen de twee BFF's bereiken de API (NetworkPolicy). Een te grote body: 413. Getest in `api-proxy.controller.test.ts`. In de werkplek nemen ook het verslag bijwerken en een correctie verwerken een grotere body aan, tot 1 MB, langs dezelfde weg: eerst CSRF en sessie, dan de body (D2 en VS4 in `verslag.md`) | [F] gedekt (sinds 2026-11-12; daarvoor las elke BFF op beide routes 7 MB, vóór de sessie en de CSRF-header); [A] wie ingelogd is, kan op de eigen grote route 7 MB per verzoek laten lezen; een te grote body leest de lezer helemaal weg (zonder te bewaren) en antwoordt dan 413, zoals body-parser, zodat de afzender 413 ziet en geen afgebroken verbinding; na een weigering vóór de body gooit Node wat nog binnenkomt weg, zonder het te bewaren; in het cluster begrenst nginx de body al |
| DOC5 | Een kwaadaardig bestand (een pdf met een script) bij de inwoner | Alleen PDF, JPEG of PNG, aan de eerste bytes; ophalen altijd als bijlage met `nosniff`, `CSP: sandbox` en `no-store`. De API zet die headers; de BFF geeft ze door naar de browser (sinds 2026-11-12 ook `nosniff`, getest in `api-proxy.controller.test.ts`). Een mens geeft het bewust vrij. **Geen virusscan** | **Bewust geaccepteerd risico** voor de PoC met synthetische data: de maatregelen beschermen de browser, niet de pdf-lezer van de inwoner. [Q] een scan (ClamAV is een nieuwe dependency) vóór echte data |
| DOC6 | Persoonsgegevens in logs of foutmeldingen | Onderwerp en inhoud komen niet in de audit, niet in een log en niet in een foutmelding; de objectsleutel is een UUID | [F] gedekt, getest in de unittests |
| DOC7 | Ontkennen dat een document is toegevoegd, ingezien of vrijgegeven | Elke handeling één auditregel, ook de lijst (per document) en elke weigering | [F] gedekt |
| DOC8 | Het volume van de objectopslag gaat verloren | Geen. Herstel zet alleen de database terug; alleen vernietigen verwijdert objecten (ADR-0041), dus verwijzingen uit een oude back-up blijven kloppen, behalve bij een zaak die sindsdien is vernietigd, en die vernietigt het herstel opnieuw (VN-I4). Zonder volume is de inhoud weg | [Q] een back-up van de opslag zelf (de gereedschappen van SeaweedFS, op volumeniveau), een eigen stap (ADR-0030) |
| DOC9 | Een kwaadaardig bestand van de inwoner bij de consulent (persoonlijk plan, R-020) | Alleen PDF, JPEG of PNG, aan de eerste bytes, hoogstens 5 MB; ophalen als bijlage; alleen de cliënt kan indienen, met een auditregel. **Geen virusscan** | **Bewust geaccepteerd risico** voor de PoC met synthetische data (besluiten-briefing-b.md, besluiten voor de bouw punt 10); de omgekeerde richting van DOC5. [Q] een scan vóór echte data |
| DOC15 | De lijst van de consulent geeft meer dan nodig, zoals de objectsleutel, de hash of wie toevoegde | Vaste velden (`DOCUMENT_VELDEN`); de use case kiest ze zelf. `velden-onderzoek.test.ts` toetst met een opslag die naam, BSN en adres meegeeft (ADR-0024, aanvulling 2026-12-03). _Was ook DOC10, naast de rij over CSRF; hernummerd 2026-12-05_ | [F] gedekt |
| DOC16 | Een verloren antwoord geeft bij een nieuwe poging een tweede document dat niet weg kan; of iemand gebruikt de sleutel van een ander om diens document te zien | Eén sleutel per inzending met een unieke index (ADR-0046). Eerst de toewijzing, dan de vergelijking met de melding, wie toevoegde, de velden en de SHA-256, al vóór het uploaden en nog eens onder de lock; wijkt iets af, dan 409 zonder gegevens, met een auditregel die een document van een ander niet noemt. De app-rol kan de sleutel niet wijzigen (`migratie-0063.integratie.test.ts`) | [F] gedekt voor toevoegen in de werkplek (GC-208) en voor het persoonlijk plan van de inwoner (GC-217) |

## De weg via de werkplek (W5, 2026-11-14)

Tot nu toe kwamen documenten alleen via de API (de integratietests) en het portaal in de browser. Met het scherm
`/meldingen/:id/documenten` (`apps/werkplek/src/DocumentenScherm.tsx`; `plan-werkplek-documenten.md`) voegt de
consulent in de browser een document toe, haalt het op en geeft het vrij. Dezelfde routes en dezelfde BFF; nieuw is
wat de browser van de consulent ermee doet.

**Route:** browser van de consulent → nginx van de werkplek (`/api/meldingen/:id/documenten`, 7 MB; elders 1 MB) →
BFF van de werkplek (sessie, CSRF, dan de body) → API → objectopslag en database. Ophalen: een gewone link met
`download` naar `GET /api/meldingen/:id/documenten/:doc`; het antwoord gaat ongewijzigd terug, met de headers uit
DOC5. nginx zet daar zijn eigen securityheaders bij (de regels `add_header` onder "Securityheaders (dreigingsmodel M3)" in `infra/images/werkplek/default.conf.template`); de browser past beide CSP's
toe, dus de strengste.

**De [A]'s nagelopen (LES-0008):** DOC2 (de beheersleutel) en DOC3 (lokaal zonder TLS) raakt het scherm niet. DOC4
blijft: het scherm gebruikt de grote route zoals bedoeld en toetst 5 MB vooraf, maar wie ingelogd is, kan buiten het
scherm om nog steeds 7 MB per verzoek laten lezen. Een toegestaan bestand past, in twee grenzen:

- het veld `inhoud`: 5 MiB als base64 is 6.990.508 tekens, onder de grens van 7.000.000 op `inhoud` in
  `documentinhoud/adapters/http/bijlage.ts` (marge 9.492 tekens);
- de hele body: die 6.990.508 plus soort, herkomst en een omschrijving van 200 tekens (ook volledig ge-escaped
  minder dan 1,3 kB) blijft onder 7 MiB = 7.340.032 bytes in nginx (`client_max_body_size 7m`), BFF en API (marge
  ruim 349 kB).

De marge op `inhoud` is klein; een hogere grens voor documenten vraagt de vier grenzen tegelijk.

| ID | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| DOC10 | Een toevoeging of vrijgave die de consulent niet zelf deed (CSRF), of een ophaalactie die een andere site uitlokt en zo een raadpleging in de audit zet | Toevoegen en vrijgeven sturen `X-Werkplek: 1` (`CSRF` in `apps/werkplek/src/bff/basis.ts`); zonder die header weigert de BFF met 403 (`csrf.guard.ts`). De sessiecookie heeft `SameSite=Strict` (`#maakSessieCookie` in `auth.controller.ts`): een link of formulier vanaf een andere site komt zonder sessie bij de BFF (401), dus zonder raadpleging. De header getest in `DocumentenScherm.test.tsx` | [F] gedekt |
| DOC11 | De inhoud blijft achter in de browser of op de computer van de consulent | Het scherm leest het bestand alleen in het geheugen om het te versturen (`arrayBuffer` en base64 in `bff/documenten.ts`), bewaart niets in browseropslag, logt niets en stuurt geen bestandsnaam mee. Na toevoegen of vrijgeven gaat het antwoord van de API in de lijst; alleen na een 409 of als de uitkomst niet zeker is (DOC12), haalt het scherm de lijst opnieuw, met opnieuw een auditregel per document. Ophalen is een bijlage met `no-store` en als naam `document-<id>.<ext>` (DOC5; I5 in `verslag.md`); het scherm toont de inhoud nooit zelf | [F] niets in de cache of opslag van de browser. [A] Het opgehaalde bestand staat in de downloadmap van de werkplekcomputer, buiten het platform: wie het daar leest en hoe lang het blijft, regelt het werkplekbeheer van de gemeente; met synthetische data acceptabel. [Q] Vóór echte data: mag een document naar de computer van de consulent, of alleen bekijken in de browser (wat DOC5 nu uitsluit)? |
| DOC12 | Per ongeluk vrijgeven, zoals een medisch advies met gegevens van een ander | Vrijgeven vraagt in het scherm eerst een bevestiging met de omschrijving en dat het niet terug kan [P]; bevestigen is één aanroep. Na een 409 zegt het scherm dat het al was vrijgegeven en haalt het de lijst opnieuw. Komt er geen duidelijk antwoord (504 na de timeout van de BFF: 10 seconden, en 45 bij toevoegen (B3, ADR-0030, aanvulling 2026-12-04); 502, een verbinding die wegvalt), dan zegt het scherm niet "niet vrijgegeven" maar dat het niet zeker is, en haalt het de lijst opnieuw: de API kan het al gedaan hebben. Hetzelfde bij toevoegen, zodat de consulent niet zonder te kijken een tweede document toevoegt dat niet weg kan (DOC2). Getest in `DocumentenScherm.test.tsx`. Elke vrijgave één auditregel (DOC7) | [P] alleen een bevestiging; geen tweede persoon en geen intrekken (al [Q] in R-018). [A] De consulent kijkt het document na vóór het vrijgeven; dat vraagt het ophalen, want het scherm toont de inhoud niet |
| DOC13 | Een bestand dat niet past, of een omschrijving die te lang is, vanuit de browser | Het scherm toetst vooraf, alleen als hulp: grootte (5 MB), het type dat de browser opgeeft, en de omschrijving (200 tekens). Zonder type van de browser beslist de API. De API beslist altijd, aan de eerste bytes (422), en BFF of nginx weigert een te grote body (413); het scherm noemt dan de eis bij het veld. Getest in `DocumentenScherm.test.tsx` | [F] gedekt in de componenttests. [F] Het scherm herkent de eis aan het veld `reden` van de 422, een vaste waarde (ADR-0028, aanvulling 2026-12-04; `eisBijReden` in `documenteisen.ts`), niet aan de zin; een onbekende reden wordt een algemene melding, geen verkeerde (#255) |
| DOC14 | Een teamleider of consulent zonder toewijzing opent het adres van de documenten | Het scherm hangt niet aan een rol: de API beslist, met 404 en een auditregel `raadplegen geweigerd` (R-018); het scherm zegt "niet gevonden" en toont geen lijst en geen formulier. Wordt de melding tussendoor herverdeeld, dan geeft toevoegen of vrijgeven 404 en gaat het scherm naar "niet gevonden" | [F] gedekt in de API (DOC7) en in de componenttests |
