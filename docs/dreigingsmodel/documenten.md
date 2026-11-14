# Dreigingsmodel: documenten bij een melding

Bouwstap D4 (R-018; ADR-0030). Een consulent voegt een document toe (offerte, medisch advies), de inhoud
staat in de objectopslag per gemeente, de gegevens in de gemeentedatabase. De consulent geeft het vrij; de
cliënt haalt het op in het portaal. De cliënt dient ook zelf een persoonlijk plan in (R-020). Alleen
synthetische data.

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
| DOC8 | Het volume van de objectopslag gaat verloren | Geen. Herstel zet alleen de database terug; objecten worden nooit verwijderd, dus verwijzingen uit een oude back-up blijven kloppen, maar zonder volume is de inhoud weg | [Q] een back-up van de opslag zelf (de gereedschappen van SeaweedFS, op volumeniveau), een eigen stap (ADR-0030) |
| DOC9 | Een kwaadaardig bestand van de inwoner bij de consulent (persoonlijk plan, R-020) | Alleen PDF, JPEG of PNG, aan de eerste bytes, hoogstens 5 MB; ophalen als bijlage; alleen de cliënt kan indienen, met een auditregel. **Geen virusscan** | **Bewust geaccepteerd risico** voor de PoC met synthetische data (besluiten-briefing-b.md, besluiten voor de bouw punt 10); de omgekeerde richting van DOC5. [Q] een scan vóór echte data |
