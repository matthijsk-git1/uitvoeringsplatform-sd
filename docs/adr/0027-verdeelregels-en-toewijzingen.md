# ADR-0027: Verdelen: verdeelregels en toewijzingsgeschiedenis in de gemeentedatabase

- Status: besloten
- Datum: 2026-10-22
- Beslisser: Matthijs (inhoudelijke besluiten in `docs/context/wmo-melding/besluiten-briefing-c.md`,
  2026-10-21; bouwplan stap 3 met de keuzes hieronder akkoord op 2026-10-22)

## Context

Stap 3 van de walking skeleton is: de melding komt in de werkvoorraad en wordt op regels toegewezen
(`docs/ontwerp/flows-walking-skeleton.md`). De golden cases GC-038 t/m GC-049 vragen dat het systeem
automatisch toewijst, dat de teamleider herverdeelt met een reden en het werk van een afwezige in één
keer overdraagt, en dat achteraf te zien is welke regel gold. [F]

Nu is de toewijzing één kolom, `melding.toegewezen_aan`, zonder geschiedenis. Er is geen verdeelregel,
geen afwezigheid en geen signaal voor de teamleider. De tabel `taak` kent alleen `mogelijke dubbele
persoon` en heeft geen eigenaar of status. [F]

De Wmo regelt niet hoe een gemeente werk verdeelt; B-001 art. 2.3.2 lid 1 regelt alleen dat het
college na een melding onderzoekt. Verdelen is dus productkeuze (`bronnen-briefing-c.md`). De twee
gemeenten verdelen verschillend: Vlietdorp op wijk, Heuvelstad op caseload (C-R01, C-R02). [F]
Toegang tot één melding blijft alleen via de toewijzing lopen (T3, ADR-0015, ADR-0020). [F]

## Opties

### Waar de verdeelregels staan

#### Optie A: gegevens met een versie, per team, in de gemeentedatabase

- Voor: per gemeente gescheiden zoals teams en meldingen (ADR-0003, ADR-0020); een versie maakt
  achteraf zichtbaar welke koppeling gold (C-R04); een gemeente kan haar regel wijzigen zonder nieuwe
  release. [P]
- Tegen: beheer vraagt later een eigen functie; nu alleen testgegevens en de beheerrol. [P]

#### Optie B: configuratie per gemeente in de uitrol (omgevingsvariabelen of een bestand)

- Voor: geen tabellen; wijzigingen gaan via GitOps met review (ADR-0021). [P]
- Tegen: een wijziging vraagt een herstart; de versie die gold, staat niet bij de toewijzing in de
  database; wijkcodes en consulent-ID's zijn gegevens van de gemeente, geen uitrolinstellingen. [P]

#### Optie C: een regel in code per gemeente

- Voor: eenvoudig te testen. [P]
- Tegen: code per tenant; elke wijziging van een wijk is een release. [P]

### Waar de geschiedenis van toewijzingen staat

#### Optie A: een eigen tabel `toewijzing` waaraan alleen wordt toegevoegd

- Voor: per toewijzing de regel en versie, of de reden en toelichting (C-R04, C-R05); de laatste
  toewijzing per consulent is af te lezen voor de beslisregel bij gelijke stand (punt 2); de audit
  blijft over raadplegingen en handelingen gaan. [P]
- Tegen: een tabel meer; `melding.toegewezen_aan` en de laatste rij moeten samen in één transactie
  wijzigen. [P]

#### Optie B: de audittrail als geschiedenis

- Voor: geen nieuwe tabel. [P]
- Tegen: de audit kent geen regel, versie of reden; die erin zetten maakt er een tweede datamodel van,
  en de audit dient een ander doel (R-005). [P]

### De taak `overdracht`

#### Optie A: de tabel `taak` uitbreiden

- Voor: één begrip taak (woordenlijst); de database controleert per soort welke kolommen verplicht
  zijn. [P]
- Tegen: `persoon` en `kandidaat` worden nullable; de controle per soort moet in een check. [P]

#### Optie B: een eigen tabel per soort taak

- Voor: elke tabel heeft alleen de kolommen die bij die soort horen. [P]
- Tegen: een werkvoorraad van taken moet later meerdere tabellen samenvoegen. [P]

## Besluit

- **Verdeelregels** zijn gegevens met een versie, per team, in de gemeentedatabase (optie A). Twee
  soorten: `wijk` (een wijkcode naar precies één consulent; vervallen op 2026-12-29, zie de derde aanvulling van die dag) en `caseload`. Bij elke automatische
  toewijzing staan regel en versie vastgelegd. De app-rol mag verdeelregels alleen lezen.
- **De geschiedenis** staat in een tabel `toewijzing` waaraan alleen wordt toegevoegd (optie A):
  melding, consulent of geen, tijdstip, soort (`verdeelregel`, `herverdelen`, `overdragen`), regel en
  versie of reden en toelichting, en de actor. `melding.toegewezen_aan` blijft de huidige stand en de
  grondslag voor toegang. Beide wijzigen in één transactie met de auditregel.
- **Afwezigheid** staat in een tabel (medewerker, van, tot en met), alleen te lezen door de app-rol.
  Wie afwezig is op de peildatum, doet niet mee (GC-042). Invoeren valt buiten deze stap. Sinds 2026-12-25 legt de teamleider haar vast: zie
  de aanvulling.
- **Een signaal** voor de teamleider staat in een tabel (melding, team, reden, tijdstip), zonder
  inhoud van de melding (GC-041). Elke teamleider van het team ziet het. Lezen valt buiten deze stap.
- **De taak `overdracht`** komt in de bestaande tabel `taak` (optie A), met `eigenaar` (medewerker)
  en `status`; een check per soort bepaalt welke kolommen verplicht zijn.
- **Wanneer:** het systeem verdeelt direct na `melding indienen`, in een eigen transactie; mislukt
  verdelen, dan blijft de melding staan. Heeft het team geen verdeelregel, dan gebeurt er niets en
  komt er geen auditregel. Een melding uit het portaal heeft nog geen wijkcode; in Vlietdorp geeft
  dat `wijk onbekend` met een signaal, tot de wijkcode uit het adres is gebouwd. [P]
- **Wie:** een vaste systeemactor `verdelen` met doel `werk verdelen` (aanvulling op Q1). De
  grondslag van dat doel blijft [Q] tot de toetsing door de privacy officer (punt 8).
- **Gelijktijdig:** de use case zet in de transactie een lock op het team, zodat twee toewijzingen
  in één team niet dezelfde telling gebruiken.
  Aanvulling (2026-11-13): ADR-0033 (besloten) legt de volgorde van locks vast. Eerst het team,
  dan de melding; meerdere meldingen op volgorde van ID; nooit een team-lock terwijl je een melding
  vasthoudt. De lock op het team blijft een advisory lock, want de app-rol mag teams niet bijwerken. Een
  schrijvende transactie op één melding begint met een rij-lock op die melding (ADR-0033). [P]
- **Gelijke stand:** wie het langst geen toewijzing kreeg, wint; wie nog nooit een toewijzing kreeg,
  telt als het langst geleden. Toewijzingen van vóór deze migratie hebben geen geschiedenis en tellen
  dus ook als nooit [A]. Daarna het ID als tekst.
- **Herverdelen en overdragen** door de teamleider van het team: een weigering op rol of team is
  `404`, een fout in de reden `422` (punt 9); elke weigering schrijft `herverdelen geweigerd`. Een
  afwezige doelconsulent mag; de taak wacht tot die terug is. [P]
- Aanvulling (2026-11-12, #107): de zin hierboven klopt voor herverdelen, niet helemaal voor
  overdragen. Overdragen zonder de rol teamleider is `403` zonder auditregel, zoals de
  teamwerkvoorraad (T6): de route eist de rol vooraf (`@Rollen('teamleider')`). Herverdelen blijft
  dan `404` met een auditregel, zoals elke route voor één melding. Een weigering bij overdragen
  schrijft `overdragen geweigerd` met objecttype `team`, want er is nog geen melding gekozen. Zo staat
  het ook in `docs/context/wmo-melding/regels.md` (R-010) en in
  `apps/api/src/wmo-melding/application/werk-overdragen.ts`; de integratietest
  `herverdelen.integratie.test.ts` toetst dat de `403` geen auditregel schrijft. [F]

## Aanvulling (2026-12-06): herverdelen als de melding intussen bij een ander ligt

- Status: besloten (Matthijs, 2026-12-05, besluit 11 in `docs/ontwerp/plan-vervolg-in-sporen.md`; het verplichte veld
  op 2026-12-06). Gebouwd in spoor 8, stap D.
- **Aanleiding** [F]: herverdelen las de toewijzing pas onder de lock op het team en herverdeelde van wie de melding
  dan had. Wie op een verouderde lijst werkte, in een tweede tabblad of na een collega, overschreef zonder het te
  weten een toewijzing van een ander (dreigingsmodel `verdelen.md`, T6; actie W7).
- **Besluit**: `POST /meldingen/:id/herverdelen` heeft in de body het veld `van`: het interne ID van de consulent bij
  wie de melding lag toen de teamleider de lijst zag, of null als ze aan niemand was toegewezen. Het veld is verplicht;
  zonder is het `400`, zoals `bijgewerkt` bij het verslag (ADR-0028, aanvulling 2026-12-04, B5). Ligt de melding na
  de lock op het team bij een ander (spaties tellen niet mee), dan `409` met `message` "De melding is intussen aan een
  ander toegewezen" en het veld `reden` met de waarde `toewijzing veranderd`; er verandert niets, en er is één
  auditregel `herverdelen geweigerd`. [P]
- **Volgorde** [P]: eerst geen teamleider van het team of een onbekende melding (`404`, zonder iets over de
  toewijzing te zeggen), dan deze toets, dan de invoer (`422`: reden, toelichting, consulent, dezelfde consulent).
  Een verzoek op een verouderde lijst krijgt zo altijd de `409`, ook als het naar de consulent gaat die de melding
  intussen heeft.
- **Werkplek**: het formulier stuurt `van` uit de regel van de teamwerkvoorraad waarop het openging. Bij de `409` gaat
  het formulier dicht, haalt het scherm de lijst opnieuw op en zegt het dat de melding intussen bij een andere
  consulent ligt.
- **Specificaties**: de API-driver (`tests/drivers/api/werk-via-de-api.ts`) haalt vóór het herverdelen de
  teamwerkvoorraad op en stuurt de toewijzing van dat moment mee, zoals het scherm doet. Staat de melding niet in
  die lijst (de teamleider is er geen teamleider van), dan null; de API geeft dan de `404` van vóór deze toets. Een
  wijziging in een bestand van spoor 5, met akkoord van Matthijs (2026-12-06).
- **Overdragen** verandert niet: het verzoek noemt daar al `van`, en per melding faalt de overdracht als de toewijzing
  intussen veranderde (T2).
- **Toetsen**: `herverdelen.test.ts` (de 409 met en zonder consulent, de volgorde, geen wijziging), de controller
  (400 zonder `van`, 409 met de reden), `herverdelen.integratie.test.ts` (tegen de database, met de auditregel), en
  in de werkplek `TeamwerkvoorraadHerverdelen.test.tsx`. GC-126 (was concept V-HV1).
- **Omkeerbaarheid**: hoog. Het veld optioneel maken of de toets weghalen raakt één functie; er is geen migratie. [F]

## Aanvulling (2026-12-24): wie nog nooit inlogde, krijgt niet automatisch meldingen

- Status: besloten. Akkoord van Matthijs op 2026-12-24, "Ja, alle zes" (AUD-018 uit de platformaudit).
- Aanleiding [F]: een consulent met een verkeerd overgetypt account-ID kreeg automatisch meldingen. Niemand zag dat, en de
  onderzoekstermijn liep door.
- Verdelen slaat een consulent over met wiens account nog nooit is ingelogd. Blijft er niemand over, dan geldt wat er al gold: geen
  consulent, reden `niemand beschikbaar` en een signaal. Er komt geen eigen reden bij; het beheer toont bij wie het speelt.
- De tabel `ooit_ingelogd` (migratie 0070) bevat alleen het interne ID, zonder tijdstip. `GET /ik`, dat de BFF van de werkplek bij
  elke inlog aanroept, zet de medewerker er de eerste keer in, met één auditregel van de systeemactor `inloggen` en het doel `werk
  verdelen`. Mislukt dat, dan gaat het inloggen door.
- De beginstand komt uit de audittrail: wie daar als medewerker in staat, heeft ooit ingelogd.
- Gevolg: een nieuwe consulent krijgt pas automatisch meldingen na de eerste inlog. Na het terugzetten van een back-up van vóór die
  eerste inlog geldt dat opnieuw, tot de volgende inlog.
- Niet gekozen: een controle bij Keycloak zelf, met een leesaccount. Die ziet ook een ontbrekende of ingetrokken rol, maar vraagt een
  nieuwe koppeling met rechten op alle accounts van de gemeente.
- **Omkeerbaarheid**: hoog. De toets is één regel in het domein; de tabel hangt nergens aan vast. [F]

## Aanvulling (2026-12-25): een melding alsnog verdelen (AUD-045)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "inwoner en consulent".
- Aanleiding [F]: mislukte het verdelen na de ontvangst, dan bleef de melding zonder consulent en zonder signaal liggen, terwijl de
  onderzoekstermijn loopt.
- Elke vijf minuten verdeelt het systeem de meldingen die minstens vijf minuten geleden binnenkwamen, status `nieuw` hebben, geen consulent hebben
  en geen regel in `toewijzing`. Zo'n regel komt er bij elke beslissing van de verdeelregel, ook bij "niemand gevonden", en bij elke toewijzing door
  de teamleider. Er is dus geen kolom nodig om bij te houden wat nog moet.
- `verdeel` toetst dat na de lock op het team nog een keer. Twee processen tegelijk geven dus één beslissing, één signaal en één auditregel.
- Een fout bij één melding houdt de andere niet tegen (LES-0033). Er is geen maximum aan het aantal pogingen; elke mislukte poging staat in de log.
- Een ronde neemt per gemeente hoogstens honderd meldingen, de oudste eerst. Zat ze vol, dan gaat de volgende ronde verder na de laatste, en daarna
  weer vooraan. Zo houden honderd meldingen die blijven mislukken (een team dat op slot blijft) nieuwere niet tegen. Waar de ronde bleef, staat alleen
  in het geheugen van het proces: na een herstart begint ze weer bij de oudste.
- De ronde loopt in het proces van de API. Niet gekozen: een eigen proces zoals de kennisgever. Dat vraagt een eigen databaserol met dezelfde
  rechten als de app-rol, voor werk dat de API al doet.
- Gevolg [P]: krijgt een team later een verdeelregel, dan verdeelt de eerstvolgende ronde ook wat daar nog zonder consulent lag. Meldingen van vóór
  migratie 0007 (zonder tijdstip van ontvangst) doen niet mee.
- **Omkeerbaarheid**: hoog. De ronde kan uit de module; er hangt geen gegeven aan. [F]

## Aanvulling (2026-12-25): een zaak naar een ander team (AUD-017)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- Aanleiding [F]: een zaak bleef altijd bij het team waar ze binnenkwam. Een tweede team aanmaken kon, maar er kwam nooit werk.
- De teamleider van het team waar de zaak ligt, kiest een ander team van hetzelfde domein en geeft een reden. Dat geldt voor een melding en voor een
  aanvraag jeugdhulp. De teamleider van het andere team wijst haar daarna toe.
- **De toegang** volgt uit wat er al was: een teamleider ziet de zaken van zijn teams, een consulent wat aan hem is toegewezen (ADR-0020). De
  zaak krijgt het andere team en geen consulent, dus het oude team kan er in dezelfde transactie niet meer bij.
- **De geschiedenis** staat in de tabellen die er al waren, `toewijzing` en `jeugdtoewijzing`: een rij zonder consulent, met `van_team`,
  `naar_team` en de reden (migratie 0075). Niet gekozen: een eigen tabel. Dan staat wie de zaak wanneer had op twee plekken.
- **Een eigen lijst met redenen** [P]: `hoort bij een ander team`, `te hoge belasting` en `anders`.
- **Alleen naar een team met een teamleider** [P]. Anders ziet niemand de zaak.
- **Het systeem verdeelt haar niet opnieuw** [P], ook niet als het andere team een verdeelregel heeft: er staat al een beslissing in de
  geschiedenis, en die nam een mens. Het andere team krijgt geen seintje; de zaak staat bij de teamleider in de lijst, zonder consulent.
- **De app-rol** mag daarvoor de kolom `team` van `melding` en `jeugdaanvraag` bijwerken. Een trigger weigert een team van een ander domein.
- **Weigeringen en gelijktijdigheid** zijn die van herverdelen: de lock op het eigen team, `van` in het verzoek, en 404, 409 of 422 met een
  auditregel.
- De lijst van andere teams (ID en naam) komt mee in `GET /mijn-teams` en `GET /jeugd/teams`: teams van hetzelfde domein met een teamleider,
  zonder hun leden. Zo is er geen route die zegt welke teams er bestaan aan wie geen teamleider is.
- Niet gekozen: het team van een zaak kiezen op wijk of postcode. Daar is geen bron voor (R-009). Sinds 2026-12-29 is er wel een plan voor: zie de aanvulling over de wijk bij
  het adres.
- **Omkeerbaarheid**: gemiddeld. De route kan weg; de rijen in de geschiedenis blijven, en migratie 0075 weigert terug te gaan zolang ze er zijn. [F]

## Aanvulling (2026-12-25): afwezigheid vastleggen, en bij Jeugd in één keer overdragen (AUD-069)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- Aanleiding [F]: de verdeelregel sloeg een afwezige consulent over, maar niemand kon vastleggen dat iemand afwezig was. Dat kon alleen als testgegeven.
- **Wie en wat**: de teamleider van een team, voor een consulent in dat team: de eerste en de laatste dag. De laatste dag mag leeg blijven. Hij kan
  haar later invullen of wijzigen, en een afwezigheid die niet doorgaat verwijderen. Er is geen veld voor een reden (R-009).
- **Alleen consulenten** [P]: het systeem wijst alleen aan hen iets toe.
- **De datums** [P]: een periode die nog loopt of nog komt, is te zien en te wijzigen. Wat voorbij is niet: dat zou een overzicht van iemands verzuim
  worden. Perioden van één medewerker vallen niet samen.
- **De tabel** was er al. De app-rol mag er nu in schrijven: toevoegen, alleen de laatste dag wijzigen, en verwijderen. De kolom met de laatste dag mag
  leeg zijn (migratie 0076). Terug kan niet zolang er een afwezigheid zonder laatste dag staat.
- **Twee locks**, altijd in deze volgorde. Eerst die op het team, dezelfde als van het beheer en het verdelen: wie er net als teamleider uit is
  gehaald, legt niets meer vast. Daarna die op de medewerker, want een consulent kan in twee teams zitten, met twee teamleiders.
- **De audit** staat bij vastleggen, wijzigen en verwijderen op de medewerker, en bij de lijst of een weigering op het team. Ze noemt de datums niet.
- **Bij Jeugd** is er geen afwezigheid, want daar wijst het systeem niets zelf toe. Wel draagt de jeugdteamleider het werk van een consulent in één
  keer over, met de regels van C-R06 (R-041 van jeugd). `GET /jeugd/mijn-teams` geeft daarvoor de namen, zonder de aanvragen.
- Niet gekozen: het werk vanzelf overdragen of teruggeven. Wie het krijgt, is een keuze van een mens.
- Niet gekozen: halve dagen of een rooster. Daar is geen vraag naar, en het verdelen rekent per dag.
- [Q] Hoe lang een afwezigheid die voorbij is, bewaard blijft: voor de privacy officer.
- **Omkeerbaarheid**: hoog. Zonder de routes en het schrijfrecht is de tabel weer wat ze was. [F]

## Aanvulling (2026-12-25): een eerste toewijzing vraagt geen reden (AUD-067)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel.
- Aanleiding [F]: bij een melding zonder consulent vroeg het scherm een reden uit een lijst die over de vorige consulent gaat: afwezig, uit dienst,
  te hoge belasting. Er is dan geen vorige consulent. Het scenario voor toewijzen koos daarom "anders" met een toelichting.
- **Regel** [P]: heeft de melding nog geen consulent, dan vraagt het scherm geen reden, en de API weigert er een (422,
  `reden hoort niet bij een eerste toewijzing`). Van de ene consulent naar de andere blijft de reden verplicht. Jeugd had deze regel al (R-041); de
  toets staat nu op één plek (`toetsRedenBijToewijzing`).
- **De tabel** (migratie 0081): een rij met de soort `herverdelen` mag zonder reden, maar alleen als de zaak op dat moment bij niemand lag. Een
  trigger bewaakt dat, want een check ziet de melding niet. De rij komt daarom vóór de wijziging van de melding. De trigger kijkt niet naar de vorige
  rij: na een herstel uit een back-up kan een zaak bij niemand liggen terwijl de geschiedenis nog een consulent noemt.
- Weigeren in plaats van negeren: een reden die stil verdwijnt, denkt de teamleider vastgelegd te hebben.
- **Omkeerbaarheid**: gemiddeld. Migratie 0081 weigert terug te gaan zolang er een toewijzing zonder reden is. [F]

## Aanvulling (2026-12-25): een gebruikte versie van een verdeelregel ligt vast (AUD-097, migratie 0085)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel van het verbeterprogramma.
- Aanleiding [F]: bij elke automatische toewijzing staan de regel en de versie, zodat later is uit te leggen waarom een consulent de melding kreeg. De
  beheerrol kon die versie daarna nog wijzigen of weghalen. De uitleg klopte dan niet meer, en dat was alleen in de geschiedenis van de
  inrichting (ADR-0051) te zien.
- Opties: (1) alleen de geschiedenis raadplegen; dat kan, maar niemand ziet aan de toewijzing dat het nodig is; (2) een verwijzende sleutel van
  `toewijzing` naar de regel; die houdt weghalen tegen, maar wijzigen niet, en kan niet op toewijzingen van een regel die al weg is; (3) een trigger.
- **Besluit** [P]: optie 3. Een trigger op `verdeelregel` en `verdeelregel_wijk` weigert wijzigen en weghalen zodra er een toewijzing met die versie is,
  ook voor de beheerrol. Een versie die nog niet is gebruikt, is wel te verbeteren.
- De trigger neemt dezelfde lock op het team als het verdelen. Een wijziging tijdens een lopende toewijzing wacht dus, en wordt daarna geweigerd.
- **Stoppen met een regel** was: haar weghalen. Dat kan na het eerste gebruik niet meer. Daarom is er een soort `geen`: een nieuwe versie waarmee het
  team geen verdeelregel meer heeft. Voor de code is dat hetzelfde als een team zonder regel.
- Gevolg: `scripts/lokaal.sh` en de tests halen hun regel niet meer weg. De demo zet alleen een nieuwe versie neer als er iets anders geldt; de tests zetten
  na afloop terug wat gold, als nieuwe versie.
- [A] De beheerrol is eigenaar van de tabellen en kan een trigger uitzetten (M6 in `docs/dreigingsmodel/werkvoorraad.md`).
- **Omkeerbaarheid**: hoog zolang geen team is gestopt. Migratie 0085 weigert terug te gaan als er een versie `geen` is: anders zou de vorige regel weer
  gaan verdelen. [F]

## Aanvulling (2026-12-29): de beheerder kiest de verdeelregel

Een versie van een verdeelregel heeft nu een ingangsdag, en de beheerder kiest de regel van een team op een scherm (R-076, migratie 0120). Het besluit staat in
ADR-0052, aanvulling 2026-12-29. Niet meer de hoogste versie geldt, maar de versie van de laatste ingangsdag tot en met vandaag.

## Aanvulling (2026-12-29, tweede): de wijk bij het adres (migratie 0125)

- Status: besloten. Akkoord van Matthijs op 2026-12-29 op het plan om een wijk aan een team te koppelen. Dit is het eerste van drie delen.
- Aanleiding [F]: een melding uit het portaal had geen wijkcode. Bij een regel op wijk kreeg ze dus nooit een consulent. Punt 13 van
  `docs/context/wmo-melding/besluiten-briefing-c.md` stelde dit uit tot er een eigen plan en een openbare bron waren.
- **Waar de wijk vandaan komt.** De BRP heeft bij een adres geen wijkcode (B-110) [F]. Opties:
  - A: een tabel van het CBS met per postcode en huisnummer de wijk en de buurt (B-108), per gemeente ingelezen.
  - B: een landelijke dienst die bij elke melding een adres opzoekt. Actueler, maar het platform stuurt dan het adres van een inwoner met een hulpvraag naar buiten, en
    een storing daar houdt het verdelen tegen.
  - C: een lijst van postcodes die de gemeente zelf bijhoudt. Dat is per gemeente een lijst van honderden tot duizenden regels, en een postcode ligt soms in twee wijken. In de tabel van
    peildatum 2026-08-01 geldt dat voor 0,96% van de postcodes met zes tekens, en voor 39,4% van de postcodes met vier cijfers (eigen telling) [F].
- **Besluit**: optie A [P]. Het adres blijft binnen de gemeente, en het opzoeken werkt zonder een andere dienst.
- **Op wijk, met de buurt erbij voor later** [P]. Volgens dezelfde tabel hebben 68 van de 343 gemeenten hoogstens drie wijken (eigen telling). Daar kan een buurt later een betere grens
  zijn. Nu bewaart het systeem de buurtcode alleen in de tabel, niet op een melding.
- **De tabel** staat in de database van de gemeente: `wijk`, `adreswijk` en `wijktabel`. Alleen de adressen van de eigen gemeente komen erin. De app-rol leest ze; alleen de beheerrol
  schrijft.
- **Inlezen** doet de leverancier met het commando `wijken`: zonder `--voer-uit` een proef, daarna alles in één transactie. Een fout in een regel van de eigen gemeente weigert het hele
  bestand. Het verslag noemt nieuwe en vervallen wijken, en waarschuwt als meer dan een tiende van de adressen verdwijnt.
- **Niet in de geschiedenis van de inrichting (ADR-0051)** [P]. De tabel is geen keuze van de gemeente, en een rij in de geschiedenis per adres zou haar vullen met honderdduizenden regels.
  In plaats daarvan krijgt `wijktabel` bij elke keer inlezen een rij met de peildatum, het aantal en wie het deed. Die tabel groeit alleen. Er is één auditregel per keer.
- **Op de melding** staan `wijkcode` en `wijkuitkomst`. De tweede zegt waarom er geen wijk is, zodat een teamleider later niet hoeft te raden. Beide liggen vast na het opzoeken; een trigger
  bewaakt dat. De app-rol mocht de wijkcode eerst niet bijwerken, en nu één keer.
- **Wie**: de systeemactor `verdelen`, met het doel `werk verdelen`, in dezelfde transactie als het verdelen. Mislukt die, dan zoekt de volgende ronde opnieuw. De ronde
  neemt daarom ook meldingen mee bij een team zonder verdeelregel, tot hun wijk is opgezocht.
- Negatief: de tabel verschijnt één keer per jaar. Nieuwbouw heeft tot dan geen wijk. [F]
- Negatief: de indeling van het CBS kan afwijken van hoe een gemeente haar teams indeelt. Gemeenten stellen de wijken in principe zelf vast (B-109), maar met een ander doel. [P]
- Negatief: het adres van een persoon die het systeem al kende, wordt niet bijgewerkt (ADR-0024). Wie verhuisde, krijgt de wijk van het oude adres. [F]
- Negatief: de leverancier moet elk jaar een bestand van ongeveer 250 MB ophalen en per gemeente inlezen. Vergeet ze dat, dan zegt alleen het scherm van
  de beheerder dat de tabel oud is (vierde aanvulling). [P]
- [Q] De grondslag voor het gebruik van het adres, en een geheim adres: voor de privacyfunctionaris (R-081).
- Hierna: een wijk hoort bij een team (deel 2), en het scherm voor de beheerder (deel 3); zie de twee aanvullingen hieronder.
- **Omkeerbaarheid**: hoog. `down` haalt de tabellen en `wijkuitkomst` weg; een gevonden `wijkcode` op een melding blijft staan. [F]

## Aanvulling (2026-12-29, derde): een wijk hoort bij een team (migratie 0126)

- Status: besloten. Akkoord van Matthijs op 2026-12-29 op hetzelfde plan. Dit is het tweede van drie delen.
- Aanleiding [F]: de regel op wijk koppelde een wijk aan precies één consulent. Is die wijk te druk, of is die consulent er niet, dan helpt de regel niet. Matthijs wil dat een
  team een wijk samen kan doen.
- **Hoe een wijk bij collega's komt.** Opties:
  - A: een wijk hoort bij een team. Een nieuwe melding gaat naar dat team en wordt daar verdeeld zoals het team dat altijd doet.
  - B: een wijk hoort bij meer consulenten binnen één team, met een tweede regel om tussen hen te kiezen. Dat houdt één groot team, maar elke wisseling van personeel vraagt een nieuwe
    versie van de regel, en de teamleider ziet de werkvoorraad van alle wijken door elkaar.
  - C: niets doen, en de teamleider laten herverdelen.
- **Besluit**: optie A [P]. Wie bij een wijk hoort, volgt dan uit het team, en dat houdt de beheerder al bij.
- **De regel met één consulent per wijk vervalt** (keuze van Matthijs). Een team voor een wijk dekt haar ook: een team met één consulent doet hetzelfde. Oude versies blijven staan, want
  toewijzingen verwijzen ernaar (AUD-097). Een team dat bij de overgang op wijk verdeelde, krijgt een versie `geen`. Een trigger weigert elke nieuwe versie op wijk, ook van de beheerrol.
- **Het model**: `wijkteam` met een rij per vastlegging, een ingangsdag en `ingetrokken`, die alleen groeit. Dat is hetzelfde patroon als bij de ondertekening en de signaalgrenzen
  (ADR-0052). Wat er op een dag geldt, staat op één plek: `wmo-melding/domain/wijkteam.ts`.
- **De volgorde bij een nieuwe melding**: eerst in één transactie de wijk opzoeken en het team kiezen, dan in een tweede transactie verdelen in dat team. Elke transactie houdt zo maar één
  team vast (ADR-0033). Stopt het systeem ertussen, dan verdeelt de volgende ronde alsnog.
- **De terugval**: bij een onbekende wijk, een wijk zonder team of een team zonder teamleider blijft de melding bij het team dat de nieuwe zaken krijgt. Zo raakt geen melding zoek.
- **Op de melding** staat `wijkteam`: de vastlegging die het team koos. Ze ligt vast, net als de wijk. In `toewijzing` komt geen rij, want er is niets toegewezen.
- **Wat er al ligt, blijft liggen** als de indeling verandert of de cliënt verhuist [P]. Een zaak wisselt anders halverwege van consulent. De teamleider kan haar zelf naar een ander team brengen
  (AUD-017).
- **Wie**: de beheerder, met het doel `inrichting beheren`, zonder goedkeuring van een tweede persoon (ADR-0052). `teambeheer_<gemeente>` voegt rijen toe en wijzigt niets. De app-rol leest.
- Negatief: een team dat op wijk verdeelde, wijst na de overgang met de hand toe, zonder signaal, tot de beheerder een andere regel kiest. [F]
- Negatief: heeft het team van de wijk geen verdeelregel, dan ligt de melding daar tot de teamleider haar ziet. Er komt geen signaal. [F]
- Negatief: is het in de ene wijk drukker dan in de andere, dan verschilt de werklast per team, en het systeem verdeelt niet tussen teams. [P]
- [Q] De vragen voor de privacyfunctionaris bij R-081 gelden ook hier: uit het team is de wijk van een cliënt af te leiden (R-082).
- Hierna: het scherm voor de beheerder, en bij de melding waarom ze bij dit team kwam (deel 3, de aanvulling hieronder).
- **Omkeerbaarheid**: redelijk. `down` weigert zolang een wijk een team heeft of een melding zo haar team kreeg. De versies `geen` blijven staan; de regel op wijk komt niet
  vanzelf terug. [F]

## Aanvulling (2026-12-29, vierde): het scherm voor de wijken, en waarom een melding bij een team ligt

- Status: besloten. Akkoord van Matthijs op 2026-12-29 op hetzelfde plan. Dit is het laatste van drie delen. Er komt geen migratie bij.
- **Het scherm** `/beheer/inrichting/wijken`: per wijk het team van vandaag en wat er gepland staat, met een formulier onder de wijk. Vóór het vastleggen staat er waar nieuwe meldingen
  heen gaan, dat de andere blijven liggen, en of de teamleider van dat team alles zelf moet toewijzen. Het scherm telt geen meldingen per wijk: zo ziet een beheerder nooit iets
  over een inwoner.
- **Een oude tabel**: vanaf vijftien maanden na de peildatum zegt het scherm dat er een nieuwere is [P]. Het CBS geeft er elk jaar een, met peildatum 1 augustus (B-108) [F]. De waarschuwing
  komt dus begin november. Het verdelen gaat gewoon door.
- **Waarom een melding bij dit team ligt** staat bij de teamleider in het formulier waarmee ze toewijst of herverdeelt: door de wijk, omdat de wijk geen team had, omdat de wijk onbekend is, of omdat
  een ander team haar overdroeg. Opties:
  - A: alleen de reden, zonder de wijk.
  - B: ook de naam van de wijk. Dat is duidelijker, maar het zegt waar iemand woont, ook bij een geheim adres.
- **Besluit**: optie A [P]. De reden is het dertiende vaste veld van de teamwerkvoorraad (`waaromBijTeam`, GC-016 en GC-290; ADR-0024).
- Negatief: een teamleider die denkt dat het team niet klopt, ziet niet welke wijk het systeem vond. De beheerder of de leverancier moet dat dan nagaan. [P]
- Negatief: alleen wie het scherm van de beheerder opent, ziet dat de tabel oud is. De leverancier krijgt geen bericht. [F]
- **Omkeerbaarheid**: hoog. Het scherm en het veld kunnen weg zonder gegevens te raken. [F]

## Gevolgen

- Positief: elke toewijzing is uit te leggen (welke regel, welke versie, of welke reden en wie); de
  regel verschilt per gemeente zonder code per gemeente; toegang blijft op één plek rusten.
- Positief: geen nieuwe dependency; migraties, use cases en routes.
- Negatief: zolang de wijkcode niet uit het adres komt, krijgt in Vlietdorp elke melding uit het
  portaal een signaal `wijk onbekend`. [F] Vervallen op 2026-12-29: de wijk komt uit het adres, en een
  melding met een onbekende wijk wordt gewoon verdeeld (derde aanvulling).
- Negatief: verdeelregels en wijkcodes zijn alleen via testgegevens of de beheerrol te
  wijzigen; een beheerfunctie komt later. [P] Sinds 2026-12-29 is die er voor de keuze per team en voor de wijken.
- Negatief: nieuwe tabellen met een foreign key naar `melding` (`toewijzing`, `signaal`) moet de
  hersteloefening `oefen-herstel.sh` kennen, anders faalt die zodra er gegevens in staan
  (LES-0010). [F]
- [Q] Wie het signaal opent en met welke audit; meer of geen teamleiders in een team (`twijfels-briefing-c.md`).
- Omkeerbaarheid: gemiddeld. De regels uit de database halen raakt schema, testgegevens en de
  beheerscripts; de geschiedenis weggooien kan niet zonder verlies, want de tabel groeit alleen.
