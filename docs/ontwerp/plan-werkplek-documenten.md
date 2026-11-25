# Plan: de documenten (W5) in de werkplek

- Datum: 2026-11-14
- **Status: besloten** (Matthijs, 2026-11-14). Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md` (spoor D).
- Onderzochte commit: `c4eb32d` (`main`)

## Wat er al ligt

Alles [F], nagelezen in `documenten.controller.ts`, `documenten-consulent.ts`, `domain/document.ts` en
`docs/dreigingsmodel/documenten.md`.

| Route | Geeft | Weigert | Audit |
| --- | --- | --- | --- |
| `POST /meldingen/:id/documenten` | het document zonder inhoud. Body: `soort`, `herkomst`, `onderwerp` en `inhoud` als base64 | 404, 413, 422 | één regel per toevoeging, ook bij 404 en 422 |
| `GET /meldingen/:id/documenten` | per document `id`, `soort`, `herkomst`, `onderwerp`, `mediatype`, `grootte`, `toegevoegdOp`, `zichtbaarVoorDeInwoner` (`ja` of `nee`) | 404 | één regel per document in de lijst |
| `GET /meldingen/:id/documenten/:doc` | de inhoud, altijd als bijlage, met `nosniff`, `CSP: sandbox` en `no-store` (DOC5) | 404 | één regel |
| `POST /meldingen/:id/documenten/:doc/vrijgeven` | het document, nu zichtbaar voor de inwoner | 404, 409 (al vrijgegeven) | één regel |

- **De grenzen:** PDF, JPEG of PNG, herkend aan de eerste bytes, hoogstens 5 MB; het onderwerp hoogstens 200
  tekens. Soorten: medisch advies, offerte, persoonlijk plan, overig. Herkomst: inwoner, consulent, externe
  partij.
- **De grote body:** de BFF van de werkplek laat op precies deze route 7 MB toe, na sessie en CSRF (DOC4).
- **Vrijgeven kan niet terug:** er is geen route om een vrijgave in te trekken, en geen om een document te
  verwijderen (Object Lock, DOC2).
- **Het portaal** toont de inwoner de vrijgegeven documenten op de eigen melding en haalt ze op als bijlage.
  Het persoonlijk plan van de inwoner (R-020) komt bij de consulent in dezelfde lijst.
- **De tests:** er is geen specificatie voor stap 6 en de DSL (`tests/dsl/poorten.ts`) kent geen handeling
  met documenten. De routes zijn getoetst in de integratietests van de API.

## Wat we bouwen

**Het scherm, op `/meldingen/:id/documenten`,** met een link vanaf de zaak (W2) en terug. Een eigen scherm: de
lijst schrijft een auditregel per document, dus de zaak vraagt haar niet op.

- **De lijst:** per document het onderwerp, de soort, de herkomst, de dag van toevoegen, het type en de grootte,
  en of de inwoner het ziet. Leeg: "Er zijn nog geen documenten bij deze melding."
- **Openen:** het onderwerp is een link naar de inhoud. De browser slaat het bestand op; het scherm toont het
  nooit zelf (DOC5).
- **Toevoegen:** een formulier met het bestand, de soort, de herkomst en het onderwerp. De werkplek leest het
  bestand en stuurt het als base64. Te groot of een ander type: het scherm zegt het vooraf, maar de API beslist
  (413, 422) en het scherm toont dan welke eis niet gehaald is.
- **Vrijgeven aan de inwoner:** een knop per document dat de inwoner nog niet ziet, met een bevestiging in het
  scherm, omdat het niet terug kan [P]. Bevestigen is één aanroep. Na 409 zegt het scherm dat het al is
  vrijgegeven en laadt het de lijst opnieuw.
- **Doelbalk:** "Doel: onderzoek", met de zin dat elk getoond document in de audittrail komt.
- **Geen toegang:** hetzelfde "niet gevonden" als bij de zaak.
- **Naam op het scherm [P]:** het veld `onderwerp` heet op het scherm "Omschrijving van het document". Het
  verslagscherm noemt de zeven wettelijke onderwerpen al "Onderwerp a" tot en met "g"; hetzelfde woord voor iets
  anders verwart.

De lijsten met soorten en herkomsten staan als keuzes in het formulier [A]; de API toetst ze. Er is geen route
die ze geeft.

## Wat erbuiten blijft

| Op de lo-fi (W5) | Waarom nu niet |
| --- | --- |
| Werkaantekeningen | GC-069 wacht op een toets (opdracht van 2026-11-14) |
| De kolom "Bewaren" | Geen veld in de API; de [Q] over de selectielijst staat open |
| "Bij onderwerp" (koppeling aan een onderwerp van het verslag) | Het document heeft geen koppeling met de zeven onderwerpen |
| Het verslag als document in de lijst | Het verslag is geen document in de API; het heeft een eigen scherm |
| Een document in de pagina bekijken | Altijd als bijlage (DOC5) |
| Intrekken of verwijderen | Geen route |
| "Taken" in de kop | Geen route (W7) |

## De specificatie voor stap 6

Het concept komt in `docs/ontwerp/concept-specificaties/documenten.feature`, in dezelfde PR als het scherm
(D1). Elk scenario noemt de regel (R-018, R-020) en de golden case waarop het rust; ontbreekt die, dan staat
het erbij als [Q]. Voorstel voor de scenario's:

1. De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven
2. Na het vrijgeven haalt de inwoner het document op
3. Alleen de cliënt ziet een vrijgegeven document
4. Een document wordt maar één keer vrijgegeven
5. Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd
6. Een andere consulent ziet de documenten bij een melding van een collega niet
7. Elk document dat de consulent in de lijst ziet, staat in de audittrail
8. Het persoonlijk plan van de inwoner staat bij de documenten van de consulent

Matthijs keurt het goed en verplaatst het naar `tests/specificaties/`. Daarna D2: de handelingen in de DSL, de
API-driver, de browserdrivers van werkplek en portaal, de stappen en `tests/scenarios.ts`.

## Stappen

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| D1 | Het scherm met lijst, openen, toevoegen en vrijgeven; de concept-specificatie; `documenten.md` nagelopen op het scherm (de [A]'s, LES-0008) | Componenttests met de nep-BFF in elke toestand, axe onder de CSP, de afbeeldingen in het schermenboek |
| D2 | Na de goedkeuring: DSL, drivers en stappen | De scenario's groen via de API en via de browser; wat niet via de browser kan, in `ALLEEN_VIA_DE_API` met een reden |

## Open punten

- [P] De bevestiging bij vrijgeven, en "Omschrijving" als naam voor `onderwerp` (hierboven).
- [F] Scenario 8 raakt het portaal (R-020): de portaal-driver dient het plan in via "Kies uw plan" op de eigen
  melding. Het loopt ook via de browser (D2, 2026-11-23).

## D2: de scenario's (2026-11-23)

Op `claude/documenten-scenarios`. De acht scenario's staan bij de uitgevoerde in `tests/scenarios.ts`.

- **De DSL** (`tests/dsl/documenten.ts`): toevoegen, de lijst, vrijgeven, ophalen in het portaal en het persoonlijk
  plan. Een synthetisch bestand begint met `%PDF-`; het tekstbestand heet `notitie.pdf`, zodat de API het type aan de
  inhoud herkent en niet aan de naam (R-018).
- **De werkplek** (`tests/drivers/browser/werkplek/documenten.ts`): het formulier, de lijst en de knop met de
  bevestiging. Het ID van een document leest de driver uit de link naar de inhoud. Het bestand krijgt in de browser
  het type PDF mee: anders houdt het scherm een tekstbestand vooraf tegen en komt er geen auditregel.
- **Het portaal**: de gedeelde documenten en het persoonlijk plan op de eigen melding; ophalen is een download.
  [F] Staat er geen link (niet gedeeld, of niet de eigen melding), dan opent de driver het adres van het document
  rechtstreeks, zoals met een link die iemand doorstuurde. Zo toetst ook de browserrun de weigering van de API en
  haar auditregel (scenario 1 en 3). Akkoord Matthijs, 2026-11-25.
- **Alleen via de API** (`ALLEEN_VIA_DE_API`, met reden): "Een document wordt maar één keer vrijgegeven". Na het
  vrijgeven staat er geen knop meer. [F] Reden goedgekeurd door Matthijs, 2026-11-25.
- **De audit van een weigering in het portaal** staat op het document, niet op de melding (GC-068); daarvoor is er
  `auditOverDocument` in de databasedriver.
- [F] **De rode run** (run 45274104882, commit `427e3e8`, teruggedraaid in `3adb13b`): twee mutaties in de API tegelijk,
  ophalen in het portaal zonder toets op vrijgeven en elke inhoud als PDF. Rood via de API en via de browser: precies
  "De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven" (Sam kon de offerte ophalen) en "Een
  bestand dat geen PDF, JPEG of PNG is, wordt geweigerd". De andere zes bleven groen. Niet gemuteerd: de toegang van
  een andere consulent en van een andere inwoner.
- [A] De API noemt bij een 422 op een document de eis alleen als zin (`Ongeldige invoer: <fout>`); de API-driver leest
  die zin, zoals de werkplek (`documenteisen.ts`). Een vaste reden als veld, zoals bij het verslag, maakt dat overbodig.
