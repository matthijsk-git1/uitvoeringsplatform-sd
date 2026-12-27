# ADR-0049: Inkomen: de betaalopdracht, het betaaljournaal en herstel

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord op 2026-12-24). Dit ADR werkt IB7 uit `docs/ontwerp/plan-bijzondere-bijstand.md` uit. Het is geen besluit
  om te bouwen, en er gaat niets naar een echt financieel systeem.

## Context

Een toekenning moet één keer tot een betaling leiden (R-069). Twee dingen kunnen dat verstoren: een antwoord dat niet aankomt, en een herstel uit een back-up.

- [F] Het verzendproces noemt een time-out een transportfout en biedt het bericht later opnieuw aan (`berichtenverkeer/application/verzendproces.ts`).
- [F] Het legt de poging pas vast nadat de keten antwoordde, in dezelfde transactie. Mislukt die, dan is er geen spoor van een geslaagde aanname (AUD-044).
- [F] Voor ketenberichten is dat aanvaard, omdat de ontvanger een dubbele afkeurt (`verzendproces.ts`, TR056). [Q] F3: of een financieel systeem dat ook doet, weten we niet.
- [F] Een herstel zet de tabellen terug zoals in de back-up. Een lijst van uitzonderingen groeit alleen: de audit, de verklaringen en de oordelen van vernietiging (ADR-0041), en de
  toegang die is ingetrokken (AUD-005).
- [F] Gaat de hele database verloren, dan is ook die lijst weg. Alleen de back-up blijft (AUD-038).
- [F] De gemeente betaalt binnen zes weken na bekendmaking (B-007 art. 4:87), op de rekening die de inwoner aanwijst (art. 4:89).

## Opties

### 1. Wie betaalt er?

#### Optie 1A: het platform maakt zelf een betaalbestand voor de bank
- Tegen: het platform wordt dan grootboek en bank. Dat is een ander vak. [P]

#### Optie 1B: een betaalopdracht aan het financiële systeem, met een eigen proces
- Voor: betalen blijft waar het hoort. Wij bewijzen de opdracht en het antwoord. [P]
- Tegen: een extra proces en een databaserol. [F]

#### Optie 1C: het bestaande verzendproces
- Tegen: opnieuw aanbieden na een time-out is hier een dubbele betaling. Een uitzondering inbouwen maakt de regel voor ketenberichten onduidelijk. [P]

### 2. Wanneer leggen we een poging vast?

#### Optie 2A: vóór het aanbieden, in een eigen transactie, en de uitkomst erna
- Voor: valt het proces ertussen stil, dan staat er een poging zonder uitkomst. Die is `onbekend`, en gaat dus niet vanzelf opnieuw. [P]
- Tegen: twee transacties per opdracht, en soms een `onbekend` terwijl er niets is verstuurd. [P]

#### Optie 2B: na het antwoord, zoals nu
- Tegen: valt het proces na de aanname stil, dan weet niemand dat er is betaald. [F]

### 3. Wat gebeurt er bij `onbekend`?

#### Optie 3A: navragen op kenmerk, en zonder uitsluitsel beslist een mens
- Voor: een tweede aanbieding is altijd een bewuste keuze, met een naam erbij. [P]
- Tegen: bij een storing kan dat veel taken geven. Zie "Een ronde" voor hoe we dat beperken. [P]

#### Optie 3B: na een vaste tijd automatisch opnieuw
- Tegen: elke vaste tijd is een gok met geld van de gemeente. [P]

### 4. Wat doet een herstel met betalingen?

#### Optie 4A: het journaal overleeft het herstel, en het betalen staat daarna stil tot een mens heeft vergeleken
- Voor: na een herstel gaat er nooit vanzelf geld weg. [P]
- Tegen: betalingen wachten tot iemand kijkt. [P]

#### Optie 4B: het journaal overleeft het herstel, en het betalen loopt door
- Voor: geen wachttijd. [P]
- Tegen: bij verlies van de hele database is er geen journaal meer, en betaalt het proces alles van na de back-up opnieuw. [P]

### 5. Hoe bootsen we het financiële systeem na?

#### Optie 5A: een eigen klein proces met een eigen database op dezelfde postgres
- Voor: een herstel van de gemeente zet het niet terug. Het kan dus eerlijk tellen wat het ontving. [P]
- Tegen: iets extra's in de lokale omgeving. [P]

#### Optie 5B: in het proces zelf, zoals de nagebootste keten
- Tegen: de telling verdwijnt met het proces of met het herstel. Dan bewijst V-I10 niets. [P]

## Besluit

**1B, 2A, 3A, 4A en 5A.** Akkoord van Matthijs op 2026-12-24.

### De opdracht

- Een bekendgemaakte toekenning maakt in dezelfde transactie één `betaalopdracht`. Een aanvraag heeft er nooit meer dan één; de database dwingt dat af (na een
  teruggeboekte of geweigerde betaling: zie de aanvulling van 2026-12-26). Een terugvordering geeft geen opdracht.
- Het **kenmerk** is willekeurig, niet het volgende nummer uit een reeks. Een reeks begint na verlies van de database weer lager en geeft dan een kenmerk uit dat het financiële systeem al
  kent. Een willekeurig kenmerk kan dat niet overkomen.
- De opdracht draagt een kopie van bedrag, rekeningnummer en naam. Wijzigt het rekeningnummer, dan vervalt de vrijgave zolang er nog geen poging is. Daarna kan het niet meer.
- Vrijgeven doet een derde persoon (R-069). Hoe de database dat bewaakt, staat in ADR-0050.

### Een ronde

Het proces `betaler` loopt per gemeente de vrijgegeven opdrachten af, met een slot per opdracht.

1. Eerst navragen of het financiële systeem het kenmerk al kent. Antwoordt het niet, dan stopt de ronde voor deze gemeente zonder een poging. Zo geeft een storing geen stapel taken.
   Kent het systeem het kenmerk al, dan volgt er geen aanbieding: het antwoord geldt als stand.
2. Kent het systeem het kenmerk niet, dan legt het proces poging 1 vast, in een eigen transactie.
3. Dan pas biedt het de opdracht aan.
4. Het antwoord is een nieuwe rij. Komt er geen antwoord, of mislukt het opslaan, dan is de stand `onbekend`.
5. Een opdracht die `onbekend` is, wordt alleen nagevraagd. Kent het systeem haar niet, dan komt er een taak voor de uitkeringsadministrateur.
6. Alleen met zijn vastgelegde beslissing kan er een poging 2 komen, met hetzelfde kenmerk. De database weigert een tweede poging zonder die beslissing.

De beslissing kan op zijn vroegst een werkdag na de poging [P]: "niet bekend" kan ook "nog niet verwerkt" zijn. Een fout bij één opdracht houdt de andere niet op.

### Het journaal

- `betaalopdracht`, `betaalvrijgave`, `betaalpoging`, `betaalantwoord` en `betaalbeslissing`. Alleen toevoegen. De stand uit R-069 wordt afgeleid.
- Het journaal verwijst met een ID naar het besluit, **zonder verwijzende sleutel**. Na een herstel kan het besluit weg zijn terwijl de betaling er was.
- Elke dag een aansluiting: aantal en totaal van vrijgegeven, aangenomen en uitgevoerd ([Q] F4). Een verschil is een taak. Bedragen staan in het scherm en nooit in de audit of de log.
- Een week voor het einde van de zes weken (B-007 art. 4:87) komt er een taak als de opdracht nog niet `uitgevoerd` is [P].

### Het proces: gebouwd op 2026-12-26

`apps/api/src/betaler/` draait de ronde uit "Een ronde", en `apps/api/src/financieel-nagebootst/` is het nagebootste systeem (optie 5A). [F]

- In het cluster is het een eigen Deployment met een eigen Service. Alleen het betaalproces komt erbij, en het betaalproces komt verder alleen bij postgres (`netwerkbeleid.yaml`, `controleer-afscherming.sh`).
- Het proces start alleen met `FINANCIEEL_SYSTEEM=nagebootst`. Een koppeling met een echt systeem is er niet.
- Geeft het systeem geen antwoord, dan stopt de ronde voor deze gemeente, ook als dat na een poging gebeurt. Zo krijgt bij een storing hoogstens één opdracht een poging zonder uitkomst.
- Zegt het systeem iets dat niet kan volgen op wat het eerder zei, dan legt het proces niets vast en meldt het een fout met het kenmerk. Een mens zoekt het uit.
- Een opdracht die is aangeboden, vraagt het proces elk uur na [A]. Is ze uitgevoerd, dan nog dertig dagen [A], want een betaling kan terugkomen. [Q] F2: hoe lang dat in de praktijk nog kan.
- Er komt geen aparte taak bij `onbekend` of `niet bekend`. De lijst van de uitkeringsadministrateur toont die standen als aandachtspunt.
- V-I9 en V-I20 zijn beproefd in `betaler.integratie.test.ts`: het proces praat over HTTP met het nagebootste systeem, en de test telt in de database van dat systeem.

### Een vervangende opdracht: gebouwd op 2026-12-26

Uit de aanvulling van 2026-12-26, migratie 0104. [F]

- `betaalopdracht.vervangt` verwijst naar de oude opdracht. De database staat één eerste opdracht per aanvraag toe, en één vervangende per opdracht. Ze toetst zelf of de oude terugkwam, of om het
  rekeningnummer is geweigerd terwijl van geen eerdere poging de uitkomst nog open is.
- De consulent van de aanvraag doet het (`rekeningnummer-wijzigen.ts`). Hij typt het nummer dat de inwoner doorgaf. Het nummer dat er al staat, krijgt hij niet te zien (R-072).
- Dezelfde weg wijzigt een nummer zolang de opdracht niet is aangeboden. Dan komt er geen nieuwe opdracht, en vervalt de vrijgave.
- Het wijzigen en vervangen wachten op dezelfde lock als het aanbieden. Een nummer verandert dus nooit tussen de vrijgave en de poging.
- Een geweigerd nummer komt bij die aanvraag niet nog een keer. Na een teruggave mag het hetzelfde nummer zijn [P]: B-099 noemt ook een rekening die is geblokkeerd, en dat kan voorbijgaan.
- De zaak waarvan het geld terugkwam, staat bovenaan in de werkvoorraad van de consulent. Een aparte taak is er niet. Het heropenen van een gesloten zaak komt met stap I9.
- V-I23 en V-I27 zijn beproefd in `migratie-0104.integratie.test.ts` en `betaler.integratie.test.ts`.

### Na een herstel

1. Het herstel bewaart het journaal zoals de verklaringen van vernietiging: wat de back-up niet heeft, komt erbij.
2. In dezelfde transactie schrijft het een rij `betaalstop`. Zolang die er staat, biedt het proces voor deze gemeente niets aan. De andere gemeenten betalen door.
3. De uitkeringsadministrateur ziet elke opdracht zonder eindstand naast het antwoord van het financiële systeem.
4. Apart staan betalingen zonder besluit: het besluit is van na de back-up en is weg. Het geld is al bij de inwoner. Een nieuwe toekenning op dezelfde aanvraag geeft geen tweede opdracht, want
   er is er al een.
5. Is ook de aanvraag weg en vraagt de inwoner opnieuw aan, dan ziet de database dat niet. Daarom moet elke betaling zonder besluit een uitkomst hebben voordat het betalen weer aan mag.
6. Een mens zet het betalen weer aan, met een auditregel.

Kende de database de back-up niet, omdat ze leeg of nieuw was, dan is er ook geen journaal van daarna. Dan geldt hetzelfde, en moet de uitkeringsadministrateur alle opdrachten sinds de back-up uit het
financiële systeem halen. Hij koppelt elke opdracht aan de aanvraag waar ze bij hoort, of legt vast dat die er niet meer is. Zonder die lijst blijft het betalen dicht. [Q] F2: of een financieel systeem zo'n lijst kan geven, moet blijken.

### Na een herstel: gebouwd op 2026-12-26

Migratie 0105, `apps/api/src/database/herstel-betalingen.ts` en `apps/api/src/inkomen/application/betalen-hervatten.ts`. [F]

- Elk herstel legt het betalen van die gemeente stil, ook als er geen betaling is. Na een volgend herstel begint het nagaan opnieuw.
- Het betaalproces vraagt tijdens een stop elke opdracht zonder eindstand één keer na, ook een die nooit is aangeboden, en legt vast wat daaruit kwam (`betaalvergelijking`). Zegt het systeem iets
  dat niet past op wat het eerder zei, dan staat er `tegenspraak`. Dat houdt het hervatten niet tegen: een mens ziet het, en die opdracht gaat nooit vanzelf opnieuw weg.
- De database weigert een poging zolang er een stop is. Ze weigert het hervatten zolang er een opdracht zonder vergelijking is, of een betaling zonder besluit die niemand naging.
- Een betaling is **zonder besluit** als ze is aangeboden en het besluit er niet meer is, of na het herstel opnieuw is genomen. Is ze `teruggeboekt` of geweigerd om het
  rekeningnummer, dan is het geld zeker niet bij de inwoner, en telt ze niet mee.
- Neemt de gemeente het besluit na het herstel opnieuw, dan geldt een opdracht die nooit is aangeboden niet meer. De nieuwe opdracht komt ervoor in de plaats, met een eigen vrijgave: het bedrag of de
  mensen kunnen anders zijn. Is ze wel aangeboden, dan komt er geen tweede.
- Een tweede aanvraag voor hetzelfde ziet de database niet (punt 5). Daarom waarschuwt de lijst om vrij te geven als er al een betaling zonder besluit naar hetzelfde rekeningnummer ging [P].
- Een ander rekeningnummer dat de consulent na de back-up vastlegde, blijft ook als de aanvraag er nog is [P]. Anders ging een volgende betaling naar het oude nummer.
- [Q] F7: na het herstel kent de gemeente een ander bedrag toe dan er al is betaald. Het systeem doet dan niets vanzelf.
- V-I10 is beproefd in `scripts/ci/test-herstel-schema.sh` (geval 8), met het echte herstel en het echte betaalproces. Hetzelfde geval doet V-I21 in een lege database.

Was de hele database weg (migratie 0106) [F]:

- Het betaalproces leest één keer per stop welke opdrachten het financiële systeem sinds de back-up ontving, en bewaart wat de database niet kent (`gevonden_betaling`). Het telt een dag speling mee [A],
  want de klokken kunnen verschillen. Klopt één regel niet, dan is de hele lijst niet gelezen en blijft het betalen dicht.
- De uitkeringsadministrateur geeft per gevonden betaling een zaaknummer, of zegt dat de aanvraag er niet meer is. Het systeem noemt de aanvragen met hetzelfde rekeningnummer. Het toont niet
  waarvoor ze zijn (IN-I4).
- Na het koppelen staat de betaling met haar eigen kenmerk in het betaaljournaal van die aanvraag. Daarna geldt alles wat voor een aangeboden opdracht geldt: een nieuw besluit geeft geen tweede. Koppelen
  telt als nagaan.
- Was er al opnieuw besloten, dan staat er een nieuwe opdracht klaar die nooit is aangeboden. De gevonden betaling komt ervoor in de plaats, ook als de nieuwe al is vrijgegeven.
- De naam bij de betaling moet die van de aanvrager zijn [P]: een verkeerde koppeling houdt het geld van een ander tegen. Kreeg de inwoner intussen een andere naam, dan kan koppelen dus niet. Hij kiest dan dat er geen
  aanvraag is, en de waarschuwing bij het vrijgeven blijft over.
- Zijn er meer betalingen aan dezelfde naam, dan gaat de oudste eerst [P]. De latere kan een vervangende zijn, en komt dan in de plaats van de eerste.
- Van een betaling zonder aanvraag vraagt het proces niet meer na of ze terugkomt.
- V-I21 is beproefd met het nagebootste systeem in `apps/api/src/inkomen/betaler.integratie.test.ts`, en met een echt herstel in `scripts/ci/test-herstel-schema.sh`.

## Kleinste proef

- V-I9: geen antwoord, navragen, één opdracht geteld.
- V-I10: herstel na de aanname, het betalen staat stil, het journaal is alleen gegroeid, nog steeds één opdracht geteld.
- V-I20: het proces stopt precies tussen de aanname en het opslaan.
- V-I21: de hele database is weg en komt terug uit een back-up van vóór de betaling.

De vier proeven tellen aan de kant van het nagebootste systeem, niet aan onze kant.

## Gevolgen

- Positief: er is geen weg waarlangs een opdracht vanzelf twee keer weggaat.
- Positief: "poging vóór aanbieden" kan het verzendproces later overnemen. Dat besluit hoort bij AUD-044.
- Negatief: we kiezen voor te laat betalen boven dubbel betalen. Voor een inwoner zonder geld is te laat ook schade. Daarom de taak een week voor het einde van de termijn.
- Negatief: twee bijna gelijke processen, `ketenverzender` en `betaler`. Ze verschillen juist in wat ze bij twijfel doen.
- Negatief: het herstel krijgt een taak erbij, en dat is de gevoeligste code van het platform.
- Omkeerbaarheid: het proces en de tabellen zijn van Inkomen alleen. Een uitgevoerde betaling is niet terug te draaien.

## Open punten

- [Q] F2: welke standen geeft een financieel systeem terug, hoe lang mag een kenmerk zijn, en kan het een lijst per periode geven?
- [Q] F3: herkent het een dubbel kenmerk? Zo ja, dan is dat een tweede grens. We rekenen er niet op.
- [Q] F4: welke aansluiting wil een controller zien?
- [Q] A2, archivaris: hoe lang blijft het journaal, en gaat het rekeningnummer eerder weg dan de rest?

## Aanvulling 2026-12-26: een betaling die terugkomt, en de lengte van het kenmerk

Besloten door Matthijs op 2026-12-26 (vragen F2 en F3). Geen besluit om te bouwen.

- [F] Een overboeking kan na de afschrijving terugkomen, bijvoorbeeld omdat de rekening is opgeheven of geblokkeerd (B-099). Betaald is er pas als de rekening van de inwoner is
  bijgeschreven (B-007 art. 4:89).
- [F] Dit ADR stond één opdracht per aanvraag toe, en het rekeningnummer ligt vast na de eerste poging. Na zo'n teruggave kon de gemeente dus nooit meer betalen.

### Wat er verandert

- [P] **Nieuwe stand `teruggeboekt`.** Ze volgt alleen op `uitgevoerd`, en is een nieuw `betaalantwoord`. Ook deze stand komt alleen van het financiële systeem. De consulent krijgt een taak.
  Was de zaak al gesloten, dan is ze weer open.
- [P] `uitgevoerd` betekent: het financiële systeem bevestigde de afschrijving. Een bericht dat de opdracht is ontvangen, is `aangenomen`.
- [P] **Een vervangende opdracht.** De consulent legt het juiste rekeningnummer vast en laat een vervangende opdracht klaarzetten. Die heeft hetzelfde bedrag en hetzelfde besluit, een nieuw
  kenmerk, en een verwijzing naar de opdracht die terugkwam. Vanzelf ontstaat ze nooit.
- [P] Zo verandert de regel "nooit meer dan één opdracht per aanvraag" in: **nooit meer dan één opdracht die niet is teruggeboekt of geweigerd.** Een opdracht kan maar één keer worden vervangen. De database
  dwingt beide af. Na `onbekend` kan er geen vervangende opdracht komen; daar geldt de beslissing over poging 2.
- [P] Vrijgeven doet opnieuw een derde persoon: niet de voorbereider, niet de besluitvormer, en ook niet degene die het nieuwe rekeningnummer vastlegde.
- [P] Zolang de teruggeboekte opdracht niet is vervangen en uitgevoerd, heeft de inwoner niets gekregen. Er kan dan geen besluit `terugvordering` worden vastgesteld.
- [P] In de dagelijkse aansluiting staan teruggeboekte bedragen apart ([Q] F4). Na een herstel uit een back-up tellen de oude en de vervangende opdracht allebei mee in de vergelijking.
- [P] **Het kenmerk is hoogstens 35 tekens** (B-099 [F]): een willekeurige UUID zonder streepjes, dus 32 tekens. Met streepjes zijn het er 36, en dat past niet.
- [F] Een bank kan een dubbele betaling weigeren (B-099). Een plicht om op het kenmerk te controleren, is niet gevonden. We rekenen er nog steeds niet op.

### Ook na een weigering om het rekeningnummer

Besloten door Matthijs op 2026-12-26, na de rest van deze aanvulling.

- [F] Hetzelfde gat bestond na `geweigerd`. Klopt het rekeningnummer niet, dan helpt een tweede poging met datzelfde nummer niet, en het nummer ligt vast na de eerste poging.
- [P] Weigert het financiële systeem een opdracht om het rekeningnummer, dan kan er één vervangende opdracht komen. Alles wat hierboven over die opdracht staat, geldt ook hier: hetzelfde bedrag en
  besluit, een nieuw kenmerk, nooit vanzelf, en een vrijgave door iemand anders.
- [P] Het nieuwe rekeningnummer is een ander dan het geweigerde. De database dwingt dat af.
- [P] De weigering moet een uitdrukkelijk antwoord zijn, met het rekeningnummer als reden, en geen andere poging van die opdracht mag nog `onbekend` zijn. Een systeem kan ook weigeren omdat het het
  kenmerk al kent. Dan is er misschien wel betaald, en een vervangende opdracht zou dubbel betalen.
- [P] Bij elke andere reden, of zonder reden, komt er een taak voor de uitkeringsadministrateur en geen vervangende opdracht. [Q] F2: of een financieel pakket een reden meegeeft.

### Kleinste proef

- Concept-case V-I23: uitgevoerd, teruggeboekt, één vervangende opdracht. Het nagebootste systeem telt twee opdrachten en één bedrag dat bij de inwoner bleef. Een tweede vervanging wordt geweigerd.
- Concept-case V-I27: geweigerd om het rekeningnummer, één vervangende opdracht. Geweigerd omdat het kenmerk al bekend is: geen vervangende opdracht.

### Open punten

- [Q] F2: of het financiële pakket van een gemeente een teruggave doorgeeft, en hoe snel. Komt ze niet door, dan moet de uitkeringsadministrateur haar zelf kunnen vastleggen, met het afschrift als
  bewijs. Dat is nog niet ontworpen.

## Aanvulling 2026-12-27: een geweigerde betaling die de gemeente op een andere manier deed

Besloten door Matthijs op 2026-12-27 (vraag F8, "Eén uitkeringsadministrateur").

- [F] Weigert het financiële systeem een opdracht om een andere reden dan het rekeningnummer, of zonder reden, dan kan er geen vervangende opdracht komen. De gemeente moet de inwoner dan toch
  betalen (B-007 art. 4:87), en doet dat buiten het systeem. Zo'n dossier kon nooit dicht, en een besluit `terugvordering` kon nooit komen.

### Wat er verandert

- [P] **Een uitkeringsadministrateur legt vast dat er buiten het systeem is betaald**: op welke dag, en met een toelichting hoe. Hij was niet betrokken bij het voorbereiden of vaststellen, net als bij het
  vrijgeven. Het kan één keer, en niemand wijzigt of verwijdert het.
- [P] Het kan alleen als de laatste stand `geweigerd` is en er geen vervangende opdracht kan komen. Kan dat wel, dan gaat die voor: daarvan is er bewijs. De dag ligt niet vóór de bekendmaking en niet
  na vandaag. De database dwingt dit alles ook af.
- [P] De stand van de opdracht is dan `buiten het systeem betaald`. Dat telt als betaald: het dossier kan dicht (R-071), en een teruggave van de Raad kan tot een terugvordering leiden (R-070).
- [P] De nieuwe tabel is `betaalafhandeling` (migratie 0112). Ze hoort bij het betaaljournaal en overleeft een herstel.
- [P] De consulent ziet de dag en de toelichting, want hij sluit het dossier. De toelichting staat nooit in de audit.

### Gevolgen

- Negatief: één persoon verklaart dat er is betaald, zonder bewijs uit het financiële systeem. Twee mensen laten tekenen is overwogen; daarvan is afgezien, omdat het zelden voorkomt.
- Negatief: deze betaling staat niet in de dagelijkse aansluiting met het financiële systeem ([Q] F4). De controller ziet haar alleen in het systeem.
- Niet opgelost: een weigering om het rekeningnummer waarbij de inwoner geen ander nummer heeft. De consulent houdt dan de taak om er een te vragen.

### Kleinste proef

- Concept-case V-I29: geweigerd zonder reden, vijf keer tegelijk vastgelegd. Het lukt één keer, en het betaalproces biedt niets meer aan.
