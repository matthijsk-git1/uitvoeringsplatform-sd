# Plan: het contactmoment (W8) in de werkplek

- Datum: 2026-11-14
- **Status: besloten** (Matthijs, 2026-11-14; keuze 4 van het plan van aanpak: ja, een concept-specificatie). Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md` (spoor C).
- Onderzochte commit: `c4eb32d` (`main`)

## Wat er al ligt

Alles [F], nagelezen in `contactmoment.controller.ts`, `application/contactmoment.ts`, `domain/contactmoment.ts`,
ADR-0032 en `docs/dreigingsmodel/contactmoment.md`.

| Route | Geeft | Weigert | Audit |
| --- | --- | --- | --- |
| `POST /contactmomenten` | `id`, `kanaal`, `onderwerp`, `tijdstip` en `aanPersoon` (ja of nee; nooit wie). Body: `kanaal`, `onderwerp`, optioneel `bsn` | 400 (vorm), 403 (geen consulent), 422 (onbekend kanaal of onderwerp, of een BSN dat de gemeente niet kent) | anoniem geen regel; met een BSN één regel, ook bij een weigering |
| `POST /contactmomenten/:id/melding` | `contactmoment`, `melding`, `meldingsdatum` (de dag van het contactmoment) en de ontvangstbevestiging | 404, 409 (al een melding), 422 (anoniem) | één regel `registreren als melding` |

- **Kanalen:** telefoon, balie, e-mail. **Onderwerp:** alleen "algemene voorziening" (R-VB2). Geen vrije tekst
  (CM6).
- **De rol beslist:** een contactmoment heeft geen toewijzing; elke consulent van de gemeente mag vastleggen en
  registreren (ADR-0032, CM2).
- **Het BSN** staat alleen in de body, nooit in een antwoord, foutmelding, log of auditregel (CM5). Of de
  gemeente een BSN kent, is af te leiden uit 201 of 422: een geaccepteerd risico met een auditregel (CM1).
- **Er is geen route die een contactmoment teruggeeft of opsomt** (CM2). Na het vastleggen weet alleen het
  antwoord het ID.
- **Na het registreren** verdeelt de systeemactor de melding met de verdeelregel (R-009): zij komt niet vanzelf
  bij de consulent die registreerde.
- **Actie CA4** van het dreigingsmodel: het model nalopen bij het scherm in de werkplek.
- **De tests:** geen specificatie; de DSL kent geen contactmoment. De routes zijn getoetst in de
  integratietests.

## Wat we bouwen

**Het scherm, op `/contactmoment`,** met "Contactmoment vastleggen" in de kop bij de rol consulent.

- **De uitleg uit de lo-fi:** een contactmoment is een vraag die geen melding is; het start geen termijn en komt
  niet in de werkvoorraad. Bij twijfel is het een melding.
- **Het formulier:** het kanaal (drie keuzes), het onderwerp (één keuze), en optioneel het BSN, met de uitleg dat
  dit alleen kan bij een inwoner die de gemeente al kent.
- **Het BSN:** een gewoon tekstveld zonder automatisch aanvullen. Het gaat alleen in de body van het verzoek, en
  het veld is leeg zodra het antwoord er is, ook na een weigering. Het komt nooit in het adres, in de opslag van
  de browser, in een foutmelding of in een afbeelding van het schermenboek. De werkplek toetst alleen de vorm
  (negen cijfers); de API beslist.
- **Na het vastleggen:** kanaal, onderwerp en tijdstip, en of het aan een inwoner hangt. Niet wie.
- **Na een weigering met een BSN:** een vaste zin, zonder het BSN: niet vastgelegd; is de inwoner niet bekend bij
  de gemeente, leg het dan zonder BSN vast.
- **Registreren als melding:** een knop bij een contactmoment dat aan een inwoner hangt. Daarna het nummer van
  de melding, de meldingsdatum (de dag van het contactmoment) en de zin dat de melding wordt verdeeld. Geen link
  naar de zaak: de melding hoeft niet bij deze consulent te komen [P]. Bij een anoniem contactmoment geen knop,
  met de uitleg dat de inwoner dan zelf meldt.
- **Alleen in dit scherm.** Het ID van het contactmoment leeft in het scherm. Wie de pagina verlaat, kan het
  contactmoment niet meer vanaf het scherm registreren: er is geen route om het terug te halen. Het scherm zegt
  dat bij de knop. Dit is een afwijking om vast te leggen, en een [Q] voor later.
- **Doelbalk:** "Doel: contact vastleggen" [A].

## Wat erbuiten blijft

| Op de lo-fi (W8) | Waarom nu niet |
| --- | --- |
| "Korte omschrijving" | Geen vrije tekst (CM6) |
| "Doorverwezen naar" | Geen veld in de API |
| Meer onderwerpen | R-VB2 noemt er één; meer vraagt een eigen besluit |
| "Dit is een melding" zonder eerst vast te leggen | Geen route; registreren gaat via het contactmoment |
| Een lijst van contactmomenten, zoeken per persoon | Geen route; zoeken per persoon maakt het orakel groter (CA4) |
| "Taken" in de kop | Geen route (W7) |

## Veiligheid

- Het dreigingsmodel `contactmoment.md` krijgt in dezelfde PR een regel per nieuwe weg: het BSN in een
  formulier in de browser (geen opslag, geen adres), en de BFF en nginx op het pad van de body (geen body in een
  log). Dat is actie CA4.
- Tests en het schermenboek gebruiken alleen officiële test-BSN's; de afbeeldingen tonen het veld leeg.
- Een componenttest toetst dat het BSN na het antwoord nergens meer in het document staat, bij 201 en bij 422.

## De specificatie

Er is geen specificatie voor het contactmoment. Besloten (keuze 4): een
concept in `docs/ontwerp/concept-specificaties/contactmoment.feature`, in de PR van het scherm:

1. Een consulent legt een anonieme vraag vast, zonder regel in de audittrail
2. Een consulent legt een vraag vast bij een inwoner die de gemeente kent
3. Een BSN dat de gemeente niet kent, wordt geweigerd, met een regel in de audittrail
4. Een contactmoment wordt een melding met de meldingsdatum van het contactmoment
5. Een contactmoment wordt maar één keer een melding
6. Een anoniem contactmoment kan geen melding worden
7. Een teamleider kan geen contactmoment vastleggen

## Stappen

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| C1 | Het scherm, de link in de kop, het dreigingsmodel bijgewerkt, en het concept van de specificatie | Componenttests met de nep-BFF in elke toestand, axe onder de CSP, de afbeeldingen in het schermenboek |
| C2 | Na de goedkeuring van de specificatie: DSL, drivers en stappen | De scenario's groen via de API en via de browser |

## Open punten

- [Q] Een contactmoment later nog registreren vraagt een route die het teruggeeft; dat raakt CM2 en vraagt een
  eigen plan. Nu niet.

## Aanvulling 2026-11-14 (avond): besluiten van Matthijs

De besloten tekst hierboven blijft staan.

- [F] De uitleg op het scherm heeft de zin "Bij twijfel is het een melding" (hierboven, "Wat we bouwen") niet: die
  twijfelregel is nog niet besloten (R-019, `twijfels-briefing-b.md` punt 2; lo-fi W8). Besloten (Matthijs,
  2026-11-14): de twijfelregel blijft weg. De [Q] over de regel zelf staat in `regels.md` (R-019).
- Besloten (Matthijs, 2026-11-14): de concept-specificatie `contactmoment.feature` is goedgekeurd, met scenario 5
  tot en met 7 alleen via de API. Matthijs verplaatst haar naar `tests/specificaties/`; daarna C2.
