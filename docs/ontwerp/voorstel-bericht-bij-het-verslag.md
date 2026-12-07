# Voorstel: een bericht bij elke verstrekte versie van het verslag

Stand 2026-12-06, op `main` na #387. Status: [F] akkoord van Matthijs op 2026-12-06 ("Akkoord en akkoord op de
voorgestelde tekst"): de vragen 1 tot en met 6 volgens de [P] (1a, 2a, 3a, 4A, 5a, 6a) en de tekst van de mail zoals
hieronder. Stap 1 gebouwd met migratie `0025`, stap 2 (schermenboek en axe) daarna.

Aanleiding: de open vraag bij R-014 (stand 2026-12-05). Bij het verstrekken van een verslag ontstaat geen bericht, dus
er gaat geen kennisgeving uit. Matthijs vroeg het op 2026-12-06 bij het plan (`plan-vervolg-in-sporen.md`), met de
richting "het verslag wordt geen bericht; bij elke verstrekte versie een bericht dat ernaar verwijst; de kennisgever
doet de rest" ("Graag", 2026-12-06). Dat is nog geen besluit om te bouwen; dit voorstel werkt de richting uit.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag. De vragen aan Matthijs staan onderaan, genummerd.

## Wat er nu is

- [F] `BERICHTSOORTEN` in `apps/api/src/wmo-melding/domain/bericht.ts` kent `ontvangstbevestiging` en
  `voorkeur opnieuw instellen`. Een bericht ontstaat alleen in `melding-indienen.ts`, in `contactmoment.ts` (na
  registreren als melding, besluit 10) en bij een herstel (KG9).
- [F] Verstrekken (`VerslagVerstrekken` in `verslag-verstrekken.ts`) en een correctie verwerken (`CorrectieVerwerken`
  in `correctie-afhandelen.ts`) leggen een versie vast in `verslagversie`, met één auditregel (`verstrekken` of
  `corrigeren`), onder de lock op de melding (ADR-0033). Er ontstaat geen bericht.
- [F] Beide eisen de instemming van de cliënt zelf met berichten via het portaal (art. 2:8; R-014, R-017). Een melding
  namens een ander kan pas worden verstrekt als de cliënt zelf instemt. De versie gaat altijd naar de cliënt
  (`verstrektAan`).
- [F] De kennisgever leest van een bericht alleen ID, persoon, tijdstip, soort en de twee datums `onderzoek_tot` en
  `plan_tot` (migraties 0017 en 0024; KG2). `voorDeMail` in `kennisgeving-opslag.ts` weigert een soort die hij niet
  kent.
- [F] `KENNISGEVINGSTEKST` in `domain/kennisgeving.ts` heeft per soort een rij; het type eist een rij voor elke soort
  uit `BERICHTSOORTEN`. Vóór 2027-01-01 is de mail voor elke soort gelijk (dat er een bericht klaarstaat, met de link
  naar het bericht zelf); vanaf 2027-01-01 noemt ze wat het is, wat het betekent en de termijn.
- [F] Het portaal toont alleen de laatste verstrekte versie van het verslag (R-014, `laatsteVersie` in
  `verslag-opslag.ts`), met het versienummer (`VerslagScherm.tsx` van het portaal).

## De onderbouwing (eigen lezing, geen juridisch oordeel)

Zelf gelezen op 2026-12-06 in de officiële repository (spelregel 9):

- Awb (B-007), versie `2026-11-10_0` (`repository.officiele-overheidspublicaties.nl/bwb/BWBR0005537/`):
  - [F] Art. 2:8: elektronisch verzenden alleen als de geadresseerde uitdrukkelijk liet weten zo voldoende bereikbaar
    te zijn.
  - [F] Art. 2:10 lid 1: verzendt het bestuursorgaan een bericht elektronisch door het te plaatsen in een systeem
    waarin de geadresseerde er toegang toe heeft, dan krijgt die binnen 48 uur elektronisch de mededeling dat er een
    bericht toegankelijk is geworden, tenzij hij liet weten die niet te willen. Lid 2 staat in deze versie als "nog
    niet in werking getreden".
  - [F] Art. 2:19 onder b: bij zo'n systeem geldt als tijdstip van verzenden het moment waarop het bericht toegankelijk
    wordt.
  - [F] Art. 2:25: het bestuursorgaan draagt de bewijslast van de verzending en van gegevens over de kennisneming.
- [F] Art. 2:10 lid 2 (Stb. 2023, 183, art. I onderdeel D; `zoek.officielebekendmakingen.nl/stb-2023-183.xml`): "De
  kennisgeving ontsluit het bericht of bevat informatie over de aard en de rechtsgevolgen van het bericht en
  vermeldt, voor zover van toepassing, de termijn voor het verrichten van een handeling door de geadresseerde." In
  werking per 2027-01-01 (Stb. 2024, 321, punt 4; `stb-2024-321.xml`, gelezen op 2026-12-06).
- Wmo 2015 (B-001), versie `2026-07-01_0` (`.../bwb/BWBR0035362/`):
  - [F] Art. 2.3.2 lid 8: het college verstrekt de cliënt (of diens vertegenwoordiger) een schriftelijke weergave van
    de uitkomsten van het onderzoek.
  - [F] Art. 2.3.2 lid 9: een aanvraag kan pas worden gedaan nadat het onderzoek is uitgevoerd, tenzij het niet binnen
    de termijn van lid 1 is uitgevoerd.
  - [F] Art. 2.3.2 noemt geen termijn waarbinnen de cliënt op het verslag reageert, om een correctie vraagt of een
    aanvraag doet. R-015, R-016 en R-017 noemen er ook geen (R-017 heeft een [Q] over een termijn voor de gemeente,
    niet voor de inwoner).

De lezing [P], als vraag voor de juridische toets (vraag 5 in de aanvulling op ADR-0031, naast de vragen 2, 3 en 4):

1. R-014 behandelt verstrekken al als elektronisch verzenden: het eist instemming op grond van art. 2:8, en het
   tijdstip van verstrekken is het moment waarop de versie toegankelijk wordt (art. 2:19 onder b). Dan is een
   verstrekte versie in het portaal een bericht dat in een systeem is geplaatst waarin de geadresseerde er toegang toe
   heeft, en geldt art. 2:10 lid 1: binnen 48 uur een kennisgeving.
2. Een nieuwe versie na een correctie (R-017) wordt op dezelfde manier verstrekt, met dezelfde instemming, en is dus
   ook zo'n bericht.
3. Zonder kennisgeving weet de cliënt niet dat het verslag er is, terwijl reageren (R-015) en aanvragen (R-016, lid 9)
   erop volgen.

## Het voorstel

### 1. Het verslag wordt geen bericht; een bericht verwijst ernaar [P]

- Het verslag heeft al eigen, onveranderlijke versies met een tijdstip en de persoon aan wie is verstrekt (R-014,
  ADR-0028). Die zijn het bewijs van art. 2:25 voor de inhoud. Het verslag zelf naar `bericht` kopiëren zou de
  inhoud (met mogelijk gezondheidsgegevens) een tweede keer opslaan.
- Bij elke verstrekte versie ontstaat een bericht van een nieuwe soort, `verslag`, dat naar die versie verwijst: bij
  verstrekken (versie 1) en bij verwerken van een correctie (versie 2, 3, ...). Het kopieert de inhoud niet.
- Het bericht is een momentopname zoals het toegankelijk werd: het ID van het verslag, het versienummer en het tijdstip
  van verstrekken. Toegankelijk op `verstrektOp` van de versie, dus op hetzelfde moment.
- Een eigen, willekeurig ID (`B-<uuid>`, KG11), zoals elk nieuw bericht.
- Aan de cliënt: `verstrektAan` van de versie. Er is instemming, want verstrekken en verwerken eisen die al (art. 2:8).
- Geen eigen auditregel: het bericht hoort bij de handeling `verstrekken` of `corrigeren`, zoals de ontvangstbevestiging
  bij `melding indienen` (R-021).

### 2. Wat het bericht in het portaal toont [P]

| Waar | Versie 1 | Versie 2 en later |
| --- | --- | --- |
| In de lijst (`TITEL`) | "Verslag van het onderzoek van [dag]" | "Verslag van het onderzoek van [dag]" |
| Kop van het bericht (`KOP`) | "Het verslag van het onderzoek staat klaar" | "Er is een nieuwe versie van het verslag" |
| Tekst | "Versie 1, gedeeld op [dag]." | "Versie [n], gedeeld op [dag]. Deze versie vervangt de vorige." |
| Link | "Bekijk het verslag", naar `/meldingen/:id/verslag` | idem |

- De link opent het verslag zoals het portaal dat nu al toont: alleen de laatste verstrekte versie (R-014). Lezen schrijft
  daar de auditregel van het verslag, zoals nu.
- **Een bericht dat naar versie 1 verwijst, terwijl er intussen versie 2 is.** Het bericht verandert niet: het blijft
  zeggen wat er toen toegankelijk werd (art. 2:25). Bij het openen leidt de API af of er een nieuwere versie is
  (ADR-0029: afleiden, niet bijwerken) en geeft `nieuwereVersie: true` mee, alleen bij deze soort. Het portaal toont
  dan boven de link: "Er is intussen een nieuwere versie van het verslag. U ziet altijd de laatste versie." De link
  gaat naar het verslag, en dat toont versie 2. Versie 1 is in het portaal niet meer te lezen (R-014, I2 in
  `verslag.md`); de inwoner leest het bericht dus niet als "dit is wat er nu staat". Zie vraag 6.
- Wie niet de cliënt is, krijgt het bericht niet te zien (404, zoals nu bij elk bericht van een ander).
- Het afleiden leest alleen de versienummers van het verslag, geen inhoud; het hoort bij `raadplegen` op het bericht en
  krijgt geen eigen auditregel [P].

### 3. De kennisgeving [P]

De kennisgever doet de rest zoals bij de ontvangstbevestiging (R-021, ADR-0031): binnen 48 uur, op de laatste voorkeur
van de inwoner, met een auditregel per poging, opnieuw na 5 minuten bij een mislukte poging, en na een herstel geen mail
tot de voorkeur opnieuw is ingesteld (KG9). Daar verandert niets aan; alleen de soort is nieuw.

- Vóór 2027-01-01: de mail van nu (dat er een bericht klaarstaat, de gemeente, de link naar het bericht zelf).
- Vanaf 2027-01-01 (op de dag van de kennisgeving, zoals V-KG2): de rij `verslag` in `KENNISGEVINGSTEKST`. De tekst
  stelt Matthijs vast (vragen 3, 4 en 5); het voorstel:

| Versie | Wat het is | Wat het betekent | Termijn |
| --- | --- | --- | --- |
| 1 | "Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8)." | "Het onderzoek is daarmee uitgevoerd. U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9). In het verslag kunt u laten weten of het klopt, en om een correctie vragen." | Geen (`termijn: null`) |
| 2 en later | "Een nieuwe versie van het verslag van het onderzoek, na uw verzoek om correctie." | "Deze versie vervangt de vorige. U kunt laten weten of deze versie klopt, en opnieuw om een correctie vragen." | Geen (`termijn: null`) |

- "U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9)" is dezelfde zin die het portaal al toont bij "mijn zaak"
  als aanvragen mogelijk is (`ZaakScherm.tsx`, R-016). Het is het rechtsgevolg dat de wet aan een uitgevoerd onderzoek
  verbindt [F]; hoe de aanvraag gaat, hoort bij briefing E en staat niet in de mail.
- "Na uw verzoek om correctie": een nieuwe versie ontstaat nu alleen door een verwerkt correctieverzoek (R-017). Komt
  er een correctie op initiatief van de consulent ([Q] in R-017), dan moet deze zin mee.
- Geen termijn: art. 2.3.2 en R-015 tot en met R-017 noemen geen termijn voor een handeling van de inwoner (zie de
  onderbouwing). Er komt dus geen datum in de mail, en geen verzonnen termijn.
- De kennisgever moet daarvoor weten of het versie 1 is of een latere: hij leest het versienummer, een getal, niet het
  ID van het verslag of de inhoud (zie de migratie en KG2). Kiest Matthijs één tekst voor alle versies (vraag 4, optie
  B), dan hoeft hij niets nieuws te lezen.
- Het onderwerp blijft "Er staat een bericht voor u klaar bij gemeente X".

### 4. Waar het bericht ontstaat [P]

- In `VerslagVerstrekken` (`verslag-verstrekken.ts`), na `voegVersieToe` en vóór de auditregel `verstrekken`, in
  dezelfde transactie, achter de lock op de melding (`vergrendelMelding`, ADR-0033). Lukt het bericht niet, dan is er
  ook niets verstrekt (alles of niets).
- In `CorrectieVerwerken` (`correctie-afhandelen.ts`) op dezelfde plek, na `voegVersieToe` van de nieuwe versie.
- Niet bij `niet overnemen` (geen nieuwe versie) en niet bij vrijgeven van een document: zie vraag 2.
- De poort `Verslagopslag` krijgt een methode `voegVerslagberichtToe` (ID, persoon, melding, verslag, versie, tijdstip);
  de geheugenopslag weigert die buiten de lock, zoals schrijven zonder lock nu al (LES-0015).
- Een weigering (404, 409, 422) maakt geen bericht: de transactie stopt vóór `voegVersieToe`.

### 5. De migratie [P]

Het nummer wordt bij de bouw gekozen: het eerstvolgende vrije nummer op het moment dat de migratie op `main` komt.
`0024` is vergeven; het plan reserveert `0025` en `0026` voor spoor 9 en `0027` voor spoor 10, die nog niet gebouwd
zijn, en de Migrator van Kysely weigert een migratie met een lagere naam dan de laatst uitgevoerde. De rij "Migraties"
in `plan-vervolg-in-sporen.md` gaat dan mee in de PR van de bouw; in deze PR blijft ze zoals ze is.

Wat de nieuwe soort vraagt van `bericht`:

- `bericht_soort_geldig`: `soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag')`.
- Twee kolommen `verslag` (text) en `versie` (integer), met een foreign key (`verslag`, `versie`) naar
  `verslagversie` (de primaire sleutel `verslagversie_pk`). Zo verwijst het bericht in de database naar een versie
  die echt bestaat, niet alleen in `inhoud`.
- Een check `bericht_verslag_bij_soort`: bij soort `verslag` zijn `verslag`, `versie` en `melding` gevuld; bij een
  andere soort zijn `verslag` en `versie` leeg. De check `bericht_datums_bij_soort` van 0024 blijft gelden (de datums
  zijn leeg bij een andere soort dan de ontvangstbevestiging).
- Een unieke index op (`verslag`, `versie`) waar de soort `verslag` is: hoogstens één bericht per versie, ook als twee
  transacties elkaar zouden missen. [F] De primaire sleutel van `verslagversie` laat elke versie al maar één keer toe.
- `inhoud`: `{ verslag, versie, verstrektOp }`, de momentopname zoals bij de andere soorten; geen onderwerpen.

Rechten:

- De app-rol heeft al `SELECT, INSERT` op de hele tabel `bericht` (0016); dat geldt ook voor nieuwe kolommen. Geen
  `UPDATE` of `DELETE`: een bericht blijft alleen toevoegen.
- De rol `kennisgever_<gemeente>` krijgt `SELECT (versie) ON bericht`, alleen als vraag 4 optie A wordt. Niet
  `verslag`, niet `inhoud`, niet `melding` (KG2).

Herhaalbaar, zoals 0019, 0022, 0023 en 0024: `add column if not exists`, elke check en de foreign key eerst
`drop constraint if exists` en dan opnieuw, `create unique index if not exists`, geen eigen transactie. Zo slaagt `up`
ook op een database die net uit een back-up is teruggezet, van vóór of van na deze migratie (LES-0014). Een back-up van
vóór de migratie heeft geen berichten van deze soort; het bericht `voorkeur opnieuw instellen` dat het herstel daarna
maakt (KG9), heeft geen verslag en geen versie en past in de check. Geen vulling van bestaande rijen (vraag 1).
`test-herstel-schema.sh` neemt de back-up op de één-na-laatste migratie en laat de kennisgever na het herstel een ronde
draaien; dat toetst deze migratie bij een herstel, zoals bij 0024. Een migratietest `migratie-00NN.integratie.test.ts`
toetst de check, de foreign key, de unieke index, de rechten van de kennisgever en twee keer `up`.

[A] Bij een uitrol in het cluster kan de nieuwe API een bericht van soort `verslag` maken terwijl de oude kennisgever
nog draait. `voorDeMail` weigert die soort; de ronde voor die gemeente mislukt dan tot de nieuwe kennisgever draait
(zelfde image). Nagaan bij de bouw of één onbekende soort de hele ronde stopt of alleen dat bericht; zo ja, dat in de
bouw zo laten (kort, de 48 uur lopen) of een onbekende soort overslaan met een waarschuwing in de log. Geen nieuwe
afspraak nodig als het alleen de overgang is.

### 6. Het dreigingsmodel

`kennisgeving.md` (beoordeling; de rijen wijzigen in de PR van de bouw):

- KG1, vóór 2027-01-01: [F] hetzelfde niveau als nu: de mail noemt alleen dat er een bericht klaarstaat, de gemeente en
  de link.
- KG1, vanaf 2027-01-01: [P] vergelijkbaar met de ontvangstbevestiging, maar niet gelijk. In de mailbox staat dan dat
  er een verslag van een onderzoek naar de situatie van de inwoner klaarstaat, dat het onderzoek is uitgevoerd en dat
  hij een aanvraag kan doen; bij een tweede versie ook dat hij om een correctie vroeg. Geen inhoud van het verslag, geen
  hulpvraag, geen oplossing, geen datum. De ontvangstbevestiging zegt al dat de inwoner een melding voor ondersteuning
  deed, met twee datums. Het verslag voegt toe dat het onderzoek klaar is (en of er een correctie was), niet wat eruit
  kwam. Het onderwerp blijft gelijk.
- KG1 en KG6, het aantal mails: [F] per zaak gaan er nu twee of meer mails naar hetzelfde adres in plaats van één. Bij
  een tikfout in het adres (KG6) krijgt een ander dus meer mails over dezelfde inwoner. [P] KG6 (het adres laten
  bevestigen) wordt daardoor dringender, niet anders van aard; het blijft "vóór echte gegevens", samen met de echte
  mailprovider (KG5). Niet bouwen in dit voorstel.
- KG2: [P] de rol leest daarnaast alleen `versie`, een getal (optie A van vraag 4). Geen ID van het verslag, geen
  inhoud, geen melding. Wat de rol leest, blijft precies wat de mail noemt.
- KG11: [F] ongewijzigd: een eigen willekeurig ID per bericht; het ID van het verslag staat niet in de link.
- KG8, KG9 en KG10: [F] ongewijzigd; ze gelden per bericht.

`verslag.md`:

- R1: de stand "Er gaat nog geen kennisgeving uit als een verslag klaarstaat" wordt: bij elke verstrekte versie een
  bericht met een kennisgeving (R-014, R-021). [P]
- I2: [P] ongewijzigd. Het bericht kopieert geen inhoud; het portaal leest nog steeds alleen de laatste versie. Wat er
  bijkomt, is dat het bericht bij het openen zegt of er een nieuwere versie is: dat zegt de cliënt niets wat "mijn
  zaak" en het verslag hem niet al tonen.
- "Buiten dit model": de zin "Bij verstrekken ontstaat nog geen bericht (R-014)" gaat eruit.
- T3: [P] de unieke index op (`verslag`, `versie`) houdt het bericht bij twee transacties tegelijk op één per versie;
  de lock gaat voor.

### 7. De aanvullingen op ADR-0031 en ADR-0028

Als voorstel in deze PR, met status "voorgesteld": `docs/adr/0031-berichten-en-kennisgeving.md` (de soort, de
kennisgeving, de rechten, vraag 5 voor de juridische toets) en `docs/adr/0028-verslag-van-het-onderzoek.md` (verstrekken
en verwerken maken een bericht, in dezelfde transactie).

### 8. Concept-cases

In `docs/context/wmo-melding/wacht-op-plan/`, de reeks V-KG loopt door. De golden cases schrijft Matthijs.

| Concept | Onderwerp |
| --- | --- |
| V-KG5 | Verstrekken maakt een bericht, met een kennisgeving (in 2027, met de tekst) |
| V-KG6 | Een nieuwe versie na een correctie maakt een tweede bericht; het eerste blijft en noemt de nieuwere versie |
| V-KG7 | Een inwoner die de kennisgeving uitzette, krijgt het bericht wel en de mail niet |

### 9. De beoogde tekst voor R-014 en R-021

Nog niet in `regels.md`; komt daar in de PR van de bouw, met wat Matthijs op de vragen antwoordt.

R-014, onder "Regel", een nieuw punt na "De melding blijft `in behandeling`":

> - [P] Verstrekken maakt ook een bericht voor de cliënt (R-021): soort `verslag`, met een verwijzing naar de verstrekte
>   versie en zonder de inhoud, toegankelijk op het tijdstip van verstrekken. Daarop volgt de kennisgeving van art. 2:10
>   lid 1 (B-007). Hoort bij `verstrekken`; geen eigen auditregel. Een nieuwe versie na een correctie (R-017) maakt een
>   nieuw bericht.

R-014, onder "Open vragen": de [Q] over de kennisgeving bij het verslag gaat weg.

R-014, "Code": erbij `voegVerslagberichtToe` en de migratie.

R-017, onder "verwerken": "... verstrekt aan de cliënt (met de instemming van R-014), met een bericht (R-021); ...".

R-021, onder "Bron", na de zin over art. 2:10 lid 1:

> Verstrekken van het verslag is elektronisch verzenden (R-014: instemming op grond van art. 2:8, verzonden zodra
> toegankelijk, art. 2:19 onder b); daarom ook daar een bericht en een kennisgeving [P] (voorstel van 2026-12-06,
> akkoord Matthijs [datum]); eigen lezing, vraag 5 voor de juridische toets.

R-021, onder "Regel", na het punt over registreren als melding:

> - Bij elke verstrekte versie van het verslag (R-014, R-017) ontstaat een bericht van soort `verslag` voor de cliënt:
>   een verwijzing naar die versie (verslag, versienummer en tijdstip), niet de inhoud; toegankelijk op het tijdstip
>   van verstrekken. Hoort bij `verstrekken` of `corrigeren`; geen eigen auditregel. Opent de inwoner een bericht over
>   een versie die intussen is vervangen, dan zegt het portaal dat er een nieuwere versie is; het bericht zelf
>   verandert niet (art. 2:25). De link gaat naar het verslag, dat alleen de laatste versie toont (R-014).

R-021, in het punt "Vanaf 2027-01-01 noemt de mail ook ...", na de zin over `voorkeur opnieuw instellen`:

> Bij `verslag`: [de tekst die Matthijs vaststelt]; geen termijn, want de wet noemt geen termijn voor een handeling van
> de inwoner na het verslag.

R-021, "De kennisgever leest van een bericht alleen ID, persoon, tijdstip, soort en de twee datums" wordt "... soort,
de twee datums en het versienummer van een verslag".

R-021, "Golden cases": erbij de concepten V-KG5, V-KG6 en V-KG7. "Code": erbij `verslag-verstrekken.ts` en
`correctie-afhandelen.ts` en de migratie.

## De stappen voor de bouw

Pas na akkoord. Per stap één PR; de volgende pas na de merge van de vorige. `pnpm controle` en
`pnpm controle:omgeving` bij elke stap. Faalt een bestaande specificatie: stoppen en voorleggen.

### Stap 1: het bericht, de kennisgeving en het portaal (één PR)

Het portaal moet de nieuwe soort kennen zodra de API hem maakt; anders breekt de lijst met berichten voor wie een
verslag kreeg. Daarom samen.

- Migratie `apps/api/src/database/migraties/00NN-bericht-bij-het-verslag.ts`, `index.ts` en `database/schema.ts`; de
  rij "Migraties" in `plan-vervolg-in-sporen.md`.
- Domein: `domain/bericht.ts` (`BERICHTSOORTEN`), `domain/kennisgeving.ts` (`BerichtVoorDeMail`, de rij in
  `KENNISGEVINGSTEKST`), met `kennisgeving.test.ts`.
- Use cases: `application/verslagopslag.ts` (de poort), `verslag-verstrekken.ts`, `correctie-afhandelen.ts`,
  `berichten.ts` (`nieuwereVersie`), `geheugen-verslagopslag.testhulp.ts`; tests in `verstrekken.test.ts`,
  `correctie-afhandelen.test.ts`, `berichten.test.ts`, `kennisgever.test.ts`, `gelijktijdig.test.ts`.
- Adapters: `adapters/database/verslag-opslag.ts`, `bericht-opslag.ts`, `kennisgeving-opslag.ts`.
- Integratie: `verstrekken.integratie.test.ts`, `correctie.integratie.test.ts`, `berichten.integratie.test.ts`,
  `kennisgeving.integratie.test.ts` (de mail in Mailpit, de rol leest `versie` en niet `verslag` of `inhoud`), een
  nieuwe `migratie-00NN.integratie.test.ts`, `gemeente-scheiding.integratie.test.ts` (de app-rol kan een bericht niet
  wijzigen; geldt al voor de tabel). Integratietests die berichten van Kees tellen, toetsen op sleutels en waarden
  (LES-0011): Kees krijgt er nu berichten bij in elke run die verstrekt.
- Portaal: `apps/portaal/src/BerichtenScherm.tsx` en `BerichtenScherm.test.tsx`, `bff.ts` (het type van een bericht),
  een voorbeeld in `apps/portaal/src/voorbeelden/`. Niet `App.test.tsx` (spoor 7).
- Documenten: `regels.md` (R-014, R-017, R-021, zoals hierboven), `kennisgeving.md` (KG1, KG2, KG6),
  `verslag.md` (R1, I2, T3, "Buiten dit model"), de status van de aanvullingen in ADR-0031 en ADR-0028, de regel van de
  kennisgever en van `GET /portaal/berichten/:id` in `CLAUDE.md`, en de tabel in `wacht-op-plan/README.md`.
- Niet geraakt: `tests/scenarios.ts`, `tests/dsl/`, `tests/stappen/` en de drivers voor API en browser (alleen spoor
  5). [F] De browserdriver zoekt de ontvangstbevestiging op de linknaam "Ontvangstbevestiging van" en de API-driver op
  `soort === 'ontvangstbevestiging'`; een bericht van soort `verslag` verandert daar niets. Een scenario voor het
  bericht bij het verslag hoort in de concept-specificatie `berichten-en-kennisgeving.feature` van spoor 5; dat geef
  ik aan spoor 5 door. Niet `apps/werkplek/src/App.tsx` (spoor 9).

### Stap 2: schermenboek en axe

- `tests/schermenboek/portaal/`: de toestanden van het bericht (versie 1, een latere versie, en met een nieuwere
  versie) in het bestaande bestand van de berichten; alleen die schermen vastleggen (`pnpm schermenboek
  portaal/berichten`), op Linux met de Chromium van Playwright.
- `tests/toegankelijkheid/portaal/`: het bericht over het verslag in de axe-run (telefoon en laptop).
- [A] Spoor 6 vult bestaande bestanden in `tests/toegankelijkheid/` en `tests/schermenboek/` aan, en spoor 7 legt alle
  schermen van het portaal opnieuw vast. Vóór deze stap nagaan of zij klaar zijn; anders alleen onderaan toevoegen en
  het melden.

## Vragen aan Matthijs

Antwoord per nummer met de letter, of met een eigen antwoord.

1. **Krijgen verslagen die al verstrekt zijn achteraf een bericht?**
   - a. Nee, alleen vanaf de invoering. [P] Er zijn alleen synthetische gegevens; een bericht dat nu ontstaat voor een
     verslag van weken geleden, kondigt iets aan dat de inwoner al heeft.
   - b. Ja, één bericht voor de laatste verstrekte versie van elk verslag, toegankelijk op het moment van de migratie;
     daarna volgt binnen 48 uur een mail.
   - c. Ja, met het tijdstip van verstrekken als `toegankelijk_op`. Afgeraden: dan zegt het bericht dat het eerder
     toegankelijk was dan het was (art. 2:25), en de kennisgever ziet het meteen als te laat.
2. **Een correctieverzoek dat niet wordt overgenomen (R-017) en een document dat wordt vrijgegeven (R-018) komen ook in
   het portaal zonder kennisgeving. Hoort daar ook een bericht bij?** Alleen de vraag; in deze sessie niet bouwen.
   - a. Ja, bij allebei; een eigen voorstel later, met dezelfde vragen (tekst, rechten, dreigingsmodel). [P] Beide
     plaatsen iets voor de inwoner in het portaal, en in de lezing hierboven is dat elektronisch verzenden.
   - b. Alleen bij niet overnemen: dat is een antwoord op een verzoek van de inwoner zelf.
   - c. Nee.
3. **Wat zegt de mail bij versie 1, vanaf 2027-01-01?**
   - a. De tekst in de tabel bij "De kennisgeving", met "U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9)". [P]
     Dat is het rechtsgevolg uit de wet en dezelfde zin als in "mijn zaak".
   - b. Zonder de aanvraag: "Wat het betekent: Het onderzoek is daarmee uitgevoerd. In het verslag kunt u laten weten
     of het klopt, en om een correctie vragen." Voorzichtiger zolang R-016 voorlopig is en de aanvraag bij briefing E
     hoort.
4. **Zegt de mail bij een nieuwe versie iets anders dan bij versie 1?**
   - A. Ja, de tekst in de tabel ("Een nieuwe versie van het verslag ... na uw verzoek om correctie"). [P] De inwoner
     weet zo waarom er weer een mail komt. De kennisgever leest dan ook het versienummer (KG2); in de mailbox staat dat
     er een correctie was.
   - B. Nee, één tekst voor elke versie: "Het verslag van het onderzoek naar uw situatie, of een nieuwe versie daarvan."
     De kennisgever leest niets nieuws.
5. **De termijn in de mail.**
   - a. Geen termijn (`termijn: null`), bij elke versie. [P] De gelezen bronnen noemen geen termijn voor reageren, een
     correctie vragen of een aanvraag doen.
   - b. Een termijn, als Matthijs een bron noemt; dan voeg ik die toe aan het bronregister en de tekst.
6. **De naam van de soort en wat het portaal toont bij een bericht over een vervangen versie.**
   - a. Soort `verslag`; het bericht blijft zoals het was en zegt bij het openen dat er een nieuwere versie is (afgeleid,
     `nieuwereVersie`). [P]
   - b. Soort `verslag`; het bericht toont alleen versie, dag en de link, en zegt niets over een nieuwere versie. Eén
     lezing minder, maar de inwoner kan denken dat versie 1 nog geldt.
   - c. Een andere naam voor de soort (bijvoorbeeld `verslag verstrekt`): noem hem.
