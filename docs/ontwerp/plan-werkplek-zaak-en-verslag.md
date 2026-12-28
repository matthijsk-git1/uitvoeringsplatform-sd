# Plan: de zaak (W2) en het verslag (W4) in de werkplek

- Datum: 2026-11-13; besluiten verwerkt op 2026-11-14
- **Status: besloten.** Matthijs besliste de vijf beslispunten op 2026-11-14 (zie "Besluiten"). De open punten
  voor Claude Code beslist Claude Code zelf, met de reden in de PR.
- Onderzochte commit: `03b3f41` (`main`); op 2026-11-14 nagelezen tegen `c4eb32d` (zie "Sinds `03b3f41`")
- Opgesteld door Claude (chat), op verzoek van Matthijs. Bedoeld als opdracht voor Claude Code.
- Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md`: dit plan is daarin het fundament (stap 1) en de sporen
  "Verslag" en "API en portaal".

## Waarom nu

De API en het portaal dekken stap 1 tot en met 7 van de walking skeleton. De werkplek is sinds
2026-10-18 niet gegroeid: de consulent ziet de werkvoorraad en vier gegevens van een melding. Het verslag
schrijven, delen en een correctie afhandelen kan alleen via de API. Dit plan bouwt precies die kant, zodat
het verhaal van stap 4 en 5 voor het eerst van begin tot eind in twee browsers te volgen is. Het is
voorstel B en beslispunt 2 uit `docs/voortgang/review-week-5.md`: "Eerst het verslag (W4) en de zaak (W2),
met een plan".

Het herstelplan van 2026-10-28 zet deze uitbreiding buiten zijn eigen scope ("Buiten dit plan"), dus het
houdt dit niet tegen.

## Besluiten (Matthijs, 2026-11-14)

| # | Vraag | Besluit |
| --- | --- | --- |
| 1 | Hoe weet het scherm waarom verstrekken is geweigerd? | Een veld in het antwoord: de reden en de lege letters, naast `message`, bij verstrekken en bij verwerken. Akkoord op die wijziging van het contract. Vastleggen bij R-014 en R-017 en in een aanvulling op ADR-0028. Stap 0 gaat dus door |
| 2 | Hoe heten de onderwerpen op het scherm? | "Onderwerp a" tot en met "g", met de wettekst als uitleg, zoals in het portaal. Korte titels komen later, van Matthijs |
| 3 | De kopregel van `verslag-en-correctie.feature` | Matthijs past die zelf aan (beschermd pad); Claude Code meldt wanneer het zover is. Het scenario met Daan (9) blijft alleen via de API, met een nieuwe reden |
| 4 | De doelbalk | Een vaste tekst per scherm, als [A]. Een veld in de API zodra een scherm meer dan één doel kent |
| 5 | De [Q] "wie accordeert" bij W4 in `lofi-walking-skeleton.md` | Weg, met een verwijzing naar `besluiten-briefing-d.md` punt 3 |

## Sinds `03b3f41`

Nagelezen tegen `c4eb32d`. Wat dit plan raakt:

- [F] **Een vol verslag past.** Sinds VS4 lezen de API en de BFF van de werkplek het verslag bijwerken en een
  correctie verwerken zelf, met een grens van 1 MB (`VERSLAG_JSON_LIMIET` in `apps/api/src/grote-json.ts` en
  `apps/bff/src/grote-json.ts`), en 1 MB is ook de standaard van nginx. De [Q] "Past een vol verslag?" uit de
  open punten is daarmee beantwoord. Stap 2 toetst de grens nog wel door de browser heen (zie de stappen).
- [F] **Verstrekken en verwerken nemen de lock op de melding** (ADR-0033). Voor het scherm verandert er niets:
  twee keer tegelijk verstrekken geeft nog steeds 409 voor de tweede.
- [F] `werk-via-de-browser.ts` kreeg `nieuweContext(metTerugcache)` en `deBrowserMetTerugcache` voor
  `terug-na-uitloggen` (VS8). Het opsplitsen van dat bestand (zie het plan van aanpak) houdt die twee export.

## Wat er al ligt

Alles hieronder is [F], nagelezen in de genoemde bestanden.

**De routes** (`apps/api/src/wmo-melding/adapters/http/`). Elk wijzigend verzoek via de BFF vraagt de header
`X-Werkplek: 1`.

| Route | Geeft | Weigert | Audit |
| --- | --- | --- | --- |
| `GET /meldingen/:id` | de werkvoorraadregel, `hulpvraag`, `onderzoek` (`uitgevoerdOp`, `dag`, `binnenTermijn`) en `taken` (`id`, `soort`, `correctieverzoek`, `status`, `eigenaar`) | 404 | `raadplegen` op de melding |
| `GET /meldingen/:id/verslag` | `status` (`concept` of `verstrekt`), `bijgewerkt`, zeven `onderwerpen` (`letter`, `wettekst`, `stand`, `inhoud`, `nietVanToepassingReden`, `herkomst`) en `versies`, elk met `reactie` en `correctieverzoeken` (`id`, `tekst`, `ingediendOp`, `status`, `uitleg`, `nieuweVersie`) | 404 | `raadplegen` op het verslag; zonder verslag geen regel |
| `PUT /meldingen/:id/verslag` | het bijgewerkte concept. Vervangt het hele concept: wat niet meegaat, wordt leeg | 404, 422 | één regel `verslag bijwerken` per keer opslaan |
| `POST /meldingen/:id/verslag/verstrekken` | `verslag`, `versie`, `verstrektOp`. Verstrekt het opgeslagen concept, niet wat er in het verzoek staat | 404, 409 (al verstrekt), 422 | `verstrekken` |
| `POST .../verslag/correcties/:correctie/verwerken` | de nieuwe versie. Neemt de onderwerpen uit het verzoek en bewaart die ook als concept | 404, 409, 422 | `corrigeren` |
| `POST .../verslag/correcties/:correctie/niet-overnemen` | de afhandeling met de uitleg | 404, 409, 422 | `correctie afhandelen` |

**De grenzen** (`domain/verslag.ts`, `domain/correctie.ts`): inhoud 10.000 tekens, reden 1.000, herkomst 200,
uitleg 2.000. Per onderwerp inhoud of "niet van toepassing" met een reden, nooit beide (R-012).

**De weigering bij verstrekken** is nu een 422 met een zin in `message`: `onderwerp g leeg`,
`verstrekken per post is nog niet mogelijk` of `er is nog geen verslag`. De API-driver haalt de reden daar met
een reguliere expressie uit (`tests/drivers/api/werk-via-de-api.ts`). Besluit 1 vervangt dat door een veld.

**De werkplek** (`apps/werkplek/src/`): `WerkvoorraadScherm`, `MeldingScherm` en `Startscherm`, zonder router;
`adres.ts` leest de pagina uit het pad. `bff.ts` valideert elk antwoord met Zod en kent van een melding zeven
velden. Het portaal doet hetzelfde met acht schermen, dus een router is niet nodig.

**Het portaal** heeft het verslag, reageren, correctie vragen en de afhandeling al
(`VerslagScherm.tsx`, `CorrectieScherm.tsx`). Het verslagscherm toont de dag van verstrekken, niet het
versienummer.

**De tests.** `verslag-en-correctie.feature` heeft negen scenario's; alle negen staan in `ALLEEN_VIA_DE_API`
met `VERSLAG_ZONDER_SCHERM`. In de browserdrivers gooien acht methoden nu een fout: vijf in
`werk-via-de-browser.ts` (`vulVerslagIn`, `verstrekVerslag`, `verwerkCorrectie`, `neemCorrectieNietOver`,
`takenBij`) en drie in `portaal-via-de-browser.ts` (`leesVerslag`, `vraagCorrectie`, `correctie`).

**Wie accordeert** is besloten: de consulent zelf, verstrekken is accorderen
(`besluiten-briefing-d.md`, punt 3; R-014). De [Q] daarover in `lofi-walking-skeleton.md` (W4) gaat weg (besluit 5).

## Wat we bouwen

### De kop, op elk scherm van de werkplek

- Gemeente en "Werkplek Wmo", een link naar de werkvoorraad, en uitloggen. Nu staat uitloggen los op elk scherm.
- De doelbalk uit de lo-fi: "Doel: onderzoek", met de zin dat de raadpleging in de audittrail komt. Een vaste
  tekst per scherm [A] (besluit 4): al deze routes schrijven `onderzoek`. Kent een scherm meer dan één doel,
  dan eerst een veld in de API.
- Geen links naar Taken of Contactmoment: die schermen bestaan nog niet. (Het contactmoment krijgt zijn link
  in de kop met het eigen spoor, zie het plan van aanpak.)

### W2: de zaak, op `/meldingen/:id`

Eén verzoek, `GET /meldingen/:id`, dus één auditregel per keer openen. Het scherm vraagt het verslag hier niet
op: dat zou een tweede raadpleging zijn voor een samenvatting (les uit de lo-fi: een kleine standaardweergave
is ook doelbinding).

| Blok | Toont | Uit |
| --- | --- | --- |
| Kop | "Melding M-1", status | `id`, `status` |
| Hulpvraag | de tekst van de inwoner, of "geen hulpvraag vastgelegd" | `hulpvraag` |
| Termijnen | meldingsdatum, einde onderzoek, termijnstatus met uitleg; of het onderzoek is uitgevoerd, op welke dag en of dat binnen de termijn was | de werkvoorraadregel en `onderzoek` |
| Taken | per taak de soort en de status; een open taak `correctieverzoek` is een link naar dat verzoek op het verslagscherm | `taken` |
| Verder | een link "Verslag van het onderzoek" naar `/meldingen/:id/verslag`; "Oppakken" zoals nu | – |

Het scherm rekent niets uit: de termijnstatus, de stand van het onderzoek en de status van een taak komen
uit de API. De link naar het verslag komt er met stap 2, als het verslagscherm bestaat.

### W4: het verslag, op `/meldingen/:id/verslag`

- **Zeven onderwerpen**, elk als "Onderwerp a" tot en met "g" met de wettekst als uitleg (besluit 2), een
  tekstvak voor de inhoud, de keuze "niet van toepassing" met een reden, en een veld voor de herkomst.
- **Opslaan is een knop**, geen automatisch opslaan: elke keer opslaan is één auditregel (R-012).
- **Delen met de inwoner** verstrekt wat is opgeslagen. De knop werkt alleen als er niets onopgeslagen is; anders
  zegt het scherm dat eerst opslaan nodig is. Zo blijft één klik één aanroep (`.claude/rules/testen.md`).
- **Na een weigering** zegt het scherm waarom: welke onderwerpen leeg zijn, of dat de inwoner niet heeft
  ingestemd met berichten via het portaal. Uit het veld met de reden en de lege letters (besluit 1).
- **Na het delen** een blok "Met de inwoner": de versies met de dag van verstrekken en `verstrekt` of
  `vervangen`, en de laatste reactie van de inwoner per versie (R-015).
- **Correcties van de inwoner**: per verzoek de tekst, de dag en de status. Bij een open verzoek twee
  handelingen: "Verwerken in een nieuwe versie" stuurt de onderwerpen uit het formulier mee, "Niet overnemen"
  vraagt een uitleg. Een afgehandeld verzoek toont de uitkomst en heeft geen knoppen meer.
- **Geen toegang** (een collega, een onbekende melding) is hetzelfde scherm als nu bij een melding: niet
  gevonden of niet aan jou toegewezen.

### Portaal: één regel erbij

Het verslagscherm van de inwoner noemt ook de versie ("Versie 2, met u gedeeld op …"). Na een correctie
ziet de inwoner zo dat er iets is veranderd, en de browserdriver kan `VersieVanHetVerslag` van het scherm
lezen.

## Wat erbuiten blijft

Elk punt staat wel op de lo-fi, maar heeft geen API of geen besluit. Leg de afwijking vast in de tabel
"Per scherm" van `lofi-walking-skeleton.md`.

| Op de lo-fi | Waarom nu niet |
| --- | --- |
| De naam van de cliënt in de kop (W2, W4) | Alsnog gebouwd op 2026-12-25, met de geboortedatum en alleen voor de toegewezen consulent (R-052, AUD-019) |
| Persoonlijk plan, documenten | Hoort bij W5, een eigen scherm; de documentenroute schrijft een auditregel per document |
| Eerdere en lopende Wmo-zaken | R-011: niets van andere meldingen, ook niet van dezelfde inwoner |
| Betrokkenen, andere domeinen, ketenbericht | Niet gebouwd; "andere domeinen" is alleen ontwerp (P7) |
| Voorgestelde oplossing (W4) | Het concept heeft alleen de zeven onderwerpen (R-012) |
| Het blok "Accorderen" (W4) | Besloten: verstrekken is accorderen (`besluiten-briefing-d.md` punt 3) |
| Taken (W7) in de kop | Geen route voor een takenoverzicht |
| De teamleider (T1, T2) | Eigen sporen in het plan van aanpak |

## De scenario's naar de browser

Acht van de negen kunnen naar de browser. De audittrail leest de test steeds via de databasedriver; dat
verandert niet.

| # | Scenario | Werkplek-driver | Portaal-driver |
| --- | --- | --- | --- |
| 1 | De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal | `vulVerslagIn` (7), `verstrekVerslag` | `leesVerslag` |
| 2 | Een verslag met een leeg onderwerp kan niet worden verstrekt | `vulVerslagIn` (6), `verstrekVerslag` geeft `leeg onderwerp` met `g` | `leesVerslag` geeft `geweigerd` |
| 3 | Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt | `verstrekVerslag` geeft `geen instemming` | `leesVerslag` geeft `geweigerd` |
| 4 | Alleen de cliënt leest het verslag | – | `leesVerslag` als Noor geeft `geweigerd` |
| 5 | Een correctieverzoek wordt een taak voor de consulent | `takenBij` | `vraagCorrectie`, `leesVerslag` |
| 6 | De consulent past het verslag aan en de inwoner ziet de nieuwe versie | `verwerkCorrectie`, `takenBij` | `vraagCorrectie`, `leesVerslag`, `correctie` |
| 7 | De consulent neemt de correctie niet over en de inwoner leest waarom | `neemCorrectieNietOver` | `vraagCorrectie`, `correctie`, `leesVerslag` |
| 8 | Een correctieverzoek wordt maar één keer afgehandeld | `neemCorrectieNietOver`, daarna `verwerkCorrectie` geeft `geweigerd` | `vraagCorrectie` |
| 9 | Een andere consulent kan een correctie op een melding van een collega niet afhandelen | **blijft alleen via de API** (besluit 3) | – |

Drie dingen om bij de drivers op te letten:

- **Scenario 9 kan niet via de browser.** De stap eist de auditregel `corrigeren geweigerd`. In de werkplek
  komt Daan niet bij een knop: het verslagscherm geeft al "niet gevonden", en dat schrijft
  `raadplegen geweigerd`. Het scenario blijft in `ALLEEN_VIA_DE_API`, met een nieuwe reden die Matthijs
  goedkeurt (voorstel: "het scherm biedt een collega geen knop om af te handelen; de weigering van de API zelf
  toetst alleen de API-run").
- **Scenario 8 [P].** Na het afhandelen zijn de knoppen weg. De driver geeft dan `geweigerd`, zoals `pakOp` nu
  doet als de knop ontbreekt. De 409 van de API blijft getoetst in de API-run.
- **Het ID van het verslag en het tijdstip [P].** `verstrekVerslag` moet `verslag` en `verstrektOp` teruggeven; de
  stap zoekt daarmee de auditregel. Het scherm toont geen ID. Voorstel: de driver leest ze uit het antwoord
  van het verzoek (`waitForResponse`), en de reden van een weigering van het scherm. `takenBij` heeft het ID
  van het correctieverzoek nodig: uit de link van de taak.

## Stappen

Elke stap is een eigen PR, tests eerst, klaar als `pnpm controle` en de job `omgeving` groen zijn. Bij elke
PR: componenttests met de nep-BFF, het scherm in elke toestand in de axe-run van de werkplek (onder de CSP), en
een schermafdruk uit het schermenboek in de PR. Na het fundament staan die per scherm in eigen bestanden (zie
het plan van aanpak).

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| 0 | De 422 van verstrekken en verwerken krijgt naast `message` de reden en de lege letters (besluit 1). Vastleggen bij R-014, R-017 en in een aanvulling op ADR-0028. De API-driver leest daarna het veld | De integratietests toetsen het veld; de reguliere expressie is weg uit de API-driver |
| 1 | De kop met navigatie en de doelbalk; W2 met hulpvraag, termijnen, onderzoek en taken. De BFF-laag van de werkplek krijgt een schema voor het hele antwoord van `GET /meldingen/:id` | De bestaande scenario's van `werkvoorraad.feature` blijven groen in de browser; `statusVan` en `pakOp` vinden hun gegevens nog |
| 2 | W4: het concept lezen en opslaan, met "niet van toepassing" en de herkomst. Driver: `vulVerslagIn` | Een onderwerp van 10.000 tekens met accenten en regeleinden, in alle zeven onderwerpen, komt door de BFF en de API (componenttest op het verzoek, integratietest van de BFF); achter nginx in de job `cluster` |
| 3 | Delen met de inwoner en de weigeringen. Het portaal noemt de versie. Drivers: `verstrekVerslag`, `leesVerslag` | Scenario 1 tot en met 4 uit `ALLEEN_VIA_DE_API`, groen in de browserrun, met een rode run op een tijdelijke mutatie |
| 4 | Versies, reactie en correcties: verwerken en niet overnemen; de taak op W2 linkt naar het verzoek. Drivers: `verwerkCorrectie`, `neemCorrectieNietOver`, `takenBij`, `vraagCorrectie`, `correctie` | Scenario 5 tot en met 8 uit de lijst; scenario 9 met de nieuwe reden; `VERSLAG_ZONDER_SCHERM` bestaat niet meer; Matthijs past de kopregel van de feature aan |
| 5 | Documenteren: `CLAUDE.md` (schermen van de werkplek), `lofi-walking-skeleton.md` (afwijkingen en wat we leerden), de stand in `docs/voortgang/` | `cluster:specificaties` draait de acht scenario's ook achter nginx, in de job `cluster` |

## Open punten voor Claude Code

Claude Code beslist deze zelf, met de reden in de PR.

- [F] ~~Past een vol verslag?~~ Beantwoord sinds VS4, zie "Sinds `03b3f41`". Stap 2 toetst het nog.
- [P] **"Van jou" bij een taak.** De stap verwacht `vanMij`. `GET /auth/ik` geeft geen ID; `GET /api/ik`
  wel. Voorstel: de werkplek vergelijkt `eigenaar` met het ID uit `/api/ik` en toont "van jou" of "van een
  collega", nooit het ID zelf. Lijkt dat te veel logica in de frontend, dan een veld in de API, met een plan.
- [P] **Het formulier na het delen.** Een nieuwe versie komt alleen met een correctie (R-014). Voorstel: na
  het delen is het formulier alleen te bewerken als er een open correctieverzoek is.
- [A] **De schema's blijven in de werkplek.** Gedeelde Zod-schema's in `packages/` zijn stap 5.3 van het
  herstelplan; dit plan loopt daar niet op vooruit, maar maakt het ook niet moeilijker.
- **Geen nieuwe dependency.** Tekstvak, keuzevakje en tabs zijn geen kandidaat-componenten van NL Design
  System: semantische HTML met tokens in `packages/design-system/` (ADR-0007), zoals het portaal al doet met
  `uitvoeringsplatform-veld`.
- **Synthetisch.** De schermen krijgen dezelfde regel als het portaal: proof of concept, alleen verzonnen
  gegevens.

## Aanvulling 2026-11-14: stap 4 zoals gebouwd

Waar stap 4 afwijkt van dit plan of een open punt invult, met de reden. Labels zoals in de rest van het plan.

- [P] **"Van jou" via `/api/ik`** (open punt): zo gebouwd. De zaak vraagt `GET /api/ik` alleen als er taken zijn, en
  toont "van jou", "van een collega" of "van niemand" (een open taak bij een melding zonder toewijzing), nooit het ID.
  Lukt `/api/ik` niet, dan "onbekend" en de rest van de zaak staat er; de browserdriver faalt dan hardop. Geen veld in de
  API nodig: het is één vergelijking, geen afleiding.
- [P] **Ook een afgehandelde taak correctieverzoek linkt naar het verzoek**, niet alleen een open (het plan zei
  "een open taak"). Op het verslag staat dan hoe het is afgehandeld, en `takenBij` heeft ook bij een afgehandelde taak
  het ID van het verzoek nodig (scenario 6, "is de taak van Fatima afgehandeld").
- [P] **Het formulier na het delen** (open punt): zo gebouwd. Met een open verzoek gaat het open, met de knop Opslaan:
  een lange aanpassing kun je tussendoor bewaren. Delen staat er niet meer; een nieuwe versie komt alleen met verwerken.
- [P] **Verwerken vraagt eerst of je het zeker weet**, zoals delen: de nieuwe versie gaat meteen naar de inwoner en kan
  niet terug. Niet overnemen vraagt een uitleg; versturen met de knop "Niet overnemen, met deze uitleg" is de
  bevestiging.
- [F] **Na een gelukte afhandeling haalt het scherm het verslag niet opnieuw op** (zoals na delen); na 409 en geen
  duidelijk antwoord wel, en dan blijft wat de consulent typte staan zolang het verzoek open is.
- [P] **Scenario 8**: zo gebouwd. Na niet overnemen zijn de knoppen weg; de driver geeft dan `geweigerd`.
- [F] **Scenario 9** blijft alleen via de API, met de reden uit besluit 3.
- [F] **"Een teamleider herverdeelt een melding met een reden"** (`herverdelen.feature`) gaat ook naar de browser: de
  nieuwe consulent leest de taak van de overdracht op de zaak, met "van jou".
- [P] **De driver vindt een verzoek aan zijn anker** (`#correctieverzoek-<id>`, waar de taak naar linkt), en zoekt
  daarbinnen op rol en naam. Het ID van een verzoek staat niet als tekst op het scherm, en twee verzoeken van dezelfde
  minuut zouden dezelfde kop hebben.
- [F] **Axe** toetst de zaak met een taak en het afhandelen met een verslag uit de databasedriver
  (`vraagCorrectieAlsTestgegeven`), omdat de API in het cluster van buiten niet bereikbaar is. Verwerken met een
  gelukte nieuwe versie toetsen de componenttests en het schermenboek: de cliënt van dat testgegeven heeft geen
  instemming met het portaal.
- **Nog open uit stap 2** (review #247, K4; review #251, K3): een vol verslag door de browser achter het echte nginx,
  in de job `cluster`. [F] niet getoetst (open, stap 2); [A] het past (941.664 bytes is minder dan de 1 MB van nginx).
  Zo staat het ook bij D2 in het dreigingsmodel.

## Aanvulling 2026-11-14 (avond): de rode run van stap 3

[F] Het laatste deel van het afrondcriterium van stap 3, "met een rode run op een tijdelijke mutatie" (M1 uit de
review van #247), is gehaald. Draft-PR #253 ("NIET MERGEN", gesloten zonder merge) liet "Ja, delen" niets doen; run
43643303576 op `c8a8497` ving dat:

- `controles` rood: de componenttests van `VerslagScherm` faalden;
- `omgeving`: via de API alle 48 scenario's groen, want die run komt niet langs het scherm; via de browser
  "Het verslag van het onderzoek" 8 broken van 8, de andere features groen (herverdelen 3 van 3, melden 10 van 10,
  teamwerkvoorraad 17 van 17, werkvoorraad 5 van 5);
- de axe-run van de werkplek faalde in `35-verslag.ts`.

## Zelf zien (na stap 4, ongeveer tien minuten)

In `pnpm lokaal` komt een portaalmelding alleen in Heuvelstad bij een consulent: daar verdeelt de regel op
caseload naar Iris. In Vlietdorp blijft de melding van Sam bij het team liggen, en de teamleider kan haar pas
herverdelen als T2 er is. De demo loopt dus met Lotte en Iris. Het bijgewerkte demoscript, met alle nieuwe
schermen, komt aan het eind van de ronde (plan van aanpak).

1. `pnpm lokaal`; noteer de wachtwoorden.
2. Portaal (`http://localhost:5174`), Heuvelstad, als `lotte`: melden, met instemming voor berichten via het
   portaal.
3. Werkplek (`http://localhost:5173`), Heuvelstad, als `iris`: de melding staat in de werkvoorraad. Open de
   zaak, lees de hulpvraag, pak op.
4. Open het verslag, vul zes onderwerpen in, sla op en deel: geweigerd, met het lege onderwerp. Vul het
   zevende in, sla op en deel.
5. Portaal als `lotte`: lees het verslag, vraag een correctie.
6. Werkplek als `iris`: de zaak toont een open taak. Pas een onderwerp aan en verwerk de correctie in een
   nieuwe versie.
7. Portaal als `lotte`: versie 2, en het verzoek is verwerkt.
