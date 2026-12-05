# Wacht op plan

Golden cases die al beschreven zijn, maar nog niet gebouwd. Ze gaan naar
`golden-cases/` in de pull request van hun bouwstap, samen met hun tests: de unittest
`voorbeeldcasussen-dekking.test.ts` eist voor elke case in `golden-cases/` een test die de
verwachte uitkomst toetst. Formaat en regels zijn die van `golden-cases/README.md`.

| Cases | Onderwerp | Wacht op |
| --- | --- | --- |
| GC-069 | Werkaantekening blijft (briefing D) | De toets door privacy of archief (`besluiten-briefing-d.md`, punt 6) |

## Concept-cases (spoor 5, stap 3)

Concepten van Claude Code voor gedrag dat al gebouwd is, maar nog geen golden case heeft
(`docs/ontwerp/plan-vervolg-in-sporen.md`, spoor 5). Elke concept-case hoort bij een scenario in
`docs/ontwerp/concept-specificaties/` dat "[Q] geen golden case" noemt, en noemt de regel, de
bron, de code en de tests waarin het gedrag is nagegaan.

- Ze hebben een voorlopig nummer `V-n`, geen GC-nummer. Dat geeft Matthijs als hij een case
  overneemt en naar `golden-cases/` verplaatst.
- "Opgesteld door / datum" is "voorstel, nog niet beoordeeld".
- De dekkingstest leest alleen `golden-cases/` en alleen bestanden met een GC-nummer; deze map
  telt niet mee. Een overgenomen case krijgt zijn test in de bouwstap (golf 3 van spoor 5), niet
  eerder.
- Gedrag dat in `regels.md` een [Q] is, krijgt geen case; het staat onder "Niet opgesteld".

| Concept | Onderwerp | Regel | Scenario in | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-1 | Na overdragen blijven status, meldingsdatum en onderzoekstermijn gelijk | R-010, R-001 | `overdragen.feature` | Niet de datums |
| V-2 | Een teamleider die ook consulent is, draagt het werk aan zichzelf over | R-010, R-022 | `overdragen.feature` | Nee |
| V-3 | Zonder werk dat niet is afgerond, gaat er niets over | R-010 | `overdragen.feature` | Nee |
| V-4 | Overdragen zonder reden wordt geweigerd | R-010 | `overdragen.feature` | Deels (controllertest) |
| V-5 | Overdragen met reden "anders" zonder toelichting wordt geweigerd | R-010 | `overdragen.feature` | Alleen het domein en herverdelen |
| V-6 | Overdragen aan dezelfde consulent wordt geweigerd | R-010 | `overdragen.feature` | Ja (unit en integratie) |
| V-7 | Overdragen aan een consulent buiten het team wordt geweigerd | R-010 | `overdragen.feature` | Nee (wel bij herverdelen, GC-046) |
| V-8 | Een teamleider kan het werk in een ander team niet overdragen | R-010, R-022 | `overdragen.feature` | Ja (unit) |
| V-9 | Een consulent kan geen werk overdragen | R-010, R-005 | `overdragen.feature` | Ja (integratie) |
| V-10 | De laatste reactie op een versie telt, voor de inwoner en voor de consulent | R-015 | `reageren-op-het-verslag.feature` | Ja (unit en integratie) |
| V-11 | Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk | R-014, R-016 | `reageren-op-het-verslag.feature` | Deels (domein en controller) |
| V-12 | Een andere inwoner kan niet reageren op het verslag | R-015 | `reageren-op-het-verslag.feature` | Ja (unit en integratie) |
| V-13 | Zonder verstrekt verslag kan de inwoner niet reageren | R-015, R-014 | `reageren-op-het-verslag.feature` | Deels (niet de auditregel) |
| V-14 | Reageren zonder te zeggen of het verslag klopt, wordt geweigerd | R-015 | `reageren-op-het-verslag.feature` | Deels (niet de auditregel) |
| V-15 | De consulent ziet wat er veranderde in versie 2 van het verslag | R-017 | `verslag-versies.feature` | Ja (unit en integratie) |
| V-16 | Bij de eerste versie is er niets te vergelijken | R-017 | `verslag-versies.feature` | Ja (unit en integratie) |
| V-17 | Een andere consulent ziet niet wat er veranderde | R-017 | `verslag-versies.feature` | Ja (unit en integratie) |
| V-18 | Verstrekken wat intussen elders is opgeslagen, wordt geweigerd | R-014 | `verslag-versies.feature` | Ja (unit) |
| V-19 | Na opnieuw openen verstrekt de consulent het verslag zoals het nu is | R-014, R-013 | `verslag-versies.feature` | Ja (unit, andere aanleiding) |
| V-20 | Een correctie verwerken terwijl het concept intussen elders is opgeslagen, wordt geweigerd | R-017 | `verslag-versies.feature` | Ja (unit en integratie) |
| V-21 | Aanvragen is mogelijk als de onderzoekstermijn voorbij is zonder verstrekt verslag | R-016 | Geen (zie "Niet opgenomen" in `reageren-op-het-verslag.feature`) | Ja (domein) |

"Getoetst nu" zegt of een unit- of integratietest het gedrag van de case al toetst. Bij "nee"
staat het gedrag wel in de code; de test komt bij het overnemen.

### Niet opgesteld, met de reden

- `overdragen.feature`: alle scenario's met "[Q] geen golden case" hebben een concept-case. Dat
  het werk na terugkomst niet vanzelf teruggaat, staat al in GC-048.
- `reageren-op-het-verslag.feature`: de scenario's over een reactie op de vorige versie en over
  mijn zaak na het verstrekken rusten al op GC-057, GC-059, GC-062 en GC-065. Instemming intrekken
  of later geven: een [Q] in R-014; geen case. Een consulent of een inwoner van een andere
  gemeente die reageert: geen nieuw gedrag ten opzichte van de andere portaalroutes, en getoetst in
  `verstrekken.integratie.test.ts`.
- `verslag-versies.feature`: het concept dat een collega na herverdelen opsloeg. R-014 noemt het
  als aanleiding voor "concept veranderd", maar na herverdelen heeft de eerste consulent geen
  toegang meer (`404`, GC-049); het pad met de reden vraagt dat de nieuwe consulent een verouderd
  concept zag. Niemand heeft dat gedrag uitgewerkt; geen case. De volgorde van de weigeringen ("al
  verstrekt" en "al afgehandeld" gaan voor) staat in R-014 en R-017 en in de unittests, en wordt
  in V-18 en V-20 genoemd, niet apart getoetst.

## Concept-case van spoor 8 (de kennisgeving per 2027)

Zelfde afspraken als hierboven; een eigen voorlopig nummer `V-KG1`, zodat het niet botst met de `V-n` van spoor 5.

| Concept | Onderwerp | Regel | Wacht op | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-KG1 | Een kennisgeving in 2027 ontsluit het bericht (Awb art. 2:10 lid 2) | R-021 | Beoordeling door Matthijs en de juridische toets (besluit 15) | Ja: de link naar het eigen bericht in de mail (unit en tegen Mailpit), en na het inloggen bij het bericht (BFF, unit en tegen Keycloak) |
