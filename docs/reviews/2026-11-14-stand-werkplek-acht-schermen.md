# Stand: de werkplek van twee naar acht schermen

- **Datum:** 2026-11-14
- **Plan:** [`plan-van-aanpak-werkplek-acht-schermen.md`](../ontwerp/plan-van-aanpak-werkplek-acht-schermen.md), de rij
  "Afronden", en stap 5 van [`plan-werkplek-zaak-en-verslag.md`](../ontwerp/plan-werkplek-zaak-en-verslag.md)
- **Onderzochte commit:** `a98437c` (`main` na #251). Uitgangspunt van de ronde: `c4eb32d`.
- **Opgesteld door:** Claude Code, in een cloudcontainer zonder Docker. Wat daar niet kan, staat onder "Wat niet
  nagekeken is".
- **Waarom hier en niet in `docs/voortgang/`:** het plan van aanpak noemt `docs/voortgang/`, maar die map is sinds
  2026-10-28 geschiedenis en de stand staat per ronde in `docs/reviews/` (besluit van Matthijs, #221;
  `docs/voortgang/README.md`). De vorm volgt de stand van week 5 (`docs/voortgang/week-5.md`).
- **Demo:** [`docs/demo/werkplek-en-portaal.md`](../demo/werkplek-en-portaal.md)

**Kort:** de werkplek heeft nu acht schermen na het inloggen: werkvoorraad, zaak, verslag, documenten,
teamwerkvoorraad met toewijzen en herverdelen, werk overdragen, contactmoment, en het startscherm. [A] Het verhaal van
melding tot afgehandelde correctie loopt in twee browsers, ook in Vlietdorp: nagelezen in de code en groen in de
specificaties via de browser, maar de demo is niet doorgelopen (zie "Wat niet nagekeken is"). Van de 48 scenario's
lopen er 43 ook via de browser; aan het begin van de ronde liepen er 20 via de browser. Open zijn de specificaties voor documenten en
contactmoment (D2 en C2), die wachten op de goedkeuring van Matthijs. Bijgewerkt 2026-11-14 (avond): goedgekeurd; ze
wachten nu op het verplaatsen (zie "Besluiten Matthijs").
Bijgewerkt 2026-12-03 (#296 punt 4, #297 punt 2): verplaatst op 2026-11-23 (#291); D2 gebouwd in #292 en C2
in #303, alle scenario's van documenten en contactmoment staan in `UITGEVOERD`.

## Per spoor

Alle PR's zijn gemerged op 2026-11-14.

| Spoor | PR's | Wat er staat |
| --- | --- | --- |
| Plannen | #230 (P0), #231 (plan T2/T3 en ADR-0034) | Het plan van aanpak en de plannen per spoor, besloten door Matthijs |
| API | #233 (A1), #236 (H1) | [F] De 422 van verstrekken en verwerken heeft de reden en de lege letters als veld (aanvulling ADR-0028, R-014, R-017); de API-driver leest het veld. [F] De tabel `medewerker` (alleen lezen voor de app-rol) en `GET /mijn-teams`: de eigen teams met hun consulenten op naam, een auditregel per team (ADR-0034) |
| Fundament | #234 (F1), #238 (F2) | [F] De werkplek per scherm opgesplitst, met gedeelde voorbeeldgegevens voor de componenttests en het schermenboek. De schermen in een tabel in `App.tsx`, zonder router. Bouwstenen in `packages/design-system/` (kop, kaart, veld, tabel, melding; later ook keuzegroep). De kop met navigatie per rol en de doelbalk; de zaak (W2) |
| Schermenboek | #239, #244 | [F] `pnpm schermenboek`: elk scherm in elke toestand als afbeelding, met een nagebootste BFF, zonder Docker; met een filter per scherm |
| Teamwerkvoorraad (T1) | #240 | [F] `/team`, het startscherm van een teamleider zonder rol consulent (keuze 5); twaalf scenario's naar de browser |
| Documenten (W5) | #241 (D1) | [F] `/meldingen/:id/documenten`: lijst, openen als bijlage, toevoegen, vrijgeven na een bevestiging. De concept-specificatie `docs/ontwerp/concept-specificaties/documenten.feature`. D2 wacht |
| Verslag (W4) | #242 (V2), #247 (V3), #251 (V4) | [F] `/meldingen/:id/verslag`: concept lezen en opslaan; delen met de inwoner met de weigeringen uit het veld `reden`; versies, de reactie van de inwoner, correcties verwerken of niet overnemen. Het portaal noemt de versie. Op de zaak: van wie een taak is ("van jou", "van een collega", "van niemand") en een taak correctieverzoek als link naar het verzoek |
| Contactmoment (W8) | #243 (C1) | [F] `/contactmoment`: vastleggen, anoniem of met een BSN, en registreren als melding. Het BSN alleen in de body en leeg zodra het antwoord er is (CM10 tot en met CM12). De concept-specificatie `contactmoment.feature`. C2 wacht |
| Herverdelen en overdragen (T2, T3) | #236 (H1), #248 en #249 (T2), #250 (T3) | [F] Toewijzen en herverdelen per regel op de teamwerkvoorraad, met de namen uit `/mijn-teams`; `/team/overdragen` met "Werk overdragen" in de kop; de kop op twee regels. `lokaal.sh` zet Fatima en Daan als consulent in het standaardteam van Vlietdorp (besluit E) |
| Afronden | deze PR | `CLAUDE.md`, deze stand, het demoscript, een aanvulling op het plan van aanpak |

Daarnaast gemerged in dezelfde periode, buiten dit plan: #228 (`CLAUDE.md`), #229, #232 en #237 (`lock_timeout`,
ADR-0033), #235 (herstel uit een back-up van vóór een migratie, LES-0014) en #245 (KG9: geen e-mail na een herstel
tot de voorkeur opnieuw is ingesteld, van Matthijs).

## De schermen

Alle afbeeldingen staan in [`docs/ontwerp/schermen/`](../ontwerp/schermen/README.md), gemaakt door
`pnpm schermenboek`: 77 van de werkplek (elk scherm in elke toestand) en 24 van het portaal (één toestand per scherm,
op telefoon en laptop). Wat per scherm gebouwd is en waar het afwijkt van de lo-fi, staat in de tabel "Per scherm" van
[`lofi-walking-skeleton.md`](../ontwerp/lofi-walking-skeleton.md) (W2, W4, W5, W8, T1, T2, T3).

| Scherm | Adres | Rol in de kop | Doel in de doelbalk [A] |
| --- | --- | --- | --- |
| Werkvoorraad | `/` | consulent: Mijn werkvoorraad | `onderzoek` |
| Zaak | `/meldingen/:id` | (de API beslist) | `onderzoek` |
| Verslag | `/meldingen/:id/verslag` | (de API beslist) | `onderzoek` |
| Documenten | `/meldingen/:id/documenten` | (de API beslist) | `onderzoek` |
| Teamwerkvoorraad | `/team`, en `/` met alleen de rol teamleider | teamleider: Teamwerkvoorraad | `termijnen bewaken`; de namen en het herverdelen `werk verdelen` |
| Werk overdragen | `/team/overdragen` | teamleider: Werk overdragen | `werk verdelen` |
| Contactmoment | `/contactmoment` | consulent: Contactmoment vastleggen | `contact vastleggen` |

[A] De doelbalk is een vaste tekst per scherm (besluit 4 in het plan voor de zaak en het verslag), nagekeken tegen
de use cases op 2026-11-14 (`apps/werkplek/src/Doelbalk.tsx`). Niets toetst dat ze gelijk blijven (kandidaat-issue 1).

## In cijfers

- **Scenario's:** 48 uitgevoerd, 0 uitgesteld; 43 ook via de browser, 5 alleen via de API
  (`node tests/controleer-scenarios.ts`, 2026-11-14). Aan het begin van de ronde (`c4eb32d`) stonden er 28 in
  `ALLEEN_VIA_DE_API`.

  | Specificatie | Scenario's | Via de browser |
  | --- | --- | --- |
  | `werkvoorraad.feature` | 5 | 5 |
  | `teamwerkvoorraad.feature` | 18 | 17 |
  | `melden-in-het-portaal.feature` | 10 | 10 |
  | `verslag-en-correctie.feature` | 9 | 8 |
  | `herverdelen.feature` | 6 | 3 |

- **De vijf alleen via de API** (`tests/scenarios.ts`). Vier redenen staan met hun tekst in een besloten plan; alleen
  de tekst van `CORRECTIE_VAN_EEN_COLLEGA` wacht nog op akkoord (besluit 3 legt vast dat scenario 9 alleen via de API
  blijft, "met een nieuwe reden"; gevraagd in #251). Bijgewerkt 2026-11-14 (avond): ook die tekst is besloten; alle
  vijf redenen zijn nu besloten ("Besluiten Matthijs", punt 1).

  | Scenario | Reden | Stand |
  | --- | --- | --- |
  | Een teamleider kan een melding niet oppakken | De teamwerkvoorraad biedt de teamleider geen oppakken; de weigering van de API toetst alleen de API-run (T1) | Besloten: `plan-werkplek-teamwerkvoorraad.md`, "De scenario's naar de browser" |
  | Een andere consulent kan een correctie op een melding van een collega niet afhandelen | Het scherm biedt een collega geen knop om af te handelen; de weigering van de API zelf toetst alleen de API-run (besluit 3) | Besloten (Matthijs, 2026-11-14) |
  | Herverdelen naar een consulent buiten het team kan niet | Het scherm biedt deze poging niet aan: de keuzelijst biedt alleen de consulenten van het team van de melding (T2) | Besloten: `plan-werkplek-herverdelen-en-overdragen.md`, "De scenario's naar de browser" |
  | Een teamleider kan een melding van een ander team niet herverdelen | Idem: de teamwerkvoorraad toont geen melding van een ander team (T2) | Besloten, idem |
  | Een consulent kan een melding niet herverdelen | Idem: de werkplek biedt een consulent geen herverdelen (T2) | Besloten, idem |

- **CI op de head van #251** (`d80a279`, run 43616329050), uit de logs van de jobs: `omgeving` 48 scenario's via de
  API en 43 via de browser, alle geslaagd, 193 regels "ok" en 0 "FOUT"; `cluster` 43 via de browser achter nginx,
  alle geslaagd, `cluster:op` in 5m10s. [F] Daarmee draait `cluster:specificaties` de acht scenario's van het verslag
  ook achter nginx: het afrondcriterium van stap 5.
- **Op `main`** sinds `c4eb32d`: 19 runs van `ci`, alle groen. De run op `a98437c` liep nog toen dit werd geschreven.
- **Unittests** (`pnpm test`, lokaal op `a98437c`): API 910, BFF 138, werkplek 368, portaal 32, design system 17. In
  week 5 waren dat API 638, BFF 119, werkplek 19 en portaal 28. Integratietests: 26 bestanden in API en BFF.
- **ADR's:** ADR-0034 nieuw en besloten; aanvullingen op ADR-0028 (A1) en ADR-0033. **Lessen:** LES-0016, status
  voorstel; goedgekeurd 2026-11-14 (avond).
- **Het schermenboek:** 101 afbeeldingen, samen 38 MB (kandidaat-issue 15).

## Wat open is

- **D2 en C2:** de handelingen in de DSL, de drivers en de stappen voor documenten en contactmoment. Ze wachten op
  de goedkeuring van de concept-specificaties (hieronder). Bijgewerkt 2026-11-14 (avond): goedgekeurd; ze wachten op
  het verplaatsen naar `tests/specificaties/`.
  Bijgewerkt 2026-12-03 (#296 punt 4, #297 punt 2): verplaatst op 2026-11-23 (#291); D2 gebouwd in #292 en C2
  in #303, alle scenario's van documenten en contactmoment staan in `UITGEVOERD`.
- **Een vol verslag door de browser achter het echte nginx** (stap 2): [F] niet getoetst; [A] het past (941.664 bytes
  is minder dan de 1 MB van nginx). Zo staat het ook bij D2 in het dreigingsmodel `verslag.md` (kandidaat-issue 5).
  Bijgewerkt 2026-12-30 (#349 punt 4): `tests/veiligheid/vol-verslag.ts` toetst het in `pnpm cluster:specificaties` (#258).
- **De kopregels** van `verslag-en-correctie.feature` en `herverdelen.feature` zeggen nog "Eerst alleen via de API"
  (nagekeken op `a98437c`; het pad is alleen-lezen voor Claude Code).
- [Q] **V11: officiële test-BSN's** (al open sinds 2026-10-24: `regels.md`, `besluiten-golden-cases-personen.md`,
  dreigingsmodel `portaal.md` P5). De gesimuleerde BRP en het demoscript gebruiken tot dan synthetische nummers die de
  elfproef niet halen (`111111111`, `222222222`, `333333333`).
  Bijgewerkt 2026-12-30 (#349 punt 4): opgelost. Sinds 2026-12-02 komen de testinwoners uit de testset van RvIG (ADR-0025), en
  migratie 0022 weigert een BSN dat de elfproef niet haalt.
- **Niet gebouwd in deze ronde, en niet gepland:** taken (W7), koppeling beoordelen (W3), besluit voorbereiden (W6),
  "wie zag mijn gegevens" (P5), alle toestanden van het portaal in het schermenboek.
  Bijgewerkt 2026-12-30 (#349 punt 4): daarna wel gebouwd. Bij W3 gaat het om het beoordelen van een mogelijke dubbele persoon, op Mijn taken
  (R-006, AUD-076); het schermenboek van het portaal kwam in #347.

## Besluiten Matthijs (2026-11-14, avond)

Matthijs, 2026-11-14: "Alles akkoord en doen". Wat dat betekent, en waar het nu staat:

1. **De reden `CORRECTIE_VAN_EEN_COLLEGA`** in `ALLEEN_VIA_DE_API` (scenario 9 van het verslag): akkoord op de tekst.
   Alle vijf redenen in de tabel onder "In cijfers" zijn nu besloten.
2. **De [P]'s:** besloten.
   - "H2 afgerond": [F] inmiddels met drie scenario's via de browser, het besloten criterium. Vastgelegd in de
     aanvulling van `plan-werkplek-herverdelen-en-overdragen.md`.
   - Overdragen zonder team toetst het scherm zelf ("Kies een team", zonder aanroep). Vastgelegd in de lo-fi, T3.
   - "Van" bij overdragen biedt alleen de huidige consulenten van het team. Vastgelegd in de lo-fi, T3.
   - De twijfelregel bij het contactmoment blijft weggelaten. Vastgelegd in de lo-fi, W8, en in een aanvulling op
     `plan-werkplek-contactmoment.md`; de [Q] over de regel zelf blijft open (`regels.md`, R-019).
3. **LES-0016 goedgekeurd.** Status `goedgekeurd`, met een regel in "Bekende valkuilen" van `CLAUDE.md`.
4. **B1: namen, teams en lidmaatschappen** blijven voorlopig een testgegeven, gezet door `lokaal.sh` en de beheerrol,
   zonder audit, omdat het alleen synthetische testgebruikers zijn. Een beheerfunctie moet later elke wijziging
   auditen. Vastgelegd in het dreigingsmodel `verdelen.md` (T5, actie W8).
5. **De concept-specificaties van documenten en contactmoment** zijn goedgekeurd, met het voorstel om scenario 5 tot
   en met 7 van het contactmoment alleen via de API te draaien. Het verplaatsen naar `tests/specificaties/` kan
   Claude Code niet (het pad is alleen-lezen); dat doet Matthijs. Daarna D2 en C2.
6. **Een concept-specificatie voor overdragen:** "doen". Ze staat in
   `docs/ontwerp/concept-specificaties/overdragen.feature` (9 scenario's, drie daarvan alleen via de API [P]).
7. **De 23 kandidaat-issues** zijn aangemaakt als #254 tot en met #276 (het nummer staat bij elk punt hieronder).
   Daarnaast #277: de hook reageert ook op shellcommando's met "golden-cases" in een bestandsnaam buiten de beschermde
   map.
8. **De rode run op de mutatie van V3:** gedaan in draft-PR #253 ("NIET MERGEN"), gesloten zonder merge. [F] De
   uitkomst (run 43643303576 op `c8a8497`, de reactie op #253): de mutatie wordt gevangen.
   - `controles` was rood: de componenttests van `VerslagScherm` faalden.
   - `omgeving`: via de API alle 48 scenario's groen; via de browser gaf "Het verslag van het onderzoek" 8 broken van
     8, en de andere features waren groen (herverdelen 3 van 3, melden 10 van 10, teamwerkvoorraad 17 van 17,
     werkvoorraad 5 van 5).
   - De axe-run van de werkplek faalde in `35-verslag.ts`.

   Daarmee is het afrondcriterium van stap 3 gehaald (M1 uit de review van #247); het staat niet meer onder "Wat open
   is". Vastgelegd bij stap 3 in een aanvulling op `plan-werkplek-zaak-en-verslag.md`.

## Wat op Matthijs wacht

Bijgewerkt 2026-11-14 (avond). Wat hierboven besloten is, staat niet meer in deze lijst; #252 is gemerged.

1. **De twee goedgekeurde concept-specificaties verplaatsen** naar `tests/specificaties/`:
   `docs/ontwerp/concept-specificaties/documenten.feature` en `contactmoment.feature`. Daarna D2 en C2.
   Bijgewerkt 2026-12-03 (#296 punt 4, #297 punt 2): verplaatst op 2026-11-23 (#291); D2 gebouwd in #292 en C2
   in #303, alle scenario's van documenten en contactmoment staan in `UITGEVOERD`.
2. **De kopregels** van `verslag-en-correctie.feature` en `herverdelen.feature` (regel 5 en 6). Een voorstel staat in
   de beschrijving van #251.
3. **De open [Q]'s:** V11 (onder "Wat open is") en de [Q]'s onder "Nieuwe [Q]'s".
4. **De concept-specificatie voor overdragen** nalezen en goedkeuren (punt 6 hierboven), met haar eigen [Q]'s. Eén
   ervan [F]: de teams van de testgegevens hebben een spatie in het ID, en zo'n team kan de API niet overdragen
   (#264).
5. **Mergen:** #278, deze PR.

## Nieuwe [Q]'s

- [Q] **Het persoonlijk plan krijgt een knop Vrijgeven** in de documenten van de consulent, maar R-020 zegt dat het
  plan buiten het vrijgeven valt. De API laat het toe (lo-fi W5).
- [Q] **Mag een document naar de downloadmap** van de werkplekcomputer, of alleen bekijken in de browser (wat DOC5 nu
  uitsluit)? Vóór echte data (`documenten.md`, DOC11).
- [Q] **Het startscherm van een teamleider schrijft bij elke inlog een auditregel** per melding en, sinds T2, per
  team. Binnenkomen en raadplegen op verzoek onderscheiden, of een startscherm zonder meldingen (`werkvoorraad.md`, R4
  en M8).
- [Q] **Een inwoner kan pas na de eerste melding een e-mailadres opgeven** (review #252, M1). [F] Zolang de inwoner
  geen persoon is in de gemeente, geven `GET` en `PUT /portaal/kennisgeving` 404 (`berichten.ts`); de
  ontvangstbevestiging van de eerste melding wordt zonder adres afgesloten als "niet verstuurd" en krijgt later geen
  mail meer (`kennisgeving.ts`). Is dat gewenst, of moet een eerste melding ook een mail kunnen krijgen (R-021, Awb
  2:10)? Het demoscript laat de mail zien bij een tweede melding.
- [Q] **Moet herverdelen weigeren als de melding intussen bij een ander ligt** (`verdelen.md`, T6 en W7)?
- [Q] **Twee consulenten met dezelfde naam** (`verdelen.md`, T5): de keuzelijst zegt "(1 van 2 met deze naam)", maar
  niet wie wie is. Een tweede gegeven is een nieuw gegeven over de medewerker.
- [Q] **Eén doel in de doelbalk bij een scherm dat er twee gebruikt:** de teamwerkvoorraad schrijft
  `termijnen bewaken` en `werk verdelen`; de balk noemt het tweede alleen in de zin over de audit [A].
- [Q] **Werk overdragen van een consulent die het team verliet:** de API kan het (`van` hoeft geen lid te zijn), het
  scherm biedt het niet; nu per melding met herverdelen. Bijgewerkt 2026-11-14 (avond): besloten voor het scherm
  ("Besluiten Matthijs", punt 2: "Van" biedt alleen de huidige consulenten van het team). Niet voorgelegd, en dus
  nog open: of de API `van` aan het team moet toetsen.
- [Q] **Een contactmoment later registreren:** er is geen route die een contactmoment teruggeeft (CM2). Vraagt een
  eigen plan.
- [Q] **Golden cases ontbreken** bij de scenario's in de concept-specificatie van documenten: elk van de acht heeft
  een [Q] voor een deel dat geen golden case heeft (in het bestand zelf).

## Kandidaat-issues

Uit de reviews van deze ronde en het afronden. Niet gebouwd; elk wordt een issue als Matthijs dat wil. Bijgewerkt
2026-11-14 (avond): alle 23 zijn een issue, #254 tot en met #276; het nummer staat bij elk punt. Daarnaast #277 (de
hook, zie "Besluiten Matthijs").

1. (#254) **Doelbalk en audit.** Niets toetst dat het doel in de doelbalk gelijk is aan het doel dat de route in de audit
   schrijft. Het doel kan een veld in de API worden (besluit 4 noemt dat al voor een scherm met meer doelen).
2. (#255) **Een reden als veld bij de 422 van documenten, herverdelen en overdragen**, zoals bij verstrekken en verwerken
   (ADR-0028, aanvulling 2026-11-14). Dan zijn de tabellen met foutzinnen in de werkplek en hun contracttests niet meer
   nodig.
3. (#256) **`ongeldig onderwerp` bij verwerken** krijgt de letter als veld.
4. (#257) **K3, het verslag:** `bijgewerkt` als voorwaarde bij verstrekken en verwerken, of de verstrekte onderwerpen in het
   antwoord. Anders kunnen twee tabbladen elkaars werk overschrijven (`verslag.md`, T2).
5. (#258) **Een vol verslag achter nginx** (7 × 10.000 tekens van 3 bytes) in de job `cluster`. Stap 2 noemt dit; nu een [F]
   dat het niet getoetst is.
6. (#259) **`cluster-nodig.sh` kent `tests/toegankelijkheid/*` en `tests/drivers/database/*` niet** [F]: alleen
   `tests/drivers/browser/*` zet de job `cluster` aan, terwijl `cluster:specificaties` ook axe en de databasedriver
   gebruikt.
7. (#260) **De afschermingscontrole van de herstelpod faalde één keer:** Keycloak op 8443 was open. Waarschijnlijk een race
   tussen de start van de pod en de NetworkPolicy [A]. De controle zou moeten wachten of opnieuw proberen.
8. (#261) **Een 400 van de Zod-controle op `POST /contactmomenten` met een BSN in de body schrijft geen auditregel** [F]
   (`contactmoment.controller.ts`); ADR-0032 vraagt er een bij elke weigering met een BSN.
9. (#262) **Bouwstenen in het design system:**
   - bevestiging (verslag, documenten en correcties hebben elk een eigen versie);
   - keuzegroep en rondjes (er staat al een `Keuzegroep`; het portaal bouwt zijn rondjes nog zelf, zoals in
     `VerslagScherm.tsx`);
   - keuzelijst;
   - `Melding` hernoemen naar `Mededeling` (de werkplek importeert hem nu als `Melding as Mededeling`).
10. (#263) **De woorden bij de redenen staan dubbel,** in herverdelen en in overdragen.
11. (#264) **De vorm van het team-ID vastleggen.** [F] Een ID met een spatie kan niet worden overgedragen: de API leest het
    pad met alleen letters, cijfers en streepjes, en niets in de database dwingt die vorm af (lo-fi T3).
12. (#265) **De BFF-timeout van 10 seconden op de grote routes** (`TIMEOUT_MS` in `api-proxy.controller.ts`): een ruimere
    time-out, of een idempotentiesleutel bij toevoegen.
13. (#266) **Het schermenboek:**
    - gedeelde voorbeelden en alle toestanden voor het portaal;
    - bewaking in CI (nu niet in de pipeline, besloten in het plan);
    - headers in `Antwoord`.
14. (#267) **`engines` in `package.json` staat op `>=22`,** maar de `.ts`-scripts in `tests/` vragen Node 22.18.
15. (#268) **De PNG's zijn groot** (`deviceScaleFactor: 2`; 38 MB in totaal).
16. (#269) **De lintwaarschuwing** over een ongebruikte `eslint-disable` in
    `apps/api/src/wmo-melding/adapters/database/lock-timeout.ts` [F] (`pnpm lint`, 0 fouten, 1 waarschuwing).
17. (#270) **De rij met het formulier in de teamwerkvoorraad** toetsen met NVDA of JAWS.
18. (#271) **Formuliergeschiedenis bij het BSN-veld** toetsen in een browser die niet headless draait.
19. (#272) **Een waarschuwing als je wegklikt met onopgeslagen wijzigingen** (verslag).
20. (#273) **De verschillen tussen versies van het verslag tonen** (`verslag.md`, T4).
21. (#274) **De ontvangstbevestiging na het registreren van een contactmoment bereikt niemand** (R-021) [F]: de API geeft
    haar terug in het antwoord, maar maakt er geen bericht van (`ContactmomentRegistreren` in
    `application/contactmoment.ts`).
22. (#275) **De teamwerkvoorraad van Tara groeit in een langlevende omgeving:** elke melding uit het portaal van Vlietdorp
    blijft er staan tot ze is toegewezen, en `lokaal.sh` ruimt alleen `DEMO-*` op.
23. (#276) **De samenvatting van `lokaal.sh` is verouderd** [F]: bij `tara` staat nog "in de werkplek nog geen scherm (week
    3)". Gevonden bij het demoscript.

## Wat niet nagekeken is

- **Geen Docker in deze container:** de demo is niet doorgelopen, en `pnpm controle:omgeving` en het cluster zijn
  niet lokaal gedraaid. De cijfers over scenario's in CI komen uit de logs van run 43616329050.
- **`pnpm controle` in zijn geheel** niet: `kubectl` ontbreekt (plan van aanpak, "Wat hier kan en wat niet"). Wel
  gedraaid: `pnpm format:controle`, `pnpm lint`, `node tests/controleer-scenarios.ts`,
  `node scripts/ci/controleer-adr-status.mjs` en `pnpm test`.
- **Kandidaat-issue 7** (de herstelpod): overgenomen uit de reviews, de run zelf niet nagelezen.
