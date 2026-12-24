# Besluiten briefing D

Besloten door Matthijs op 2026-10-22 (donderdag).

Per open vraag de gekozen optie. Alles hieronder is **eigen productregel [P]**, tenzij er
een bron staat. Regel-ID's zijn voorlopig (D-R01 t/m D-R08); bij de bouw krijgen ze een
nummer in `regels.md`.

De cases heten GC-052 t/m GC-069; dat was D-1 t/m D-18, in dezelfde volgorde. Ze staan in
`wacht-op-plan/` tot hun bouwstap (zie punt 17).

## 1. Wanneer is het onderzoek "uitgevoerd"? (vraag 1)

- **Besloten:** optie A: de dag waarop het college de schriftelijke weergave verstrekt aan
  de inwoner. Het systeem legt die dag vast bij de melding als "onderzoek uitgevoerd op" en
  vergelijkt hem met het einde van de termijn.
- **Verstrekken is beschikbaar stellen in het portaal:** de dag waarop het verslag voor de
  inwoner in het portaal staat. Dat past bij B-007 art. 2:19 onder b: een bericht geldt als
  verzonden zodra het voor de geadresseerde toegankelijk is. Dat mag alleen als de cliënt heeft
  ingestemd met berichten via het portaal (B-007 art. 2:8; punt 18). De kennisgeving per e-mail
  komt met GC-051; verstrekken per post valt buiten deze stap.
- **Waarom:** lid 1 zegt dat het onderzoek wordt uitgevoerd "overeenkomstig het tweede tot
  en met achtste lid" (B-001). Lid 8 is het verstrekken van de schriftelijke weergave.
  Zonder verstrekken is het onderzoek dus niet af. Een samenvatting van CRvB 2018:1113
  (B-029) zegt hetzelfde; de uitspraak zelf is niet gelezen.
- **Waarom "verstrekt" en niet "ontvangen":** de wet noemt een handeling van het college.
  Die legt het systeem zeker vast. Een ontvangstbewijs vraagt de wet niet.
- **Na een correctie** (GC-059) blijft de eerste verstrekdatum staan.
- **Cases:** GC-054, GC-059, GC-062, GC-063, GC-064.

## 2. Wanneer gaat een melding naar `afgerond`? (vraag 2)

- **Besloten:** niet in deze ronde. Na het onderzoek blijft de melding `in behandeling`,
  omdat er nog een aanvraag kan volgen.
- **Voorstel voor briefing E:** `afgerond` pas na het besluit op de aanvraag, of als de
  inwoner afziet van aanvragen.
- **Cases:** GC-054, GC-057.

## 3. Wie accordeert het verslag? (vraag 3)

- **Besloten:** de consulent zelf. Verstrekken is accorderen. Een vierogenregel kan later
  per gemeente.
- **Cases:** GC-054.

## 4. Ondertekenen? (vraag 4)

- **Besloten:** geen handtekening. "Klopt", "wil aanvragen" en "eens met de oplossing" zijn
  drie losse antwoorden, per versie van het verslag.
- **Waarom:** lid 8 vraagt om verstrekken, niet om ondertekenen. Dat het ondertekende
  verslag bij één gemeente de aanvraag is (I-004), is praktijk van één klant. Of een
  aanvraag zo mag worden gedaan, is een vraag voor briefing E.
- **Cases:** GC-054, GC-057, GC-062.

## 5. Moeten alle zeven onderwerpen ingevuld zijn? (vraag 5)

- **Besloten:** ja, of `niet van toepassing` met een verplichte reden. Leeg blokkeert het
  verstrekken met `422` (punt 10).
- **Cases:** GC-055, GC-056.

## 6. Werkaantekeningen (vraag 7)

- **Besloten:** optie C: niet automatisch weg, niet bij delen en niet bij afronden, en nooit
  zichtbaar in het portaal.
- **Waarom:** een opgeslagen werkaantekening valt onder de ruime omschrijving van `dossier`
  in B-001 art. 1.1.1. Het dossier wordt vijftien jaar bewaard vanaf de laatste wijziging
  (art. 5.3.4), en vernietigen gaat volgens een selectielijst (B-021 art. 3 en 5).
- [Q] **Eerst toetsen:** door de privacy- of archiefcollega. GC-069 wordt pas gebouwd na
  die toets (deel D4, punt 17). Uitwegen als de toets anders uitvalt: een kladblok dat nooit
  wordt opgeslagen, of vernietigen volgens de bewaartermijn.
- **Cases:** GC-069.

## 7. Documenten (vraag 6, deel documenten)

- **Besloten:** soort uit een vaste lijst (`medisch advies`, `offerte`, `persoonlijk plan`,
  `overig`), herkomst uit een vaste lijst (`inwoner`, `consulent`, `externe partij`),
  onderwerp als korte vrije tekst. Een nieuw document is standaard niet zichtbaar in het
  portaal; de consulent zet het bewust open, ook een medisch advies.
- **Niet vrijgegeven:** vraagt de inwoner in het portaal een document op dat niet is
  vrijgegeven, dan is het antwoord `404` met een auditregel (GC-068). Dat is een keuze voor
  het portaal, geen weigering van het wettelijke inzagerecht.
- [Q] Het formele inzageverzoek (B-001 art. 5.3.2) krijgt een eigen route en een eigen case;
  dat mag nooit met `404` worden beantwoord.
- **Cases:** GC-067, GC-068.

## 8. Doel bij reageren en bij correctie vragen

- **Besloten:** reageren op het verslag ("klopt", "wil aanvragen", "eens", GC-057 en GC-062)
  krijgt een nieuw doel `reageren op eigen zaak`, met als grondslag B-001 art. 2.3.2 lid 1:
  het onderzoek gebeurt in samenspraak met de cliënt. Het doel past bij de rol `inwoner`
  (aanvulling op Q1 in `besluiten-golden-cases-personen.md`).
- **Correctie vragen** (GC-058) en raadplegen (GC-061, GC-065) houden `eigen zaak volgen`,
  grondslag art. 5.3.2: inzage en een verzoek om correctie.
- **Waarom:** een doel zegt waarvoor iemand iets doet (R-005). Reageren is meedoen aan het
  onderzoek, geen inzage en geen correctie.

## 9. Persoonlijk plan (vraag 8)

- **Besloten:** een document met soort `persoonlijk plan`. In het verslag verwijst de
  herkomst bij de onderwerpen naar dat document. Geen case deze ronde.
- **Waarom:** de wet laat de inwoner het plan zelf schrijven en overhandigen (lid 2). Het
  college moet het plan betrekken bij alle zeven onderwerpen (lid 5), en dat moet zichtbaar
  zijn in het verslag. Een plan wordt nooit geweigerd (GC-037).
- **Vervolgcase:** een verslag bij een melding met een persoonlijk plan, waarin geen enkel
  onderwerp naar het plan verwijst.

## 10. `422` bij een invoerfout

- **Besloten:** zoals bij briefing C (`besluiten-briefing-c.md`, punt 9). Een invoerfout,
  zoals verstrekken met een leeg onderwerp, geeft `422` zonder persoonsgegevens (GC-055).
  Een weigering van toegang blijft `404` (GC-053, GC-066, GC-068).

## 11. Auditmodel

- **Besloten:** volgt K2, K3 en Q2 (`besluiten-golden-cases-personen.md`), net als briefing
  C: één handeling, één auditregel; geen apart resultaatveld; een weigering is een eigen
  handeling; het doel hoort bij de use case, ook bij een weigering. Een taak die bij een
  handeling ontstaat (GC-058) krijgt geen eigen regel.
- **Nieuwe namen, aan K3 toe te voegen:**
  - `verstrekken` en `verstrekken geweigerd`: objecttype `verslag` (GC-054 t/m GC-056);
  - `reageren`: objecttype `verslag`, doel `reageren op eigen zaak` (GC-057, GC-062);
  - `correctie vragen`: objecttype `verslag` (GC-058);
  - `corrigeren`: objecttype `verslag` (GC-059);
  - `correctie afhandelen`: objecttype `correctieverzoek` (GC-060);
  - `toevoegen`: objecttype `document` (GC-067);
  - bestaand: `raadplegen` en `raadplegen geweigerd`, nu ook met objecttype `verslag`,
    `correctieverzoek` en `document`.
- **Termijncases** (GC-063, GC-064) toetsen alleen de termijn, zoals GC-043.

## 12. Nieuwe statussen en termen

- **Besloten:**
  - verslag: `concept`, `verstrekt`, `vervangen`;
  - correctieverzoek: `open`, `verwerkt`, `niet overgenomen`;
  - taak: soort `correctieverzoek`, status `open` of `afgehandeld`;
  - reactie: verslag `klopt` of `klopt niet`; oplossing `eens`, `niet eens` of
    `niet opgegeven`; aanvraag `wil aanvragen`, `ziet af` of `niet opgegeven`.

## 13. Het verslag in het portaal (overlap met GC-026)

- **Besloten:** het verslag krijgt een eigen route in het portaal, met versies,
  onderwerpen, reacties en correcties (GC-065). "Mijn zaak" toont geen verslagtekst meer,
  alleen een verwijzing naar het verslag. De inwoner ziet alleen verstrekte versies.
- **Gevolg:** GC-066 blijft naast GC-026. GC-026 weigert de melder namens de inhoud van de
  melding (objecttype `melding`), GC-066 het verslag zelf (objecttype `verslag`).

## 14. Voorbereiden: alleen de eigen melding (D-R01)

- **Besloten:** wie het gesprek voorbereidt, ziet de melding die aan hem of haar is
  toegewezen, en niets daarbuiten. Eerdere meldingen van dezelfde inwoner komen niet mee
  (GC-052) en blijven geweigerd met `404` (GC-053). Dat volgt T3: toegang loopt alleen via
  de toewijzing.
- **Als het later toch nodig is** (I-009): een eigen handeling, bijvoorbeeld
  `eerdere meldingen raadplegen`, met een vastgelegde reden en een eigen case.
- **Cases:** GC-052, GC-053.

## 15. Contextpakket

- **Besloten:** onderzoek en verslag horen bij het pakket `wmo-melding`. Het onderzoek is
  de kern van de meldingsfase van art. 2.3.2; het pakket loopt tot en met het verslag. De
  aanvraag, het besluit en de beschikking blijven erbuiten (briefing E).
- **Gevolg:** de grenzen in `README.md` van het pakket zijn aangepast; er komt geen tweede
  map met golden cases.

## 16. Open taken bij herverdelen en overdragen

- **Besloten:** een open taak hoort bij de consulent van de melding. Herverdeelt of
  draagt de teamleider een melding over (GC-044, GC-047), dan gaan de open taken van die
  melding mee naar de nieuwe consulent. Anders ligt een taak bij iemand die geen toegang
  meer heeft (T3).
- **Gevolg:** dit beantwoordt de open vraag in R-010. Herverdelen en overdragen verplaatsen
  open taken nog niet; dat wordt gebouwd samen met de correctietaak (deel D2).
- **Cases:** GC-058.

## 17. Bouwstappen

| Deel | Cases | Wat | Voorwaarde |
| --- | --- | --- | --- |
| D1a | GC-052, GC-053 | Voorbereiden; het model van het verslag; het concept voor de consulent | ADR-0028 |
| D1b | GC-054 t/m GC-056, GC-063 t/m GC-066 | Instemming met het portaal (punt 18), verstrekken, de termijn, het verslag in het portaal (punt 13) | D1a |
| D2a | GC-057, GC-062 | Reageren; aanvragen mogelijk (punt 20) | D1b; ADR-0029 |
| D2b | GC-058 t/m GC-061 | Correctie vragen, corrigeren en afhandelen; open taken gaan mee (punt 16) | D2a |
| D4 | GC-067 t/m GC-069 | Documenten en werkaantekeningen | ADR over de opslag van documenten; de toets uit punt 6 |

D3 (het verslag in het portaal) is opgegaan in D1b: verstrekken is beschikbaar stellen in het
portaal, dus zonder de portaalroute zou een verslag verstrekt heten dat de inwoner niet kan zien.

## 18. Instemming met berichten via het portaal (Awb art. 2:8)

- **Besloten:** het systeem verstrekt het verslag alleen in het portaal als de cliënt uitdrukkelijk
  heeft laten weten via het portaal bereikbaar te zijn (B-007 art. 2:8). Zonder die instemming
  weigert het verstrekken met `422` ("verstrekken per post is nog niet mogelijk") en een auditregel
  `verstrekken geweigerd`.
- **Waar de instemming vandaan komt:** de inwoner geeft haar bij het melden in het portaal, voor
  zichzelf. Een melder namens kan niet instemmen voor de cliënt; zo'n verslag kan dus nog niet
  worden verstrekt. Het vastleggen hoort bij de handeling `melding indienen` (ADR-0028).
- **Waarom:** een verslag dat verstrekt heet maar de inwoner niet kan bereiken, maakt de termijn van
  het onderzoek schijnbaar gehaald. Dat is erger dan een eerlijke weigering.
- [Q] Instemming intrekken of later geven; verstrekken per post; de landelijke berichtenvoorziening
  (art. 2:19 onder c), bij het ADR voor berichten (GC-051).

## 19. Kleinere keuzes voor D1

- **Besloten:**
  - Het concept bijwerken is een wijziging van persoonsgegevens: handeling `verslag bijwerken`,
    objecttype `verslag`, doel `onderzoek`, één regel per opslaan. Het concept lezen is
    `raadplegen`.
  - "Onderzoek uitgevoerd op" en "binnen de termijn" worden afgeleid uit de eerste verstrekte
    versie en staan in `GET /meldingen/:id` voor de consulent, met de hulpvraag (GC-052, GC-063,
    GC-064). Het tijdstip wordt bewaard, de dag in Nederlandse tijd afgeleid (zoals B4).
  - De herkomst per onderwerp is vrije tekst tot D4 de documenten brengt.
  - In de werkplek alleen de API; het scherm om het verslag te schrijven komt in een eigen stap, met
    de scenario's.
- [Q] De termijnstatus in de werkvoorraad (R-002) houdt nog geen rekening met een uitgevoerd
  onderzoek; hoe dat moet tonen, is een eigen besluit.
  [F] Besloten op 2026-12-05 (besluit 9 in `docs/ontwerp/plan-vervolg-in-sporen.md`): een eigen status "onderzoek
  uitgevoerd"; de melding blijft staan zolang `afgerond` niet bestaat. Gebouwd in spoor 8 (R-002, R-003, R-013;
  GC-124 en GC-125, was concepten V-TS1 en V-TS2).

## 20. Keuzes voor D2 (besloten 2026-10-22)

- **Taakmodel:** een open taak hoort bij de melding; de eigenaar wordt afgeleid uit de toewijzing van
  dat moment, zodat open taken vanzelf meegaan bij herverdelen en overdragen (punt 16). Afhandelen is
  een eigen rij; statussen worden afgeleid (ADR-0029).
- **Reactie:** een tweede reactie op dezelfde versie is een nieuwe rij; de laatste telt. Zo kan de
  inwoner van gedachten veranderen zonder dat er iets verloren gaat.
- **Nieuwe versie:** alleen door een correctieverzoek te verwerken (GC-059). [Q] Een correctie op
  initiatief van de consulent, zonder verzoek, is een eigen besluit.
- **Aanvragen mogelijk:** "mijn zaak" toont of de inwoner kan aanvragen: zodra het onderzoek is
  uitgevoerd, of als de onderzoekstermijn voorbij is (B-001 art. 2.3.2 lid 9; GC-062). De aanvraag zelf
  hoort bij briefing E.
- **Bouw in twee delen:** D2a reageren (GC-057, GC-062); D2b correctie (GC-058 t/m GC-061).
