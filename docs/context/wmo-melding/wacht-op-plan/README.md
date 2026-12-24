# Wacht op plan

Golden cases die al beschreven zijn, maar nog niet gebouwd. Ze gaan naar
`golden-cases/` in de pull request van hun bouwstap, samen met hun tests: de unittest
`voorbeeldcasussen-dekking.test.ts` eist voor elke case in `golden-cases/` een test die de
verwachte uitkomst toetst. Formaat en regels zijn die van `golden-cases/README.md`.

| Cases | Onderwerp | Wacht op |
| --- | --- | --- |
| GC-069 | Werkaantekening blijft (briefing D) | De toets door privacy of archief (`besluiten-briefing-d.md`, punt 6) |

## Concepten die blijven liggen

Concepten van Claude Code met een voorlopig nummer (`V-KG<n>`, spoor 8 en het voorstel "een bericht bij het verslag"),
nog zonder GC-nummer. "Opgesteld door / datum" is "voorstel, nog niet beoordeeld".

| Concept | Onderwerp | Regel | Wacht op | Getoetst nu |
| --- | --- | --- | --- | --- |
| V-KG1 | Een kennisgeving in 2027 ontsluit het bericht en noemt soort, betekenis en termijn (Awb art. 2:10 lid 2) | R-021 | Beoordeling door Matthijs en de juridische toets (besluit 15) | Ja: de link naar het eigen bericht in de mail (unit en tegen Mailpit), na het inloggen bij het bericht (BFF, unit en tegen Keycloak), en de soort met de datums uit de momentopname (unit en tegen Mailpit) |
| V-KG2 | Een bericht van 31 december, de kennisgeving op 1 januari | R-021 | Beoordeling door Matthijs; vraag 4 voor de juridische toets (ADR-0031) | Ja: de peildatum is de dag van de kennisgeving (unit, `kennisgever.test.ts`) |
| V-KG5 | Verstrekken maakt een bericht, met een kennisgeving | R-014, R-021 | Beoordeling door Matthijs; vraag 5 voor de juridische toets (ADR-0031) | Ja: `verstrekken.test.ts`, `kennisgeving.test.ts`, `kennisgever.test.ts`, `verstrekken.integratie.test.ts` en `kennisgeving.integratie.test.ts` (tegen Mailpit) |

## Golden cases van spoor 5 en spoor 8 (GC-075 tot en met GC-128)

Matthijs gaf op 2026-12-09 akkoord om 54 concept-cases voor te bereiden als golden case ("Ja, doe maar"): de concepten
V-1 tot en met V-45 van spoor 5 en V-KG3, V-KG4, V-KG6, V-KG7, V-TS1, V-TS2, V-HV1, V-FD1 en V-FD2 van spoor 8. Met
GC-125 bevestigt hij de sortering "onderzoek uitgevoerd onderaan" (besluit 9), zoals ze gebouwd is. Ze zijn voorbereid
in PR #431; Matthijs heeft ze daarna op zijn naam gezet ("Opgesteld door / datum: Matthijs / 2026-12-10") en naar de
map met golden cases verplaatst (PR #432). Ze staan hier niet meer. V-KG1, V-KG2 en V-KG5 blijven liggen tot de
juridische toets (vragen 2 tot en met 5 in ADR-0031; V-KG2 rust op een [A]).

- De tests met het GC-nummer vooraan toetsen de waarden uit "Verwacht", in `apps/api/src/wmo-melding/application/`
  (de laatste kolom); `voorbeeldcasussen-dekking.test.ts` bewaakt ze.
- "Gegeven" en "Verwacht" zijn bij het voorbereiden inhoudelijk niet veranderd. Opgeschoond: "(concept)" in de titel,
  de onderlinge verwijzingen (nu op GC-nummer), de zinnen over een test die nog moest komen en het voorstel dat nog
  niet besloten was.
- [Q] In tien goedgekeurde specificaties staat bij scenario's die nu een golden case hebben nog "[Q] geen golden case"
  (`overdragen`, `reageren-op-het-verslag`, `verslag-versies`, `mijn-teams`, `herverdelen-aanvulling`,
  `toewijzen-en-verdelen`, `zaak-voorbereiden`, `berichten-en-kennisgeving`, `melden-namens-een-ander` en
  `documenten`). Die past Matthijs aan; elke case noemt haar scenario onder "Toelichting".

| Golden case | Was | Onderwerp | Regel | Bestand | Test |
| --- | --- | --- | --- | --- | --- |
| GC-075 | V-1 | Na overdragen blijven status, meldingsdatum en onderzoekstermijn gelijk | R-010, R-001 | `GC-075-overdragen-termijn-blijft-gelijk.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-076 | V-2 | Een teamleider die ook consulent is, draagt het werk aan zichzelf over | R-010, R-022 | `GC-076-teamleider-draagt-over-aan-zichzelf.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-077 | V-3 | Zonder werk dat niet is afgerond, gaat er niets over | R-010 | `GC-077-overdragen-zonder-open-werk.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-078 | V-4 | Overdragen zonder reden wordt geweigerd | R-010 | `GC-078-overdragen-zonder-reden-geweigerd.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-079 | V-5 | Overdragen met reden "anders" zonder toelichting wordt geweigerd | R-010 | `GC-079-overdragen-anders-zonder-toelichting.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-080 | V-6 | Overdragen aan dezelfde consulent wordt geweigerd | R-010 | `GC-080-overdragen-aan-dezelfde-consulent.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-081 | V-7 | Overdragen aan een consulent buiten het team wordt geweigerd | R-010 | `GC-081-overdragen-buiten-het-team-geweigerd.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-082 | V-8 | Een teamleider kan het werk in een ander team niet overdragen | R-010, R-022 | `GC-082-overdragen-in-ander-team-geweigerd.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-083 | V-9 | Een consulent kan geen werk overdragen | R-010, R-005 | `GC-083-consulent-kan-niet-overdragen.md` | `werk-overdragen.voorbeeldcasussen.test.ts` |
| GC-084 | V-10 | De laatste reactie op een versie telt, voor de inwoner en voor de consulent | R-015 | `GC-084-laatste-reactie-telt.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-085 | V-11 | Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk | R-014, R-016 | `GC-085-mijn-zaak-voor-verstrekken.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-086 | V-12 | Een andere inwoner kan niet reageren op het verslag | R-015 | `GC-086-andere-inwoner-reageert-geweigerd.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-087 | V-13 | Zonder verstrekt verslag kan de inwoner niet reageren | R-015, R-014 | `GC-087-reageren-zonder-verstrekt-verslag.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-088 | V-14 | Reageren zonder te zeggen of het verslag klopt, wordt geweigerd | R-015 | `GC-088-reageren-zonder-antwoord-over-het-verslag.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-089 | V-15 | De consulent ziet wat er veranderde in versie 2 van het verslag | R-017 | `GC-089-verschillen-tussen-versies.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-090 | V-16 | Bij de eerste versie is er niets te vergelijken | R-017 | `GC-090-verschillen-bij-versie-1.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-091 | V-17 | Een andere consulent ziet niet wat er veranderde | R-017 | `GC-091-verschillen-andere-consulent-geweigerd.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-092 | V-18 | Verstrekken wat intussen elders is opgeslagen, wordt geweigerd | R-014 | `GC-092-verstrekken-concept-veranderd.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-093 | V-19 | Na opnieuw openen verstrekt de consulent het verslag zoals het nu is | R-014, R-013 | `GC-093-verstrekken-na-opnieuw-openen.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-094 | V-20 | Een correctie verwerken terwijl het concept intussen elders is opgeslagen, wordt geweigerd | R-017 | `GC-094-verwerken-concept-veranderd.md` | `verslag-versies.voorbeeldcasussen.test.ts` |
| GC-095 | V-21 | Aanvragen is mogelijk als de onderzoekstermijn voorbij is zonder verstrekt verslag | R-016 | `GC-095-aanvragen-na-verstreken-termijn.md` | `reageren.voorbeeldcasussen.test.ts` |
| GC-096 | V-22 | Een teamleider ziet de eigen teams met de consulenten van dát team, op naam | R-022, R-010 | `GC-096-mijn-teams-wat-de-teamleider-ziet.md` | `mijn-teams.voorbeeldcasussen.test.ts` |
| GC-097 | V-23 | Elk team dat de teamleider te zien krijgt, staat in de audittrail | R-022, R-005 | `GC-097-mijn-teams-audit-per-team.md` | `mijn-teams.voorbeeldcasussen.test.ts` |
| GC-098 | V-24 | Een teamleider ziet alleen teams van de eigen gemeente | R-022 | `GC-098-mijn-teams-alleen-eigen-gemeente.md` | `mijn-teams.voorbeeldcasussen.test.ts` |
| GC-099 | V-25 | Een consulent kan de teams niet bekijken | R-022, R-005 | `GC-099-consulent-kan-teams-niet-bekijken.md` | `mijn-teams.voorbeeldcasussen.test.ts` |
| GC-100 | V-26 | Herverdelen naar de consulent die de melding al heeft, wordt geweigerd | R-010 | `GC-100-herverdelen-naar-huidige-consulent.md` | `herverdelen.voorbeeldcasussen.test.ts` |
| GC-101 | V-27 | Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige consulent | R-010, R-003 | `GC-101-na-herverdelen-niet-in-werkvoorraad.md` | `herverdelen.voorbeeldcasussen.test.ts` |
| GC-102 | V-28 | Een afwezige consulent krijgt geen melding, ook niet met de laagste caseload | R-009 | `GC-102-afwezige-consulent-krijgt-geen-melding.md` | `herverdelen.voorbeeldcasussen.test.ts` |
| GC-103 | V-29 | Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd | R-013 | `GC-103-onderzoek-niet-uitgevoerd-zonder-verstrekking.md` | `termijn.voorbeeldcasussen.test.ts` |
| GC-104 | V-30 | De inwoner opent de ontvangstbevestiging bij de berichten | R-021, R-008 | `GC-104-ontvangstbevestiging-als-bericht-openen.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-105 | V-31 | Een inwoner kan het bericht van een ander niet openen | R-021 | `GC-105-bericht-van-een-ander-geweigerd.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-106 | V-32 | De inwoner geeft een e-mailadres op voor de kennisgeving | R-021 | `GC-106-kennisgeving-instellen.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-107 | V-33 | Een kennisgeving willen zonder adres wordt geweigerd | R-021 | `GC-107-kennisgeving-zonder-adres-geweigerd.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-108 | V-34 | Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail | R-021 | `GC-108-afgemeld-geen-kennisgeving.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-109 | V-35 | Een melding namens een ander staat bij de zaken van de cliënt, niet bij die van de melder | R-007 | `GC-109-melding-namens-bij-zaken-van-de-client.md` | `melden-namens.voorbeeldcasussen.test.ts` |
| GC-110 | V-36 | De cliënt leest het verslag bij een melding die een ander namens hem deed | R-014, R-007 | `GC-110-client-leest-verslag-bij-melding-namens.md` | `melden-namens.voorbeeldcasussen.test.ts` |
| GC-111 | V-37 | Instemmen bij een melding namens een ander geldt niet voor de cliënt | R-007, R-014 | `GC-111-instemming-melder-geldt-niet-voor-client.md` | `melden-namens.voorbeeldcasussen.test.ts` |
| GC-112 | V-38 | Een document dat niet is vrijgegeven, staat niet in de lijst van het portaal | R-018 | `GC-112-niet-vrijgegeven-document-niet-in-de-lijst.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-113 | V-39 | Na het vrijgeven haalt de inwoner het document op | R-018 | `GC-113-document-ophalen-na-vrijgeven.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-114 | V-40 | Alleen de cliënt ziet een vrijgegeven document | R-018 | `GC-114-vrijgegeven-document-alleen-voor-de-client.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-115 | V-41 | Een document wordt maar één keer vrijgegeven | R-018 | `GC-115-document-een-keer-vrijgeven.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-116 | V-42 | Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd | R-018 | `GC-116-document-geen-pdf-jpeg-png-geweigerd.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-117 | V-43 | Een andere consulent ziet de documenten bij een melding van een collega niet | R-018 | `GC-117-documenten-andere-consulent-geweigerd.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-118 | V-44 | Elk document dat de consulent in de lijst ziet, staat in de audittrail | R-018 | `GC-118-documentenlijst-audit-per-document.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-119 | V-45 | Het persoonlijk plan van de inwoner staat bij de documenten van de consulent | R-020, R-018 | `GC-119-persoonlijk-plan-bij-documenten-consulent.md` | `documenten.voorbeeldcasussen.test.ts` |
| GC-120 | V-KG3 | Na registreren als melding een bericht, als de cliënt al instemde | R-019, R-021 | `GC-120-bericht-na-registreren-met-instemming.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-121 | V-KG4 | Na registreren als melding geen bericht zonder instemming | R-019, R-021 | `GC-121-geen-bericht-na-registreren-zonder-instemming.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-122 | V-KG6 | Een nieuwe versie na een correctie maakt een tweede bericht; het eerste noemt de nieuwere versie | R-017, R-014, R-021 | `GC-122-nieuwe-versie-na-correctie-nieuw-bericht.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-123 | V-KG7 | Wie de kennisgeving uitzette, krijgt het bericht bij het verslag wel en de mail niet | R-021, R-014 | `GC-123-afgemeld-wel-bericht-geen-mail-bij-het-verslag.md` | `berichten.voorbeeldcasussen.test.ts` |
| GC-124 | V-TS1 | Na het verstrekken staat de melding als "onderzoek uitgevoerd" in de werkvoorraad | R-002, R-013 | `GC-124-termijnstatus-onderzoek-uitgevoerd.md` | `termijn.voorbeeldcasussen.test.ts` |
| GC-125 | V-TS2 | Meldingen met een uitgevoerd onderzoek onderaan de werkvoorraad (voorstel voor de sortering) | R-003 | `GC-125-sortering-met-onderzoek-uitgevoerd.md` | `termijn.voorbeeldcasussen.test.ts` |
| GC-126 | V-HV1 | Herverdelen terwijl de melding intussen bij een ander ligt | R-010 | `GC-126-herverdelen-melding-intussen-bij-een-ander.md` | `herverdelen.voorbeeldcasussen.test.ts` |
| GC-127 | V-FD1 | De onderzoekstermijn eindigt op Goede Vrijdag 2028 | R-001, R-002 | `GC-127-onderzoekstermijn-eindigt-op-goede-vrijdag-2028.md` | `termijn.voorbeeldcasussen.test.ts` |
| GC-128 | V-FD2 | De onderzoekstermijn eindigt op Hemelvaartsdag 2028 | R-001 | `GC-128-onderzoekstermijn-eindigt-op-hemelvaartsdag-2028.md` | `termijn.voorbeeldcasussen.test.ts` |

### Niet opgesteld, met de reden

- `overdragen.feature`: alle scenario's met "[Q] geen golden case" hebben nu een golden case. Dat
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
  in GC-092 en GC-094 genoemd, niet apart getoetst.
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
  (art. 2:10 lid 2): besluit 15, spoor 8; zie V-KG1 bovenaan.
- `melden-namens-een-ander.feature`: de weigeringen van de melder namens rusten op GC-026 en
  GC-066. Of de melder namens de status mag zien (V1), hoe hij aantoont namens een ander te mogen
  melden (P3) en een BSN dat de BRP niet bevestigt (RG10): [Q]'s in R-007; geen case. Melden namens
  een ander met het eigen BSN (RG12): de code weigert het, maar `melding-indienen.ts` noemt het
  een [Q] en `regels.md` noemt het niet; geen case.
- De goedgekeurde `documenten.feature`: de tweede [Q] bij het persoonlijk plan (of de portaal-driver
  het plan kan indienen) gaat over de bouw, niet over het gedrag; geen case. Vrijgeven intrekken en
  het formele inzageverzoek: [Q]'s in R-018.

## Golden cases van spoor 10 (wie zag mijn gegevens, P5)

De concepten V-WZ1 tot en met V-WZ5 zijn op 2026-12-07 golden cases geworden: GC-070 tot en met GC-074, opgesteld door
Matthijs uit de voorstellen in `docs/ontwerp/plan-wie-zag-mijn-gegevens.md` (WZ1 tot en met WZ12). Matthijs heeft ze
op 2026-12-08 naar de map met golden cases verplaatst; ze staan hier niet meer. De tests met het GC-nummer vooraan staan
in `raadplegingen-bekijken.test.ts`; `voorbeeldcasussen-dekking.test.ts` bewaakt ze.

| Golden case | Was | Onderwerp | Regel | Getoetst |
| --- | --- | --- | --- | --- |
| GC-070 | V-WZ1 | De cliënt ziet per dag wie zijn gegevens zag, in welke rol en waarvoor | R-024, R-005 | `raadplegingen-bekijken.test.ts`; de route in `raadplegingen.integratie.test.ts` |
| GC-071 | V-WZ2 | Bij een melding namens ziet de cliënt de raadplegingen van de zaak, de melder niet | R-024, R-007 | idem |
| GC-072 | V-WZ3 | Een geweigerde poging staat niet in de lijst | R-024, R-005 | idem |
| GC-073 | V-WZ4 | Het verslag en een document staan in de lijst, ook van vóór het scherm | R-024, R-014, R-018 | idem |
| GC-074 | V-WZ5 | Een back-up van de hele database staat niet als regel in de lijst | R-024, R-005 | `raadplegingen-bekijken.test.ts`; de vaste zin in `RaadplegingenScherm.test.tsx` |
