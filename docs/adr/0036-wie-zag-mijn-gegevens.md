# ADR-0036: Wie zag mijn gegevens: de raadplegingen afleiden uit de audit, zonder nieuwe kolom

- Status: besloten
- Datum: 2026-12-06
- Beslisser: Matthijs, 2026-12-07 ("WZ1 t/m WZ12 alle voorstellen akkoord"; WZ8 is optie A van dit ADR). Het
  voorstel staat in `docs/ontwerp/plan-wie-zag-mijn-gegevens.md`.

## Context

De inwoner moet kunnen zien wanneer en waarvoor zijn gegevens zijn geraadpleegd: stap 10 van de walking skeleton,
scherm P5 (`flows-walking-skeleton.md`, voorstel). [F] De bron: B-019 (HvJ EU C-579/21), dictum 2: recht op de datums
en doeleinden van de raadplegingen, niet op de identiteit van de medewerkers, tenzij onontbeerlijk; dictum 1: ook voor
verwerkingen van vóór het verzoek. B-020 art. 15 lid 1 en overweging 63: zo mogelijk op afstand, in een beveiligd
systeem. Gelezen op 2026-12-06.

[F] De audit heeft per regel `tijdstip`, `actor`, `actortype`, `handeling`, `objecttype`, `object_id` en `doel`
(ADR-0012, ADR-0015, ADR-0024, ADR-0025). Datum en doel zijn er dus voor elke regel, ook de oude. Er is geen kolom
voor de persoon, de rol of het team, en geen index op de tabel. Of een regel over een inwoner gaat, volgt uit een
andere tabel: `betrokkenheid` bij een melding, `verslag.melding` en `document.melding` daarachter, `persoon` bij een
correctieverzoek, bericht en contactmoment (de inventaris per objecttype staat in het voorstel).

[F] Bij een toegestane handeling van een medewerker volgt de rol uit het doel: `toetsDoel` eist dat het doel bij een
rol in het token past, en elk doel van een medewerker staat bij precies één rol in `DOELEN_PER_ROL`. Bij een weigering
niet: die krijgt het doel van de gevraagde use case (R-005, Q2).

[A] Eigen lezing van B-020 overweging 64 ("niet uitsluitend bewaren om op eventuele verzoeken te kunnen reageren"):
gegevens die alleen voor dit scherm in de audit komen, moeten een reden hebben.

## Opties

### Optie A: afleiden bij het lezen, geen kolom
- Voor: oude en nieuwe regels gaan op dezelfde manier; het recht geldt ook voor de oude (dictum 1). [F]
- Voor: de audit verandert niet. Geen migratie op de kolommen van `audit`, dus geen risico voor het herstel met
  bewaarde auditregels (LES-0014). Alleen een index op `(objecttype, object_id)`. [F]
- Voor: geen use case verandert; geen gegeven over de medewerker (rol, team) erbij in de audit. [F]
- Tegen: een query met een tak per objecttype; een nieuw objecttype moet erbij, anders verschijnt het niet. Een test
  per objecttype vangt dat. [P]
- Tegen: na een herstel wijzen auditregels over een verslag, document of bericht dat na de back-up ontstond naar
  niets; die verschijnen dan niet. [F] Zeldzaam [A].
- Tegen: de afleiding van de rol rust op de regel "één doel, één rol" voor medewerkers. Een nieuw doel bij twee rollen
  breekt die; een unittest bewaakt het. [P]

### Optie B: kolommen `persoon` en `rol` in de audit voor nieuwe regels
- Voor: een nieuwe regel hangt niet aan andere tabellen; een herstel laat hem niet los. [P]
- Tegen: elke use case die een regel schrijft (ruim dertig plekken) moet de persoon erbij zoeken, ook als hij die nu
  niet kent (de werkvoorraad, een document). [F]
- Tegen: een migratie op `audit` met een herstel uit een back-up van daarvóór (LES-0014). [F]
- Tegen: de oude regels hebben de kolommen niet; die blijven afgeleid. Twee manieren naast elkaar. [F]
- Tegen: de rol in de audit is een gegeven over de medewerker dat er alleen voor dit scherm in komt (overweging 64). [A]

### Optie C: een eigen tabel `audit_persoon (audit, persoon)`, gevuld in dezelfde transactie of door een trigger
- Voor: de audit zelf verandert niet; zoeken per persoon gaat snel. [P]
- Tegen: dezelfde kosten als B voor elke use case, of een trigger met de afleiding van A in SQL; de oude regels toch
  afgeleid; het herstel moet ook deze tabel bewaren zoals de audit (LES-0009). [P]

## Besluit

**Optie A** (besloten 2026-12-07). De API leidt bij elke opvraging af welke auditregels over de inwoner gaan, welke rol de
medewerker had en wat er getoond wordt (R-024 in het voorstel). Geen kolom en geen tabel erbij; wel een index op
`audit (objecttype, object_id)`. Het nummer van die migratie wordt bij de bouw gekozen.

- De afleiding staat in de domeinlaag (`domain/raadpleging.ts`) en in één adapter; een unittest eist dat elk doel uit
  `DOELEN` een tekst heeft, en dat elk doel van een medewerker bij precies één rol hoort.
- De API geeft nooit `actor`, een naam, een team of een tijdstip terug; een vaste veldenlijst met test (ADR-0024,
  aanvulling 2026-12-03).
- Elke opvraging schrijft één auditregel `raadplegen` op objecttype `raadplegingen`, met de persoon als object en
  doel `eigen zaak volgen`.

## Gevolgen

- Positief:
  - De inwoner ziet ook de raadplegingen van vóór het scherm. [P]
  - Geen use case en geen bestaande auditregel verandert. [P]
- Negatief:
  - Een nieuw objecttype in de audit verschijnt niet vanzelf: wie er een toevoegt, breidt de adapter uit, of zegt
    waarom het niet over een inwoner gaat. [P]
  - Na een herstel ziet de inwoner regels over objecten van na de back-up niet (Z9 in `docs/dreigingsmodel/portaal.md`).
    [F]/[A]
  - De werkvoorraad, "Mijn taken" en de zaak schrijven dezelfde regel (`raadplegen` op `melding`, doel `onderzoek`); de
    inwoner ziet het verschil tussen "in een lijst gezien" en "de zaak geopend" niet. Dat kan alleen voor nieuwe regels
    worden opgelost, met een andere handeling; niet in dit ADR. [F]
- Omkeerbaarheid: hoog. Van A naar B of C kan later, voor nieuwe regels; de afleiding blijft dan voor de oude nodig.
  De index kan weg zonder gevolgen voor de gegevens. [P]

## Aanvulling bij de bouw (fase B van stap 8): de aanvraag en de beschikking

- Bijgeschreven op 2026-12-30 (#466 punt 2). ADR-0037 kondigde deze aanvulling aan; de code doet het al sinds fase B. [F]
- De adapter kent ook de objecttypes `aanvraag` en `beschikking`. Bij allebei is het object de aanvraag; die hoort bij een melding, en dus bij
  de cliënt. [F]
- Twee rollen erbij, `toetser` en `besluitvormer`, afgeleid uit de doelen `besluit toetsen` en `besluit nemen` (R-024). [F]

## Aanvulling bij de bouw (C6, 2026-12-12): de verstrekking aan de aanbieder

- De adapter kent nu ook de objecttypes `toewijzing` en `uitgaand bericht` (ADR-0038): beide horen via de aanvraag bij
  een melding, en dus bij de cliënt. [F]
- Een derde waarde naast "bekeken" en "vastgelegd": `verstrekt`, bij de handeling `verstrekken aan aanbieder` (alleen
  geschreven als de keten het bericht aannam). Alleen bij die waarde geeft de API een zevende veld `aanbieder`, de naam
  van de organisatie; de vaste lijst van zes velden blijft voor elke andere regel gelden, met een test voor beide. [P]
- De ontvanger noemen volgt uit B-020 art. 15 lid 1 onder c (de ontvangers aan wie de gegevens zijn verstrekt) [F];
  een aanbieder is geen medewerker, dus de regel "nooit een naam van een medewerker" blijft overeind. [P]
- Een mislukte poging (`... mislukt`) wordt niet getoond: er ging niets naar de aanbieder. [P]
- Het begin van een poging (`... begonnen`, sinds AUD-044, ADR-0044) ook niet. Bleef de uitkomst onbekend, dan biedt de verzender het bericht
  opnieuw aan tot het is aangenomen, en dan staat de verstrekking er. [P]

## Aanvulling 2026-12-29: ook bijzondere bijstand, met een bron per domein

Akkoord van Matthijs op 2026-12-29 ("Ja, dezelfde lijst, en bouwen"), op het plan voor vraag P7 van inkomen.

- **Eén lijst voor de inwoner** [P]. De regels van bijzondere bijstand staan tussen die van de Wmo, per dag samengevat. De inwoner hoeft niet te weten welke afdeling wat doet. Nadeel: wie meekijkt, ziet ook dat er
  een aanvraag voor bijstand is.
- **Het samenvatten is gedeeld, het lezen niet** [P]. `apps/api/src/raadplegingen/` maakt van auditregels een lijst. Elk domein levert de eigen regels aan, zoals bij de berichten in het portaal. Zo blijft het kiezen van
  wat over de inwoner gaat in het domein zelf, en leest de Wmo niets van Inkomen (ADR-0050).
- Alleen bij bijzondere bijstand geeft de API een veld extra: `bijstandsaanvraagdatum`, de dag van ontvangst. Er komen vier rollen bij. [P]
- **Alles of niets** [P]. Kan één domein niet lezen, dan geeft de API een fout en geen halve lijst. Nadeel: een storing bij Inkomen raakt ook wie alleen een Wmo-melding heeft.
- Elk domein schrijft een eigen auditregel over het kijken. Inkomen doet dat alleen als er iets te tonen is. [P]
- "Wie een objecttype toevoegt, breidt de adapter uit" is voor Inkomen nu een test: `raadplegingen-opslag.test.ts` eist dat elk objecttype in de lijst staat, of met een reden erbuiten. De integratietests vergelijken
  daarnaast elke auditregel die ze maken met wat de inwoner te zien krijgt. [F]
- Afgewezen: een aparte lijst bij de aanvraag zelf. Dan moet de inwoner op twee plekken kijken, en mist wie er één vergeet de helft. [P]
- Jeugd blijft erbuiten: eerst moet duidelijk zijn wat een ouder mag zien van raadplegingen over een kind. [Q] Sinds 2026-12-30 staat jeugdhulp erin; zie de aanvulling hieronder.

## Aanvulling 2026-12-30: ook jeugdhulp, alleen bij de eigen aanvragen van de ouder

Akkoord van Matthijs op 2026-12-30 ("Ja, alleen eigen aanvragen, en bouwen"), op het plan voor vraag 7 van jeugd. Wie wat mag zien, staat in ADR-0043, aanvulling van dezelfde dag.

- **Dezelfde lijst** [P]. De regels van jeugdhulp staan tussen die van de Wmo en bijzondere bijstand, met de voornaam van het kind en de dag van ontvangst. Nadeel: wie meekijkt, ziet dat er jeugdhulp is aangevraagd en voor
  welk kind. Dat staat ook al op "Mijn zaken".
- **Alleen aanvragen die de ouder zelf deed** [P], zolang hij nu voor het kind mag handelen. De andere ouder met gezag, een kind vanaf twaalf en het kind zelf zien niets.
- Alleen bij jeugdhulp geeft de API twee velden extra: `jeugdaanvraagdatum` en `voornaam`. Er komen drie rollen bij. [P]
- **"Alles of niets" geldt voor een storing, niet voor het gezag** [P]. Kan Jeugd de database niet lezen, dan komt er een fout en geen lijst. Zwijgt de gezagsbron, of mag de ouder niet handelen, dan ontbreekt Jeugd zonder
  melding en staat de rest er gewoon. Een melding zou zeggen dat er een zaak is. Daarom zegt een vaste zin aan iedereen welke aanvragen er niet in staan.
- `verstrekken aan aanbieder tegengehouden` wordt niet getoond: er is niets verstrekt. `intrekkingsbrief openen` heet "bekeken". [P]
- Wat de consulent vastlegt, is alleen een aantal: dat het om een gesprek met de andere ouder of om een blokkade gaat, staat er niet. [P]
- De auditregels op het kind zelf (opzoeken in de BRP, personen koppelen) staan niet in de lijst van de ouder. Ze noemen geen aanvraag, en kunnen door de andere ouder of een ander domein zijn ontstaan. [P]
- **Hersteld** [F]: logde een kind zelf in, dan stond in zijn lijst "Overig, bekeken, een aanvraag voor een kind volgen". De audit zet het openen van de kinderen door een ouder op de persoon van het kind. Een regel van een
  ouder over jeugdhulp komt nu in niemands lijst.
- Een test eist dat elk objecttype van Jeugd in de lijst staat, of met een reden erbuiten, zoals bij Inkomen (`jeugd/adapters/database/raadplegingen-opslag.test.ts`). [F]
- Afgewezen: ook de andere ouder met gezag laten meelezen. Hij ziet nu nergens dat er een aanvraag is (R-040), en deze lijst is niet de plek om dat te veranderen. [P]
- [Q] Privacyfunctionaris, vóór gebruik met echte gegevens: is deze vorm goed, en hoe krijgen de andere ouder en een kind vanaf twaalf hun inzage (vraag 7 in `docs/ontwerp/plan-jeugd-als-tweede-domein.md`)?
