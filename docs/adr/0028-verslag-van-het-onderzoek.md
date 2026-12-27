# ADR-0028: Het verslag van het onderzoek: concept, verstrekte versies en instemming met het portaal

- Status: besloten
- Datum: 2026-10-22
- Beslisser: Matthijs (inhoudelijke besluiten in `docs/context/wmo-melding/besluiten-briefing-d.md`,
  2026-10-22; bouwplan D1 met de keuzes hieronder akkoord op 2026-10-22)

## Context

Bouwstap D1 brengt het verslag van het onderzoek: de zeven onderwerpen van B-001 art. 2.3.2 lid 4,
het verstrekken van de schriftelijke weergave (lid 8), en de dag waarop het onderzoek is
uitgevoerd (golden cases GC-052 t/m GC-056, GC-063 t/m GC-066). [F]

Nu is het verslag één tabel `verslag` (id, melding, tekst) die de app-rol alleen leest, en toont
"mijn zaak" in het portaal de tekst (R-007). Versies, onderwerpen, een status en verstrekken
bestaan niet. [F]

Verstrekken is besloten als: het verslag beschikbaar stellen in het portaal (punt 1). Een bericht
geldt dan als verzonden zodra het voor de geadresseerde toegankelijk is (B-007 art. 2:19 onder b).
Maar een bestuursorgaan mag alleen elektronisch verzenden voor zover de geadresseerde uitdrukkelijk
kenbaar heeft gemaakt langs die weg bereikbaar te zijn (B-007 art. 2:8). Die instemming legt het
systeem nog nergens vast. [F] Een cliënt namens wie iemand anders meldde, heeft die instemming dus
ook niet gegeven.

Een verstrekte versie mag niet meer veranderen: de inwoner moet later kunnen zien wat hij kreeg, en
de dag van verstrekken bepaalt of het onderzoek op tijd was (punt 1). [P]

## Opties

### Hoe het verslag wordt opgeslagen

#### Optie A: een concept dat de consulent bijwerkt, en bij verstrekken een momentopname
- Voor: de verstrekte versie en haar onderwerpen staan in tabellen waaraan de app-rol alleen
  toevoegt; de gewone rechten dwingen af dat ze nooit veranderen, zoals bij de audit en de
  toewijzingen (ADR-0012, ADR-0027). Geen trigger nodig. [P]
- Tegen: de inhoud staat twee keer: in het concept en in de laatste versie. [P]

#### Optie B: versies met een status in één tabel, wijzigen alleen zolang de status `concept` is
- Voor: één plek voor de inhoud. [P]
- Tegen: "alleen zolang `concept`" kunnen rechten per kolom niet uitdrukken; daar is een trigger
  voor nodig, een nieuw patroon in deze repo. [F]

#### Optie C: het verslag als één JSON-document per versie
- Voor: eenvoudig op te slaan. [P]
- Tegen: "elk onderwerp ingevuld, of `niet van toepassing` met reden" is in de database niet af te
  dwingen en per onderwerp lastig te toetsen. [P]

### Waar de instemming met het portaal staat

#### Optie A: een eigen tabel per persoon, waaraan alleen wordt toegevoegd
- Voor: past bij "koppelen werkt bestaande persoonsgegevens niet bij" (ADR-0024 P4); intrekken kan
  later als nieuwe rij; tijdstip en herkomst staan erbij. [P]
- Tegen: een tabel meer. [P]

#### Optie B: een kolom op `persoon`
- Voor: eenvoudig. [P]
- Tegen: de app-rol mag personen niet bijwerken (P4); de geschiedenis van de instemming gaat
  verloren. [F]

## Besluit

- **Opslag (optie A):**
  - `verslag` blijft de kop: één per melding.
  - `verslagconcept` en `conceptonderwerp`: wat de consulent schrijft; de app-rol mag ze bijwerken.
  - `verslagversie` (verslag, versie, verstrekt op, verstrekt aan) en `versieonderwerp` (letter a
    t/m g, inhoud of `niet van toepassing` met reden, herkomst): een momentopname bij verstrekken.
    De app-rol voegt alleen toe.
  - Status `concept` is het concept, `verstrekt` de laatste versie, `vervangen` een eerdere versie
    (D2). De status van een versie wordt afgeleid, niet bijgewerkt.
  - De herkomst per onderwerp is voorlopig vrije tekst; een verwijzing naar een document komt met
    D4.
  - De kolom `verslag.tekst` gaat weg. Er staan alleen synthetische testgegevens in; staat er toch
    tekst, dan stopt de migratie met een melding in plaats van gegevens weg te gooien.
- **Verstrekken:** alleen als de cliënt heeft ingestemd met berichten via het portaal (B-007 art.
  2:8). Zonder instemming weigert het systeem met `422` ("verstrekken per post is nog niet
  mogelijk") en een auditregel `verstrekken geweigerd`. Verstrekt op is het tijdstip waarop de
  versie in het portaal toegankelijk wordt (art. 2:19 onder b), met de dag in Nederlandse tijd
  (zoals besluit B4).
- **Instemming (optie A):** een tabel `instemming_portaal` (persoon, tijdstip, herkomst). De inwoner
  geeft haar bij het melden in het portaal, voor zichzelf. Een melder namens kan niet instemmen voor
  de cliënt. Het vastleggen hoort bij de handeling `melding indienen` en krijgt geen eigen
  auditregel.
- **Onderzoek uitgevoerd:** afgeleid, niet opgeslagen: het tijdstip van de eerste verstrekte versie,
  met de dag in Nederlandse tijd. "Binnen de termijn" volgt uit die dag en het einde van de
  onderzoekstermijn (R-001). De melding verandert niet. Beide staan in `GET /meldingen/:id` voor de
  consulent, met de hulpvraag (GC-052).
- **Routes:** voor de consulent het concept lezen, bijwerken en verstrekken; in het portaal een
  eigen route voor het verslag, alleen voor de cliënt en alleen verstrekte versies (punt 13). "Mijn
  zaak" toont geen verslagtekst meer, alleen een verwijzing.
- **Audit:** het concept lezen is `raadplegen`, bijwerken `verslag bijwerken`, verstrekken
  `verstrekken`; alle met objecttype `verslag` en doel `onderzoek`. Eén regel per opslaan, niet per
  onderwerp. In het portaal `raadplegen` met doel `eigen zaak volgen`.
- **Bouw in twee delen:** D1a het model, de consulentkant en het voorbereiden (GC-052, GC-053); D1b
  de instemming, verstrekken en het portaal (GC-054 t/m GC-056, GC-063 t/m GC-066). D1a verstrekt
  nog niets.

## Gevolgen

- Positief: een verstrekte versie verandert nooit, en de database dwingt dat af zonder trigger; elk
  verstrekken is uit te leggen (wanneer, aan wie, welke inhoud).
- Aanvulling (2026-11-13): twee keer tegelijk verstrekken geeft nu de tweede een 500 zonder auditregel
  (dreigingsmodel verslag, T3). ADR-0033 (besloten) lost dat op met een lock op de melding; dit besluit
  verandert niet.
- Positief: verstrekken in het portaal voldoet aan art. 2:8; het systeem doet niet alsof het
  verstrekte wat de inwoner niet kan zien.
- Negatief: zonder instemming kan het verslag nog niet worden verstrekt. Dat geldt ook voor elke
  melding namens een ander, tot verstrekken per post of de instemming door de cliënt zelf er is.
  [F]
- Negatief: de inhoud staat dubbel (concept en laatste versie). [P]
- Negatief: bestaande tests die de verslagtekst in "mijn zaak" verwachten, veranderen; GC-026 blijft
  geldig, want die eist alleen dat de melder namens niets van het verslag ziet. [F]
- [Q] Instemming intrekken, en hoe de inwoner die later geeft als hij bij het melden nee zei.
- [Q] Verstrekken per post, met de verzenddatum als moment.
- [Q] De landelijke berichtenvoorziening (B-007 art. 2:19 onder c); hoort bij het ADR voor berichten
  en het mailkanaal (GC-051).
- Omkeerbaarheid: gemiddeld. Terug naar één tabel met versies kan met een migratie; de momentopnames
  zelf blijven, want daar wordt alleen aan toegevoegd.

## Aanvulling (2026-11-14, Matthijs): de reden van een weigering als veld

- **Wat:** een `422` van verstrekken (`POST /meldingen/:id/verslag/verstrekken`) en van een correctie verwerken
  (`POST /meldingen/:id/verslag/correcties/:correctie/verwerken`) heeft naast `message` het veld `reden`, en bij
  een leeg onderwerp het veld `leeg` met de lege letters, in de volgorde a tot en met g. `message` blijft
  precies zoals hij was, dus wie alleen `message` leest, merkt niets. [F]
- **Waarom:** de werkplek moet na een weigering zeggen waarom: welke onderwerpen leeg zijn, of dat de cliënt
  niet heeft ingestemd met berichten via het portaal. Tot nu toe stond dat alleen in een zin, en de API-driver
  haalde het er met een reguliere expressie uit. Een vaste waarde is een contract; een zin niet. Besluit 1 van
  Matthijs op 2026-11-14, met akkoord op deze wijziging van het contract. Een productkeuze, geen wettelijke
  eis. [F]
- **De waarden:**
  - `geen verslag`: er is nog geen concept (alleen verstrekken);
  - `leeg onderwerp`: een of meer onderwerpen zijn leeg, niet ingevuld en niet "niet van toepassing" met een
    reden (R-014); alleen hier staat `leeg`;
  - `geen instemming`: de cliënt stemde niet in met berichten via het portaal (B-007 art. 2:8; punt 18); de
    zin blijft "verstrekken per post is nog niet mogelijk";
  - `ongeldig onderwerp`: de onderwerpen in het verzoek kloppen niet, zoals een onbekende letter, een letter
    dubbel, inhoud én niet van toepassing, of te lang (R-012; alleen verwerken);
  - `geen wijziging`: de nieuwe versie is gelijk aan de laatste (R-017; alleen verwerken). [F]
- **Wat niet verandert:** een `404` blijft een kale `404` en een `409` houdt alleen zijn zin; een weigering van
  toegang krijgt nooit een reden. De reden zegt niets wat de zin niet al zei, en komt uit de use case
  (`NietVerstrekt` in `apps/api/src/wmo-melding/application/niet-verstrekt.ts`), niet uit de zin. De
  auditregels blijven gelijk. Het concept bijwerken, niet overnemen en correctie vragen geven een `422` met
  alleen `message`. De BFF geeft de body ongewijzigd door. [F]
- Getest in `adapters/http/verslag.controller.test.ts`, `application/verstrekken.test.ts` en
  `application/correctie-afhandelen.test.ts` onder `apps/api/src/wmo-melding/`, de integratietests
  `verstrekken.integratie.test.ts` en `correctie.integratie.test.ts`, en
  `apps/bff/src/api-proxy/api-proxy.controller.test.ts`. [F]

## Aanvulling (2026-12-04): de reden als veld bij documenten, herverdelen en overdragen

- **Wat:** een `422` van een document toevoegen (`POST /meldingen/:id/documenten`), van herverdelen
  (`POST /meldingen/:id/herverdelen`) en van overdragen (`POST /teams/:team/overdragen`) heeft naast `message` het
  veld `reden`, met de fout als vaste waarde. `message` blijft precies `Ongeldige invoer: <reden>`, dus wie alleen
  `message` leest, merkt niets. [F]
- **Waarom:** de werkplek zette de zin van deze 422's met een tabel bij een veld, en contracttests legden die tabel
  naast de code van de API (`documenteisen.ts`, `herverdeeleisen.ts`, `overdrachtfouten.ts`). Een vaste waarde is een
  contract; een zin niet. Hetzelfde patroon als de aanvulling van 2026-11-14 (#255). Productkeuze, geen wettelijke
  eis: spoor 4, stap 1 van `docs/ontwerp/plan-achterstand-in-sporen.md`, met akkoord van Matthijs op 2026-12-03. [F]
- **De waarden:**
  - een document (R-018; `Documentfout` en `Inhoudfout` in de domeinlaag): `onbekende soort`, `onbekende herkomst`,
    `onderwerp ontbreekt`, `onderwerp te lang`, `het document is leeg`, `het document is groter dan 5 MB` en
    `alleen PDF, JPEG of PNG`;
  - herverdelen en overdragen, over de reden en de toelichting (R-010; `Redenfout`): `reden ontbreekt`,
    `onbekende reden`, `toelichting ontbreekt` en `toelichting te lang`;
  - over de consulent (R-010; `Consulentfout`): bij herverdelen `consulent ontbreekt` en
    `nieuwe consulent is dezelfde als de huidige`; bij overdragen `vorige consulent ontbreekt`, `consulent ontbreekt`
    en `nieuwe consulent is dezelfde als de vorige`. [F]
- **Wat niet verandert:** een `404` blijft kaal, een `400` (de vorm, vóór de use case) houdt alleen zijn zin, en de
  auditregels blijven gelijk. Andere 422's, zoals bij een contactmoment en het persoonlijk plan in het portaal,
  houden alleen `message`. De reden komt uit de use case (`InvoerMetReden`, naast `OngeldigeInvoer` in de use case van
  herverdelen), niet uit de zin. De werkplek leest de reden, nooit de zin; een onbekende
  reden wordt een algemene melding. De lijst met herverdeelredenen en de grenzen (5 MB, 200 en 500 tekens) staan nog
  dubbel in de werkplek, met een test die ze naast de API legt. [F]
- Getest in `werkvoorraad.controller.test.ts` en `documenten.test.ts` in de API, de integratietests
  `herverdelen.integratie.test.ts` en `documenten.integratie.test.ts`, en in de werkplek in
  `bff/overdragen.test.ts`, `documenteisen.test.ts`, `herverdeeleisen.test.ts` en `overdrachtfouten.test.ts`. [F]

## Aanvulling (2026-12-04): het onderwerp bij `ongeldig onderwerp`

- **Wat:** een `422` van een correctie verwerken met de reden `ongeldig onderwerp` heeft ook het veld `onderwerp`:
  de letter van het onderwerp dat niet klopt (een letter dubbel, inhoud én niet van toepassing, niet van
  toepassing zonder reden, of te lang). Bij een onbekende letter ontbreekt het veld: die letter is geen onderwerp.
  `message` en `reden` blijven zoals ze waren. [F]
- **Waarom:** de werkplek zet de fout dan bij dat onderwerp, met de focus erop, in plaats van te verwijzen naar
  Opslaan (review van #251, K2; #256). Het veld zegt niets wat de zin niet al zei. Spoor 5 van
  `docs/ontwerp/plan-achterstand-in-sporen.md`, met akkoord van Matthijs op 2026-12-03. Een productkeuze, geen
  wettelijke eis. [F]
- **Wat niet verandert:** het concept bijwerken (`PUT`) geeft een `422` met alleen `message`; de auditregels
  blijven gelijk; de letter komt uit de toets van het domein (`toetsConcept`), niet uit de zin. [F]
- Getest in `domain/verslag.test.ts`, `application/correctie-afhandelen.test.ts`,
  `adapters/http/verslag.controller.test.ts` en `correctie.integratie.test.ts` onder `apps/api/src/wmo-melding/`,
  en in de werkplek in `VerslagCorrecties.test.tsx`. [F]

## Aanvulling (2026-12-04): `bijgewerkt` als voorwaarde bij verstrekken en verwerken

- **Wat:** verstrekken (`POST /meldingen/:id/verslag/verstrekken`) en een correctie verwerken
  (`.../correcties/:correctie/verwerken`) hebben in de body het veld `bijgewerkt`: het tijdstip van het concept zoals
  de consulent het zag (`bijgewerkt` uit `GET /meldingen/:id/verslag`), of null als er toen niets was opgeslagen. Het
  veld is verplicht; zonder is het `400`. Is het concept daarna opgeslagen, dan `409` met `message`
  "Het concept is intussen opgeslagen" en het veld `reden` met de waarde `concept veranderd`; er verandert niets, en
  er is één auditregel `verstrekken geweigerd` of `corrigeren geweigerd`. Al verstrekt en al afgehandeld gaan voor en
  houden hun `409` zonder reden. Het tijdstip wordt als moment vergeleken, niet als tekst (`zelfdeBijgewerkt` in
  `apps/api/src/wmo-melding/application/concept-veranderd.ts`). [F]
- **Waarom:** het concept had geen versiecontrole. Wie het verslag in twee tabbladen open had, of een collega na
  herverdelen, deelde of verwerkte wat de ander intussen opsloeg zonder het te hebben gezien (#257; dreigingsmodel
  `verslag.md`, T2 en T4). Besluit B5 van Matthijs op 2026-12-03: `409` op `bijgewerkt`, niet de verstrekte onderwerpen
  in het antwoord. Een productkeuze, geen wettelijke eis. [F]
- **Gevolgen:** wie de API rechtstreeks aanroept, haalt eerst het verslag op, zoals de werkplek dat doet bij het
  openen van het scherm; de API-driver van de specificaties doet hetzelfde. Verwerken bewaart het concept op het
  tijdstip van de nieuwe versie, dus na verwerken is `bijgewerkt` gelijk aan `verstrektOp` en kent de werkplek het
  zonder opnieuw op te halen. Twee verschillende verzoeken die tegelijk worden verwerkt met hetzelfde gezien concept:
  de tweede krijgt nu `409` en moet het verslag opnieuw ophalen, waar die eerder versie 3 werd. Het concept bijwerken
  (`PUT`) krijgt geen voorwaarde [P]: opslaan maakt niets zichtbaar voor de cliënt, en wat er verstrekt of verwerkt
  wordt, toetst deze voorwaarde. [F] De inhoud van een versie staat vast (T1).
- Getest in `application/concept-veranderd.test.ts`, `application/gelijktijdig.test.ts` en de integratietests
  `verstrekken.integratie.test.ts`, `correctie.integratie.test.ts` en `verslag-gelijktijdig.integratie.test.ts` onder
  `apps/api/src/wmo-melding/`, en in de werkplek in `VerslagScherm.test.tsx` en `VerslagCorrecties.test.tsx`. [F]

## Aanvulling (2026-12-06, voorgesteld): verstrekken en verwerken maken een bericht

- **Status:** besloten (Matthijs, 2026-12-06; `docs/ontwerp/voorstel-bericht-bij-het-verslag.md`) en gebouwd in stap 1
  van dat voorstel. De soort, de kennisgeving en de rechten: ADR-0031, aanvulling 2026-12-06.
- **Wat:** `VerslagVerstrekken` en `CorrectieVerwerken` maken na `voegVersieToe` een bericht van soort `verslag` voor de
  cliënt (`verstrektAan`), toegankelijk op `verstrektOp`, dat naar de nieuwe versie verwijst. In dezelfde transactie,
  achter de lock op de melding (ADR-0033): geen versie zonder bericht en geen bericht zonder versie. De poort
  `Verslagopslag` krijgt `voegVerslagberichtToe`. Geen eigen auditregel; het hoort bij `verstrekken` of `corrigeren`.
  [P]
- **Waarom:** verstrekken is elektronisch verzenden (art. 2:8 en 2:19 onder b, R-014); art. 2:10 lid 1 vraagt dan
  binnen 48 uur een kennisgeving, en die hangt aan een bericht (ADR-0031). Eigen lezing, vraag 5 voor de juridische
  toets in ADR-0031. [P]
- **Wat niet verandert:** de versie blijft de enige plek van de inhoud; het bericht kopieert geen onderwerpen. De
  weigeringen en hun volgorde blijven gelijk; een weigering maakt geen bericht. `niet overnemen` maakt geen versie en
  dus geen bericht (vraag 2 in het voorstel). De velden van de antwoorden (`VERSTREKT_VELDEN`, `VERWERKT_VELDEN`)
  blijven gelijk. [P]
- **Gevolgen:** verstrekken en verwerken schrijven ook in `bericht`; de app-rol had daar al `INSERT`. Een unieke index
  op (`verslag`, `versie`) houdt het op één bericht per versie. Omkeerbaar: het bericht niet meer maken. [P]

## Aanvulling 2026-12-23 · gelijktijdig opslaan (AUD-021)

- Besluit van Matthijs [P]. De uitzondering voor PUT uit besluit B5 vervalt. Een consulent stuurt bij opslaan
  de `conceptversie` uit het gelezen verslag mee. Null betekent dat er nog geen opgeslagen concept was.
  Weglaten of een ongeldige vorm geeft 400. De API controleert onder de lock op de melding eerst de toegang
  en daarna het nummer. Bij verschil volgt 409 met reden `concept veranderd` en één auditregel
  `verslag bijwerken geweigerd` op de melding. Er wordt niets overschreven.
- Migratie 0057 start bestaande concepten op 1. Iedere opslag, ook bij het verwerken van een correctie, verhoogt
  het nummer. Zo blijven twee wijzigingen met dezelfde kloktijd te onderscheiden. De verstrekte versies en de
  bestaande toets op `bijgewerkt` bij delen en verwerken blijven apart.
- De werkplek haalt na dit conflict de actuele inhoud opnieuw op met de gebruikelijke autorisatie en audit.
  De consulent vergelijkt de verschillen en verwerpt de eigen invoer of hervat de bewerking. Alleen een nieuwe
  opdracht tot opslaan vervangt het hele concept. Ook die opdracht controleert de versie. Bij 401, 403 of 404
  tijdens opslaan of vergelijken verdwijnt het formulier. De invoer blijft alleen tijdens het bewerken in geheugen.

## Aanvulling (2026-12-25): de tekst blijft staan bij een verlopen sessie (AUD-064)

- Status: besloten (Matthijs, 2026-12-24: akkoord op het voorstel over de inwoner en de consulent, AUD-064). Wijzigt de laatste zin van de
  aanvulling 2026-12-23 (AUD-021), voor het verslag en voor het besluit van de Wmo.
- [F] Een sessie vervalt na dertig minuten zonder verzoek, en typen is geen verzoek. Bij een 401 op Opslaan verdween het formulier met alles
  wat de consulent had geschreven. Bij Jeugd en in het portaal bleef het al staan.
- **Bij 401** blijven het formulier en de invoer staan. Het scherm zegt dat het concept niet is opgeslagen en hoe je opnieuw inlogt, in een
  nieuw tabblad. Daarna slaat de consulent hier gewoon op; de `conceptversie` geldt nog steeds, dus een wijziging van een ander wordt niet
  overschreven. Hetzelfde geldt als de sessie verloopt tijdens het vergelijken.
- **Bij 403 en 404** verdwijnt het formulier nog steeds: dan is de toegang weg.
- [P] De tekst staat dan nog op een scherm zonder sessie. Dat is hetzelfde als vóór het klikken op Opslaan, en zonder sessie geeft de API niets
  meer: geen andere zaak, geen nieuwe versie. Logt een ander in, dan beslist de API voor die ander opnieuw (404 en het formulier sluit).
- Het scherm Mijn taken verandert niet: daar verdwijnen de taken en de reden bij een 401 nog steeds.
