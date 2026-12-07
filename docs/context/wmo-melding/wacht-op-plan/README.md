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
`docs/ontwerp/concept-specificaties/` dat "[Q] geen golden case" noemt, of bij zo'n [Q] in de
goedgekeurde `documenten.feature`, en noemt de regel, de bron, de code en de tests waarin het
gedrag is nagegaan.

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
| V-22 | Een teamleider ziet de eigen teams met de consulenten van dát team, op naam | R-022, R-010 | `mijn-teams.feature` (drie scenario's) | Ja (unit en integratie) |
| V-23 | Elk team dat de teamleider te zien krijgt, staat in de audittrail | R-022, R-005 | `mijn-teams.feature` | Ja (unit en integratie) |
| V-24 | Een teamleider ziet alleen teams van de eigen gemeente | R-022 | `mijn-teams.feature` | Ja (unit en integratie) |
| V-25 | Een consulent kan de teams niet bekijken | R-022, R-005 | `mijn-teams.feature` | Ja (integratie) |
| V-26 | Herverdelen naar de consulent die de melding al heeft, wordt geweigerd | R-010 | `herverdelen-aanvulling.feature` | Ja (unit en integratie) |
| V-27 | Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige consulent | R-010, R-003 | `herverdelen-aanvulling.feature` | Nee |
| V-28 | Een afwezige consulent krijgt geen melding, ook niet met de laagste caseload | R-009 | `toewijzen-en-verdelen.feature` | Ja (domein, andere gegevens) |
| V-29 | Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd | R-013 | `zaak-voorbereiden.feature` | Deels (zonder concept) |
| V-30 | De inwoner opent de ontvangstbevestiging bij de berichten | R-021, R-008 | `berichten-en-kennisgeving.feature` | Ja (unit en integratie) |
| V-31 | Een inwoner kan het bericht van een ander niet openen | R-021 | `berichten-en-kennisgeving.feature` | Ja (unit en integratie) |
| V-32 | De inwoner geeft een e-mailadres op voor de kennisgeving | R-021 | `berichten-en-kennisgeving.feature` | Ja (unit en integratie) |
| V-33 | Een kennisgeving willen zonder adres wordt geweigerd | R-021 | `berichten-en-kennisgeving.feature` | Ja (unit en integratie) |
| V-34 | Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail | R-021 | `berichten-en-kennisgeving.feature` | Ja (domein en integratie) |
| V-35 | Een melding namens een ander staat bij de zaken van de cliënt, niet bij die van de melder | R-007 | `melden-namens-een-ander.feature` | Deels (de melder) |
| V-36 | De cliënt leest het verslag bij een melding die een ander namens hem deed | R-014, R-007 | `melden-namens-een-ander.feature` | Ja (integratie) |
| V-37 | Instemmen bij een melding namens een ander geldt niet voor de cliënt | R-007, R-014 | `melden-namens-een-ander.feature` | Deels (elk apart) |
| V-38 | Een document dat niet is vrijgegeven, staat niet in de lijst van het portaal | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-39 | Na het vrijgeven haalt de inwoner het document op | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-40 | Alleen de cliënt ziet een vrijgegeven document | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-41 | Een document wordt maar één keer vrijgegeven | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-42 | Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-43 | Een andere consulent ziet de documenten bij een melding van een collega niet | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-44 | Elk document dat de consulent in de lijst ziet, staat in de audittrail | R-018 | `documenten.feature` (goedgekeurd) | Ja (unit en integratie) |
| V-45 | Het persoonlijk plan van de inwoner staat bij de documenten van de consulent | R-020, R-018 | `documenten.feature` (goedgekeurd) | Deels (niet de audit bij de lijst) |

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
- `toewijzen-en-verdelen.feature`, "Een teamleider wijst een melding zonder consulent toe": geen
  case. Welke reden past bij een eerste toewijzing, is een open vraag aan Matthijs (README van
  `docs/ontwerp/concept-specificaties/`): de vaste lijst is gemaakt voor herverdelen. Een case met
  "anders" zou dat antwoord voorwegnemen. Het concept noemt het als [Q]; na het antwoord kan de
  case er komen. Gelijke stand en niemand beschikbaar rusten al op GC-040 en GC-042. Hoe de wijkcode
  op de melding komt, wie het signaal opent en wie afwezigheid vastlegt: [Q]'s in R-009.
- `herverdelen-aanvulling.feature`: dat de vorige consulent de melding niet meer kan inzien, staat
  in GC-049. Herverdelen van een afgeronde melding en of een afwezige toegang houdt tot een
  afgeronde melding: [Q]'s in R-010. Wie de taak `overdracht` afhandelt: besluit 6 in het plan, te
  bouwen in spoor 3; geen case in dit spoor.
- `zaak-voorbereiden.feature`: de andere scenario's rusten op GC-052, GC-053, GC-059, GC-063 en
  GC-064. De termijnstatus in de werkvoorraad na een uitgevoerd onderzoek: een [Q] in R-013 en
  R-002, besluit 9, spoor 8. "Binnen de termijn onbekend" als de einddatum niet te bepalen is: in
  de unittests, zonder scenario; geen case opgesteld.
- `mijn-teams.feature`: een teamleider zonder team (lege lijst, geen auditregel, ADR-0034) en een
  consulent zonder naam: zonder scenario, getoetst in `mijn-teams.integratie.test.ts`; geen case
  opgesteld.
- `berichten-en-kennisgeving.feature`: de e-mail bij een nieuw bericht rust op GC-051. Een bericht
  bij melden namens een ander of bij registreren als melding, post, de berichtenbox van
  MijnOverheid, het adres laten bevestigen (KG6), wie een te late kennisgeving ziet, en na een
  herstel niet mailen (KG9): [Q]'s in R-021; geen case. Wat de mail per 2027-01-01 moet bevatten
  (art. 2:10 lid 2): besluit 15, spoor 8; zie V-KG1 hieronder.
- `melden-namens-een-ander.feature`: de weigeringen van de melder namens rusten op GC-026 en
  GC-066. Of de melder namens de status mag zien (V1), hoe hij aantoont namens een ander te mogen
  melden (P3) en een BSN dat de BRP niet bevestigt (RG10): [Q]'s in R-007; geen case. Melden namens
  een ander met het eigen BSN (RG12): de code weigert het, maar `melding-indienen.ts` noemt het
  een [Q] en `regels.md` noemt het niet; geen case.
- De goedgekeurde `documenten.feature`: de tweede [Q] bij het persoonlijk plan (of de portaal-driver
  het plan kan indienen) gaat over de bouw, niet over het gedrag; geen case. Vrijgeven intrekken en
  het formele inzageverzoek: [Q]'s in R-018.

## Concept-cases van spoor 8 (de kennisgeving per 2027, berichten, de termijnstatus, herverdelen en de feestdagen van 2028)

Zelfde afspraken als hierboven; een eigen voorlopig nummer `V-KG<n>`, `V-TS<n>`, `V-HV<n>` of `V-FD<n>`, zodat het niet botst met de `V-n` van spoor 5.

| Concept | Onderwerp | Regel | Wacht op | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-KG1 | Een kennisgeving in 2027 ontsluit het bericht en noemt soort, betekenis en termijn (Awb art. 2:10 lid 2) | R-021 | Beoordeling door Matthijs en de juridische toets (besluit 15) | Ja: de link naar het eigen bericht in de mail (unit en tegen Mailpit), na het inloggen bij het bericht (BFF, unit en tegen Keycloak), en de soort met de datums uit de momentopname (unit en tegen Mailpit) |
| V-KG2 | Een bericht van 31 december, de kennisgeving op 1 januari | R-021 | Beoordeling door Matthijs; vraag 4 voor de juridische toets (ADR-0031) | Ja: de peildatum is de dag van de kennisgeving (unit, `kennisgever.test.ts`) |
| V-KG3 | Na registreren als melding een bericht, als de cliënt al instemde | R-019, R-021 | Beoordeling door Matthijs (besluit 10, #274) | Ja: `contactmoment.test.ts` en de integratietest van het contactmoment |
| V-KG4 | Na registreren als melding geen bericht zonder instemming | R-019, R-021 | Beoordeling door Matthijs (besluit 10, #274) | Ja: `contactmoment.test.ts` |
| V-TS1 | Na het verstrekken staat de melding als "onderzoek uitgevoerd" in de werkvoorraad | R-002, R-013 | Beoordeling door Matthijs (besluit 9) | Ja: `termijnstatus.test.ts`, `werkvoorraad.test.ts`, `teamwerkvoorraad.test.ts` en de integratietest van de werkvoorraad |
| V-TS2 | Meldingen met een uitgevoerd onderzoek onderaan de werkvoorraad (voorstel voor de sortering) | R-003 | Keuze van Matthijs (besluit 9) | Ja: `werkvoorraad.test.ts` en `teamwerkvoorraad.test.ts` |
| V-HV1 | Herverdelen terwijl de melding intussen bij een ander ligt | R-010 | Beoordeling door Matthijs (besluit 11) | Ja: `herverdelen.test.ts`, `herverdelen.integratie.test.ts` en `TeamwerkvoorraadHerverdelen.test.tsx` |
| V-FD1 | De onderzoekstermijn eindigt op Goede Vrijdag 2028 | R-001, R-002 | Beoordeling door Matthijs (optie B, 2026-12-06) | Ja: `onderzoekstermijn.test.ts` |
| V-FD2 | De onderzoekstermijn eindigt op Hemelvaartsdag 2028 | R-001 | Beoordeling door Matthijs (optie B, 2026-12-06) | Ja: `onderzoekstermijn.test.ts` |

## Concept-cases bij het voorstel "een bericht bij het verslag" (2026-12-06)

Zelfde afspraken als hierboven; de reeks `V-KG<n>` loopt door. Akkoord van Matthijs op het voorstel op 2026-12-06;
gebouwd in stap 1 (migratie 0025). De cases wachten op de beoordeling door Matthijs.

| Concept | Onderwerp | Regel | Wacht op | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-KG5 | Verstrekken maakt een bericht, met een kennisgeving | R-014, R-021 | Beoordeling door Matthijs; vraag 5 voor de juridische toets (ADR-0031) | Ja: `verstrekken.test.ts`, `kennisgeving.test.ts`, `kennisgever.test.ts`, `verstrekken.integratie.test.ts` en `kennisgeving.integratie.test.ts` (tegen Mailpit) |
| V-KG6 | Een nieuwe versie na een correctie maakt een tweede bericht; het eerste noemt de nieuwere versie | R-017, R-014, R-021 | Beoordeling door Matthijs | Ja: `correctie-afhandelen.test.ts`, `berichten.test.ts`, `kennisgeving.test.ts`, `correctie.integratie.test.ts` en `BerichtenScherm.test.tsx` |
| V-KG7 | Wie de kennisgeving uitzette, krijgt het bericht bij het verslag wel en de mail niet | R-021, R-014 | Beoordeling door Matthijs | Ja: `kennisgever.test.ts` (unit); de afmelding zelf ook tegen de database (V-34) |

## Concept-cases van spoor 10 (wie zag mijn gegevens, P5)

Zelfde afspraken als hierboven; een eigen voorlopig nummer `V-WZ<n>`. Ze horen bij het voorstel
`docs/ontwerp/plan-wie-zag-mijn-gegevens.md` en gaan uit van de voorstellen daar (WZ1 tot en met WZ12; akkoord
Matthijs 2026-12-07). Sinds 2026-12-07 is de domeinlaag gebouwd (`domain/raadpleging.ts`, R-024); de route en het
scherm volgen.

| Concept | Onderwerp | Regel | Wacht op | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-WZ1 | De cliënt ziet per dag wie zijn gegevens zag, in welke rol en waarvoor | R-024 (voorstel), R-005 | Beoordeling door Matthijs | Deels: de samenvatting met vaste datums (`raadpleging.test.ts`); de route nog niet |
| V-WZ2 | Bij een melding namens ziet de cliënt de raadplegingen van de zaak, de melder niet | R-024 (voorstel), R-007 | Beoordeling door Matthijs | Deels: de regel bij een melding namens (`raadpleging.test.ts`); de route nog niet |
| V-WZ3 | Een geweigerde poging staat niet in de lijst | R-024 (voorstel), R-005 | Beoordeling door Matthijs; de vraag aan de privacy officer (R-024) | Deels: weigeringen worden niet getoond (`raadpleging.test.ts`); de route nog niet |
| V-WZ4 | Het verslag en een document staan in de lijst, ook van vóór het scherm | R-024 (voorstel), R-014, R-018 | Beoordeling door Matthijs | Nee: de joins komen met de route |
| V-WZ5 | Een back-up van de hele database staat niet als regel in de lijst | R-024 (voorstel), R-005 | Beoordeling door Matthijs | Deels: de back-up wordt niet getoond (`raadpleging.test.ts`); de vaste zin komt met het scherm |
