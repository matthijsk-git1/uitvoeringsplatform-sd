# Dreigingsmodel: beheer van teams en medewerkers

Stand 2026-12-07, bij het plan `docs/ontwerp/plan-beheer-teams-en-medewerkers.md` en ADR-0035 (beide besloten op
2026-12-07). Wat nog niet gebouwd is, staat als voorstel [P] voor de bouw in golf 3, met de stap uit het plan erbij. Wat al gebouwd is en hier meespeelt, staat als [F] met de plek in de code.

Kort dreigingsmodel voor de beheerfunctie: een beheerder maakt teams, voegt medewerkers toe met een naam en geeft
ze een lidmaatschap. Een lidmaatschap bepaalt wat een teamleider ziet (R-022), naar wie herverdeeld kan worden
(R-010) en aan wie de verdeelregel een melding geeft (R-009). Beheer verschuift dus wie meldingen te zien krijgt,
zonder zelf een melding te openen. Methode: STRIDE per vertrouwensgrens. Wat al in `werkvoorraad.md` (tokens,
sessies, gemeentescheiding, audit append-only), `verdelen.md` (teams, lidmaatschappen, namen) en `portaal.md` staat,
geldt hier ook en wordt niet herhaald. Alleen synthetische data.
Labels: [F] feit (staat in de code of is getest), [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Wie in welk team zit, en met welke rol: daarmee de toegang tot de teamwerkvoorraad en tot nieuwe meldingen.
- De namen van medewerkers (`medewerker.weergavenaam`): een persoonsgegeven van de medewerker (ADR-0034).
- De geschiedenis van teams, lidmaatschappen en namen (nieuw, migratie 0026): het bewijs van wie wanneer lid was.
- De audit: elke wijziging, langs welk pad ook (`CLAUDE.md`, LES-0009).
- De scheiding tussen gemeenten.

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 beheerder → API | Bearer-token met de rol `beheerder`, via de werkplek en de BFF (ADR-0018); de routes onder `/beheer/` | Iedere medewerker met een account in de realm van de gemeente |
| G2 API → database | Wijzigingen op `team`, `teamlid` en `medewerker` als `teambeheer_<gemeente>` (migratie 0027; grants getoetst in `migratie-0027.integratie.test.ts`); weigeringen en raadplegingen in de audit | De eigen rol voor beheer, alleen gebruikt door de beheerroutes |
| G3 database → geschiedenis en audit | De trigger schrijft bij elke wijziging een rij in de geschiedenis en een auditregel (migratie 0026) | De triggerfunctie, van de beheerrol (`SECURITY DEFINER`) |
| G4 beheerrol → database | `scripts/lokaal.sh`, de database-driver van de acceptatietests, de integratietests, back-up en herstel | Wie de wachtwoorden van de beheerrol heeft (M6 in `werkvoorraad.md`) |
| G5 Keycloak-beheer → realm | Accounts en de rollen in het token, ook de rol `beheerder` | Wie Keycloak beheert; buiten de audit van de gemeente |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| BE-S1 | Iemand zonder de rol `beheerder` wijzigt een team of lidmaatschap | De rol in het token (`@Rollen('beheerder')`); zonder de rol 403 zonder auditregel, zoals de teamwerkvoorraad (T6 in `verdelen.md`). Negatieve tests: zonder token, met een verlopen of vervalst token 401; een consulent, teamleider of inwoner 403 | [F] stap 4: `@Rollen('beheerder')` op `BeheerController` en de rol en het doel in `TeamsBeheren`; getest in `beheer.controller.test.ts` (zonder of met een verlopen token 401, een consulent, teamleider of inwoner 403 zonder auditregel) |
| BE-S2 | Een beheerder van de ene gemeente wijzigt teams van een andere | De gemeente komt uit de issuer van het token (ADR-0014); `teambeheer_<gemeente>` krijgt geen verbinding met de database van een andere gemeente, getoetst in `test-omgeving.sh`, zoals `kennisgever_<naam>` (ADR-0012) | [F] stap 3 en 4: `teambeheer_<gemeente>` alleen met CONNECT op de eigen database (`01-gemeenten.sh`, `test-omgeving.sh`, `gemeente-scheiding.integratie.test.ts`); de gemeente uit het token, nooit uit de URL; getest in `beheer.controller.test.ts` en `beheer.integratie.test.ts` (Heuvelstad krijgt 404 op een team van Vlietdorp) |
| BE-S3 | Een beheerder die ook consulent of teamleider is, gebruikt het ene om het andere te krijgen | Een token met `beheerder` en `consulent`, `teamleider` of `inwoner` is ongeldig (401), zoals `inwoner` met een rol van een medewerker (`BEHEERDERSROL` en `MEDEWERKERSROLLEN` in `token-controle.ts`, getest in `token-controle.test.ts`); ook een token met de rol `beheer` van de beheerrol. `controleer-realms.mjs` weigert zo'n testgebruiker (gevallen in `test-controles.sh`) | [F] stap 1 (BH2 A) |
| BE-T1 | Een lidmaatschap of naam verandert zonder spoor: via de app-rol, een script of de testdrivers | De app-rol blijft deze tabellen alleen lezen ([F] migratie 0004 en 0020, `gemeente-scheiding.integratie.test.ts`). De trigger schrijft bij elke insert, update en delete een rij in de geschiedenis en een auditregel; zonder actor in de transactie faalt elke rol behalve de beheerrol, en die krijgt actortype `beheer` | [F] stap 2 (BH6 B), migratie 0026, getest in `migratie-0026.integratie.test.ts`; [A] de beheerrol is eigenaar en kan de trigger uitzetten; dat valt onder M6 in `werkvoorraad.md` (na de PoC) |
| BE-T1b | De inrichting (toets, ondertekening, producten, aanbieders, bewaartermijnen, verdeelregels) verandert zonder spoor | Een trigger schrijft bij elke wijziging een rij met de waarden ervoor en erna en een auditregel, langs elk pad (R-050, ADR-0051) | [F] migratie 0065, `migratie-0065.integratie.test.ts`, GC-211. Rest: een wijziging werkt direct door in lopende zaken (AUD-016), en de beheerrol kan triggers uitzetten (M6) |
| BE-T2 | De geschiedenis achteraf aanpassen | Geen rol krijgt `UPDATE`, `DELETE` of `TRUNCATE` op de geschiedenis, en alleen de triggerfunctie voegt toe. Integratietest per rol, zoals bij `audit` | [F] stap 2, migratie 0026: daarbij een trigger die wijzigen, verwijderen en legen van de geschiedenis weigert, ook voor de beheerrol, en `teambeheer_schrijven` werkt alleen vanuit de trigger; getest in `migratie-0026.integratie.test.ts` |
| BE-T3 | Een lidmaatschap verandert terwijl de verdeelregel telt, of twee beheerders wijzigen tegelijk | Eerst de lock op het team, dezelfde als bij verdelen, herverdelen en overdragen (ADR-0033, T2 in `verdelen.md`); daarna de toetsen. Een lock die te lang wacht: 503 met `Retry-After` en een auditregel `<handeling> bezet` (ADR-0033, aanvulling 2026-11-14). Getest met twee echte transacties en `pg_blocking_pids` (LES-0015) | [F] stap 4: dezelfde advisory lock op het team als verdelen (`beheer-opslag.ts`), een lock op het ID bij een medewerker; getest in `beheer.integratie.test.ts` met `pg_blocking_pids` (twee keer hetzelfde lidmaatschap: 422 `al lid`, geen 500) en met een korte `lock_timeout` (bezet) |
| BE-T4 | Een verkeerd overgetypt ID maakt de verkeerde medewerker lid, die dan meldingen van dat team krijgt | De API toetst de vorm van het ID (BH4 A). Het scherm toont na het toevoegen de naam bij het ID, en de teamleider ziet de leden op naam (`GET /mijn-teams`) | [F] stap 4: de vorm (`MEDEWERKER_ID`); [F] stap 5: het scherm toont elke medewerker met naam en ID, ook in de keuzelijst (`BeheerScherm.tsx`); [F] sinds 2026-12-24 (AUD-018, migratie 0070) toont het scherm bij wie er nog nooit met het account is ingelogd, en krijgt die niet automatisch meldingen (R-009); [A] of het ID bij een account hoort, toetst niemand; een ID zonder account kan niets. Een ID van een bestaande collega wel: dan staat het in de geschiedenis en de audit, en de beheerder ziet de naam van die collega. [P] Optie B van BH4 (de gebruikers uit de realm) haalt het overtypen weg, na de PoC |
| BE-T5 | Een naam veranderen zodat een teamleider op naam de verkeerde collega kiest (T5 in `verdelen.md`) | Alleen een beheerder wijzigt een naam, met een rij in de geschiedenis en een auditregel; herverdelen en overdragen gaan op het ID, niet op de naam ([F] `verdelen.md` T5) | [F] stap 2 en 4; [A] twee medewerkers met dezelfde naam blijven alleen aan het ID te onderscheiden (T5 in `verdelen.md`) |
| BE-R1 | Een beheerder ontkent een wijziging | Per wijziging een auditregel met de beheerder als actor en het doel van beheer (BH7), en een rij in de geschiedenis met actor, tijdstip en de waarden erna | [F] stap 2 en 4: de trigger met de beheerder als actor (`uitvoeringsplatform.actor`), getest in `beheer.integratie.test.ts` |
| BE-R2 | Een geweigerde poging blijft onzichtbaar | Een onbekend team of een onbekende medewerker: 404, een fout in de inhoud: 422, beide met `<handeling> geweigerd`. Zonder de rol 403 en een vormfout 400, beide zonder auditregel (ADR-0020, aanvulling 2026-11-13; R3 in `verdelen.md`) | [F] stap 4: getest in `teams-beheren.test.ts`, `beheer.controller.test.ts` en `beheer.integratie.test.ts`; [A] proberen zonder de rol of met kapotte verzoeken staat niet in de audit, zoals elders |
| BE-R3 | Een herstel herschrijft de geschiedenis, of schrijft bij het terugzetten zelf auditregels | Het herstel slaat de trigger over (alleen de beheerrol kan dat), zet de geschiedenis terug zoals in de back-up, en de audit groeit alleen; `oefen-herstel.sh` en `test-herstel-schema.sh` toetsen dat, ook met een back-up van vóór 0026 (LES-0009, LES-0014) | [F] stap 2: `pg_dump` zet de triggers na de gegevens, dus het terugzetten vuurt de trigger niet af; getest in `test-herstel-schema.sh` (geval 1, 2 en 6) en `oefen-herstel.sh`; [F] stap 6: back-up en herstel schrijven het doel `gegevens veiligstellen` (BH7), met de naam van de back-up en de stand in de handeling |
| BE-I1 | Een beheerder ziet meer dan nodig om teams in te richten | Teams, leden met ID, naam en rol, en de medewerkers met ID en naam, en van beide of ze ooit inlogden, zonder wanneer (AUD-018); geen meldingen, aantallen of afwezigheid. Een 422 "nog werk in dit team" noemt alleen de vaste reden, geen meldingen. Per team en per medewerker in een antwoord een auditregel `raadplegen` met het doel van beheer. De velden liggen vast en een test faalt als er een bij komt (zoals `MIJN_TEAMS_VELDEN`) | [F] stap 4: `BEHEER_VELDEN` in `teams-beheren.ts`, getest in `teams-beheren.test.ts`; de 422 noemt alleen de reden |
| BE-I2 | Namen van medewerkers in een log, de audit of een foutmelding | De audit en de log noemen alleen ID's ([F] `audittrail.ts`, `.claude/rules/security.md`); de naam staat alleen in `medewerker` en in de geschiedenis | [F] stap 2 en 4; [Q] hoe lang de geschiedenis van namen bewaard blijft (B-020 art. 5 lid 1 onder e), met W3 in `verdelen.md` |
| BE-I3 | Een inwoner of het portaal komt bij de beheerroutes | De BFF van het portaal zet alleen `/api/ik` en `/api/portaal/*` door ([F] `app-soort.ts`); een inwoner krijgt 403. Een test in `app-soort.test.ts` voor `/api/beheer/` | [F] stap 4: `app-soort.test.ts` voor `/api/beheer/` |
| BE-D1 | De audit en de geschiedenis groeien door testgegevens | Elke start van `lokaal.sh` en elk scenario dat een team maakt, schrijft rijen (trigger) | [A] acceptabel lokaal en in CI; `lokaal.sh` meldt al wanneer de omgeving gegroeid is (#275) |
| BE-D2 | Een beheerder houdt een team vast, en verdelen wacht | Eén korte transactie per wijziging; `lock_timeout` op elke verbinding (ADR-0033) | [F] stap 4: één korte transactie per wijziging; `lock_timeout` op elke verbinding, ook die van `teambeheer_<gemeente>` |
| BE-E1 | Een beheerder geeft zichzelf toegang tot meldingen | Niet met hetzelfde account: een beheerder heeft geen rol `consulent` of `teamleider` in het token (BE-S3), en zonder die rol geeft een lidmaatschap niets (R-022, `magBehandelen` in `poorten.ts`) | [F] stap 1 (BH2 A); [A] met een tweede account wel; dat vraagt een tweede account in Keycloak (BE-E2) |
| BE-E2 | Wie Keycloak beheert, geeft rollen (ook `beheerder`) of maakt accounts, buiten de audit van de gemeente | Buiten de beheerfunctie: rollen en accounts blijven in Keycloak (BH3). Keycloak kan beheergebeurtenissen vastleggen; in de PoC draait het in dev-modus | [Q] waar de beheergebeurtenissen van Keycloak heen gaan en wie ze leest, vóór echte gegevens (BE-A3) |
| BE-E3 | Een beheerder maakt een ander consulent of teamleider, zodat die meldingen krijgt die hij niet zou moeten zien | Elke wijziging in de geschiedenis en de audit (BE-R1); een lidmaatschap alleen in de eigen gemeente; teamleiderschap geeft geen toegang tot de inhoud van een melding (R-022) | [A] de beheerder is vertrouwd voor zijn taak (B-020 art. 32 lid 4); een signaal bij ongewone wijzigingen hoort bij W4 in `verdelen.md`, na de PoC |
| BE-E4 | Een herstel uit een oudere back-up geeft een oud-teamleider of een vorige consulent weer toegang | Wie er vlak vóór het herstel niet bij kon, kan het erna ook niet: beëindigde lidmaatschappen eindigen opnieuw en overgedragen zaken blijven bij de nieuwe consulent; kent de database de back-up niet, dan weigert het herstel tot de beheerder bevestigt (ADR-0035, aanvulling 2026-12-23) | [F] Gebouwd (AUD-005): `herstel-toegang.ts`, GC-197, `scripts/ci/test-herstel-toegang.sh`. [A] Wie `herstel-cli` mag draaien, mag ook bevestigen; dat is de beheerrol (G4). Ook het team van een zaak blijft dat van vlak ervoor; een team van na de back-up komt terug zonder leden (AUD-017, GC-239; ADR-0035, aanvulling 2026-12-25) |
| BE-E5 | Een beheerder laat nieuwe zaken bij een team binnenkomen waar hij zelf, met een tweede account, teamleider is, of waar niemand kijkt | Alleen een team van hetzelfde domein met een teamleider. De wijziging staat met de beheerder in de geschiedenis van de inrichting en in de audit, doel `inrichting beheren` (R-023, R-050; AUD-017). Een teamleider ziet geen inhoud (R-022) | [F] gedekt; `teams-beheren.test.ts` (GC-237) en `ander-team.integratie.test.ts`. Rest [A]: `teambeheer_<gemeente>` kan in de database ook `jeugdteam` vullen als Jeugd uit staat; de use case weigert dat en de trigger legt het vast |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| BE-A1 | Akkoord op de vragen BH1 tot en met BH10 en op ADR-0035 | [F] Gedaan: akkoord Matthijs 2026-12-07 |
| BE-A2 | De grondslag van de doelen voor beheer (BH7) en van de namen van medewerkers laten toetsen door de privacy officer | Vóór echte gegevens |
| BE-A3 | De beheergebeurtenissen van Keycloak bewaren en laten lezen (BE-E2) | Vóór echte gegevens, met Keycloak in productiemodus (besluit 1 in `plan-vervolg-in-sporen.md`) |
| BE-A4 | De gebruikers uit de realm halen in plaats van het ID overtypen (BH4 B, BE-T4) | Na de PoC |
| BE-A5 | Een bewaartermijn voor de geschiedenis van namen en lidmaatschappen (BE-I2) | Met W3 in `verdelen.md` |

## Buiten dit model

- Welk team nieuwe zaken krijgt, hoort sinds 2026-12-25 bij dit model (BE-E5; AUD-017).
- Verdeelregels en een team opheffen: niet in golf 3 (BH3). Afwezigheid legt de teamleider vast (`verdelen.md`, S7, T9 en I10). Elk krijgt een eigen stap en loopt dit
  model dan na.
- De geschiedenis tonen aan een teamleider of beheerder: geen route in golf 3 (W3 in `verdelen.md`).
- Integriteit van de audit tegen de beheerrol: M6 in `werkvoorraad.md`, na de PoC.
