# Dreigingsmodel: aanvraag, toets en beschikking

Stand 2026-12-10, bij ADR-0037 (besloten op 2026-12-10) en de regels R-025 tot en met R-030
(`docs/context/wmo-aanvraag/regels.md`). **Er is nog niets gebouwd:** elke maatregel is een voorstel [P] voor fase B
van `docs/ontwerp/plan-stap-8-en-9.md`, met de stap erbij. Wat al gebouwd is en hier meespeelt, staat als [F].

Kort dreigingsmodel voor stap 8: een inwoner doet een aanvraag, een consulent bereidt een beschikking voor, een toetser
keurt goed of stuurt terug, en een besluitvormer stelt vast en maakt bekend. Methode: STRIDE per vertrouwensgrens. Wat
al in `werkvoorraad.md` (tokens, sessies, gemeentescheiding, audit append-only), `portaal.md`, `verslag.md` en
`kennisgeving.md` staat, geldt hier ook en wordt niet herhaald. Alleen synthetische data.
Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- De aanvraag: het bewijs dat en wanneer de inwoner aanvroeg (B-050); de aanvraagdatum bepaalt de beslistermijn.
- De conceptbeschikking met de motivering: gegevens over gezondheid en omstandigheden van de cliënt.
- De beschikking: een besluit met rechtsgevolg; zij mag na bekendmaken niet veranderen en alleen bij de cliënt komen.
- De scheiding van functies: wie voorbereidde toetst niet; alleen wie het mandaat heeft, stelt vast.
- De beslistermijn in de werkvoorraad: een zaak mag er niet ongemerkt uit verdwijnen.
- De audit en "wie zag mijn gegevens": elke raadpleging door toetser en besluitvormer.

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 inwoner → API | `aanvragen` via het portaal en de BFF van het portaal; de beschikking lezen als bericht | Iedere inwoner met een (gesimuleerde) DigiD in de realm |
| G2 consulent → API | Een aanvraag registreren, het concept opslaan en aanbieden; met een toewijzing | Iedere medewerker met de rol `consulent` |
| G3 toetser en besluitvormer → API | De lijst Besluiten, het concept lezen, toetsen, terugsturen, vaststellen en bekendmaken; op rol en doel, zonder toewijzing | Iedere medewerker met de rol `toetser` of `besluitvormer` in de gemeente |
| G4 API → database | De vijf tabellen van ADR-0037, de status van de melding, het bericht en de audit, als app-rol | De app-rol van de gemeente |
| G5 Keycloak-beheer → realm | Wie de rollen `toetser` en `besluitvormer` heeft | Wie Keycloak beheert; buiten de audit van de gemeente |
| G6 beheerrol → instellingen | De toets (`altijd` of `nooit`), de functie en het mandaatbesluit per gemeente | Wie de wachtwoorden van de beheerrol heeft |

## Dreigingen en maatregelen

| # | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| BS-S1 | Een ander dan de cliënt doet de aanvraag (een andere inwoner, de melder namens) | Het BSN komt uit het token, nooit uit het verzoek (ADR-0025); alleen de betrokkenheid `cliënt` mag; anders 404 met een auditregel (R-025, GC-136) | [F] stap B4: `aanvragen.test.ts` (GC-136), `aanvraag.controller.test.ts` en `aanvraag.integratie.test.ts` |
| BS-S2 | Iemand zonder de rol stelt een beschikking vast | De rol in het token en het doel `besluit nemen` in de use case; zonder de rol 403 met een auditregel (R-030, GC-153). Negatieve tests: zonder token, verlopen of vervalst 401; consulent, teamleider, beheerder en inwoner 403 | [F] stap B1 (de rollen) en B7 (`vaststellen.test.ts` GC-153; `beschikking.controller.test.ts`: zonder token 401, inwoner 403, consulent en toetser 403 met een auditregel) |
| BS-S3 | Een rol stapelen: een inwoner of beheerder die ook toetser of besluitvormer is | `token-controle.ts` weigert `toetser` en `besluitvormer` samen met `inwoner` of `beheerder`; `controleer-realms.mjs` weigert zo'n testgebruiker, met een geval in `test-controles.sh` | [F] stap B1: `token-controle.test.ts` (inwoner of beheerder met toetser of besluitvormer geweigerd; teamleider of consulent ermee toegestaan), `controleer-realms.mjs` met vijf gevallen in `test-controles.sh` |
| BS-S4 | Een toetser of besluitvormer van de ene gemeente werkt in een andere | De gemeente komt uit de issuer van het token (ADR-0014); elke query draagt de gemeente; een eigen database per gemeente | [F] het patroon; [F] voorbereiden en toetsen (stap B6: `beschikking.controller.test.ts` en `beschikking.integratie.test.ts`); [F] vaststellen (stap B7: een besluitvormer van een andere gemeente krijgt 404, de auditregel in de eigen gemeente) |
| BS-S5 | Een ander dan de cliënt laat de beschikking in het portaal komen, of doet dat nadat de brief al vaststaat | Alleen de cliënt zelf, met een auditregel, ook bij een weigering; onder dezelfde lock als vaststellen, en na het vaststellen `409` | [F] AUD-004 (`alsnog-instemmen.test.ts`, GC-201, en twee verzoeken tegelijk in `aanvraag.integratie.test.ts`) |
| BS-S6 | Een ander dan de cliënt laat de aanvraag beëindigen, of de consulent trekt haar in zonder dat de cliënt dat vroeg | Alleen de consulent van de melding; de dag, de manier en wie het vastlegde staan vast, alleen toevoegen, met een auditregel; de cliënt krijgt altijd een bevestiging met wat hij kan doen als het niet klopt. Niet na het vaststellen | [F] AUD-003, migratie 0061 (`aanvraag-intrekken.test.ts`, GC-203). [A] Dat de cliënt het vroeg, rust op het woord van de consulent. [Q] Schriftelijk of niet: jurist |
| BS-T1 | De aanvraagdatum of de gevraagde voorziening achteraf wijzigen, zodat de beslistermijn verschuift | `aanvraag` is alleen toevoegen: de app-rol krijgt geen UPDATE of DELETE; uniek op de melding. Integratietest per rol, zoals bij `audit` | [F] migratie 0029; `migratie-0029.integratie.test.ts` en `gemeente-scheiding.integratie.test.ts` |
| BS-T2 | De consulent registreert een aanvraag met een verzonnen dag van ontvangst, eerder of later dan echt | Niet in de toekomst (422); de dag van registreren wordt apart bewaard, dus een registratie lang na de opgegeven dag is zichtbaar; een auditregel met de consulent als actor | [F] stap B4 (`aanvraag-registreren.ts`, GC-134, GC-135). [Q] Een grens aan hoe ver terug, of een verplichte bijlage (de brief): niet besloten |
| BS-T3 | Het concept verandert na de toets, en de oude goedkeuring geldt nog | De toets hoort bij één aangeboden versie; een nieuwe versie heeft geen toets (afgeleid, ADR-0037 optie 2A); vaststellen eist een goedkeuring op de laatste versie | [F] de toets (stap B6: een nieuwe versie is weer `concept`; de toets noemt de versie die de toetser zag, anders 409); [F] vaststellen (stap B7: alleen in de stand `wacht op vaststellen`, en de versie die de besluitvormer zag) |
| BS-T4 | De beschikking verandert na bekendmaken | `beschikking` is alleen toevoegen, uniek op de aanvraag; het bericht is een momentopname (ADR-0031) | [F] migratie 0029 (alleen toevoegen, primaire sleutel op de aanvraag) en stap B7: het bericht is een momentopname, hoogstens één per melding (migratie 0031); na bekendmaken weigert opslaan van het concept (409). De werkplek toont de vaste delen uit die vastgelegde tekst, niet uit de inrichting van nu (`vastgesteld-tonen.test.ts`, AUD-074) |
| BS-T5 | Twee verzoeken tegelijk: twee aanvragen, twee keer vaststellen, of vaststellen terwijl het concept verandert | Elke schrijvende use case neemt eerst de lock op de melding en toetst daarna (ADR-0033); de unieke sleutels als vangnet. Tests met twee echte transacties (LES-0015) | [F] aanvragen en registreren (stap B4, `aanvraag.integratie.test.ts`); [F] aanbieden en toetsen (stap B6, `beschikking.integratie.test.ts`); [F] vaststellen (stap B7, `beschikking.integratie.test.ts`: twee keer tegelijk, en een nieuwe versie tijdens het vaststellen) |
| BS-T6 | De instelling van de toets op `nooit` zetten om de toets te omzeilen | Alleen de beheerrol schrijft de instelling (een migratie); geen route. De beschikking legt vast welke instelling gold | [F] migratie 0029: de app-rol leest `gemeente_instelling` alleen (integratietest), en `beschikking.toets` legt de instelling vast; het vullen van die kolom volgt in stap B7 [P]. [Q] Een scherm voor beheer later: dan met de trigger en de geschiedenis van ADR-0035 |
| BS-T7 | Tekst in de motivering die in het portaal als opmaak of script wordt uitgevoerd | De motivering is platte tekst; React toont haar zonder `dangerouslySetInnerHTML`; de CSP van nginx (M3) en de browsertests die op elke schending falen (LES-0006) | [F] het patroon; [F] stap B8: componenttest in `apps/portaal/src/BerichtenScherm.test.tsx` (opmaak en script in de motivering staan er als tekst) |
| BS-T8 | Het verslag verandert na het aanbieden of na de toets, en de beschikking noemt een versie die niemand toetste (#533) | De aanbieding legt de versie van het verslag vast (`aanbieding.verslagversie`); een nieuwere versie laat aanbieding en goedkeuring vervallen; elke handeling draagt de versie die op het scherm stond, onder de lock vergeleken (ADR-0037, aanvulling 2026-12-23) | [F] migratie 0054, `besluit-op-verslagversie.test.ts` en `beschikking.integratie.test.ts` (ook terwijl een nieuwe versie wordt verstrekt); GC-192 tot en met GC-195. [Q] De consulent krijgt nog geen signaal in de werkvoorraad dat een aanbieding is vervallen (AUD-020) |
| BS-T9 | De gemeente zet na het aanbieden de toets uit of wijzigt de ondertekening, en het besluit gaat ongetoetst of met een ongezien mandaat uit | De aanbieding legt de toets en de ondertekening vast; is er iets anders, dan vervalt ze met haar goedkeuring en krijgt de consulent een taak (ADR-0037, aanvulling 2026-12-24; ook Jeugd). Wie de instelling wijzigde, staat in de geschiedenis (ADR-0051) | [F] migratie 0066, `besluit-op-verslagversie.test.ts`, `besluitroute.test.ts`; GC-212, GC-213 en GC-214 |
| BS-R1 | De inwoner stelt dat hij aanvroeg, of de gemeente dat hij dat niet deed | De aanvraag met het tijdstip, de ontvangstbevestiging als bericht (art. 2:17) en een auditregel `aanvragen` met de inwoner als actor | [F] stap B4 (migratie 0030 voor het bericht) |
| BS-R2 | Een toetser of besluitvormer ontkent een goedkeuring of besluit | Een rij in `toets` of `beschikking` met wie en wanneer, en een auditregel per handeling; de beschikking zelf noemt alleen de functie (besluit 6) | [F] de toets (stap B6); [F] de beschikking (stap B7: `vastgesteld_door` en `bekendgemaakt_op` in de rij, één auditregel; de tekst zonder naam, GC-156) |
| BS-R3 | Een geweigerde poging blijft onzichtbaar | Elke weigering schrijft `<handeling> geweigerd` met het doel van de gevraagde use case (R-005, Q2), ook op de rol (ADR-0037 optie 3A) | [F] aanvragen en registreren (stap B4); [F] voorbereiden en toetsen, ook op de rol (stap B6); [F] vaststellen, ook op de rol (stap B7) |
| BS-R4 | Achteraf is niet te zien of en wanneer een beschikking is verstuurd, of de verzenddag wordt teruggezet | De dag met wie en wanneer, één keer en alleen toevoegen (`beschikking_verzending`); niet vóór het vaststellen en niet in de toekomst | [F] AUD-004, migratie 0059 (`migratie-0059.integratie.test.ts`, GC-199). [A] De dag zelf rust op wat de consulent vastlegt. [Q] Bewijs van verzending: jurist |
| BS-I1 | De toetser of besluitvormer ziet meer dan nodig: documenten, werkaantekeningen, andere zaken | Een vaste veldenlijst in de use case, met een test: de aanvraag, de laatst verstrekte versie van het verslag, het concept en het aantal open correctieverzoeken (zonder de tekst). De documentroutes geven 404. Alleen zaken die op toetsen of vaststellen wachten | [F] stap B6 (`BESLUIT_VELDEN`, GC-150 en GC-221 in `beschikking.test.ts`). [Q] voor de privacy officer: genoeg bij een medisch advies? (besluit 5) |
| BS-I2 | De lijst Besluiten lekt inhoud of namen | Vaste velden zonder inhoud: zaaknummer, voorziening, uiterste datum; een auditregel per getoonde zaak. [Q] De voorziening zegt iets over de cliënt; zonder naam is dat een afweging zoals bij de teamwerkvoorraad | [F] stap B6 (`BESLUIT_IN_DE_LIJST_VELDEN`). De regel bevat ook het ID van de aanvraag en de stand |
| BS-I3 | Een ander dan de cliënt leest de beschikking | Het bericht hoort bij de persoon; een ander krijgt 404 met een auditregel (GC-105); het ID van het bericht is willekeurig (KG11) | [F] het patroon; [F] stap B7: het bericht `beschikking` hoort bij de cliënt en gaat door dezelfde route als elk bericht. [P] een eigen scenario in de acceptatielaag (stap B10, GC-155) |
| BS-I4 | De kennisgeving verraadt de inhoud van het besluit | Vanaf 2027-01-01 noemt de mail dat het om een beschikking gaat, dat bezwaar kan en de termijn (art. 2:10 lid 2); niet de voorziening, de uitkomst of de naam (KG1, KG6) | [F] stap B7 (`kennisgeving.test.ts`: de mail noemt geen voorziening, uitkomst of naam; de kennisgever leest alleen `soort` en `bezwaar_tot`). [P] de teksten (ADR-0031, aanvulling 2026-12-10). [Q] "Een beschikking van de gemeente over ondersteuning" bij een verkeerd adres: dezelfde afweging als KG6 |
| BS-I5 | Motivering of naam in een log of in de audit | De audit en de log noemen alleen ID's (`.claude/rules/security.md`); een 422 noemt welk deel ontbreekt, niet de inhoud | [P] alle stappen; het patroon bestaat [F] |
| BS-I6 | Oude versies van de motivering blijven staan | Bij ADR-0037 optie 2A blijft elke opgeslagen versie een rij | [F] 2A besloten (Matthijs, 2026-12-10). [Q] voor de privacy officer; bewaren en vernietigen is stap 10 |
| BS-I7 | De brief met de beschikking komt bij een ander terecht, of verraadt een geheim adres | De brief noemt de naam van de cliënt en geen adres; alleen de consulent van de melding opent hem, elke keer met een auditregel; een kopie bewaren doet het systeem niet | [F] AUD-004 (`beschikking-per-post.test.ts`, GC-199). [Q] Het adres op de brief: privacy officer |
| BS-D1 | Een zaak verdwijnt uit het zicht terwijl de beslistermijn loopt: na het vaststellen voor de post, of doordat niemand de lijst Besluiten bekijkt | De beslistermijn staat in de werkvoorraad en de teamwerkvoorraad tot de bekendmaking (R-027, GC-152); de lijst Besluiten toont de uiterste datum; een brief die nog op de post moet, is een open taak bij de consulent | [F] de werkvoorraad en de teamwerkvoorraad (stap B5, `lopende-termijn-in-de-werkvoorraad.test.ts`); [F] de lijst Besluiten, op de uiterste datum (stap B6). [Q] Een signaal aan de teamleider als een zaak lang op toets of vaststelling wacht: niet besloten |
| BS-D2 | Veel aanvragen of concepten opslaan om de database te vullen | Eén aanvraag per melding; de limiet op de body (de standaard, of de limiet van het verslag voor de motivering); de inloglimiet van de BFF | [F] de aanvraag (stap B4: uniek op de melding, de standaardlimiet op de body); [F] het concept (stap B6: de motivering hoogstens 10.000 tekens, dezelfde inhoud nog eens opslaan voegt geen versie toe). [A] Het aantal versies van een concept is niet begrensd |
| BS-D3 | Een lange transactie bij vaststellen houdt de melding vast | Eén korte transactie; `lock_timeout` op elke verbinding, 503 met `Retry-After` en een auditregel `bezet` (ADR-0033) | [F] het patroon; [F] stap B7 (één transactie; een bezette melding geeft 503 met `vaststellen en bekendmaken bezet`) |
| BS-E1 | De voorbereider toetst de eigen zaak, via een tweede rol of na herverdelen | De toetser mag niet voorkomen onder wie een versie opsloeg of aanbood voor deze aanvraag (R-029, GC-147); afgeleid uit de rijen, niet uit de huidige toewijzing | [F] stap B6 (`isEigenZaak`, GC-147) |
| BS-E2 | Eén persoon bereidt voor en stelt vast | Geen regel (PL5, optie B): alleen de rollen bepalen het. In Vlietdorp houdt de toets twee paar ogen; in Heuvelstad niet | [A] aanvaard in de PoC; [Q] voor het klantpanel |
| BS-E3 | Wie Keycloak beheert, geeft zichzelf of een ander de rol `besluitvormer` | Buiten de audit van de gemeente (BE-E2 in `beheer.md`); de beheergebeurtenissen van Keycloak | [Q] vóór echte gegevens (BE-A3) |
| BS-E4 | De besluitvormer opent elke wachtende zaak in de gemeente | Toegang op rol en doel zonder toewijzing (ADR-0037 optie 3A); elke raadpleging in de audit en in "wie zag mijn gegevens" | [A] aanvaard in de PoC; een beperking per team kan later |
| BS-E5 | Wie toetst of vaststelt, kent de inwoner | Geen maatregel: zie I10 in `werkvoorraad.md` | [Q] M9 in `werkvoorraad.md`, vóór echte gegevens |

## Acties

| # | Actie | Wanneer |
| --- | --- | --- |
| BS-A1 | Akkoord op ADR-0037, met de drie vragen daarin | Gedaan: Matthijs, 2026-12-10 |
| BS-A2 | De privacy officer: wat de toetser ziet (BS-I1), namen op de beschikking, en oude versies van de motivering (BS-I6) | Vóór echte gegevens |
| BS-A3 | De juridische toets: de instemming van art. 2:8 voor de beschikking, DigiD als ondertekening, en de laatste dag van de bezwaartermijn in de kennisgeving (R-030) | Vóór echte gegevens |
| BS-A4 | Dit model nalopen na elke stap van fase B en de stand per regel bijwerken naar [F] met de test | Bij elke pull request van fase B |
| BS-A5 | Een signaal bij lang wachten op toets of vaststelling (BS-D1) | Na de PoC, of eerder als het klantpanel erom vraagt |

## Buiten dit model

- Afwijzen, de zienswijze, een pgb en opschorten: buiten stap 8. Intrekken door de cliënt: BS-S6 (ADR-0045).
- Het ketenbericht: `ketenbericht.md`.
- Bewaren en vernietigen: stap 10.
