# ADR-0043: De bevoegdheid om voor een kind te handelen

- Status: besloten
- Datum: 2026-12-22
- Beslisser: Matthijs (akkoord op 2026-12-22). Dit ADR zegt hoe JB4, JB5, JB6 en het deel over `namens` van JB7 uit
  `docs/ontwerp/plan-jeugd-als-tweede-domein.md` werken.

## Context

Bij Jeugd handelt een ouder voor een kind. Het platform kent nu alleen "de persoon in het token is de cliënt" (R-007, R-008).
R-039 en R-040 zeggen wat er moet gelden.

- [F] De BRP API geeft per kind één van zes antwoorden, en kan ook antwoorden over welke kinderen een volwassene gezag heeft
  (B-067). De poort `Brp` in `personen/application/brp.ts` geeft geen gezag, ouders of kinderen.
- [F] Er bestaat een voorziening om wettelijk te vertegenwoordigen met de eigen DigiD; begin 2026 was die een pilot (B-068).
  [Q] Of ze nu beschikbaar is, is niet bevestigd.
- [F] Een sessie van de BFF duurt langer dan één handeling (ADR-0018). Gezag kan in die tijd veranderen.
- [F] `audit` heeft geen "namens wie". Een herstel uit een oudere back-up bewaart de auditregels van daarna; een migratie op
  `audit` is daar eerder op stukgelopen (LES-0014).
- [F] Een BSN mag niet in een URL, een log of een auditregel (`.claude/rules/security.md`).

## Opties

### 1. Wanneer vragen we het gezag op?

#### Optie 1A: bij elke handeling, via een poort `Gezagsbron`
- Voor: een verandering werkt bij het volgende verzoek, ook voor mail, download en verzending. [P]
- Tegen: een extra bevraging per handeling, en zonder bron kan een ouder niets. [F]

#### Optie 1B: bij het inloggen, en bewaren in de sessie
- Voor: één bevraging. [F]
- Tegen: wie het gezag verliest, houdt toegang tot het einde van de sessie. Mail en verzending hebben geen sessie. [F]

#### Optie 1C: een machtiging opslaan met een geldigheidsduur
- Voor: werkt ook als de bron even stil is. [P]
- Tegen: elke duur is een gok, en in die tijd geeft het systeem een zekerheid die er niet is. [P]

### 2. Hoe kiest de ouder een kind zonder BSN in de URL?

#### Optie 2A: een sleutel die de server uitrekent
De lijst met kinderen geeft per kind een sleutel: een HMAC over gemeente, ouder en kind, met een geheim van de API. Bij het
aanvragen vraagt de API de gezagsbron opnieuw en zoekt het kind waarvan de sleutel klopt.
- Voor: niets opslaan voordat er een aanvraag is, en de verse toets zit er vanzelf in. [P]
- Voor: de sleutel zegt niets, en werkt niet voor een andere ouder. [P]
- Tegen: een geheim erbij in elke omgeving. Zonder geheim is een hash over een BSN na te rekenen, dus het moet er zijn. [F]

#### Optie 2B: het kind meteen als persoon opslaan en zijn ID geven
- Voor: geen geheim. [P]
- Tegen: legt gegevens vast van een kind voor wie nog niemand iets vroeg. [F] B-020 art. 5 lid 1 onder c

### 3. Hoe leggen we "namens wie" vast?

#### Optie 3A: een kolom `namens` in `audit`, leeg toegestaan
- Voor: één gebeurtenis, één regel; te vragen op kind. [P]
- Voor: [F] een proef op 2026-12-22 met deze kolom als extra migratie: `scripts/ci/test-herstel-schema.sh` slaagt, ook voor een
  back-up van vóór de kolom en van vóór migratie 0006, en een waarde in `namens` van na de back-up staat er na het herstel nog.
- Tegen: verandert de tabel waar het herstel het gevoeligst voor is. [F]

#### Optie 3B: een zijtabel naast `audit`
- Voor: `audit` blijft zoals hij is. [F]
- Tegen: twee rijen voor één gebeurtenis, en het herstel moet beide apart bewaren. [P]

### 4. Wat doet een medewerker als de bron achterloopt?

#### Optie 4A: alleen strenger, met een blokkade
- Voor: een vergissing sluit een ouder buiten maar laat nooit een onbevoegde binnen. [P]
- Tegen: een ouder die wel gezag heeft maar bij wie de bron "niet te bepalen" zegt, komt niet in het portaal. [F] Dat was 16%
  volgens B-067; de route aan de balie is niet gebouwd.

#### Optie 4B: ook ruimer, met bewijs van de ouder
- Voor: helpt juist die groep. [P]
- Tegen: vraagt regels over welk bewijs volstaat, hoe lang en wie het beoordeelt. Die bronnen zijn er niet. [Q]

## Besluit

**Besloten: 1A, 2A, 3A en 4A.**

- De poort `Gezagsbron` staat in `personen` en geeft alleen het antwoord van de bron. Wat dat betekent (R-039, R-040), staat in
  `jeugd/domain/`. De nagebootste bron kent de zes antwoorden en "niet bereikbaar", en is per test in te stellen.
- Elke use case voor een ouder begint met dezelfde toets. Een test loopt alle routes onder `/portaal/jeugd` langs met een ouder
  zonder gezag.
- De bevraging gebeurt vlak vóór de transactie, zodat niemand op een lock wacht zolang de bron nadenkt. Ze heeft een korte
  tijdslimiet; te laat telt als "niet bereikbaar". Na de lock toetst de use case de blokkade en de stand van de zaak. [A] Dat het gezag
  in die fractie van een seconde verandert, accepteren we.
- `namens` bevat het interne ID van het kind. Bij de Wmo blijft het leeg. Een poging waarbij het kind niet in de administratie
  staat, krijgt een auditregel zonder `namens`.
- Een antwoord aan de ouder zegt nooit waarom iets niet mag.

## Gevolgen

- Positief: geen toegang op grond van oud bewijs, ook niet voor mail en ketenbericht.
- Positief: overstappen op de echte BRP of op de bevoegdheidsverklaringsdienst raakt één adapter.
- Negatief: ligt de bron stil, dan ligt het portaal voor Jeugd stil. De werkplek van de consulent niet.
- Negatief: elke bevraging is zelf een verwerking van gegevens over het gezin, met een auditregel. J3 meet hoeveel het er zijn.
- Omkeerbaarheid: 1A en 2A goed, het is code. De kolom `namens` gaat er niet meer uit zodra er waarden in staan: de audit groeit
  alleen.

## Uitgewerkt in J2 (2026-12-22)

- Optie 3A: de kolom in migratie 0043 en `namens` in `AuditRegel`. Terugdraaien weigert zodra er een waarde in staat. De rol
  `vernietiger_<gemeente>` leest de kolom niet. `scripts/ci/test-herstel-schema.sh` schrijft een regel met `namens` na de
  back-up en toetst dat ze er na het herstel nog staat.
- De poort `Gezagsbron` komt in J3, samen met de eerste route die haar gebruikt.

## Uitgewerkt in J3 (2026-12-22)

- Optie 1A: de poort in `personen/application/gezagsbron.ts`, met een tijdslimiet van twee seconden. De nagebootste bron leest het
  gezag uit de testset; een rij in `nagebootste_gezagsbron_aanwijzing` (alleen de beheerrol schrijft) laat haar per kind iets anders
  zeggen of zwijgen. Zonder `GEZAGSBRON=nagebootst` start de API niet, en er is geen waarde die de toets uitzet.
- Optie 2A: `KINDSLEUTEL_GEHEIM`, minstens 32 tekens, alleen voor de API. Een nieuw geheim maakt alleen openstaande formulieren
  ongeldig: de sleutel wordt nergens bewaard.
- Hoeveel bevragingen: de kinderen tonen is één vraag over de ouder, plus één per kind voor wie die ouder eerder aanvroeg en dat
  de bron nu niet noemt. Aanvragen toetst opnieuw. De lijst met eigen aanvragen (ook op Mijn zaken) is één vraag per kind
  met een aanvraag; wie niets aanvroeg, geeft geen vraag.
- Gemeten op een lokale database, 300 keer per geval, zonder netwerk: een geweigerde ouder krijgt op een bestaand nummer in
  2,3 ms (mediaan) antwoord en op een onbekend nummer in 1,4 ms. Het antwoord is gelijk, de tijd niet (dreigingsmodel, "Wat blijft
  over").

## Uitgewerkt in J5 (2026-12-22)

- De blokkade is een rij in `jeugdblokkade`, en opheffen is een nieuwe rij (migratie 0047). De toets leest haar vóór het antwoord van de
  bron, bij elk verzoek, dus ze werkt meteen: ook voor een lijst die al open stond en voor een download.
- Gezamenlijk gezag: beide ouders zijn bevoegd om aan te vragen. De ene ziet de aanvraag van de andere niet.
- Of een uitkomst over de andere ouder nodig is, volgt uit het laatste echte antwoord van de bron. Een storing daarna verandert dat niet.
- De bevoegdheid van een medewerker staat hier los van: die volgt uit de toewijzing (ADR-0042). Zwijgt de bron, dan werkt de werkplek door.

## Aanvulling: gezag in onderzoek (2026-12-22)

- Status: besloten. Akkoord van Matthijs op 2026-12-22.
- [F] De BRP API geeft gezag dat in onderzoek is sinds versie 2.6.0 niet meer als "niet te bepalen", maar als het gezag zelf met een
  aanduiding (B-071). Wie de aanduiding niet leest, laat een ouder toe op gezag dat ter discussie staat.
- Besluit: gezag in onderzoek is twijfel, dus dicht, wat het antwoord ook is (R-039, stap 4). `GezagOverKind` heeft daarvoor
  `inOnderzoek`; `jeugdbevoegdheid` onthoudt het, met een check dat er dan nooit `bevoegd` staat (migratie 0051).
- De ouder krijgt hetzelfde antwoord als altijd. De consulent en de jeugdbesluitvormer zien dat het gezag in onderzoek is.
- Gevolg [P]: een ouder die wel gezag heeft, kan tijdens een onderzoek niets in het portaal. De route aan de balie is niet gebouwd.
- [F] De BRP API noemt bij elk gezag ook wie het heeft (B-072); het gezagsveld op de persoonslijst geeft alleen de soort. Onze poort vraagt personen, dus
  ze past alleen op de API.
- Grens [P]: verandert het gezag, dan merkt het systeem dat pas bij de volgende handeling. Het krijgt geen bericht uit de BRP.

## Uitgewerkt na issue 545 (2026-12-23)

- [F] De verzender van Jeugd schreef bij een bericht dat niet weg mocht alleen een auditregel als er een nieuwe taak kwam. Nagespeeld over
  een etmaal: 24 bevragingen zonder gezag en 288 bij een bron die zwijgt, met elk één auditregel.
- Besluit (Matthijs, 2026-12-23): elke toets een auditregel, zoals dit ADR al zei. De rij in `jeugdbevoegdheid` is daarvoor niet genoeg: het
  herstel bewaart alleen de auditregels van na de back-up, die rijen niet.
- [F] De regel heet `verstrekken aan aanbieder tegengehouden`, op het bericht, zonder `namens`: de verzender handelt voor niemand. Mag het
  bericht weg, dan is de auditregel van de poging genoeg.
- [F] De wachttijden bleven gelijk: een uur zonder gezag, vijf minuten als de bron zwijgt. Dat is hoogstens 24 of 288 regels per bericht
  per etmaal.

## Aanvulling: een blokkade na een herstel (2026-12-23)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 (AUD-005; ADR-0021, aanvulling van dezelfde dag).
- [F] Zonder deze aanvulling verdween een blokkade van na de back-up bij een herstel, terwijl de bron nog achterliep: de ouder zag de
  aanvraag weer en was bevoegd bij het vaststellen. Een opgeheven blokkade stond er weer.
- Besluit: het herstel zet elke vastlegging in `jeugdblokkade` van na de back-up terug, met dezelfde reden, medewerker en datum. Het
  hoogste nummer geldt, zoals altijd; een opheffing blijft dus ook staan. Per rij een auditregel.
- De blokkade hoort bij de ouder en het kind. Kent de back-up de aanvraag niet waar ze is vastgelegd, dan hangt het herstel haar aan de
  laatste andere aanvraag van dezelfde ouder voor hetzelfde kind. Is die er niet, dan weigert het herstel, tot de beheerder bevestigt
  dat ze vervalt. Doet de ouder daarna opnieuw een aanvraag, dan beslist de bron.

## Aanvulling: de brief met een besluit (2026-12-23)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 (AUD-004; ADR-0031, aanvulling van dezelfde dag).
- Besluit: `brief openen` is een handeling waarbij het gezag opnieuw wordt getoetst, zoals mailen en verzenden. Tussen vaststellen en
  versturen kunnen dagen zitten. Is de ouder niet bevoegd, geblokkeerd of zwijgt de bron, dan is er geen brief, met een taak zoals bij R-039.
- De dag van versturen vastleggen toetst het gezag niet opnieuw: de brief is dan al weg, en de toewijzing toetst zelf vlak voor elke poging.
- Gevolg: is het gezag voorgoed weg, dan blijft het vastgestelde besluit liggen. De route daarvoor hoort bij AUD-003. Voor een kind dat
  twaalf is geworden, geldt de aanvulling hieronder.

## Aanvulling: beslissen na de twaalfde verjaardag (2026-12-23)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 (AUD-002; het beslisdocument over vastgelopen zaken).
- [F] Tot nu toe weigerde het vaststellen zodra het kind twaalf was, en de brief en het bericht aan de aanbieder ook. De consulent kreeg
  een taak, maar geen enkele handeling hielp: de aanvraag bleef zonder besluit, ook na de uiterste beslisdatum.
- [F] De wet kent hier geen grens bij twaalf. Een minderjarige staat onder gezag, en wie het gezag heeft, vertegenwoordigt hem (B-057, BW art.
  1:245 en 1:253i). De grens in het portaal is onze eigen keuze (JB6), omdat een kind vanaf twaalf ook zelf rechten heeft (B-058, UAVG
  art. 5 lid 4) en het portaal die nog niet aankan.
- Besluit: er zijn twee toetsen in `jeugd/domain/bevoegdheid.ts`.
  - `toetsBevoegdheid` geldt voor wat de ouder in het portaal doet en voor de mail die daarheen wijst. Vanaf twaalf is het antwoord nee, zoals
    het was.
  - `toetsGezag` geldt voor vaststellen, de brief openen en de toewijzing verzenden. De leeftijd telt niet; de blokkade, de bron die zwijgt,
    gezag in onderzoek en het antwoord van de bron wel.
- Het besluit gaat naar de ouder met gezag, per post, ook als die instemde met het portaal: daar kan hij het niet meer lezen. De leeftijd op de
  dag van vaststellen beslist. Is de geboortedatum niet bekend, dan ook per post.
- De taak `kind twaalf geworden` vraagt de consulent de aanvraag met het kind en de ouder te bespreken. Dat is een aanwijzing, geen eis aan het
  vaststellen: er is geen bron die zegt hoe het moet. [F] Voor de hulp zelf vraagt de hulpverlener vanaf twaalf ook de toestemming van het
  kind (B-024 art. 7.3.4); dat valt buiten dit systeem.
- Gevolg: de verzender en de brief lezen de geboortedatum niet meer; dat zijn minder persoonsgegevens. Het datamodel verandert niet.
- Open:
  - [Q] Jurist: krijgt een kind vanaf twaalf het besluit ook zelf, en moet de gemeente het horen?
  - [Q] Een besluit dat vlak voor de verjaardag in het portaal kwam, ziet de ouder daarna niet meer terwijl de bezwaartermijn loopt
    (AUD-029).

## Aanvulling: wie zag de gegevens (2026-12-30)

- Status: besloten. Akkoord van Matthijs op 2026-12-30 ("Ja, alleen eigen aanvragen, en bouwen"; vraag 7 in het plan van Jeugd; ADR-0036, aanvulling van dezelfde dag).
- [F] Een kind onder de twaalf oefent zijn AVG-rechten uit via wie het vertegenwoordigt (B-058, UAVG art. 5 lid 4). Wie dat is, volgt uit het gezag (B-057, BW art. 1:245).
- Besluit: "Wie zag mijn gegevens" openen is een handeling waarbij het gezag opnieuw wordt getoetst, met `toetsBevoegdheid`, net als bij de zaak zelf. [P]
  - Eén toets per kind waarvoor deze ouder zelf jeugdhulp aanvroeg, buiten de transactie. Deed hij geen aanvraag, dan wordt de bron niet bevraagd.
  - Elke toets geeft een vaststelling (handeling `raadplegen`, zonder aanvraag) en een auditregel op `jeugdraadplegingen` `namens` het kind: `raadplegen`, of `raadplegen geweigerd`.
  - Bij elk ander antwoord dan bevoegd blijven de regels weg, zonder reden (JG-I1). Ook als de bron zwijgt.
- Nadelen:
  - Een ouder die de aanvraag deed, ziet hoe vaak en wanneer de gemeente in de zaak keek. Loopt er een zorg over de veiligheid van het kind, dan kan dat iets verraden. De consulent kan alleen een blokkade zetten, en die sluit
    de hele zaak voor de ouder. Alleen de lijst dichtzetten kan niet. [Q] Privacyfunctionaris.
  - Onder de lijst staat één vaste zin, voor iedereen gelijk. Wie geen gezag meer heeft, leest dus niet waarom zijn aanvraag ontbreekt.
  - Elk openen bevraagt de bron over elk kind met een aanvraag. Dat is een bevraging over een gezin, en ze staat in de audit.

## Aanvulling: het gezag als er geen aanvrager is (2027-01-02)

- Status: besloten. Akkoord van Matthijs op 2027-01-02 (ADR-0058 en ADR-0059).
- [F] Tot nu toe was de vraag altijd: mag deze ouder nu voor dit kind handelen? Na een verwijzing of bij spoed is er geen ouder die aanvroeg. De poort kan de
  vraag andersom al stellen: wie heeft het gezag over dit kind (`gezagOver`)?
- Besluit: bij een zaak zonder aanvrager is de vraag **wie de brief krijgt**. Dat is iedereen die volgens de bron op dat moment het ouderlijk gezag heeft, bij
  `eenhoofdig ouderlijk gezag` één ouder en bij `gezamenlijk ouderlijk gezag` beide. [P]
  - Elk ander antwoord, gezag in onderzoek en een bron die zwijgt, tellen als niet vastgesteld: dan is er geen brief en geen besluit.
  - Een blokkade geldt voor deze ouder en dit kind, wat de weg van de zaak ook is. Geldt er een, dan gaat de brief niet vanzelf: de consulent krijgt een taak.
  - De leeftijd telt niet: dit zijn handelingen van de gemeente, zoals in de aanvulling van 2026-12-23.
- Opgevraagd wordt pas als de consulent de zaak behandelt, en opnieuw bij vaststellen, bij het openen van de brieven en vlak voor een bericht met een ouder erin. Elke
  bevraging geeft een vaststelling en een auditregel, zoals altijd. De vaststelling noemt dan het kind en wie het gezag heeft, zonder een ouder die iets vroeg.
- **Eén uitzondering:** de tijdelijke toewijzing bij spoed mag weg zonder dat het gezag vaststaat, met een verplichte reden en een taak (ADR-0059). Het besluit niet.
- Nadeel: bij gezamenlijk gezag dat de bron verkeerd heeft, gaat er een brief naar iemand die hem niet hoort te krijgen. De blokkade helpt alleen als de gemeente het weet.
- [Q] Privacyfunctionaris: mag de gemeente het gezag opvragen na een verzoek van een aanbieder?

## Open punten

- [Q] Mag een gemeente het gezag bevragen voordat er een aanvraag is? Privacy officer (vraag 2 in het plan).
- [Q] Welk betrouwbaarheidsniveau van DigiD hoort bij Jeugd? De PoC simuleert DigiD.
- [Q] Bewijst de nagebootste bron genoeg? Ze bewijst onze verwerking van de antwoorden, niet dat de BRP juist of op tijd is.
