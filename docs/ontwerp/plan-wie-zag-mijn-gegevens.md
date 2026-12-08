# Voorstel: wie zag mijn gegevens (P5, spoor 10)

- Datum: 2026-12-06
- **Status: akkoord.** [F] Matthijs, 2026-12-07: "WZ1 t/m WZ12 alle voorstellen akkoord" (in de sessie van spoor
  10). Daarmee ook ADR-0036, optie A (WZ8). Het voorstel is gemerged in #389; de bouw volgt de stappen onderaan,
  één pull request per stap.
- Onderzochte commit: `12f6bd4` (`main`)
- Hoort bij `plan-vervolg-in-sporen.md`, spoor 10, stap 1 (besluit 13: geen besluit vooraf, eerst de bron en een
  voorstel). Met ADR-0036 (voorgesteld), de rijen Z1 tot en met Z10 in `docs/dreigingsmodel/portaal.md` en de
  concept-cases V-WZ1 tot en met V-WZ5 in `docs/context/wmo-melding/wacht-op-plan/`.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Waarom

[F] Stap 10 van de walking skeleton (`flows-walking-skeleton.md`, status "voorstel") zegt: de inwoner kan zien wie
de eigen gegevens raadpleegde, wanneer en met welk doel, in scherm P5. Het lo-fi ontwerp staat in
`lofi/P5-wie-zag-mijn-gegevens.html`. P8 in `besluiten-personen-en-doelen.md` stelt voor: datum, rol en doel, geen
naam. Niets daarvan is gebouwd: er is geen route en geen scherm dat auditregels aan een inwoner laat zien (gezocht op
`raadpleging` en `audit` in `apps/portaal/` en `portaal.controller.ts`).

[F] Elke raadpleging en wijziging schrijft al een auditregel met een doel uit een gesloten lijst (ADR-0015,
ADR-0024, R-005). De gegevens voor het scherm zijn er dus. De vraag is wat de inwoner ervan te zien krijgt.

## Wat de bronnen zeggen

Zelf gelezen op 2026-12-06, in de officiële tekst (spelregel 9). Wat hier niet staat, is niet gelezen.
Een eigen lezing staat er als [A] bij; dit voorstel geeft geen juridisch oordeel.

- [F] B-019 (HvJ EU C-579/21, Pankki S, EUR-Lex, Nederlandse tekst; dictum en punt 59 tot en met 83):
  - Dictum 2: de betrokkene heeft recht op inzage in de datums en de doeleinden van de raadplegingen van zijn
    gegevens. Niet in de identiteit van de werknemers die onder gezag en volgens instructies raadpleegden, tenzij dat
    onontbeerlijk is om zijn rechten uit te oefenen, en dan met afweging van hun rechten.
  - Dictum 1: dat geldt ook voor verwerkingen van vóór het verzoek (daar: van vóór de AVG).
  - Punt 62: de datum bevestigt dat er op dat moment verwerkt is, en is een element om de rechtmatigheid te toetsen.
  - Punt 70: logbestanden laten zien dat er verwerkt is, en hoe vaak en hoe intensief, zodat de betrokkene kan
    nagaan of het echt voor het opgegeven doel was.
  - Punt 73 en 74: werknemers onder gezag zijn geen "ontvangers" (art. 15 lid 1 onder c, art. 29).
  - Punt 80: bij een botsing afwegen; zo mogelijk een vorm kiezen die de rechten van anderen niet schaadt, maar de
    betrokkene niet alle informatie onthouden.
  - Punt 81 en 82: twijfelt de betrokkene aan het opgegeven doel, dan kan hij klagen bij de toezichthouder (art. 77).
- [F] B-020 (AVG, EUR-Lex):
  - Art. 15 lid 1: uitsluitsel of er verwerkt wordt, en inzage, onder meer in (a) de doeleinden, (d) zo mogelijk de
    bewaartermijn of de criteria daarvoor, en (f) het recht om te klagen bij een toezichthouder.
  - Art. 12 lid 1: beknopt, transparant, begrijpelijk en in duidelijke en eenvoudige taal, in het bijzonder voor een
    kind. Lid 3: binnen een maand; elektronisch gevraagd, dan zo mogelijk elektronisch antwoorden.
  - Overweging 63: het recht moet eenvoudig en met redelijke tussenpozen uit te oefenen zijn; zo mogelijk geeft de
    verwerkingsverantwoordelijke op afstand toegang tot een beveiligd systeem waarin de betrokkene direct zijn
    gegevens inziet. Het mag geen afbreuk doen aan de rechten van anderen, maar mag er ook niet toe leiden dat de
    betrokkene alle informatie wordt onthouden.
  - Overweging 64: alle redelijke maatregelen om de identiteit te controleren van wie om inzage vraagt; persoonsgegevens
    niet uitsluitend bewaren om op mogelijke verzoeken te kunnen reageren.
- [F] B-001 (Wmo 2015, art. 5.3.2, versie `2026-07-01_0`, officiële repository): op verzoek zo spoedig mogelijk
  inzage in en afschrift van de bescheiden over de betrokkene. Onder de twaalf geweigerd (lid 2); onder de zestien op
  verzoek aan de wettelijk vertegenwoordiger (lid 3); weigeren mag als de persoonlijke levenssfeer van een ander
  geschaad wordt (lid 4). Art. 5.3.3: aan anderen dan de betrokkene alleen met toestemming.
- [A] Eigen lezing: P5 is een scherm dat het recht uit dictum 2 "op afstand" uitvoert (overweging 63). Het vervangt
  geen verzoek per brief of in het portaal, en het hoeft niet meer te tonen dan de bron eist; meer mag, zolang het de
  rechten van de medewerker niet schaadt (punt 80).
- [A] Eigen lezing van overweging 64: een kolom in de audit die alleen bestaat om dit scherm te vullen, is een
  argument tegen zo'n kolom, als het scherm ook zonder kan (ADR-0036).

Spoor 4 las dezelfde bronnen op 2026-12-05 (`docs/context/wmo-aanvraag/bronnen-briefing-e-stap-10.md`, onderdeel 1
en 2). Dit voorstel neemt de vragen daar over en werkt ze uit.

## Wat er al ligt

Alles [F], nagelezen op `main` (`12f6bd4`).

- **De audittabel** (`apps/api/src/database/schema.ts`, `audit/audittrail.ts`): `id`, `tijdstip`, `gemeente`,
  `actor`, `actortype` (`medewerker`, `persoon`, `systeem`, `inlog` of `beheer`), `handeling`, `objecttype`,
  `object_id` en `doel`. Geen rol, geen team, geen kolom voor de persoon. De app-rol mag lezen en toevoegen
  (ADR-0012). Er is geen index op de tabel.
- **De rol is af te leiden uit het doel**, bij een toegestane handeling van een medewerker: `toetsDoel` eist dat het
  doel bij een rol in het token past, en in `DOELEN_PER_ROL` (`domain/rol-doel.ts`) hoort elk doel van een
  medewerker bij precies één rol: `onderzoek`, `besluit voorbereiden`, `persoon koppelen`, `contact vastleggen` en
  `melding ontvangen` bij `consulent`; `termijnen bewaken` en `werk verdelen` bij `teamleider`. Bij een
  **weigering** klopt dat niet: die krijgt het doel van de gevraagde use case, ook als de rol ontbrak (R-005, Q2).
- **Het team** staat niet in de audit. Het team van een melding staat in `melding.team`; geen route verplaatst een
  melding naar een ander team (alleen migratie 0004 zette alle meldingen van toen in het standaardteam).
- **Doelen van vroeger**: regels van vóór ADR-0024 hebben `werkvoorraad bekijken`, `melding inzien`,
  `melding behandelen` of `teamwerkvoorraad bekijken` (ADR-0024, context). De beheerscripts schrijven een doel buiten
  de lijst: `back-up naar …, stand …` en `herstel uit …` (R-005, [Q]).
- **Raadplegen in een lijst en in de zaak zijn niet te onderscheiden**: de werkvoorraad, "Mijn taken" en het inzien
  van een melding schrijven alle drie `raadplegen` op de `melding` met doel `onderzoek`.

### Welke auditregel is naar de persoon te herleiden

Gezocht op elke plek die een auditregel schrijft: de use cases in `apps/api/src/wmo-melding/application/`,
`database/herstel.ts` en `scripts/cluster/back-up.sh`. Een regel noemt alleen `objecttype` en `object_id`; de persoon
volgt uit een andere tabel.

| Objecttype | Waar de persoon staat | Handelingen (zonder `geweigerd` en `bezet`) | Te herleiden? |
| --- | --- | --- | --- |
| `persoon` | `object_id` zelf | `raadplegen` (BRP), `persoon aanmaken`, `koppelen` (systeem); `raadplegen` eigen gegevens (inwoner) | Ja |
| `kennisgeving` | `object_id` is de persoon | `raadplegen`, `kennisgeving instellen` (inwoner); `raadplegen` na een herstel (beheer, besluit B8) | Ja |
| `melding` | `betrokkenheid` (rol `cliënt` of `melder namens`) | `raadplegen` (werkvoorraad, zaak, taken, teamwerkvoorraad, portaal), `oppakken`, `toewijzen`, `toewijzen zonder consulent`, `herverdelen`, `overdragen`, `registreren als melding`, `melding indienen` | Ja, met een join |
| `verslag` | `verslag.melding`, dan `betrokkenheid` | `raadplegen`, `verslag bijwerken`, `verstrekken`, `corrigeren`, `reageren`, `correctie vragen` | Ja, met twee joins |
| `document` | `document.melding`, dan `betrokkenheid` | `toevoegen`, `raadplegen`, `vrijgeven` | Ja, met twee joins |
| `correctieverzoek` | `correctieverzoek.persoon` | `correctie afhandelen` | Ja, met een join |
| `bericht` | `bericht.persoon` | `raadplegen` (inwoner), de uitkomst van de kennisgever (systeem), `voorkeur opnieuw instellen gevraagd` (herstel) | Ja, met een join |
| `contactmoment` | `contactmoment.persoon` (null als anoniem) | `contactmoment vastleggen` (alleen met een persoon) | Ja, met een join |
| `taak` | `taak.melding`, dan `betrokkenheid` | `taak afhandelen` (een overdracht, besluit 6) | Ja, met twee joins |
| `team` | geen | `raadplegen` (mijn teams), `overdragen geweigerd` | Nee: gegevens van medewerkers |
| `inlog` | geen; het ID van de inlog, niet van een persoon | `raadplegen` eigen gegevens zonder persoon (inwoner) | Nee, behalve voor wie nu met die inlog is ingelogd |
| `database` | geen: de hele database van de gemeente | `raadplegen` (back-up), `wijzigen` (herstel) | Niet per persoon; geldt voor iedereen |

Wat dat betekent voor wat de inwoner ziet:

- [F] Bijna elke regel is te herleiden, maar alleen via een join. "De audit verwijst bij een verslag, document of
  correctieverzoek niet naar de persoon" klopt: er is geen kolom. Een query per objecttype lost dat op (ADR-0036).
- [F] Niet te herleiden: een weigering op een ID dat niet bestaat of dat van een ander is; `melding indienen
  geweigerd` (het ID van de poging werd nooit een melding); regels op `team`; regels op `inlog`. Wat niet te
  herleiden is, raakt de gegevens van de inwoner niet, of het is een eigen handeling. [A] De inwoner mist hier niets
  wat de bron eist.
- [F] Een herstel zet de database terug, maar bewaart de auditregels van na de back-up (LES-0009). Een verslag,
  document of bericht dat na de back-up ontstond, is na het herstel weg, en de regels erover wijzen dan naar niets.
  [A] Die regels ziet de inwoner dan niet. Een herstel is zeldzaam; zie Z9.
- [F] Migratie 0005 (persoon en betrokkenheid, 2026-10-20) gaf bestaande meldingen geen betrokkenheid. Regels op
  zo'n melding wijzen naar niemand. [A] Daar horen ook de regels met de oude doelen bij (`melding inzien` en de
  andere drie, tot ADR-0024 op dezelfde dag). Het zijn alleen testgegevens; de inwoner mist er niets mee. Komt er
  toch een oud doel voor bij een melding met een cliënt, dan toont het scherm "overig" (WZ9).
- [F] Alle andere regels van vóór het scherm hebben een doel uit `DOELEN` en zijn te herleiden zoals nieuwe. "Oude
  regels" vragen dus geen eigen aanpak, behalve de doelen van de beheerscripts, die buiten `DOELEN` staan (WZ7, WZ9).

## Wat de inwoner ziet (samengevat)

[P] Bij de voorstellen hieronder. Het lo-fi ontwerp blijft de basis, met twee verschillen: geen team (WZ1) en de
regels per dag samengevat (WZ2).

> **Wie heeft mijn gegevens bekeken?**
>
> Elke keer dat iemand van de gemeente uw gegevens bekijkt of vastlegt, schrijven we op wanneer, in welke rol en
> waarvoor. Namen van medewerkers staan hier niet.
>
> - **18 november 2026** · Consulent Wmo · bekeken, 3 keer · Waarvoor: het onderzoek naar uw situatie · Bij uw
>   melding van 2 november 2026
> - **16 november 2026** · Teamleider · bekeken · Waarvoor: bewaken dat uw melding op tijd wordt behandeld, zonder de
>   inhoud · Bij uw melding van 2 november 2026
> - **2 november 2026** · Automatisch · vastgelegd · Waarvoor: uw melding aan een consulent toewijzen · Bij uw melding
>   van 2 november 2026
> - **2 november 2026** · Automatisch · bekeken · Waarvoor: vaststellen wie u bent, met uw BSN
>
> Wat u zelf in het portaal deed, staat hier niet. De gemeente maakt reservekopieën van alle gegevens; die staan ook
> niet in deze lijst.
>
> Klopt er iets niet? Neem contact op met de gemeente.

## Wat er gebouwd wordt (samengevat)

[P] Bij de voorstellen hieronder:

- Een route `GET /portaal/raadplegingen`, alleen voor de rol `inwoner`, met doel `eigen zaak volgen` (die
  omschrijving noemt de raadplegingen al: "De betrokkene ziet de eigen gegevens en de raadplegingen ervan").
- De API leidt per regel af bij welke persoon hij hoort, welke rol de medewerker had en wat de inwoner te zien
  krijgt. Geen nieuwe kolom in de audit (ADR-0036, optie A); wel een index.
- Elke opvraging schrijft één auditregel `raadplegen` op objecttype `raadplegingen`, met de persoon als object.
- Een scherm in het portaal, `/raadplegingen`, met een link vanuit "Mijn zaken". Een lijst, geen tabel (besluit
  Matthijs, 2026-12-06).
- Een nieuwe regel R-024 (WZ12). Het nummer R-023 is van spoor 9.

## Vragen aan Matthijs

Per vraag de opties, wat elk kost en een voorstel [P]. [F] Besluit Matthijs, 2026-12-07: bij elke vraag het voorstel.

### WZ1: wat ziet de inwoner naast datum en doel?

[F] De bron eist datum en doel (B-019, dictum 2). Meer mag, als het de rechten van de medewerker niet schaadt (punt
80).

| Optie | Wat | Kost | Voor | Tegen |
| --- | --- | --- | --- | --- |
| A | Alleen datum en doel | Het minst | Precies de bron; niets over medewerkers | Het doel zegt al veel over de rol (`onderzoek` is altijd een consulent); "Automatisch" ontbreekt dan |
| B | Datum, doel en rol (consulent, teamleider, automatisch, beheer) | Klein: de rol volgt uit het doel (zie "Wat er al ligt"); geen kolom | De inwoner ziet het verschil tussen een mens en het systeem; past bij P8 | In een gemeente met één teamleider is "Teamleider" tot één persoon te herleiden (Z2) |
| C | B, plus het team van de melding | Middel: een join op `melding.team`; regels zonder melding (persoon, bericht) hebben geen team | Zoals het lo-fi ontwerp | Een team van twee of drie maakt de medewerker herleidbaar; een teamnaam kan veranderen (spoor 9, BH3) en het scherm toont dan de naam van nu |
| D | C, plus de naam | Middel: de naam uit `medewerker` | Het meest transparant | De bron geeft er geen recht op, behalve als het onontbeerlijk is (dictum 2); een gegeven van de medewerker |

**Voorstel: B** [P]. Wie de naam onontbeerlijk vindt, vraagt erom bij de gemeente; die weegt af (punt 80) en dat
blijft buiten het scherm. [A] De inwoner kent zijn consulent meestal al van het contact.

### WZ2: per raadpleging, of per dag samengevat?

[F] De werkvoorraad schrijft een regel per getoonde melding, elke keer dat een consulent hem opent (ADR-0015). Een
consulent die zijn lijst tien keer per dag opent, geeft tien regels voor elke melding in die lijst.

| Optie | Wat | Kost | Voor | Tegen |
| --- | --- | --- | --- | --- |
| A | Elke regel apart, met datum | Het minst | Eén op één met de audit | Lange lijsten met dezelfde regel; "bekeken" tien keer terwijl de consulent alleen een lijst zag |
| B | Elke regel apart, met datum en tijd | Klein | Het meest precies | Een tijdstip maakt de medewerker beter herleidbaar (wie had dienst) en zegt de inwoner weinig |
| C | Per dag samengevat: datum, rol, doel, wat en het aantal keer | Klein: groeperen in de use case | Kort; het aantal laat zien hoe vaak (punt 70) | Wie precies wil weten hoe laat, moet het vragen |

**Voorstel: C** [P], met de datum in Nederlandse tijd. Bij elke regel de melding waar hij bij hoort (de
meldingsdatum, niet het ID), als die er is.

### WZ3: alleen bekijken, of ook vastleggen en wijzigen?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Alleen `raadplegen` | Precies wat de bron noemt | De inwoner ziet niet dat zijn melding werd toegewezen, zijn verslag werd verstrekt of een document toegevoegd |
| B | Alle handelingen, met "bekeken" (bij `raadplegen`) of "vastgelegd" (bij elke andere) | Het lo-fi ontwerp zegt "bekijkt of wijzigt"; art. 15 gaat over verwerkingen, niet alleen raadplegingen [A, eigen lezing] | Een paar handelingen meer in de vertaling |

**Voorstel: B** [P]. Het woord bij een handeling legt Matthijs vast; "vastgelegd" dekt toevoegen, wijzigen,
toewijzen en verstrekken.

### WZ4: geweigerde pogingen en "bezet"?

[F] Een weigering schrijft `<handeling> geweigerd`, een lock die te lang duurde `<handeling> bezet` (ADR-0033). In
beide gevallen kreeg de medewerker niets te zien en veranderde er niets.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Niet tonen | De medewerker zag niets; de rol is bij een weigering niet af te leiden; geen onrust om een verkeerde link | De inwoner ziet minder dan wat er gelogd is |
| B | Tonen als "geprobeerd, geweigerd", zonder rol | Alles wat over hem gelogd is | Een weigering is vaak een vergissing (een oude link, een collega die de zaak net overnam); de inwoner kan er niets mee behalve ongerust worden |
| C | Alleen weigeringen van een medewerker, niet van het systeem of de inwoner zelf | Wie het probeerde, komt in beeld | Als B; en een rol is ook hier niet af te leiden |

**Voorstel: A** [P]. [A] Een geweigerde poging is geen raadpleging: de gegevens zijn niet getoond. De gemeente ziet
de weigeringen in haar eigen audit. [Q] Laten toetsen door de privacy officer (zie onderaan).

### WZ5: de eigen handelingen van de inwoner, en de raadpleging van dit scherm?

[F] Elke raadpleging van persoonsgegevens schrijft een auditregel (harde regel); het scherm zelf dus ook. [F] Elke
keer dat de inwoner "Mijn zaken" opent, komt er een regel per melding bij (`eigen-zaak-inzien.ts`).

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Niet tonen: geen regel met de eigen persoon of de eigen inlog als actor; elke opvraging van het scherm schrijft één regel | De lijst gaat over wat anderen deden; hij groeit niet bij elk bezoek | De lijst is niet alles wat over hem gelogd is |
| B | Alles tonen, ook de eigen | Volledig | De lijst groeit met elk bezoek, ook door het scherm zelf; de inwoner leert er niets van |
| C | De eigen handelingen wel (melden, reageren, plan indienen), het eigen raadplegen niet | Laat zien wat hij zelf indiende | Een grens die de inwoner moet snappen |

**Voorstel: A** [P], met de zin "Wat u zelf in het portaal deed, staat hier niet." De auditregel van het scherm:
`raadplegen`, objecttype `raadplegingen`, object de persoon, doel `eigen zaak volgen`. Eén per opvraging, niet per
getoonde regel. Zonder persoon in de gemeente: een lege lijst en geen auditregel, zoals "Mijn zaken".

### WZ6: de systeemactor?

[F] Drie systeemactoren schrijven regels: `koppelen` (persoon koppelen), `verdelen` (werk verdelen) en
`kennisgever` (kennisgeving sturen) (`portaal.md`, E1).

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Tonen als "Automatisch", met het doel | Art. 15 gaat over verwerkingen, niet alleen over mensen [A, eigen lezing]; de inwoner ziet dat het toewijzen en de e-mail zonder mens gingen | Een paar regels meer per melding |
| B | Niet tonen | Kort | Het koppelen met het BSN en de BRP-bevraging blijven onzichtbaar |

**Voorstel: A** [P].

### WZ7: back-up en herstel?

[F] `back-up.sh` schrijft één regel `raadplegen` op objecttype `database`; `herstel.ts` één regel `wijzigen` op
`database`, en per persoon van wie de voorkeur veranderde een regel op `bericht` en `kennisgeving`. Actortype
`beheer`, doel buiten de lijst.

| Optie | Wat | Kost | Voor | Tegen |
| --- | --- | --- | --- | --- |
| A | Een regel "Beheer" bij elke inwoner, voor elke back-up en elk herstel na zijn eerste regel in de audit | Middel: een tweede query; "na zijn eerste regel" om niet te tonen wat vóór hem gebeurde | Een back-up leest alle gegevens; zo ziet de inwoner dat | Elke inwoner ziet dezelfde regels; zegt weinig over zijn zaak |
| B | Geen regel, wel een vaste zin: "De gemeente maakt reservekopieën van alle gegevens. Die staan niet in deze lijst." | Klein | Eerlijk en kort | Niet per datum |
| C | Niets | Het minst | | De inwoner weet niet dat het gebeurt |

De regels per persoon van een herstel (op `bericht` en `kennisgeving`) zijn wel te herleiden; die tonen we in alle
opties, als "Beheer".

**Voorstel: B** [P] in de PoC. [A] De back-up is één handeling op alle gegevens, geen raadpleging van deze
inwoner in het bijzonder. Als spoor 9 het doel `gegevens veiligstellen` krijgt (BH7), past A beter; dan is het een
kleine stap.

### WZ8: oude auditregels

[F] Het recht geldt ook voor raadplegingen van vóór het scherm (B-019, dictum 1). [F] De regels van nu hebben datum
en doel; de rol volgt uit het doel (WZ1 B). Wat niet te herleiden is, staat in "Wat er al ligt".

| Optie | Wat | Kost | Voor | Tegen |
| --- | --- | --- | --- | --- |
| A | Afleiden bij het lezen, voor oude en nieuwe regels op dezelfde manier; geen kolom (ADR-0036, optie A) | Een query per objecttype en een index | Oud en nieuw gelijk; de audit verandert niet (LES-0014); overweging 64 | De query is groter; een herstel laat regels zonder object achter (Z9) |
| B | Een kolom `persoon` (en `rol`) in de audit voor nieuwe regels; oude regels afleiden | Groot: elke use case (ruim dertig plekken) zoekt de persoon erbij; migratie op `audit`, met een herstel uit een back-up van daarvóór (LES-0014) | Nieuwe regels hangen niet meer aan andere tabellen | Twee manieren naast elkaar; de oude regels blijven toch afgeleid |
| C | Alleen regels vanaf de dag dat het scherm er is | Klein | Eenvoudig | Strijdig met dictum 1 [A, eigen lezing] |

**Voorstel: A** [P]. Zie ADR-0036.

### WZ9: de doelen in gewone taal

[F] Het doel komt uit een gesloten lijst (R-005, `domain/doel.ts`). [P] De teksten hieronder; Matthijs stelt ze vast.
Een unittest bewaakt dat elk doel uit `DOELEN` een tekst heeft, zodat een nieuw doel (zoals die van spoor 9) niet
zonder tekst kan.

| Doel in de audit | Rol (WZ1 B) | Tekst voor de inwoner, na "Waarvoor:" |
| --- | --- | --- |
| `onderzoek` | Consulent Wmo | het onderzoek naar uw situatie |
| `besluit voorbereiden` | Consulent Wmo | een besluit op uw aanvraag voorbereiden |
| `termijnen bewaken` | Teamleider | bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud |
| `werk verdelen` | Teamleider of Automatisch | uw melding aan een consulent toewijzen |
| `persoon koppelen` | Consulent Wmo of Automatisch | vaststellen wie u bent, met uw BSN |
| `contact vastleggen` | Consulent Wmo | uw contact met de gemeente vastleggen |
| `melding ontvangen` | Consulent Wmo | uw melding vastleggen |
| `kennisgeving sturen` | Automatisch | u per e-mail laten weten dat er een bericht voor u klaarstaat |
| `melden` | De persoon die namens u meldde | een melding namens u doen |
| `levering door aanbieder` | (nog geen rol) | uw gegevens aan de zorgaanbieder geven die de voorziening levert |
| `afstemmen met ander domein` | (nog geen rol) | afstemmen met een andere afdeling, met uw toestemming |
| `eigen zaak volgen`, `eigen melding volgen`, `reageren op eigen zaak`, `persoonlijk plan indienen` | Alleen de inwoner zelf | niet getoond (WZ5 A) |
| Oud: `werkvoorraad bekijken`, `melding inzien`, `melding behandelen`, `teamwerkvoorraad bekijken` | | komen niet voor: ze hangen aan meldingen zonder betrokkenheid (zie "Wat er al ligt") |
| Beheer: `back-up naar …`, `herstel uit …` | Beheer | gegevens terugzetten uit een reservekopie (alleen de regels per persoon, WZ7) |
| Een doel dat het scherm niet kent | Zoals de actor | "overig"; een test faalt op elk doel uit `DOELEN` zonder tekst |

Rollen: `Consulent Wmo`, `Teamleider`, `Automatisch` (actortype `systeem`), `Beheer` (actortype `beheer`), en bij een
melding namens "De persoon die namens u meldde" (WZ10).

### WZ10: een melding namens een ander: wie ziet de raadplegingen?

[F] Bij een melding namens zijn er twee personen: de `cliënt` en de `melder namens` (ADR-0024 P3). De melder namens
ziet de inhoud niet (GC-026). Of hij de status mag zien, is open (V1, privacy officer). [F] B-001 art. 5.3.3: aan
anderen dan de betrokkene geen inlichtingen zonder toestemming.

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | De cliënt ziet alle raadplegingen van de zaak, ook dat de melder namens meldde. De melder ziet alleen wat over zijn eigen persoon gaat (koppelen, berichten, kennisgeving), niet de zaak | De zaak is van de cliënt (art. 1.1.1); de melder hoort niets over de zaak (art. 5.3.3, V1 blijft open) | De melder ziet niet dat de zaak bekeken werd |
| B | Beiden zien de raadplegingen van de zaak | De melder is ook betrokken | Vertelt de melder hoe de zaak loopt (wie keek, wanneer); dat beslist V1 eerst |
| C | Alleen de cliënt, en de melder niets | Het eenvoudigst | De melder ziet ook niet wat er met zijn eigen gegevens gebeurde |

**Voorstel: A** [P]. De handeling `melding indienen` door de melder namens toont de cliënt als "De persoon die
namens u meldde", zonder naam.

### WZ11: waar staat het scherm, en wat staat erop?

| Optie | Wat | Voor | Tegen |
| --- | --- | --- | --- |
| A | Eén scherm `/raadplegingen` voor alles over de persoon, nieuwste eerst; bij elke regel de melding als die er is; link vanuit "Mijn zaken" | Ook wat bij geen zaak hoort (koppelen, berichten, contactmoment); één plek | Bij veel zaken een lange lijst |
| B | Per zaak, met "Terug naar mijn zaak" zoals het lo-fi ontwerp | Klein per zaak | Wat bij geen zaak hoort, valt weg of moet apart |

**Voorstel: A** [P], zonder periodefilter: de lijst is per dag samengevat (WZ2) en kort genoeg [A]. Een filter kan
later. Onderaan de zin over wat er niet staat (WZ4, WZ5, WZ7) en "Klopt er iets niet? Neem contact op met de
gemeente." [Q] Waarheen die link gaat, is een vraag voor de gemeente; nu naar de algemene contactpagina, zoals in het
lo-fi ontwerp. De zin over de toezichthouder (art. 15 lid 1 onder f) hoort bij de privacyverklaring van de gemeente
[A]; niet op dit scherm.

### WZ12: R-024, de nieuwe regel

[P] De tekst hieronder komt na het akkoord in `regels.md`. Nu niet (opdracht van spoor 10).

> **R-024 Wie zag mijn gegevens (voorlopig)**
> - Bron: B-019 dictum 1 en 2 en B-020 art. 15 lid 1 [F] voor datum en doel, ook van vóór het scherm; de rol, de
>   samenvatting per dag en wat niet getoond wordt: eigen productregel [P] (WZ1 tot en met WZ10). Doel: `eigen zaak
>   volgen` (R-005). ADR-0036.
> - Een inwoner (rol `inwoner`) ziet de auditregels over de eigen persoon, de eigen meldingen als cliënt en wat
>   daarbij hoort (verslag, document, correctieverzoek, bericht, contactmoment), per dag samengevat met datum, rol,
>   "bekeken" of "vastgelegd", het doel in gewone taal en het aantal keer.
> - Niet getoond: weigeringen en "bezet", de eigen handelingen van de inwoner, de raadplegingen van een melding
>   waarin de inwoner alleen melder namens is, en de back-up en het herstel van de hele database.
> - Nooit: een naam, een ID of het team van een medewerker, een tijdstip.
> - Elke opvraging schrijft één auditregel `raadplegen` op objecttype `raadplegingen`.

Akkoord op de tekst, of wijzigingen?

## Vragen voor anderen (niet voor Matthijs om te beantwoorden)

- [Q] **Privacy officer, leeftijd**: kan een inwoner onder de zestien (of onder de twaalf) in het portaal inloggen
  met DigiD, en ziet hij dan dit scherm? B-001 art. 5.3.2 lid 2 en 3 gaat over "bescheiden"; is deze lijst dat?
  Ziet de wettelijk vertegenwoordiger de raadplegingen? Dit voorstel beantwoordt dat niet. [P] Zolang het open is,
  kent het scherm geen leeftijd: de testinwoners zijn volwassen en de BRP is gesimuleerd. Vóór echte gegevens moet dit
  beslist zijn (Z10).
- [Q] **Privacy officer**: is een geweigerde poging een verwerking van de gegevens van de inwoner (WZ4)? Moeten
  medewerkers weten dat de inwoner hun raadplegingen ziet, als rol en per dag (Z4)?
- [Q] **Privacy officer, de naam**: hoe vraagt een inwoner de naam als die onontbeerlijk is (B-019, dictum 2), en
  wie weegt af? Buiten het scherm.
- [Q] **Archiefcollega, bewaren**: hoe lang blijven auditregels bewaard (onderdeel 2 van
  `bronnen-briefing-e-stap-10.md`; de selectielijst van 2020 was niet te lezen)? [P] Zolang dat open is, toont het
  scherm elke regel die nog in de audit staat; het kent geen eigen termijn en noemt er geen. Wordt er later
  vernietigd volgens het selectiebesluit, dan verdwijnt een regel vanzelf uit de lijst, want de lijst wordt bij elke
  opvraging afgeleid. Art. 15 lid 1 onder d vraagt de bewaartermijn "indien mogelijk"; het scherm zegt er niets over
  tot de termijn vaststaat [A].

## Stappen voor de bouw (stap 2 van spoor 10)

Na akkoord op dit voorstel en ADR-0036 (`besloten`). Eén pull request per stap, in deze volgorde; de volgende pas na de
merge van de vorige. `pnpm controle` groen bij elke stap, `pnpm controle:omgeving` bij stap 2 en 3. Nummers: ADR-0036,
R-024. **De migratie:** het plan reserveert `0027`, maar spoor 9 (`0025`, `0026`) is nog niet gebouwd, en de Migrator
van Kysely weigert een migratie met een lagere naam dan de laatst uitgevoerde. Het nummer wordt bij de bouw gekozen:
het eerstvolgende vrije op `main`. De rij "Migraties" in `plan-vervolg-in-sporen.md` gaat dan mee.

1. **Regel, domein en concept-specificatie.**
   - `docs/context/wmo-melding/regels.md`: R-024 (WZ12), en bij R-005 dat `eigen zaak volgen` ook de raadplegingen
     dekt (de omschrijving zegt dat al).
   - `apps/api/src/wmo-melding/domain/raadpleging.ts` met `raadpleging.test.ts`: de rol uit doel en actortype (WZ1),
     wat getoond wordt (WZ3 tot en met WZ7, WZ10), samenvatten per dag in Nederlandse tijd (WZ2), de tekst per doel
     (WZ9). Zonder framework. Tests: elk doel uit `DOELEN` heeft een tekst; elk doel van een
     medewerker hoort bij precies één rol in `DOELEN_PER_ROL` (anders is de rol niet af te leiden, ADR-0036).
   - De golden cases die Matthijs schrijft uit V-WZ1 tot en met V-WZ5, met hun test (`voorbeeldcasussen-dekking`).
   - `docs/ontwerp/concept-specificaties/wie-zag-mijn-gegevens.feature` en een regel in de README daar; alleen
     Matthijs keurt goed (spelregel 8). Spoor 5 bouwt daarna de DSL, de drivers, de stappen en `tests/scenarios.ts`;
     dit spoor raakt die niet.
     [F] Goedgekeurd op 2026-12-07 en verplaatst op 2026-12-08 (#409); spoor 5 bouwde de DSL, de drivers en de
     stappen op 2026-12-08 (`tests/dsl/raadplegingen.ts`, `tests/stappen/raadplegingen.stappen.ts`).
2. **De route in de API, met de index.**
   - `apps/api/src/database/migraties/<nummer>-index-audit-object.ts` en `migraties/index.ts`: een index op
     `audit (objecttype, object_id)`. Geen kolom; slaagt ook op een database die net uit een back-up is teruggezet
     (LES-0014; een geval in `scripts/ci/test-herstel-schema.sh`).
   - `apps/api/src/wmo-melding/adapters/database/raadplegingen-opslag.ts`: de query per objecttype (tabel hierboven),
     alleen in de database van de eigen gemeente; de melding alleen als de persoon er `cliënt` is (WZ10).
   - `apps/api/src/wmo-melding/application/raadplegingen-bekijken.ts`: rol `inwoner` en doel `eigen zaak volgen`
     (`toetsDoel`), de persoon uit het BSN in het token, de auditregel (WZ5), en een vaste veldenlijst
     `RAADPLEGINGEN_VELDEN` met een test die naam, ID van de medewerker, team en tijdstip uitsluit (ADR-0024,
     aanvulling 2026-12-03).
   - `apps/api/src/wmo-melding/adapters/http/portaal.controller.ts` (`GET /portaal/raadplegingen`) met de
     controllertest; zonder token 401, een medewerker 403.
   - Integratietests: een cliënt, een melder namens, een andere inwoner, een andere gemeente, een weigering die niet
     verschijnt, de eigen regels die niet verschijnen, en een regel op een verslag en een document (de joins).
   - De BFF verandert niet: het portaal zet `/api/portaal/*` al door (`app-soort.ts`).
   - `CLAUDE.md`: de regel met de routes van het portaal. `docs/dreigingsmodel/portaal.md`: de stand van Z1 tot en met
     Z10.
3. **Het scherm in het portaal.**
   - `apps/portaal/src/RaadplegingenScherm.tsx` met `RaadplegingenScherm.test.tsx` (een eigen testbestand; spoor 7
     splitste `App.test.tsx` per scherm), op de bouwstenen van `packages/design-system/`, een lijst en geen tabel.
   - `apps/portaal/src/App.tsx` (de pagina `/raadplegingen`) en `MijnZakenScherm.tsx` (de link);
     `apps/portaal/src/voorbeelden/raadplegingen.ts`.
   - Een eigen bestand in het schermenboek, `tests/schermenboek/portaal/95-raadplegingen.ts`, met de toestanden
     gevuld, leeg en "kon niet worden opgehaald"; de schermen in `docs/ontwerp/schermen/portaal/` (alleen de eigen).
   - Een eigen bestand in de axe-run van het portaal (spelregel 10), telefoon en laptop; `tests/toegankelijkheid/portaal.ts`
     krijgt alleen de verwijzing ernaar.
   - [F] Raakt geen bestand van spoor 5 (`tests/scenarios.ts`, `tests/dsl/`, `tests/stappen/`, de drivers): de
     browserdriver voor dit scherm volgt bij spoor 5, na goedkeuring van de feature.

## Wat andere sporen raakt

- Spoor 9 (beheer): elke beheerwijziging schrijft straks een auditregel op `team`, `teamlid` of `medewerker`. Die
  zijn niet naar een inwoner te herleiden en verschijnen niet. Een nieuw doel (`toegang inrichten`, `gegevens
  veiligstellen`, BH7) heeft een tekst nodig; de test uit stap 1 dwingt dat af. Kiest spoor 9 voor `gegevens
  veiligstellen` bij de back-up, dan wordt WZ7 A goedkoper.
- Spoor 8 (bericht bij een verstrekt verslag): een nieuw bericht en zijn kennisgeving zijn regels op `bericht`; die
  verschijnen vanzelf, als "Automatisch".
- Spoor 5: zie stap 1 en 3.

## Buiten dit voorstel

- Een periodefilter, of de lijst als download (art. 15 lid 3, een kopie). Kan later.
- De naam van de medewerker op verzoek, en het formele inzageverzoek (R-018, [Q]).
- Bewaartermijnen en vernietigen (archiefcollega).
- Integriteit van de audit tegen de beheerrol (M6 in `werkvoorraad.md`): na de PoC.
