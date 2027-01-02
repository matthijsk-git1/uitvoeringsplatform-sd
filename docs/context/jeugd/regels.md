# Regels: jeugd

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één concept-case. Code verwijst naar het
regel-ID. De nummers lopen door na die van `docs/context/archief/regels.md` (R-034 tot en met R-036).

Stand 2027-01-02: concept. De regels R-037 tot en met R-096 zijn gebouwd. R-110 tot en met R-124, over de verwijzing door een arts, spoed en het pgb, zijn dat nog niet (ADR-0058, ADR-0059 en
ADR-0060). De tekst volgt de besluiten JB1 tot en met JB7 in
`docs/ontwerp/plan-jeugd-als-tweede-domein.md` (akkoord van Matthijs op 2026-12-22). De concept-cases V-J1 tot en met
V-J26 staan in `wacht-op-plan/`. Waar deze regels een bestaande regel raken (R-005, R-023, R-034 en R-036), verandert
die tekst pas in de pull request van de bouwstap.

Geldigheid, voor alle regels hieronder: [A] de regel geldt in het product vanaf de dag dat hij gebouwd is. De
wettelijke delen zijn gelezen op 2026-12-21. Per 2027-01-01 veranderen de Jeugdwet (B-036, B-070), Awb art. 2:10
lid 2 (B-035) en de Archiefwet (B-022); wat daarvan in deze route telt, staat bij de regel.

Labels: [F] feit met bron, [P] voorstel of eigen productregel, [A] aanname, [Q] open vraag.

## R-037 Jeugdhulp aanvragen

- Bron:
  - B-024, Jeugdwet art. 2.3 lid 1 [F]: het college treft voorzieningen als een jeugdige of ouder jeugdhulp nodig
    heeft en eigen mogelijkheden niet genoeg zijn. De wet kent geen melding met een onderzoekstermijn.
  - B-007, Awb art. 1:3 lid 3, 4:1 en 4:2 [F]: een aanvraag is een verzoek om een besluit, schriftelijk, met naam,
    adres, dagtekening en een aanduiding van het gevraagde.
  - B-024 art. 2.5 lid 1 [F]: het college informeert tijdig over de vertrouwenspersoon.
  - B-007 art. 2:8 [F]: elektronisch verzenden alleen als de geadresseerde uitdrukkelijk liet weten zo bereikbaar te
    zijn.
  - B-024 art. 7.2.1, 7.2.2 en 7.4.0 lid 1 [F]: het college gebruikt het BSN van de jeugdige en verwerkt gegevens die
    nodig zijn voor de toeleiding.
  - Eén voorziening per aanvraag, het kind kiezen in plaats van een BSN typen, en geen melding vooraf: eigen
    productregel [P] (JB1).
- Geldig: zie boven.
- Regel:
  - Een ouder die volgens R-039 bevoegd is, vraagt in het portaal voor één kind één individuele voorziening aan, met
    een hulpvraag in eigen woorden.
  - Het portaal toont alleen de kinderen over wie de ouder op dat moment gezag heeft, met voornaam en leeftijd. De ouder
    vult geen BSN in; een verzoek met een extra veld wordt geweigerd.
  - Bij het indienen toetst het systeem de bevoegdheid opnieuw. Klopt ze niet meer, dan wordt er niets opgeslagen.
  - Slaagt het, dan ontstaan in één transactie de aanvraag, het kind als `jeugdige` en de ouder als `aanvrager`, de
    vaststelling van de bevoegdheid en de plaatsing bij het Jeugdteam. De **datum van ontvangst** is de dag in Nederlandse
    tijd.
  - De ouder krijgt een ontvangstbevestiging met de datum van ontvangst, de uiterste beslisdatum (R-038), de
    vertrouwenspersoon en wat te doen bij acute nood. Stemt de ouder in met berichten via het portaal, dan staat ze ook als bericht klaar. De
    instemming geldt voor deze aanvraag.
  - Koos de ouder nog niets voor de mail, dan kan hij bij het instemmen ook een e-mailadres opgeven [P] (AUD-046; R-021 van wmo-melding,
    ADR-0031, aanvulling 2026-12-25). Het geldt voor de ouder, voor al zijn berichten in dit portaal, en komt er alleen samen met de aanvraag bij.
  - **Later alsnog instemmen** [P] (akkoord 2026-12-23; AUD-004): stemde de ouder niet in, dan kan dat bij de eigen aanvraag alsnog, tot
    het besluit is vastgesteld (B-007 art. 2:8 [F]: de geadresseerde maakt zelf kenbaar dat hij zo bereikbaar is).
    - Alleen de ouder die aanvroeg, na dezelfde toets als bij elke handeling (R-039). Is hij niet bevoegd of is het kind twaalf, dan is het
      antwoord hetzelfde als bij een aanvraag die niet bestaat. Een blokkade die er komt terwijl de bron nadenkt, telt mee (V-J6).
    - Het geldt voor deze ene aanvraag, en niet voor wat er al per post of alleen op het scherm kwam.
    - Elke poging schrijft een auditregel `instemmen met het portaal`, ook geweigerd. Te laat, al ingestemd of ingetrokken (R-049): `409` met de
      reden.
    - [Q] De instemming intrekken kan niet; het portaal zegt dat vóór de keuze. Jurist.
  - **Dezelfde aanvraag nog een keer versturen** [P] (projectbesluit RG13; ADR-0046, akkoord 2026-12-24; AUD-026) geeft één aanvraag. Het
    formulier stuurt bij elke poging dezelfde sleutel mee. De bevoegdheid wordt eerst opnieuw getoetst en vastgelegd (R-039). Is alles
    gelijk, dan komt het antwoord van de eerste keer terug, met een auditregel `aanvragen herhaald`. Is de inhoud anders, of is de
    sleutel van een ander: `409` met `al ontvangen` en een auditregel `aanvragen geweigerd`.
  - [P] Het kind moet volgens de BRP in de gemeente wonen. Anders verwijst het portaal naar de gemeente. [F] De
    Jeugdwet heeft een eigen begrip woonplaats (B-024 art. 1.1), dat niet altijd het adres van inschrijving is; dat beoordeelt
    een mens.
- Open vragen:
  - [Q] Mag een portaal vooraf opvragen over welke kinderen iemand gezag heeft? Privacy officer (vraag 2 in het plan).
  - [Q] De tekst over de vertrouwenspersoon en over acute nood stelt Matthijs vast.
- Keuzes bij het bouwen (J3) [P]:
  - Is er geen kind om te tonen, om welke reden ook, dan zegt het portaal: "U kunt nu niet via dit portaal jeugdhulp aanvragen",
    met de verwijzing naar de gemeente en 112. Een weigering bij het versturen geeft hetzelfde scherm.
  - Zonder ingesteld Jeugdteam kan niemand aanvragen: 422 met een reden, en er ontstaat niets. Welk Jeugdteam nieuwe aanvragen krijgt, kiest de
    beheerder (R-023 van wmo-melding; AUD-017); Jeugd aanzetten kan zo niet.
  - De instemming met berichten wordt vastgelegd bij de aanvraag. Zonder instemming staat de ontvangstbevestiging alleen op het scherm.
- "Wie zag mijn gegevens" (R-024 van wmo-melding) toont ook jeugdhulp [P] (akkoord van Matthijs op 2026-12-30; vraag 7 in het plan; V-J26). De ouder heeft recht op de datums en de doelen (B-019 dictum 1 en 2, B-020 art. 15 lid 1 [F]),
  en onder de twaalf oefent de vertegenwoordiger dat recht voor het kind uit (B-058 art. 5 lid 4 [F]):
  - Alleen bij aanvragen die de ouder zelf deed, en alleen zolang hij volgens R-039 nu bevoegd is.
  - Per dag de rol, "bekeken", "vastgelegd" of "verstrekt", het doel, het aantal keer, de voornaam van het kind en de dag van ontvangst. Geen naam van een medewerker, nummer, tijdstip of inhoud.
  - De naam van de aanbieder staat er als het bericht is aangenomen (B-020 art. 15 lid 1 onder c [F]). Een bericht dat is tegengehouden staat er niet.
  - Het scherm zegt aan iedereen in dezelfde zin welke aanvragen er niet in staan: van een andere ouder, voor een kind vanaf twaalf, of als niet zeker is of de ouder mag handelen. Dan helpt de gemeente verder.
  - Wat de andere ouder of het kind zelf deed, staat er nooit in. De regels op het kind zelf, zoals het opzoeken in de BRP, ook niet: ze noemen geen aanvraag en kunnen van een ander komen.
- Golden cases: GC-202 en GC-206. Concept-cases: V-J1, V-J5, V-J23, V-J26.
- Code: `apps/api/src/jeugd/application/kinderen-tonen.ts`, `jeugdhulp-aanvragen.ts` en `jeugd-instemmen.ts` (migratie `0060-alsnog-instemmen`),
  `jeugd/domain/voorziening.ts` en `ontvangstbevestiging.ts`, `jeugd/adapters/kindsleutel.ts`, migratie `0045-jeugdaanvraag`;
  in het portaal `JeugdhulpAanvragenScherm.tsx` (J3). Het bericht in
  `application/jeugdbericht.ts` en `jeugdberichten.ts`, migratie `0049-jeugdbesluit`; de berichten van alle domeinen in één lijst in
  `apps/api/src/berichten/` (J6). Wie de gegevens zag: `application/jeugdraadplegingen.ts` en `adapters/database/raadplegingen-opslag.ts`, voor de lijst in `apps/api/src/raadplegingen/`.

## R-038 De beslistermijn voor een aanvraag jeugdhulp

- Bron:
  - B-007, Awb art. 4:13 [F]: zonder wettelijke termijn een redelijke termijn, die in ieder geval voorbij is als er
    acht weken na ontvangst geen beschikking en geen bericht van uitstel is. De Jeugdwet noemt geen termijn (B-024,
    gelezen 2026-12-21).
  - B-006, Algemene termijnenwet art. 1 lid 1 [F]: een termijn die op een zaterdag, zondag of feestdag eindigt, loopt
    door tot de eerstvolgende dag die dat niet is.
  - Dezelfde telwijze als R-001 en R-026, met de dag van ontvangst als dag 0: eigen productregel [P].
- Geldig: zie boven.
- Regel:
  - De uiterste beslisdatum is acht weken na de datum van ontvangst. Is dat geen werkdag volgens de Algemene termijnenwet,
    dan de eerstvolgende dag die dat wel is.
  - De datum wordt afgeleid op een peildatum en niet opgeslagen. Buiten de feestdagentabel is ze bij lezen "onbekend"
    (ADR-0015, aanvulling 2026-12-22).
  - Wachten op de andere ouder (R-040) of op een document schort de termijn niet vanzelf op. De termijn blijft
    zichtbaar.
  - Vroeg de gemeente de ouder om een aanvulling (R-094), dan staat de termijn stil zolang ze daarop wacht (B-007 art. 4:15 lid 1 onder a [F]; GC-317). Zolang is er
    geen uiterste beslisdatum. Daarna komen de dagen erbij, zoals bij uitstel.
  - Stemde de ouder schriftelijk in met uitstel (B-007 art. 4:15 lid 2 onder a [F]; R-094), dan komen die dagen bij de acht weken. Pas daarna telt of
    het einde op een werkdag valt. Overal waar de datum staat, staat dan ook waarom ze later is.
  - De werkvoorraad, de teamlijst en de aanvraag tonen een **termijnstatus**, uit de resterende kalenderdagen tot de uiterste beslisdatum: `ruim`
    (meer dan 14), `let op` (1 tot en met 14), `vandaag` (0) of `verstreken` (minder dan 0). Wacht de gemeente op een aanvulling, dan is het `staat stil`, zonder dagen. Dat zijn de grenzen van R-002 van wmo-melding. [P]
    (AUD-068, akkoord 2026-12-26) De 14 dagen gelden als de gemeente niets instelde; de beheerder kan een ander getal kiezen (R-077 van wmo-melding).
  - Zonder lopende termijn is er geen termijnstatus: na het bekendmaken (R-043), na het intrekken (R-049), bij een gesloten dossier (R-046), en
    als de uiterste beslisdatum onbekend is. [P]
- Open vragen:
  - [Q] Een verordening kan een kortere termijn stellen. De fictieve gemeenten hebben geen verordening jeugdhulp.
  - [Q] Uitstel melden (B-007 art. 4:14 lid 3) is niet gebouwd.
- Golden cases: GC-253, GC-315 en GC-317. Concept-cases: V-J1, V-J2.
- Code: `apps/api/src/jeugd/domain/beslistermijn.ts` en `termijnstatus.ts`, op de gedeelde kalender in `apps/api/src/kalender/` (J3).

## R-039 De bevoegdheid om voor een kind te handelen

- Bron:
  - B-057, BW art. 1:245 [F]: een minderjarige staat onder gezag; dat is ouderlijk gezag of voogdij, en wie het heeft,
    vertegenwoordigt het kind. Art. 1:253i lid 1 en 3 [F]: samen, of alleen als er één gezagsouder is.
  - B-067 [F]: de BRP API geeft per kind één van zes antwoorden over het gezag. B-071 [F]: is dat gezag in onderzoek, dan geeft ze
    het toch, met die aanduiding erbij.
  - B-058, UAVG art. 5 lid 4 [F]: onder twaalf oefent de wettelijk vertegenwoordiger de AVG-rechten uit; van twaalf tot
    zestien kan de jeugdige het zelf én de vertegenwoordiger ook.
  - B-057 art. 1:377c [F]: een ouder zonder gezag krijgt desgevraagd belangrijke informatie, met uitzonderingen.
  - B-020, AVG art. 5 lid 1 onder c en f, en art. 32 [F]: niet meer gegevens dan nodig, en passend beveiligd.
  - Opnieuw toetsen bij elke handeling, dicht bij twijfel (ook bij gezag in onderzoek, akkoord van Matthijs op 2026-12-22), de blokkade en de grens van twaalf jaar: eigen productregel
    [P] (JB4, JB6).
- Geldig: zie boven.
- Regel:
  - Een herstel uit een back-up heft geen blokkade op: wat vlak vóór het herstel gold, geldt erna (ADR-0043, aanvulling
    2026-12-23). Kan een blokkade niet terug, dan weigert het herstel tot de beheerder dat bevestigt. [P] (akkoord 2026-12-23)
  - De bevoegdheid hoort bij één ouder, één kind en één handeling, op het moment van die handeling. Ze staat niet in de
    sessie, in het token of in een cache. Een eerdere vaststelling geeft nooit toegang.
  - Het systeem vraagt de gezagsbron en beslist, in deze volgorde:
    1. er geldt een blokkade voor deze ouder en dit kind: niet bevoegd;
    2. de bron antwoordt niet: niet bevoegd, met de uitkomst `bron niet bereikbaar`;
    3. het kind is twaalf of ouder op de dag van de handeling: niet ondersteund. Deze stap geldt alleen voor wat de ouder in het
       portaal doet en voor de mail die daarheen wijst, niet voor wat de gemeente doet (hieronder);
    4. de bron zegt dat het gezag in onderzoek is, wat het antwoord ook is: niet bevoegd;
    5. `eenhoofdig ouderlijk gezag` en deze ouder heeft het: bevoegd;
    6. `gezamenlijk ouderlijk gezag` en deze ouder is een van de twee: bevoegd, met R-040 voor het besluit;
    7. elk ander antwoord (`gezamenlijk gezag`, `voogdij`, `niet te bepalen`, `tijdelijk geen gezag`), of gezag van
       iemand anders: niet bevoegd in het portaal.
  - Opnieuw getoetst wordt bij: de kinderen tonen, aanvragen, instemmen, de zaak, een bericht of een document openen,
    een document downloaden, "Wie zag mijn gegevens" bekijken (één keer per kind met een eigen aanvraag), vaststellen, de brief met het besluit openen, een intrekking vastleggen en de brief daarover openen (R-049), elke
    poging om te mailen en elke poging om de toewijzing te verzenden.
  - Vaststellen, een intrekking vastleggen, een brief openen en de toewijzing verzenden zijn handelingen van de gemeente. Daarbij telt de leeftijd niet: het gezag
    kent geen grens bij twaalf (B-057 art. 1:245 en 1:253i [F]), en de grens in het portaal is een eigen keuze. De andere stappen
    blijven gelden. [P] (akkoord 2026-12-23; ADR-0043, aanvulling "beslissen na de twaalfde verjaardag"; AUD-002)
  - **Niet bevoegd** geeft de ouder altijd hetzelfde antwoord als een zaak die niet bestaat, met een vaste zin die naar
    de gemeente verwijst. Er ontstaat geen aanvraag, persoon, taak, bericht of mail. De reden staat alleen in de audit.
  - Elke toets legt een **vaststelling** vast zodra de ouder en het kind in de administratie bekend zijn: ouder, kind,
    bron, antwoord, handeling en tijdstip. Ze verandert nooit.
  - Een **blokkade** legt een jeugdconsulent met de zaak vast, met een reden uit een vaste lijst, bijvoorbeeld
    "uitspraak nog niet in de bron". Opheffen is een nieuwe rij. Een blokkade werkt vanaf het volgende verzoek. Een
    medewerker kan de bron alleen strenger maken, nooit ruimer.
  - De leeftijd wordt bij elke toets uitgerekend uit de geboortedatum. Wordt het kind twaalf terwijl de zaak loopt, dan
    krijgt de consulent een taak `kind twaalf geworden`. De ouder ziet de aanvraag niet meer in het portaal en het besluit gaat per
    post (R-043). De taak vraagt de consulent de aanvraag met het kind en de ouder te bespreken [P]; het systeem legt daar niets
    over vast.
  - Is het kind elf, dan ziet de consulent vanaf het toewijzen op welke dag het twaalf wordt. Bij jongere kinderen niet: de dag
    verraadt de geboortedatum, en die is dan nog niet nodig (B-020, AVG art. 5 lid 1 onder c [F]). [P]
  - Vervalt de bevoegdheid van de aanvrager terwijl de zaak loopt, en merkt het systeem dat bij het vaststellen, mailen of
    verzenden, dan gaat die handeling niet door en krijgt de consulent een taak `bevoegdheid veranderd`, hoogstens één
    tegelijk.
- Open vragen:
  - [Q] Is digitaal vertegenwoordigen van een kind beschikbaar, en met welk betrouwbaarheidsniveau? Niet bevestigd
    (B-068). De PoC simuleert het.
  - [Q] Krijgt een kind vanaf twaalf het besluit ook zelf, en moet de gemeente het horen? Jurist. Nu gaat het besluit alleen naar de
    ouder die aanvroeg.
  - [Q] Een besluit dat vlak voor de verjaardag in het portaal kwam, ziet de ouder daarna niet meer terwijl de bezwaartermijn loopt
    (AUD-029).
  - [Q] Een verzoek van een ouder zonder gezag om informatie (1:377c) is mensenwerk; het portaal verwijst alleen.
  - [Q] Mag een consulent bij "niet te bepalen" na eigen onderzoek toch toegang geven? Nu niet; dat vraagt een eigen
    besluit over welk bewijs volstaat.
- Keuzes bij het bouwen (J3) [P]:
  - Noemt de bron een kind helemaal niet, dan telt dat als `bron niet bereikbaar`: dicht bij twijfel.
  - Alleen de aanvrager ziet de aanvraag, zolang de bron nu zegt dat hij bevoegd is. De andere ouder ziet haar niet (R-040).
  - De kinderen tonen geeft één auditregel `kinderen raadplegen` met de ouder als object, en per kind dat al in de administratie
    staat een regel met `namens` en een vaststelling.
  - De bron krijgt twee seconden. Te laat telt als `bron niet bereikbaar`.
- Bij "Wie zag mijn gegevens" [P] (akkoord 2026-12-30; ADR-0043, aanvulling van die dag): niet bevoegd geeft geen antwoord "bestaat niet" maar een lijst zonder jeugdhulp, zonder reden. De rest van de lijst blijft. Elke toets geeft een vaststelling en
  een auditregel op `jeugdraadplegingen`, `namens` het kind. Zonder eigen aanvraag wordt de bron niet bevraagd.
- Keuzes bij het bouwen (J5) [P]:
  - De redenen voor een blokkade zijn `uitspraak nog niet in de bron` en `onduidelijk wie het gezag heeft`. Geen vrije tekst.
  - Blokkeren kan zodra de consulent de zaak heeft opgepakt. Een tweede blokkade over een die al geldt, wordt geweigerd.
  - Een blokkade geldt voor deze ouder en dit kind, dus voor elke aanvraag van die ouder voor dat kind.
  - De consulent ziet het laatste echte antwoord van de bron met het tijdstip. Zweeg de bron daarna, dan blijft dat antwoord staan.
- Keuzes bij het bouwen (J6) [P]:
  - De taak `bevoegdheid veranderd` volgt uit de laatste toets bij een handeling van de gemeente. De consulent sluit haar zelf af, omdat
    het systeem niet ziet wat hij deed; mislukt een latere toets, dan is er een nieuwe taak.
  - Zwijgt de bron of is het kind twaalf, dan ontstaat deze taak niet: het eerste gaat over, het tweede heeft een eigen taak.
  - Of het gezag in onderzoek was, staat bij de vaststelling. De consulent en de jeugdbesluitvormer zien het bij het gezag; de ouder krijgt
    hetzelfde antwoord als altijd. Het besluit kan dan niet worden vastgesteld.
- Golden case: GC-200. Concept-cases: V-J1, V-J3 tot en met V-J8, V-J15, V-J17, V-J24, V-J25, V-J26.
- Code: `namens` in de audit in `apps/api/src/audit/audittrail.ts` en migratie `0043-namens-in-audit` (J2). De poort in
  `apps/api/src/personen/application/gezagsbron.ts`, de regel in `apps/api/src/jeugd/domain/bevoegdheid.ts` en de toets bij elke
  handeling in `jeugd/application/kinderen-toetsen.ts` (J3). De blokkade in
  `jeugd/domain/blokkade.ts` en `application/gezag-behandelen.ts`, de taken in `jeugd/domain/taken.ts`, migratie `0047-jeugd-andere-ouder`
  (J5). De taak `bevoegdheid veranderd` en de toets bij het vaststellen en mailen (J6): `jeugd/domain/taken.ts`, `KinderenToetsen.vanDeAanvrager`; gezag in onderzoek: migratie `0051-gezag-in-onderzoek`
  en `application/jeugdkennisgeving.ts`. De toets vlak voor het verzenden (J8): `application/jeugdverzender.ts`.

## R-040 De andere ouder met gezag

- Bron:
  - B-057, BW art. 1:253i lid 1 [F]: bij gezamenlijk gezag mag één ouder alleen vertegenwoordigen, mits niet van bezwaren
    van de andere ouder is gebleken. [A] Dat geldt ook voor een aanvraag bij de gemeente. Art. 1:253a [F]: een geschil
    gaat naar de rechter.
  - B-007, Awb art. 4:8 lid 1 [F]: wie niet aanvroeg en naar verwachting bedenkingen heeft, krijgt onder voorwaarden
    eerst gelegenheid voor een zienswijze.
  - B-066 [F]: onder de oude Wet op de jeugdzorg hield een weigering door de andere gezagsouder de toewijzing tegen.
  - Geen toekenning zonder vastgelegde uitkomst: eigen productregel [P] (JB5).
- Geldig: zie boven.
- Regel:
  - Is het antwoord van de gezagsbron `gezamenlijk ouderlijk gezag`, dan mag één ouder aanvragen. Vaststellen kan pas als
    de laatste vastgelegde uitkomst over de andere ouder **`geen bezwaar gebleken`** is.
  - De jeugdconsulent met de zaak legt de uitkomst vast: `geen bezwaar gebleken`, `bezwaar` of `niet bereikt`, met de dag
    en de manier van contact. De laatste rij telt; een eerdere verdwijnt niet.
  - Bij `bezwaar` en `niet bereikt` ontstaat een taak `andere ouder` voor de consulent. Het systeem besluit niets, ook
    niet na verloop van tijd: geen antwoord is geen instemming.
  - De aanvrager ziet niet wat de andere ouder heeft gezegd, en niet of die bereikt is. In het portaal staat "in
    behandeling".
  - Verandert het gezag tussen de vastlegging en het vaststellen in eenhoofdig bij de aanvrager, dan is geen uitkomst
    nodig. Verandert het van eenhoofdig in gezamenlijk, dan wel.
- Open vragen:
  - [Q] Houdt bezwaar een toekenning onder de Jeugdwet tegen, en hoeveel moet de gemeente doen om de andere ouder te
    bereiken? Jurist (vraag 1 in het plan).
  - [Q] Moet de beschikking ook aan de andere ouder worden bekendgemaakt (B-007 art. 3:41)? Jurist (vraag 3). [P] Tot dan
    krijgt de consulent bij gezamenlijk gezag na het vaststellen een taak om dat te beoordelen.
  - [Q] Mag of moet de andere ouder met gezag de aanvraag in het portaal zien? Nu niet: hij krijgt hetzelfde antwoord als bij een
    zaak die niet bestaat. In "Wie zag mijn gegevens" ziet hij de aanvraag ook niet (R-037, V-J26). Privacy officer.
- Keuzes bij het bouwen (J5) [P]:
  - Vastleggen kan zodra de consulent de zaak heeft opgepakt. De dag ligt niet vóór de aanvraag en niet in de toekomst.
  - De manier komt uit een vaste lijst: `telefoon`, `brief`, `e-mail` of `gesprek`. Wat de andere ouder zei, legt het systeem niet vast.
  - Is er nog niets vastgelegd, dan staat dat op het scherm van de zaak en houdt het het besluit tegen, maar er is geen taak: die
    ontstaat pas bij `bezwaar` of `niet bereikt`.
- Concept-cases: V-J9, V-J10.
- Code: `apps/api/src/jeugd/domain/andere-ouder.ts`, `domain/taken.ts` en `application/gezag-behandelen.ts`, migratie
  `0047-jeugd-andere-ouder`; in de werkplek `JeugdGezag.tsx` (J5). Dat het vaststellen erop stuit, en de taak om de bekendmaking aan de andere ouder te beoordelen:
  `domain/besluit.ts` en `domain/taken.ts` (J6).

## R-041 Behandelen: wie de zaak heeft en wie haar ziet

- Bron:
  - B-020, AVG art. 5 lid 1 onder b, c en f, en art. 32 [F]: doelbinding, niet meer dan nodig, en vertrouwelijk.
  - B-024 art. 7.4.0 lid 1 [F]: het college verwerkt gegevens voor zover nodig voor de toeleiding en het inzetten.
  - De eigen rollen, bewust oppakken en de toewijzing als voorwaarde: eigen productregel [P] (JB3; P6).
- Geldig: zie boven.
- Regel:
  - Jeugd heeft drie eigen rollen: `jeugdconsulent`, `jeugdteamleider` en `jeugdbesluitvormer`. Een Wmo-rol geeft geen
    toegang tot Jeugd, en een Jeugdrol niet tot de Wmo. Een medewerker mag rollen van beide hebben.
  - Een team hoort bij één domein. Een aanvraag jeugdhulp komt alleen bij een Jeugdteam.
  - De jeugdteamleider ziet van de aanvragen van het eigen team vaste velden zonder inhoud: nummer, datum van ontvangst, uiterste
    beslisdatum met de termijnstatus (R-038), stand, consulent en op wie de aanvraag wacht. Hij wijst toe, en herverdeelt met een reden. [P] De eerste keer toewijzen vraagt geen reden:
    er is dan niemand om de aanvraag van over te nemen. De redenen zijn die van R-010.
  - Hij draagt een aanvraag ook over aan een ander Jeugdteam met een teamleider, altijd met een reden [P] (AUD-017, akkoord 2026-12-24;
    ADR-0027, aanvulling 2026-12-25). De regels zijn die van R-010 van wmo-melding: daarna is ze `nog niet toegewezen`, en het oude team kan er
    niet meer bij. De eerste toewijzing in het nieuwe team vraagt geen reden (GC-238). De beslistermijn verandert niet (R-038).
  - Hij draagt het werk van een jeugdconsulent ook in één keer over aan een andere in hetzelfde team, met een reden [P] (AUD-069, akkoord 2026-12-24;
    ADR-0027, aanvulling 2026-12-25). De regels zijn die van R-010 van wmo-melding: elke aanvraag waarvan het dossier nog open is, alles of niets, met
    per aanvraag een toewijzing en een auditregel `overdragen` (GC-242). Een taak komt er niet: de nieuwe consulent pakt elke aanvraag zelf op.
  - Afwezigheid (R-009 van wmo-melding) kent Jeugd niet. Die houdt bij de Wmo alleen het systeem tegen, en bij Jeugd wijst altijd een mens toe.
  - Boven die lijst ziet hij bij welke aanvragen de e-mail over een bericht na 48 uur nog niet weg is [P] (AUD-045, akkoord 2026-12-24; ADR-0031,
    aanvulling 2026-12-25): alleen nummers, zolang het speelt, met dezelfde regels als bij de Wmo (R-021 van wmo-melding).
  - De jeugdconsulent ziet en behandelt alleen de zaken die nu aan hem zijn toegewezen. **Oppakken** is een eigen handeling;
    openen is dat niet.
  - Op de beoordeling, de documenten en het besluit staat dezelfde kop als op het overzicht van de zaak [P] (AUD-060, akkoord 2026-12-26): de naam
    en de leeftijd van het kind, de naam van de aanvrager, de stand en de beslistermijn (R-038). Geen BSN en geen geboortedatum. De auditregel
    van dat onderdeel dekt de kop; bij een aanvraag zonder documenten is dat er één op de aanvraag.
  - De stand volgt uit de toewijzingen [P]: `nog niet toegewezen`, `toegewezen`, of `in behandeling` als de consulent van nu haar
    heeft opgepakt. Oppakken hoort bij één toewijzing: na herverdelen pakt de nieuwe consulent haar zelf op.
  - **Wacht op** [P] (AUD-065, akkoord 2026-12-26). Het systeem leidt af wie nu aan zet is, zoals bij R-004 van wmo-melding. De eerste regel die
    past, geldt: zonder consulent de `teamleider`; met een open taak of nog niet opgepakt de `consulent`; als het besluit wacht op vaststellen
    (R-043) de `besluitvormer`; als de gemeente op een aanvulling wacht (R-094) de `inwoner`: dat is de ouder die aanvroeg, en zo staat het op het scherm; als het besluit is bekendgemaakt en het antwoord op de toewijzing nog niet binnen is (R-044, R-045) de `aanbieder`;
    en anders de `consulent`.
  - Na herverdelen heeft de vorige consulent direct geen toegang meer; opslaan wat nog openstond, wordt geweigerd. Open
    taken horen bij de nieuwe consulent (afgeleid, ADR-0029).
  - Na een herstel uit een back-up blijft een herverdeelde zaak bij wie haar vlak ervoor had, en heeft een oud-lid geen toegang tot het
    team (ADR-0021 en ADR-0035, aanvullingen 2026-12-23). [P] (akkoord 2026-12-23) Ook het team blijft dat van vlak ervoor (GC-239).
  - De jeugdbesluitvormer ziet alleen wat ter vaststelling is aangeboden, van de hele gemeente en zonder toewijzing (ADR-0042, J6).
- Open vragen: geen.
- Golden cases: GC-238 (naar een ander Jeugdteam); GC-242 (in één keer overdragen); GC-256 (wacht op); GC-317 (wacht op de ouder).
- Concept-cases: V-J11, V-J21, V-J23.
- Code: het domein van een team in migratie `0044-domein-bij-team`; welke rol bij welk domein past, het Jeugdteam bij een aanvraag, de
  toewijzingen en het oppakken in `0046-jeugd-toewijzen`, naar een ander team in `0075-ander-team`; `apps/api/src/autorisatie/domain/teamrollen.ts`;
  `apps/api/src/jeugd/domain/toewijzen.ts` (de redenen uit `herverdeling/domain/reden.ts`), `domain/wacht-op.ts`, `application/jeugdzaken-behandelen.ts`, `zaakkop.ts` en `jeugdwerk-verdelen.ts`; de schermen
  `Jeugd*Scherm.tsx` in `apps/werkplek/src/`. De jeugdbesluitvormer: `application/jeugdbesluiten.ts` (J6).

## R-042 De beoordeling

- Bron:
  - B-063, CRvB 2017 r.o. 4.3.1 [F]: eerst de hulpvraag, dan de problemen of stoornissen, dan de nodige hulp naar aard en
    omvang, dan wat ouders en netwerk zelf kunnen, en alleen voor het tekort een voorziening.
  - B-024 art. 1.2 [F]: geen voorziening als er recht is op zorg uit een andere wet. Art. 2.3 lid 1 [F]: deskundig, en naar
    leeftijd en ontwikkeling. Art. 2.3 lid 4 [F]: rekening houden met behoeften en persoonskenmerken, en met de gezindheid en
    achtergrond van het gezin.
  - B-059 art. 5.1.1 [F]: door of onder verantwoordelijkheid van een geregistreerde professional, met uitzonderingen.
  - B-024 art. 2.7 lid 1 [F]: zo nodig overleg met de school.
  - De zes onderdelen en het veld voor de betrokkenheid van het kind: eigen productregel [P].
- Geldig: zie boven.
- Regel:
  - De beoordeling heeft zes onderdelen: de hulpvraag; de problemen; de nodige hulp naar aard en omvang; wat het gezin en het netwerk
    zelf kunnen; of een andere wet voorgaat; en hoe het kind is betrokken, of waarom niet.
  - Ze noemt onder wiens verantwoordelijkheid ze is gemaakt, met de functie en niet met een registratienummer.
  - Een beoordeling mag onvolledig worden opgeslagen, als versie. **Aanbieden** kan pas als alle onderdelen en de
    verantwoordelijke zijn ingevuld, behalve bij een afwijzing omdat het gezin niet meewerkt (R-093).
  - Een document kan erbij: een stuk dat voor deze beoordeling nodig is, met een soort uit een vaste lijst voor Jeugd. De
    ouder ziet het alleen als het is vrijgegeven en R-039 slaagt.
  - De beoordeling is niet zichtbaar in het portaal. [P] De motivering in de beschikking wel.
- Open vragen:
  - [Q] Welke afwegingen een gemeente over eigen mogelijkheden maakt, hoort in de verordening (B-024 art. 2.9; B-065). Het systeem kent die niet. Afwijzen
    op die grond kan alleen als de gemeente het artikel invulde (R-093); of het genoeg uitwerkt, beoordeelt de gemeente.
- Keuzes bij het bouwen (J5) [P]:
  - De soorten: `informatie van school`, `verslag van een hulpverlener`, `stuk van de ouder` en `ander stuk`. Geen vrije omschrijving.
    Het plan noemde één document; het systeem staat er meer toe.
  - Een onderdeel heeft hoogstens 4000 tekens, de verantwoordelijke 100 en geen cijfers: een functie heeft die niet, een
    registratienummer wel.
  - Slaat een ander scherm intussen op, dan wordt opslaan geweigerd en blijft de eigen tekst staan.
  - Vrijgeven kan niet terug, net als bij de Wmo (R-018).
- Concept-cases: V-J12, V-J24.
- Code: `apps/api/src/jeugd/domain/beoordeling.ts` en `domain/document.ts`, `application/beoordelen.ts`, `jeugddocumenten-consulent.ts` en
  `jeugddocumenten-ouder.ts`, migratie `0048-jeugd-beoordeling`; wat voor elk domein gelijk is aan een document staat in
  `apps/api/src/documentinhoud/`. De schermen `JeugdbeoordelingScherm.tsx` en `JeugddocumentenScherm.tsx` in de werkplek, en
  `GedeeldeDocumenten.tsx` in het portaal (J5). Aanbieden: R-043.

## R-043 Het besluit

- Bron:
  - B-007, Awb art. 3:40 en 3:41 lid 1 [F]: een besluit werkt pas na bekendmaking, door toezending of uitreiking aan wie het
    gericht is, onder wie de aanvrager. Art. 3:45, 3:46, 6:7 en 6:8 lid 1 [F]: een motivering, en bezwaar binnen zes weken
    vanaf de dag na de bekendmaking. Art. 10:3 [F]: mandaat.
  - B-007 art. 2:8 en 2:10 [F]: elektronisch alleen met instemming, en binnen 48 uur een kennisgeving; vanaf 2027-01-01
    noemt die ook wat voor bericht het is, de gevolgen en de termijn (B-035).
  - B-089 [F]: de voorziening voor jeugdhulp van de Jeugdwet geldt vanaf 2015-01-01.
  - Twee mensen voor voorbereiden en vaststellen: eigen productregel [P].
- Geldig: zie boven.
- Regel:
  - De jeugdconsulent bereidt een toekenning of een afwijzing (R-093) voor, of het besluit om de aanvraag niet te behandelen (R-094). Wat hieronder over de hulp, de aanbieder, het product en de toewijzing staat,
    geldt alleen bij een toekenning. Daarbij hoort: de voorziening in natura, de aanbieder, de periode, de omvang en de
    motivering. De eenheid en de frequentie komen uit de lijsten van iJw (B-062).
  - [P] Een ingangsdatum of einddatum vóór 2015-01-01 is `422` (`ingangsdatum voor 2015`, `einddatum voor 2015`; GC-219): toen gold de
    Jeugdwet nog niet (B-089 [F]), dus het is een typefout in het jaartal (AUD-047). [P] Het scherm noemt een ingangsdatum die vóór de
    aanvraag of meer dan een jaar erna ligt, en een einddatum meer dan tien jaar na de ingangsdatum; opslaan kan dan gewoon.
  - De jeugdbesluitvormer stelt vast. Stemde de ouder in met berichten via het portaal en is het kind jonger dan twaalf, dan
    maakt diezelfde handeling het besluit ook bekend; anders gaat het per post (hieronder). Wie een versie van dit concept opsloeg of aanbood, stelt
    het niet vast. Dat geldt ook voor wie een versie van de beoordeling schreef [P] (AUD-032, akkoord 2026-12-24; GC-224). Een
    uitzondering per gemeente, zoals bij de Wmo (R-030), is er bij Jeugd niet.
  - Jeugd ondertekent met een eigen functie en een eigen mandaatbesluit, los van de Wmo [P] (AUD-030, akkoord 2026-12-24; GC-225). Zolang de
    gemeente ze niet allebei instelde, geven aanbieden en vaststellen `422` met `gemeente niet ingesteld`. Het scherm zegt dat al voordat de
    consulent aanbiedt.
  - Het systeem weigert vaststellen, met een auditregel, bij: geen aangeboden concept; een ontbrekend deel; een concept
    of een beoordeling die veranderde sinds de besluitvormer haar las [P]; geen bevoegde aanvrager (R-039); geen uitkomst
    `geen bezwaar gebleken` waar die nodig is (R-040); niet bij een afwijzing.
  - De jeugdbesluitvormer kan een aangeboden besluit **terugsturen** naar de consulent, met een verplichte reden van hoogstens 2000 tekens
    (`reden ontbreekt`, `reden te lang`), ook als vaststellen op dat moment niet kan (AUD-066, akkoord 2026-12-24; GC-232). [P]
    - Net als bij vaststellen noemt hij de versies die hij las, en doet hij het niet als hij zelf voorbereidde. Het gezag wordt niet opnieuw
      opgevraagd: er gaat niets naar de ouder.
    - Het besluit gaat van zijn lijst. De consulent krijgt de taak `besluit teruggestuurd` en leest de reden bij het besluit. Beide blijven
      staan tot hij opnieuw aanbiedt; dezelfde inhoud opnieuw aanbieden mag, en maakt een nieuwe versie van het concept.
    - De beslistermijn loopt door. De auditregel noemt de reden niet. De ouder ziet er niets van.
  - Of de ouder instemde met het portaal, ziet de consulent vanaf het toewijzen, met wat dat voor het besluit betekent. Het portaal
    zegt het de ouder vóór de keuze en bij de aanvraag. [P] (AUD-004)
  - Slaagt het, dan ontstaan in één transactie het besluit met de dagtekening, een bericht voor de aanvrager en de toewijzing
    (R-044). De beschikking noemt de laatste dag voor bezwaar.
  - Bij het besluit staan de versie van het programma en de rol waarin de medewerker besloot, zoals bij de Wmo (R-030 van wmo-aanvraag) [P]
    (akkoord 2026-12-25; AUD-073). Ook per post. Geen van beide staat in de tekst.
  - **Per post** [P] (akkoord 2026-12-23; AUD-004, AUD-002), voor een ouder die niet instemde met berichten via het portaal, en voor
    elke ouder van een kind dat op de dag van vaststellen twaalf of ouder is of van wie de geboortedatum niet bekend is:
    - Vaststellen legt de tekst en de dagtekening vast. Het besluit is dan `vastgesteld, nog te versturen`: nog niet bekendgemaakt (B-007
      art. 3:41 [F]), dus zonder laatste dag voor bezwaar, zonder bericht en zonder toewijzing.
    - De consulent van de aanvraag krijgt de taak `besluit versturen`. Hij opent de brief en drukt hem af. Het openen toetst R-039 opnieuw; is
      de ouder niet bevoegd, dan is er geen brief en ontstaat de taak `bevoegdheid veranderd`.
    - Hij legt vast op welke dag de brief op de post ging. Die dag is de dag van bekendmaken: de zes weken lopen vanaf de dag erna (art. 6:8
      [F]), en in dezelfde transactie ontstaat de toewijzing (R-044).
    - De dag ligt niet vóór de dagtekening, niet in de toekomst, en niet vóór de dag waarop de brief voor het eerst met gezag is geopend. Hij
      wordt één keer vastgelegd en verandert niet.
    - Het systeem verstuurt en drukt zelf niets af. In de brief en op het scherm staat geen adres.
    - De ouder ziet in het portaal de dag van het besluit en de dag van versturen, niet de tekst. Is het kind twaalf, dan ziet hij de
      aanvraag daar niet meer (R-039).
  - Het dossier gaat daarmee **niet** dicht (R-046).
  - Trok de ouder de aanvraag in, dan komt er geen besluit (R-049).
  - De mail zegt dat er een bericht van de gemeente klaarstaat. Ze noemt het kind, de zaak en het woord Jeugd niet. Vlak
    voor elke poging geldt R-039; is de ouder niet meer bevoegd, dan gaat er geen mail en ontstaat een taak.
- Open vragen:
  - [Q] Noemt "een besluit op een aanvraag van u" genoeg over de aard en de gevolgen (vraag 6 in het plan)? De link gaat naar het
    bericht zelf.
  - [Q] Welk bewijs van verzending is genoeg als de ouder zegt dat er niets kwam (aangetekend, een verzendlijst)? Jurist.
  - [Q] Moet het adres op de brief, en wie mag het dan zien? Een geheim adres mag niet uitlekken (JG-I5). Privacy officer.
  - [Q] Vóór migratie 0068 stond onder een jeugdbesluit de functie van de Wmo. Wat dat voor zo'n besluit betekent, als het mandaat daar niet
    gold, is een vraag voor de jurist. In de PoC gaat het alleen om synthetische besluiten.
- Keuzes bij het bouwen (J6) [P]:
  - Een nieuwe versie van het concept of van de beoordeling trekt de aanbieding in: de consulent biedt opnieuw aan. Een
    knop om terug te sturen was er eerst niet; sinds 2026-12-24 wel (AUD-066).
  - Wijzigt de gemeente na het aanbieden wie er ondertekent of het mandaatbesluit, dan vervalt de aanbieding ook (besloten door Matthijs op
    2026-12-24; ADR-0037, aanvulling 2026-12-24; AUD-016). Vaststellen geeft `409`, `inrichting veranderd`. De consulent krijgt de taak
    `besluit opnieuw aanbieden`, die vanzelf verdwijnt. Dezelfde inhoud opnieuw aanbieden maakt een nieuwe versie van het concept.
  - Wijzigt de gemeente na het aanbieden de productcategorie of de productcode, dan vervalt de aanbieding ook (besloten door Matthijs op 2026-12-28;
    ADR-0052, aanvulling 2026-12-28). De aanbieder kiest de consulent zelf en staat al in het concept. Vaststellen geeft `409`, `aanbod veranderd`, en de
    consulent krijgt dezelfde taak. Een vastgesteld besluit houdt het product waarmee het is vastgesteld, ook als het nog op de post moet. Een aanbieding
    van vóór deze regel volgt het product van nu.
  - Een product of aanbieder stopt op een dag (besloten door Matthijs op 2026-12-25; ADR-0051, aanvulling 2026-12-25; AUD-071). De vroegste laatste
    dag van het product en de aanbieder telt; op die dag zelf kan jeugdhulp nog ingaan.
    - Na die dag staat de aanbieder niet meer in de lijst waaruit de consulent kiest. Staat hij al in het concept, dan blijft hij daar staan: de
      ingangsdatum kan vóór de laatste dag liggen. De lijst noemt de laatste dag.
    - Ligt de ingangsdatum na de laatste dag, dan geeft aanbieden `422` met `product beëindigd`. Wacht het besluit al op vaststellen, dan geeft
      vaststellen `409` met dezelfde reden, gaat het van de lijst van de jeugdbesluitvormer en krijgt de consulent de taak `besluit opnieuw
      aanbieden`.
    - Een vastgesteld besluit verandert niet, ook niet als het nog op de post moet. Jeugdhulp die al is toegekend, loopt door.
    - Een product gaat nooit weg. De database weigert dat, ook voor de beheerrol (R-075 van wmo-melding).
  - Welk product van de aanbieder geldt, hangt af van de dag waarop de jeugdhulp ingaat (besloten door Matthijs op 2026-12-28; ADR-0052, tweede aanvulling
    2026-12-28; R-075 van wmo-melding). Een wijziging die de gemeente plant, raakt dus meteen een aangeboden besluit waarvan de hulp op of na die dag ingaat.
    Een aanbieder van wie het product nog moet ingaan, staat al in de lijst, met die dag erbij. Gaat de hulp eerder in, dan geeft aanbieden `422` met
    `product nog niet ingegaan`.
  - Is er na het bekendmaken gezamenlijk gezag, dan krijgt de consulent de taak `bekendmaking aan de andere ouder` (R-040). Hij sluit haar
    zelf af; wat hij besloot, legt het systeem niet vast.
  - Eén e-mailadres en één keuze per persoon, voor beide domeinen; de instemming per aanvraag (ADR-0031, aanvulling 2026-12-22, optie 3A).
  - De ontvangstbevestiging geeft ook een mail. De tekst staat in de aanvulling op ADR-0031.
  - Wordt het kind twaalf tussen vaststellen en versturen, dan gaat de brief gewoon weg. Verliest de ouder het gezag, dan blijft het besluit
    liggen, met een taak. Wat dan moet, is nog niet gebouwd (AUD-003).
  - Stond het besluit al in het portaal voordat het kind twaalf werd, en is de mail nog niet weg, dan gaat er geen mail meer: die wijst
    naar een bericht dat de ouder niet meer kan openen.
- Golden cases: GC-198, GC-200, GC-214, GC-219, GC-224, GC-225, GC-232, GC-249 en GC-262. Concept-cases: V-J10, V-J13, V-J14, V-J15.
- Code: `apps/api/src/jeugd/domain/besluit.ts`, `application/besluit-voorbereiden.ts`, `jeugdbesluiten.ts`, `besluit-per-post.ts` en `jeugdkennisgeving.ts`,
  migraties `0049-jeugdbesluit`, `0050-jeugdkennisgeving`, `0058-jeugdbesluit-per-post`, `0068-ondertekening-per-domein`,
  `0073-jeugdbesluit-terugsturen` en `0084-versie-en-rol-bij-besluit`; de kennisgever voor alle domeinen in `apps/api/src/kennisgeving/`; in de
  werkplek `JeugdbesluitScherm.tsx`, `JeugdBesluitVersturen.tsx`, `JeugdbesluitenScherm.tsx` en `JeugdVaststellenScherm.tsx`. De toewijzing: R-044.

## R-044 De toewijzing aan de aanbieder

- Bron:
  - B-060 art. 6c.1 lid 2 en 3 [F]: bij de inspanningsgerichte variant elektronisch berichtenverkeer volgens iJw. B-061
    OP086 [F]: toewijzen altijd met een bericht.
  - B-061 OP001 en OP002 [F]: de gezagsdrager gaat als relatie mee. OP076 [F]: contactgegevens alleen als dat nodig is. OP130
    [F]: een naam, en een adres of telefoonnummer. OP003 [F]: geen berichtenverkeer als dat de veiligheid ernstig in
    gevaar brengt.
  - B-062 [F]: de JW301 in versie 3.2; relatiesoort 10 is ouder.
  - B-061 TR056 en TR332 [F]: een unieke identificatie, en een toewijzingsnummer dat uniek is per gemeente en domein.
  - B-024 art. 7.4.0 lid 1 onder a en c [F]: gegevens verwerken voor het inzetten en bekostigen. [Q] Of dat genoeg is om ze te
    verstrekken: privacy officer (vraag 4 in het plan).
- Geldig: zie boven.
- Regel:
  - Een toekenning in natura geeft, zodra ze is bekendgemaakt, precies één toewijzing met één toewijzingsnummer uit de reeks van Jeugd, en één
    JW301 in de wachtrij. Het product is dat van het vaststellen (R-043). [P]
  - In het bericht staan het kind als cliënt, het product, de periode, de omvang en **de aanvrager als gezagsdrager**, met
    relatiesoort `ouder`. Meer niet: geen hulpvraag, beoordeling of motivering, en niets over de andere ouder.
  - Het adres van de gezagsdrager gaat alleen mee als het gelijk is aan dat van het kind. Anders gaat het bericht niet
    automatisch: de consulent krijgt een taak om te beoordelen welk contactgegeven nodig en veilig is. [P]
  - Het systeem toetst zelf dat de gezagsdrager erin staat, met een contactgegeven. De XSD eist dat niet (proef van
    2026-12-22, ADR-0044).
  - De consulent kan bij het voorbereiden "niet via het berichtenverkeer" kiezen, met een reden (OP003). Dan ontstaat de
    toewijzing zonder bericht en met een taak.
  - Al bij het aanbieden van het besluit (R-043) toetst het systeem of er een geldige JW301 te maken is, en anders weigert het met wat er
    mist: bijvoorbeeld een leeg verplicht veld of een ouder zonder BSN. Alleen een telefoonnummer als contactgegeven is genoeg. [P]
    (akkoord 2026-12-22)
  - Vlak voor elke poging geldt R-039. Is de gezagsdrager veranderd, dan gaat het bericht niet weg en ontstaat een taak.
  - Wacht het bericht nog, dan kan de jeugdconsulent met de zaak de toewijzing **zelf afronden**. Het systeem trekt het bericht in en biedt het
    nooit meer aan, ook niet als het gezag weer klopt, en vraagt er het gezag niet meer voor op. De stand wordt `ingetrokken` en de taak
    verdwijnt. De consulent legt vast hoe het met de hulp verder gaat (R-045). Het is niet terug te draaien, en het scherm zegt dat vooraf.
    [P] (AUD-027, akkoord 2026-12-24)
  - Is de verzender net met het bericht bezig, dan wint wie het eerst was. Een aangenomen bericht is niet meer in te trekken: `409`, `bericht al
    verzonden`.
  - Kan of mag een toewijzing niet weg, dan noemt de taak de **reden**, uit een vaste lijst: `gezagsdrager veranderd`, `bron niet
    bereikbaar`, `contactgegeven beoordelen`, `niet via het berichtenverkeer` of `bericht niet geldig`. [P] (akkoord 2026-12-22) Zo weet de
    consulent wat hij moet doen, zonder de zaak door te zoeken.
- Open vragen:
  - [Q] Moet bij gezamenlijk gezag ook de andere gezagsouder mee? OP002 zegt "de gezagsdrager". Servicedesk iStandaarden.
  - [Q] De standaard vraagt een nummer voor elke relatie en zegt niet welk. Wij geven `1`, geen BSN van de ouder. Servicedesk
    iStandaarden.
  - [A] Alleen Nederlandse telefoonnummers, met landnummer 0031.
  - [Q] Hoe gaat een toewijzing als bericht naar de aanbieder als een ander dan de aanvrager het gezag kreeg, bijvoorbeeld een voogd? Nu rondt
    de consulent haar zelf af. Servicedesk iStandaarden.
- Keuzes bij het bouwen (J8) [P]:
  - De consulent vult het telefoonnummer in bij het voorbereiden, als de ouder geen adres met het kind deelt. Het systeem haalt het nooit
    zelf ergens vandaan. De jeugdbesluitvormer en de ouder zien het niet.
  - De reden om geen bericht te sturen (OP003) ziet de jeugdbesluitvormer wel, want die stelt het besluit vast. In de tekst van het
    besluit staat ze niet.
  - Lukt het bericht bij het bekendmaken toch niet, bijvoorbeeld omdat de ouder na het aanbieden verhuisde, dan is het besluit genomen en
    ontstaat de toewijzing zonder bericht, met een taak.
  - De leeftijd telt niet, ook niet op het moment van het besluit (R-039, akkoord 2026-12-23): de ouder met gezag gaat als relatie mee.
  - Heeft de ouder volgens de bron geen gezag meer, dan toetst de verzender opnieuw na een uur in plaats van na vijf minuten; zweeg de
    bron, dan na vijf minuten. Klopt het gezag weer, dan gaat het bericht vanzelf weg en vervalt de taak.
  - Dezelfde reden geeft geen tweede taak, ook niet als de consulent de eerste al afsloot.
  - Zolang het bericht nog wacht, sluit de consulent de taak erover niet af: `niet verzonden`, `gezagsdrager veranderd` en `bron niet
    bereikbaar`. Het systeem probeert het bericht zelf en de taak verdwijnt als het weg is. Tot 2026-12-24 kon dat wel, en dan wachtte
    toegekende hulp zonder dat iemand het nog zag (AUD-027); het dossier kon toch al niet dicht (R-046). Wil hij niet langer wachten, dan rondt
    hij de toewijzing zelf af.
  - Elke toets die het bericht tegenhoudt, geeft wel een eigen auditregel `verstrekken aan aanbieder tegengehouden` (ADR-0043,
    akkoord 2026-12-23).
- Concept-cases: V-J14, V-J16, V-J17. Golden case: GC-229.
- Code: `apps/api/src/jeugd/domain/aanbiedertoewijzing.ts` (het bericht, de redenen en de standen), `application/toewijzingsberichten.ts`
  (de proef bij het aanbieden, de toewijzing bij het bekendmaken), `application/jeugdverzender.ts` (de toets vlak voor het verzenden),
  `adapters/ijw/` (de JW301, getoetst tegen de XSD) en de migraties `0052-jeugdtoewijzing-aan-aanbieder` en
  `0055-ketenverzender-leest-tot-aangenomen` (de verzender leest de JW301 tot de aanname) en `0071-jeugdtoewijzing-zelf-afronden`; in de
  werkplek `JeugdbesluitScherm.tsx`, `JeugdToewijzing.tsx` en `JeugdAfronden.tsx` (J8).

## R-045 Het retourbericht en opnieuw versturen

- Bron:
  - B-061 OP090 [F]: een retourbericht binnen drie werkdagen; de verzender merkt zelf dat het ontbreekt. IV028 [F]: één
    per heenbericht, zonder retourcodes is het volledig goedgekeurd. OP286 [F]: een afgekeurd bericht geldt als niet
    verzonden. IV066 [F]: opnieuw versturen met hetzelfde toewijzingsnummer.
  - Dezelfde telling van werkdagen en dezelfde opvolging als R-032 en R-033: eigen productregel [P]. Het zijn eigen regels van
    Jeugd; alleen de rekenregel voor werkdagen wordt gedeeld.
- Geldig: zie boven.
- Regel:
  - De toewijzing heeft één van deze standen: `klaargezet`, `verzonden` (de keten nam het bericht aan), `geaccepteerd` (retour zonder
    codes), `afgekeurd` of `uitgebleven`. Kwam er geen bericht, dan is de stand `geen bericht`; trok de consulent het in, dan `ingetrokken`
    (R-044). Geen van de standen zegt dat de hulp is begonnen.
  - Na een transportfout biedt het systeem **hetzelfde** bericht opnieuw aan. Na `afgekeurd` of `uitgebleven` ontstaat
    een taak, en maakt de consulent een **nieuw** bericht: een nieuwe identificatie, hetzelfde toewijzingsnummer.
  - Elke poging staat vast voordat het bericht weggaat, met de auditregel `verstrekken aan aanbieder begonnen`. Valt de database daarna weg, dan
    is de uitkomst `onbekend`. De consulent ziet dat bij het bericht, ook als een latere poging wel lukte. Het systeem biedt hetzelfde bericht
    na de gewone wachttijd opnieuw aan. Dezelfde regel als R-033. [P] (AUD-044, akkoord 2026-12-24)
  - Rondt de consulent de toewijzing zelf af (R-044) terwijl van een poging de uitkomst niet bekend is, dan zegt het scherm vooraf dat de
    aanbieder het bericht al kan hebben. De stand wordt `ingetrokken`, en het scherm zegt dan niet dat het bericht niet is verstuurd. [P]
  - Per taak hoogstens één nieuw bericht, ook als twee verzoeken tegelijk komen.
  - Sluit de consulent een taak over de toewijzing af, of rondt hij haar zelf af (R-044), dan kiest hij een **uitkomst**: `hulp op een andere
    manier toegewezen`, `hulp gaat niet door` of `anders`. Daarbij schrijft hij een toelichting van hoogstens 500 tekens. Ontbreekt een van de
    twee, dan weigert het systeem (`422`) en blijft de taak open. [P] (AUD-028, akkoord 2026-12-24)
  - Een retourbericht hoort bij het heenbericht met dezelfde identificatie. Hoogstens één per heenbericht: is er al een antwoord, dan
    verandert een tweede niets.
  - Een laat retourbericht op een ouder bericht verandert de stand van het nieuwste bericht niet. Komt het na het sluiten van
    het dossier, dan ontstaat een taak voor het team; het dossier gaat niet vanzelf open.
- Open vragen:
  - [Q] Wat als het oude bericht alsnog wordt goedgekeurd terwijl het nieuwe onderweg is? [P] De consulent ziet beide standen; het
    systeem trekt niets in.
- Keuzes bij het bouwen (J8) [P]:
  - Het systeem vraagt zelf om het retourbericht en vraagt niets meer als het er is. Een dubbel retourbericht komt dus niet binnen, en de
    auditregel `retourbericht dubbel` uit het voorstel is er niet. Bij een echte aansluiting, waar berichten binnenkomen, is dat opnieuw
    een vraag.
  - Is een bericht na de retourtermijn nog door geen keten aangenomen, dan krijgt de consulent de taak `niet verzonden`. Hij kan dan geen
    nieuw bericht maken, want het oude staat nog klaar en zou de aanbieder dubbel bereiken.
  - Opnieuw versturen haalt kind en ouder opnieuw uit de BRP. De consulent kan een ander telefoonnummer opgeven; dat staat alleen in
    het bericht.
  - De consulent ziet elk bericht met de stand en de retourcodes, nooit de inhoud.
  - Komt het antwoord pas na het sluiten, dan is dat de taak `retourbericht na sluiten` bij de consulent (R-046, J9).
  - De taak `retourbericht na sluiten` vraagt geen uitkomst. Het dossier is dan al dicht, en de consulent bevestigt alleen dat hij het antwoord
    las. Een uitkomst bij een taak die niet over de toewijzing gaat, weigert het systeem, zodat ze niet ongemerkt verdwijnt.
  - Het systeem doet niets met de keuze `hulp gaat niet door`. Het dossier houdt de bewaarcategorie van een verstrekte voorziening (R-046),
    want het besluit was genomen.
- Concept-cases: V-J18, V-J19. Golden case: GC-230.
- Code: `apps/api/src/jeugd/domain/aanbiedertoewijzing.ts`, `domain/afronding.ts` (de uitkomst en de toelichting),
  `application/toewijzing-volgen.ts` en `application/jeugdverzender.ts`; het proces zelf staat in `apps/api/src/berichtenverkeer/` (ADR-0044),
  met de poging vooraf in migratie `0072-verzendpoging-zonder-uitkomst`;
  in de werkplek `JeugdToewijzing.tsx`, `JeugdTaken.tsx` en `JeugdAfronden.tsx` (J8).

## R-046 Het dossier sluiten en bewaren

- Bron:
  - B-052, de selectielijst van 2020, resultaat 8.1.2 [F]: een verstrekte individuele jeugdhulpvoorziening wordt vernietigd na
    twintig jaar, of zoveel langer als de zorg van een goed jeugdhulpverlener vraagt, en eerder op verzoek. Herkomst: Jeugdwet
    art. 7.3.8 lid 3 en 7.3.9.
  - B-024 art. 7.3.8 [F]: die bewaarplicht richt zich tot de jeugdhulpverlener. Voor de gemeente is de selectielijst de
    grondslag (B-022 art. 12.2; B-069).
  - B-038 art. 2.5 [F]: per document de categorie en de bewaartermijn.
  - B-052 par. 1.4 [F]: wat bij een zaak hoort, volgt de termijn van die zaak.
  - Sluiten als eigen handeling: eigen productregel [P].
- Geldig: zie boven.
- Regel:
  - De jeugdconsulent met de zaak sluit het dossier. Dat kan alleen als het besluit is bekendgemaakt, de toewijzing `geaccepteerd` is
    of zonder bericht is afgehandeld, en er geen taak, mail of verzending openstaat. Na een afwijzing is er geen toewijzing (R-093). Anders zegt het systeem wat er openstaat.
  - Een gesloten dossier krijgt de categorie van Jeugd voor "verstrekt": 8.1.2, twintig jaar. De vroegste dag van
    vernietigen is dezelfde dag en maand, twintig jaar na de laatste vastlegging, met dezelfde rekenregel als R-034.
  - De twintig jaar begint nooit eerder dan de einddatum van de toekenning, ook als het dossier eerder dicht ging. Is die datum niet
    ingevuld, dan is er geen vroegste dag. [P] (akkoord 2026-12-22)
  - De berichten aan en van de aanbieder (JW301 en JW302) horen bij het dossier. Ze krijgen de categorie en de termijn van de zaak, geen eigen
    termijn. [P] (akkoord 2026-12-22)
  - Een open dossier heeft geen categorie. Heeft de gemeente geen rij voor Jeugd, dan staat er "geen categorie, wordt niet
    vernietigd". Het systeem neemt nooit de termijn van de Wmo over.
  - Trekt de ouder de aanvraag in, dan sluit diezelfde handeling het dossier (R-049). Er is dan niets verstrekt, dus het krijgt geen categorie
    en wordt niet vernietigd. [P] (akkoord 2026-12-23) Hetzelfde geldt voor een dossier na een afwijzing (R-093), na doorsturen (R-095) en na sluiten zonder
    besluit (R-096).
  - Bij het gesloten dossier staat wat nog kan komen: bezwaar tot de genoemde dag, en "start door de aanbieder: niet bekend
    in dit systeem".
  - Jeugdzaken komen niet op de vernietigingslijst en worden niet vernietigd (de grenzen in het plan).
  - Een persoon blijft zolang er in **enig** domein iets naar hem wijst. Het vernietigen van een Wmo-zaak verwijdert dus nooit een
    persoon die ook in een Jeugdzaak staat, en zegt niet waarom hij blijft.
- Open vragen:
  - [Q] Begint de twintig jaar bij het sluiten, bij de laatste wijziging of bij het einde van de hulp, en wie weegt "zoveel langer"? Archivaris (vraag 8).
  - [Q] Klopt het dat een los iJw-bericht de termijn van de zaak volgt, of telt daarvoor een eigen resultaat? Archivaris.
- Keuzes bij het bouwen (J9) [P]:
  - `afgekeurd`, `uitgebleven` en `geen bericht` houden het sluiten tegen zolang de taak erover openstaat. Sloot de consulent die taak af, dan
    is het buiten het systeem geregeld en mag het dossier dicht. Hetzelfde geldt voor `ingetrokken`: dan is er geen taak meer.
  - De uitkomst en de toelichting (R-045) horen bij het dossier. De consulent leest ze ook na het sluiten, en ze volgen dezelfde bewaartermijn. In
    de audittrail staat alleen de handeling, want de toelichting is vrije tekst en kan persoonsgegevens bevatten. [P] (akkoord 2026-12-24)
  - Een taak die is gesloten voordat de uitkomst verplicht was, heeft er geen. Het systeem vult niets achteraf in.
  - De taak `kind twaalf geworden` houdt niets tegen: die gaat nooit dicht, want het kind blijft twaalf of ouder.
  - Een lopende bezwaartermijn houdt niets tegen. Het scherm noemt de dag.
  - Heropenen kan niet. Aan een gesloten dossier verandert niets meer (409 `dossier gesloten`), op twee dingen na: de ouder blokkeren of een
    blokkade opheffen, want die geldt voor het kind en ook voor een andere aanvraag, en de taak `retourbericht na sluiten` afsluiten. De brief
    over een intrekking, een doorsturing of een sluiting openen kan ook nog; die verandert niets aan het dossier (R-049, R-095, R-096).
  - Uitzondering: een zaak die **zonder besluit** is gesloten, kan de consulent wel heropenen (R-096).
  - Het blokkeren en die taak schuiven de laatste wijziging op, net als het late antwoord zelf. De dag wordt dus hoogstens later, nooit eerder.
  - Een gesloten dossier staat in geen lijst met werk en telt niet als open werk bij het beheer van teams. Komt er een laat antwoord, dan staat
    het weer in de lijst van de consulent en van het team, tot de taak dicht is. Wat zonder besluit is gesloten, staat nog zes weken in een aparte lijst (R-096).
  - Laat is elk antwoord dat er bij het sluiten nog niet was. Het systeem telt de antwoorden en vergelijkt geen tijdstippen: de verzender
    werkt naast het sluiten, en zijn ronde kan eerder zijn begonnen.
  - De ouder ziet in het portaal niets van het sluiten na een besluit; het besluit en de gedeelde documenten blijven te zien zolang hij bevoegd is.
- [Q] Wie leest een gesloten dossier als de consulent uit het team gaat? Herverdelen kan alleen met een open taak. Voor de PoC niet geregeld.
- Concept-cases: V-J14, V-J20, V-J22.
- Code: `apps/api/src/jeugd/domain/dossier.ts` (wat openstaat en de bewaring), `application/dossier-sluiten.ts` en `application/jeugddossier.ts`,
  `adapters/database/jeugddossier-opslag.ts`, migratie `0053-jeugddossier-sluiten`; de rekenregel is die van R-034 in
  `apps/api/src/archief/domain/bewaartermijn.ts`; in de werkplek `JeugdDossier.tsx` (J9). Het behoud van de persoon staat in
  `apps/api/src/archief/adapters/database/persoon-in-gebruik.ts` (J2).

## R-047 De woonplaats van het kind

- Bron:
  - B-024, Jeugdwet art. 2.3 lid 1 [F]: het college treft voorzieningen voor een jeugdige met zijn woonplaats in de gemeente.
  - B-024 art. 1.1, `woonplaats` [F]: het woonadres; bij verblijf het woonadres daarvóór; anders de inschrijving van de moeder bij de
    geboorte, of waar het kind werkelijk verblijft.
  - Vastleggen vóór het besluit, met de grond: eigen productregel [P] (akkoord 2026-12-22).
- Geldig: zie boven.
- Regel:
  - De jeugdconsulent met de zaak legt vast of het kind zijn woonplaats `in deze gemeente` of `in een andere gemeente` heeft, en op welke
    grond: `woonadres`, `woonadres voor het verblijf`, `inschrijving van de moeder bij de geboorte` of `werkelijk verblijf`. De laatste rij
    telt; een eerdere verdwijnt niet.
  - Zonder die vastlegging kan geen besluit worden aangeboden of vastgesteld. Met een andere gemeente kan een toekenning dat niet, en een afwijzing
    alleen met die grond (R-093; GC-311).
  - Het systeem leidt de woonplaats niet zelf af uit de BRP. Dat het kind bij de aanvraag in de gemeente staat ingeschreven (R-037), is
    een ingang en geen oordeel.
  - Vastleggen kan zodra de consulent de zaak heeft opgepakt, tot het besluit is bekendgemaakt.
- Open vragen:
  - [Q] Wat gebeurt er met de aanvraag als een andere gemeente verantwoordelijk is: doorsturen (B-007 art. 2:3), afwijzen of overdragen?
    Besloten op 2026-12-31: afwijzen (R-093) of, als het duidelijk is, doorsturen (R-095; GC-322).
- Golden case: GC-311. Concept-case: V-J14.
- Code: `apps/api/src/jeugd/domain/woonplaats.ts`, `application/woonplaats-vastleggen.ts`, migratie `0049-jeugdbesluit` (J6).

## R-049 Een aanvraag jeugdhulp intrekken

- Bron:
  - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek van een belanghebbende om een besluit te nemen. Art. 2:8 [F]: elektronisch
    berichten alleen als de geadresseerde dat liet weten.
  - B-057, BW art. 1:245 en 1:253i lid 1 en 3 [F]: wie het gezag heeft, vertegenwoordigt het kind; samen, of alleen als er één gezagsouder is.
  - B-052, resultaat 8.4.1 [F]: een afgebroken voorziening in het sociaal domein, zes weken.
  - B-020, AVG art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig. Daarom geen reden.
  - Dat de consulent het vastlegt, tot het vaststellen, zonder besluit en met een bevestiging, en alleen bij één ouder met gezag: eigen
    productregel [P], besloten door Matthijs op 2026-12-23 (ADR-0045, aanvulling Jeugd).
- Geldig: vanaf 2026-12-23; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De ouder die aanvroeg, laat weten dat hij niet verder wil. De jeugdconsulent met de zaak legt dat vast, na het oppakken: de dag, en de
    manier (`brief`, `e-mail`, `telefoon` of `balie`). Geen reden en geen vrije tekst. Wie de zaak niet heeft, krijgt `404`.
  - De dag ligt niet in de toekomst en niet vóór de datum van ontvangst; anders `422` met de reden.
  - Het kan tot het besluit is vastgesteld (R-043). Daarna `409`, `al vastgesteld` of `al bekendgemaakt`. Een tweede keer: `409`,
    `dossier gesloten`.
  - Het systeem toetst het gezag op dat moment opnieuw, als handeling van de gemeente (R-039): de leeftijd van het kind telt niet. Het weigert
    met `422` als de aanvrager niet bevoegd is (`aanvrager niet bevoegd`, met de taak `bevoegdheid veranderd`), als de bron zwijgt
    (`gezagsbron niet bereikbaar`) en als een andere ouder ook het gezag heeft (`andere ouder heeft ook het gezag`), wat die ouder ook zei
    (R-040). De aanvraag loopt dan door.
  - In dezelfde transactie gaat het dossier dicht (R-046). Er komt geen besluit, geen toewijzing en geen termijn voor bezwaar; elke open taak
    vervalt en er loopt geen beslistermijn meer. Het dossier krijgt geen categorie.
  - **De bevestiging** noemt de dag, de manier, het kind, de voorziening, dat er geen besluit komt, en wat de ouder kan doen als het niet
    klopt. Stemde hij in met berichten via het portaal en is het kind jonger dan twaalf, dan is het een bericht `aanvraag ingetrokken`. De mail
    daarbij noemt het kind, Jeugd en het intrekken niet (R-043). Anders opent de consulent een brief met dezelfde inhoud en de naam van de
    ouder, zonder adres, zo vaak als nodig. Elke keer geldt R-039 opnieuw; is de ouder niet bevoegd, dan is er geen brief.
  - De ouder ziet in het portaal bij zijn aanvraag dat ze is ingetrokken, zolang hij die mag zien (R-039).
  - Intrekken is niet terug te draaien. Wil de ouder toch jeugdhulp, dan doet hij een nieuwe aanvraag, met een nieuwe beslistermijn. Het scherm
    vraagt eerst om een bevestiging en noemt dit gevolg.
  - Audit: `aanvraag intrekken` en `intrekkingsbrief openen` op de aanvraag, elk ook geweigerd; is de aanvraag bezet, dan `... bezet` (ADR-0033).
- Open vragen:
  - [Q] Mag één van twee ouders met gezag alleen intrekken? Jurist. Tot dan weigert het systeem, en blijft de aanvraag open.
  - [Q] Is een telefoontje genoeg, of moet intrekken schriftelijk? Jurist.
  - [Q] Zes weken (8.4.1), of een langere termijn voor een dossier over een kind? Archivaris.
- Keuzes bij het bouwen [P]:
  - De ouder van een kind dat tijdens de behandeling twaalf werd, kan nog intrekken. De bevestiging gaat dan per brief.
  - Verliest de ouder het gezag na het intrekken, dan opent de brief niet meer. Er komt dan geen taak, want het dossier is dicht.
- Golden cases: GC-204
- Code: `apps/api/src/intrekking/domain/intrekking.ts` (de dag en de manier, gedeeld met R-048 van wmo-aanvraag);
  `apps/api/src/jeugd/domain/intrekking.ts` (het gezag en de bevestiging); `application/jeugdaanvraag-intrekken.ts`
  (`POST /jeugd/aanvragen/:id/intrekking` en `.../intrekking/brief`); migratie `0062-jeugdaanvraag-intrekken`; de tekst van de mail in
  `application/jeugdkennisgeving.ts`.

## R-084 Waar ligt het werk (voorlopig)

- Bron: eigen productregel [P] (ADR-0053; akkoord van Matthijs op 2026-12-30), zoals R-083 van wmo-melding. De wet noemt geen termijn per stap, alleen die voor het
  besluit (R-038). Doel: `jeugd werk verdelen` (R-041).
- Geldig: vanaf 2026-12-30; productregel, geen wettelijke ingangsdatum.
- Regel:
  - Elke aanvraag ligt in hoogstens één stap. De stap volgt uit wat er al is vastgelegd, en past bij wie er aan zet is (R-041):

| Stap | Wacht op | Telt vanaf |
| --- | --- | --- |
| Toewijzen | teamleider | de ontvangst, of de dag waarop een ander team haar zonder consulent kreeg |
| Taak afhandelen | consulent | de dag waarop de oudste open taak ontstond |
| Besluit voorbereiden | consulent | de eerste consulent; na terugsturen die dag; na het wachten op stukken de dag waarop dat ophield |
| Stukken aanleveren | inwoner (de ouder) | de vraag om een aanvulling (R-094) |
| Vaststellen | besluitvormer | het aanbieden |
| Versturen per post | consulent | het vaststellen |
| Antwoord van de aanbieder | aanbieder | het laatste bericht aan de aanbieder |

  - Voor de telling geldt R-083: kalenderdagen, de eerste dag is nul, en een andere consulent of een ander team zet de teller niet terug (GC-296, GC-297). Alleen als de
    aanvraag door een ander team geen consulent meer heeft, ligt ze weer in Toewijzen, vanaf die dag.
  - Een open taak is alleen een eigen stap als de aanvraag anders op iemand anders zou wachten. Teruggestuurd, opnieuw aanbieden en versturen zijn het gewone werk van
    hun eigen stap (GC-297). Dat het kind twaalf is geworden, houdt na het besluit niets meer op en telt dan niet als taak.
  - Een aanvraag die alleen nog gesloten moet worden (R-046), ligt in geen stap. Een gesloten dossier ligt er alleen nog in als er een taak bij openstaat.
  - De `jeugdteamleider` ziet per eigen team en per stap hoeveel aanvragen er liggen en hoelang de langst wachtende. Opent hij een stap, dan staan daar het zaaknummer,
    de dagen en de termijn. **Nooit bij wie de zaak ligt, en geen naam van een kind of ouder.** Geen cijfer per medewerker, geen filter op consulent en geen export.
  - Zonder die rol: 403. Een team waarvan je geen teamleider bent, ook in een andere gemeente: 404, met een auditregel `stappen raadplegen geweigerd` op dat team.
  - De aantallen geven één auditregel `stappen raadplegen` per team, een geopende stap één auditregel `raadplegen` per getoonde aanvraag.
  - Hoelang de stappen duurden in de laatste drie maanden, telt zoals bij de Wmo (R-086 van wmo-melding; GC-300). Een aanvraag is klaar als het besluit bekend is (R-043). Alleen
    het wachten op stukken telt als tijd bij de ouder.
- Gevolgen om te kennen:
  - De dagen zeggen niet of er iemand aan de zaak werkt.
  - Of de nieuwe consulent de aanvraag al oppakte, verandert de stap niet. De kolom "Wacht op" in de teamwerkvoorraad kan dan iets anders zeggen.
  - Vervalt een aangeboden besluit, dan is niet bekend op welke dag. De teller loopt dan vanaf het aanbieden.
- Open vragen: die van R-083 gelden ook hier. [Q] Voor de privacyfunctionaris: vallen deze tellingen onder `jeugd werk verdelen`?
- Golden cases: GC-296, GC-297 en GC-300. De specificatie: `tests/specificaties/jeugdhulp-aanvragen.feature`.
- Code: `apps/api/src/jeugd/domain/stap.ts` en `verloop.ts`, `application/jeugdstappen-bekijken.ts` en, gedeeld met de Wmo en Inkomen, `apps/api/src/doorlooptijd/`;
  `apps/werkplek/src/StappenScherm.tsx` (`/jeugd/team/waar-ligt-het-werk`) en `ZakenInStapScherm.tsx`.

## Een zaak anders laten eindigen (R-093 tot en met R-096)

Besloten door Matthijs op 2026-12-31 (ADR-0055). R-093 is gebouwd in stap 3, R-094 in stap 3 en 4, en R-095 en R-096 in stap 6.
De wettelijke delen zijn gelezen op 2026-12-31 (Jeugdwet `2026-01-01_0`, Awb `2026-12-17_0`).

Wat voor de Wmo en Jeugd gelijk is, staat bij R-088 tot en met R-092 van wmo-aanvraag. Hieronder staat wat bij Jeugd anders is.

## R-093 Een aanvraag jeugdhulp afwijzen

- Bron:
  - B-024, Jeugdwet art. 2.3 lid 1 [F]: jeugdhulp komt er voor zover de eigen mogelijkheden en het probleemoplossend vermogen niet genoeg zijn, voor een
    kind met zijn woonplaats in de gemeente. Art. 1.2 [F]: geen voorziening als een andere wet voorgaat, met uitzonderingen.
  - B-024 art. 2.9 en B-065, 1095 en 1096 r.o. 4.5 tot en met 4.8 [F]: de verordening werkt uit wat eigen mogelijkheden zijn en hoe de gemeente ze
    weegt. Zonder die uitwerking heeft een afwijzing op die grond geen wettelijke basis.
  - B-024 art. 8.1.2 lid 3 [F]: de jeugdige en zijn ouders werken mee voor zover dat redelijkerwijs nodig is. B-118 r.o. 6.2 [F]: doen ze dat niet, dan
    kan de gemeente de behoefte niet vaststellen, en blijft een afwijzing in stand.
  - B-007, Awb art. 3:45, 3:46 en 3:47 [F]: een motivering, zo mogelijk met het wettelijk voorschrift, en de rechtsmiddelen.
  - De vaste lijst met gronden, en dat het systeem geen afwijzing voorstelt: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De jeugdconsulent kiest de uitkomst `toekenning` of `afwijzing`, en bij een afwijzing één of meer gronden met altijd een motivering:

    | Grond | Artikel in de Jeugdwet | Voorwaarde |
    | --- | --- | --- |
    | `eigen mogelijkheden` | 2.3 lid 1, met het artikel uit de verordening | De gemeente vulde dat artikel in |
    | `andere wet` | 1.2 lid 1 | Het scherm noemt de uitzonderingen van lid 2 en 3 |
    | `andere gemeente` | 2.3 lid 1 | De woonplaats is vastgelegd als `in een andere gemeente` (R-047) |
    | `werkt niet mee` | 8.1.2 lid 3 | Wat de gemeente vroeg, en op welke dag of dagen |

  - **Het artikel uit de verordening** is een instelling van de gemeente voor Jeugd, met een geschiedenis (ADR-0051). Is het leeg, dan is `eigen
    mogelijkheden` niet te kiezen, en zegt het scherm waarom. Opslaan met die grond is dan `422`, `artikel verordening ontbreekt`. Verandert de
    gemeente het na het aanbieden, dan vervalt de aanbieding (`inrichting veranderd`). Synthetisch: Vlietdorp heeft een verwijzing, Heuvelstad niet.
  - Het systeem toetst niet of de verordening genoeg uitwerkt. Dat zegt het scherm erbij.
  - De beoordeling is er ook bij een afwijzing, met alle zes onderdelen (R-042). Alleen bij `werkt niet mee` mag ze onvolledig zijn, want dan is de
    behoefte niet vast te stellen.
  - De woonplaats is altijd vastgelegd. Is het een andere gemeente, dan hoort `andere gemeente` bij de gronden; een andere grond alleen is `422`.
  - Een afwijzing heeft geen aanbieder, periode, omvang of product. Er ontstaat geen toewijzing (R-044).
  - De bevoegdheid van de aanvrager geldt ook hier (R-039). De uitkomst over de andere ouder (R-040) is niet nodig: er komt geen hulp waar hij bezwaar
    tegen kan hebben [P]. Bij gezamenlijk gezag krijgt de consulent na het bekendmaken de taak `bekendmaking aan de andere ouder`.
  - Vaststellen, terugsturen en bekendmaken gaan zoals bij R-043, ook per post en ook voor een kind dat twaalf werd. De mail noemt de uitkomst niet.
  - Daarna sluit de consulent het dossier zelf (R-046). Er hoeft geen toewijzing te zijn. Het krijgt geen categorie en wordt niet vernietigd.
  - De dagen bij `werkt niet mee` liggen niet vóór de aanvraag en niet in de toekomst, en het zijn er hoogstens twintig, zoals bij R-088 van wmo-aanvraag.
  - De brief en het bericht noemen dat de aanvraag is afgewezen, de gronden met hun artikel, de motivering en hoe en tot wanneer bezwaar kan. De auditregel
    noemt de uitkomst en de grond niet.
  - Het artikel uit de verordening komt uit het inrichtingsbestand (R-050 van wmo-melding). De beheerder ziet het op de pagina van de inrichting, maar
    wijzigt het daar niet [P].
- Open vragen:
  - [Q] Jurist: moet bij gezamenlijk gezag de andere ouder de afwijzing ook krijgen, en telt zijn bezwaar bij een nee?
  - [Q] Archivaris: welke termijn geldt voor een dossier over een kind na een afwijzing?
- Golden cases: GC-310, GC-311 en GC-312
- Code: de lijst met gronden en wat ontbreekt in `apps/api/src/afwijzen/domain/gronden.ts`, gedeeld met de Wmo; het artikel, de zin en de woonplaats in
  `apps/api/src/jeugd/domain/afwijzing.ts`; het besluit in `domain/besluit.ts`; migratie 0131. In de werkplek `Afwijzingvelden.tsx` op `JeugdbesluitScherm.tsx`,
  in het portaal `Besluittekst.tsx`. De specificatie: `tests/specificaties/jeugdhulp-aanvragen.feature`

## R-094 Laten reageren, uitstel, aanvullen en niet behandelen bij Jeugd

- Bron: B-007, Awb art. 4:5 lid 1 onder c en lid 4, 4:7 lid 1, 4:9 en 4:15 lid 1 onder a en lid 2 onder a [F]; B-105 r.o. 3.3 [F]. De uitwerking: eigen
  productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - R-089 en R-090 van wmo-aanvraag gelden ook hier, met de ouder die aanvroeg in plaats van de cliënt, en met de beslistermijn van acht weken (R-038).
  - Elke brief en elk bericht toetst de bevoegdheid opnieuw (R-039). Is de ouder niet bevoegd, dan gaat er niets uit en ontstaat de taak `bevoegdheid
    veranderd`. Een vraag die niet weg kon, laat geen termijn lopen en niets stilstaan.
  - Wat de ouder al gaf, staat in zijn hulpvraag. Steunt de afwijzing op gegevens van een ander, zoals de school, en wijken die af van wat de ouder gaf,
    dan is het antwoord op de vraag van R-089 `ja`.
  - Een vraag per post telt pas als de consulent de brief op tijd opende: tot dan is aanbieden `422`, `reactiebrief nog niet geopend`. Na de laatste dag gaat de
    brief niet meer open; dan is een nieuwe vraag nodig [P]. Wordt het kind vóór of op de laatste dag twaalf, dan is het altijd een brief.
  - Wat de ouder zei en het uitstel vastleggen, toetst het gezag niet: er gaat niets naar de ouder [P].
  - Audit: `reactie vragen`, `reactiebrief openen`, `reactie vastleggen` en `uitstel vastleggen`, elk ook geweigerd, zonder de inhoud.
  - **Om een aanvulling vragen** gaat zoals bij de reactie: het systeem toetst het gezag bij de vraag en bij elke keer dat de brief opengaat. Wordt het kind vóór of op
    de laatste dag twaalf, dan is het een brief.
  - Een vraag per post telt vanaf de eerste dag waarop de consulent de brief kon openen. Die dag staat op de brief, en vanaf de dag erna staat de termijn stil [P]:
    eerder wist de ouder het niet. Op en na de laatste dag gaat de brief niet meer open. Ging ze nooit open, dan mag de consulent het opnieuw vragen; anders is
    het één keer, zoals bij de Wmo.
  - Dat een stuk binnenkwam, legt de consulent vast zonder toets op het gezag: er gaat niets naar de ouder [P].
  - **Niet behandelen** vraagt geen beoordeling, geen uitkomst over de woonplaats of de andere ouder, en geen aanbieder [P]: de gemeente beslist niet over de hulp. Er
    komt geen toewijzing. De rest van het besluit loopt zoals bij een afwijzing: een ander stelt vast, en het gezag wordt opnieuw getoetst.
  - Audit: `aanvulling vragen`, `aanvulbrief openen` en `aanvulling vastleggen`, elk ook geweigerd, zonder wat er ontbreekt.
  - Bij Jeugd is er geen onderzoek vóór de aanvraag. Een vraag om aanvulling komt hier dus vaker voor dan bij de Wmo.
- Golden cases: GC-313, GC-314, GC-315 en GC-317.
- Code: `apps/api/src/afwijzen/domain/reactieverzoek.ts` en `uitstel.ts`, gedeeld met de Wmo; in `apps/api/src/jeugd/` `application/reactie-en-uitstel.ts`,
  `reactievragen.ts` en `gezag-vragen.ts`, en `domain/reactievraag.ts`; de dagen tellen mee in `domain/beslistermijn.ts`; migratie 0132. In de werkplek
  `JeugdReactie.tsx`, in het portaal `Reactievraag.tsx`. Aanvullen en niet behandelen: `afwijzen/domain/aanvulling.ts` en `stilstand.ts`, gedeeld met de Wmo; in
  `apps/api/src/jeugd/` `application/aanvullen.ts` en `domain/aanvulvraag.ts`; migratie 0134; in de werkplek `Aanvulkaart.tsx` en `JeugdAanvulling.tsx`, in het
  portaal `Aanvulvraag.tsx`

## R-095 Een aanvraag jeugdhulp doorsturen

- Bron: B-007, Awb art. 2:3 lid 1 en 3 [F]; B-024, Jeugdwet art. 1.1 (`woonplaats`) en 2.3 lid 1 [F]; B-020, AVG art. 5 lid 1 onder c [F]. Dat het in het
  systeem alleen wordt vastgelegd: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - R-091 van wmo-aanvraag geldt ook hier, voor de aanvraag. Gaat ze naar een andere gemeente, dan is de woonplaats eerst zo vastgelegd (R-047).
  - In dezelfde transactie gaat het dossier dicht, en vervalt elke open taak, zoals bij intrekken (R-049). Het krijgt geen categorie.
  - De ouder krijgt een bericht of een brief, na de toets van R-039. Is hij niet bevoegd, dan kan doorsturen wel, en gaat er niets uit.
  - Audit: `doorsturen` en `eindebrief openen`, elk ook geweigerd, met het doel `jeugdhulp beoordelen`. Naar wie en waarom staat er niet in.
- Keuzes bij het bouwen (stap 6) [P]:
  - Ligt het besluit bij de jeugdbesluitvormer, dan kan doorsturen niet (`409`, `besluit aangeboden`). Is het teruggestuurd of is de aanbieding vervallen, dan
    kan het weer.
  - Is de woonplaats niet vastgelegd als `in een andere gemeente`, dan is doorsturen naar een andere gemeente `422`, `woonplaats niet in een andere gemeente`. Naar
    een andere instantie kan dan wel.
  - Antwoordt de gezagsbron niet, dan legt het systeem niets vast (`422`, `gezagsbron niet bereikbaar`). De consulent probeert het later opnieuw.
  - Het portaal toont op de aanvraag dat ze is doorgestuurd en op welke dag. Waarheen en waarom staat alleen in het bericht of de brief. De mail zegt niet dat er
    is doorgestuurd.
  - Een doorgestuurde aanvraag staat niet in de lijst Gesloten zonder besluit (R-096), want er is niets terug te draaien. De consulent vindt haar met de link
    naar de zaak.
- Open vragen: [Q] Jurist: mag de gemeente nog doorsturen als ze al weken met de aanvraag bezig is?
- Golden case: GC-322.
- Code: `apps/api/src/zaakeinde/domain/doorsturen.ts`, gedeeld met de Wmo; in `apps/api/src/jeugd/` `domain/zaakeinde.ts` (de woonplaats en de bevestiging),
  `application/aanvraag-doorsturen.ts`, `werk-aan-zaakeinde.ts` en `jeugdzaakeinde-inzien.ts`, en `adapters/database/jeugdzaakeinde-opslag.ts`; migratie 0136, tabel
  `jeugddoorsturing`. In de werkplek `JeugdzaakeindeScherm.tsx` (`/jeugd/aanvragen/:id/einde`), met de formulieren van de Wmo in `Zaakeindeformulieren.tsx`; in
  het portaal `Eindebevestiging.tsx` en `JeugdaanvraagScherm.tsx`. De specificatie: `tests/specificaties/jeugdhulp-aanvragen.feature`

## R-096 Een Jeugdzaak sluiten zonder besluit

- Bron: B-024, Jeugdwet art. 2.3 lid 1 en B-007, Awb art. 1:3 lid 3 [F]: op een aanvraag volgt een besluit; daarom een vaste lijst redenen. De redenen en
  dat het terug te draaien is: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - R-092 van wmo-aanvraag geldt ook hier. Een Jeugdzaak heeft altijd een aanvraag, dus er zijn twee redenen: `dubbel` en `overleden`.
  - `dubbel`: de zaak die doorloopt, gaat over hetzelfde kind, in dezelfde gemeente, en is zelf niet dicht. Vroeg een andere ouder die zaak aan, dan staat
    haar nummer niet in de brief: R-040 zegt dat de ene ouder niet ziet wat de andere doet.
  - `overleden` gaat over het kind. Er gaat niets uit.
  - Het dossier is dan gesloten zonder categorie. **Heropenen** kan hier wel, anders dan na R-046, want er is geen besluit.
  - Audit: `zaak sluiten`, `zaak heropenen` en `eindebrief openen`, elk ook geweigerd, met het doel `jeugdhulp beoordelen` en zonder de reden.
- Keuzes bij het bouwen (stap 6) [P]:
  - Anders dan doorsturen kan sluiten ook als het besluit bij de jeugdbesluitvormer ligt. Het gaat dan van zijn lijst, en de link naar dat besluit geeft
    `404`. Heropent de consulent de zaak, dan staat het er weer.
  - Staat het nummer van de andere zaak niet in de brief, dan zegt die wel dat de gemeente de hulpvraag al in een andere zaak behandelt. Van wie die zaak is,
    staat er niet.
  - Bij `dubbel` toetst het systeem het gezag (R-039). Is de ouder niet bevoegd, dan gaat de zaak dicht en gaat er niets uit. Zwijgt de bron, dan gebeurt er niets
    (`422`). Bij `overleden` vraagt het systeem de bron niet.
  - Na `overleden` ziet de ouder in het portaal dat de zaak is gesloten en op welke dag, zonder reden, en met de verwijzing naar de gemeente. Een mail die nog
    klaarstond, gaat niet weg.
  - Heropenen kan altijd, ook na zes weken. De beslistermijn schuift niet op, en de ouder krijgt er geen bericht over.
  - Onder de werkvoorraad staan de eigen zaken die in de laatste zes weken zonder besluit zijn gesloten. Het scherm haalt ze pas op als de consulent erom vraagt:
    elke zaak in die lijst is een raadpleging.
  - Een gesloten zaak gaat bij het overdragen van werk mee naar de andere consulent, want alleen wie haar heeft, kan haar heropenen.
- Open vragen: [Q] Jurist: mag een open aanvraag bij overlijden zonder besluit dicht?
- Golden case: GC-323.
- Code: `apps/api/src/zaakeinde/domain/sluiten.ts`, gedeeld met de Wmo; in `apps/api/src/jeugd/` `domain/zaakeinde.ts`, `application/jeugdzaak-sluiten.ts`,
  `werk-aan-zaakeinde.ts` en `jeugdzaakeinde-inzien.ts`, en de lijst in `application/jeugdzaken-behandelen.ts`; migratie 0136, tabel `jeugdzaaksluiting` met de view
  `gesloten_jeugddossier`. In de werkplek `JeugdzaakeindeScherm.tsx` en `JeugdGesloten.tsx`; in het portaal `Eindebevestiging.tsx` en `JeugdaanvraagScherm.tsx`. De
  specificatie: `tests/specificaties/jeugdhulp-aanvragen.feature`

## Verwijzing door een arts, spoed en pgb (R-110 tot en met R-124)

Vastgelegd op 2027-01-02 bij ADR-0058, ADR-0059 en ADR-0060 (akkoord van Matthijs op die dag). **R-110 tot en met R-114 zijn gebouwd voor een toekenning; de rest nog
niet.** Elke regel geldt vanaf de dag dat hij gebouwd is. De wettelijke delen zijn gelezen in de versie van 2027-01-01. Waar deze regels een bestaande regel raken (R-037 tot en met R-047, R-084, R-093 tot en met R-096),
verandert die tekst pas in de pull request van de bouwstap.

Wat voor alle drie geldt [P]: één voorziening, ambulante jeugdhulp, voor een kind onder de twaalf. Alle aansluitingen zijn nagebootst.

## R-110 Een verzoek van een aanbieder ontvangen

- Bron:
  - B-024, Jeugdwet art. 2.6 lid 1 onder e [F]: jeugdhulp is ook toegankelijk na verwijzing door huisarts, medisch specialist en jeugdarts. Art. 7.4.0 lid 2 [F]: een aanbieder
    verstrekt het college de gegevens die het voor zijn taak nodig heeft.
  - B-061 OP307 [F]: een verzoek om toewijzing hoort bij een wettelijke verwijzing of een open beschikking. OP090 [F]: retour binnen drie werkdagen. OP350 en TR374 [F]: één
    onderhanden verzoek per cliënt per aanbieder.
  - B-062 [F]: de JW315 en de JW316.
  - Ontvangen en verwerken in twee stappen, en één zaak per product: eigen productregel [P] (ADR-0058).
- Geldig: vanaf 2027-01-02.
- Regel:
  - Een JW315 is **ontvangen** als hij is bewaard. Het systeem toetst hem aan de XSD en aan wat het zelf kan nagaan: is de ontvanger deze gemeente, en is de afzender een aanbieder uit
    haar inrichting. Daarna staat een JW316 klaar: zonder codes als het klopt, met codes als het niet klopt. Een afgekeurd bericht wordt niet verder verwerkt, en de
    inhoud ervan blijft niet bewaard. [P]
  - Is het bericht zo kapot dat de afzender of de identificatie niet te lezen is, dan is er geen antwoord mogelijk. Het systeem telt het en meldt het in de log, zonder inhoud.
  - Hetzelfde bericht nog een keer (zelfde afzender, identificatie en dagtekening) geeft geen tweede zaak en geen tweede JW316.
  - Een goedgekeurd bericht wordt **verwerkt**: per gevraagd product één zaak, bij het Jeugdteam dat nieuwe aanvragen krijgt. Het kind wordt op BSN gekoppeld, zoals bij elke aanvraag (R-037).
    Hoort er volgens de BRP een andere geboortedatum bij dat BSN, dan geldt het kind als onbekend: een tikfout mag nooit bij een ander kind terechtkomen. [P]
    De **datum van ontvangst** is de dag waarop het bericht is bewaard, in Nederlandse tijd.
  - Lukt het verwerken niet omdat de BRP zwijgt, dan probeert het systeem het opnieuw. Kent de BRP het kind niet, of heeft de gemeente geen Jeugdteam, dan ontstaat er geen zaak en staat het
    verzoek in een lijst `verzoeken zonder zaak` bij de jeugdteamleider, met de reden. Het antwoord aan de aanbieder regelt de gemeente dan zelf.
  - Het ontvangen vraagt de gezagsbron niets.
  - Audit: `verzoek ontvangen` op het bericht en `zaak maken uit verzoek` op de zaak, met een systeemactor en het doel `verzoek om jeugdhulp ontvangen`. Nooit een BSN of naam.
- Open vragen:
  - [Q] Welke retourcode hoort bij welke fout? `9056` voor een identificatie die al is gebruikt, staat in de standaard (B-061). Voor een onbekende afzender, een andere ontvanger en een bericht
    dat niet in de XSD past, gebruikt het systeem `0001` [A]. Servicedesk iStandaarden.
  - [Q] Hoelang blijft een bericht bewaard dat is afgekeurd of geen zaak werd? Archivaris.
- Golden cases: GC-350, GC-351.
- Code: `domain/verzoek.ts`, `application/jeugdontvanger.ts` (in het proces van de ketenverzender), `application/verzoeken-verwerken.ts` en `verzoekenronde.ts` (in de API),
  `application/verzoeken-zonder-zaak.ts` en `adapters/ijw/verzoek-315.ts`, met migratie 0138. In de werkplek `JeugdVerzoeken.tsx`. De specificatie van R-110 tot en met R-114:
  `tests/specificaties/jeugdhulp-na-verwijzing.feature`

## R-111 Een zaak zonder aanvrager

- Bron:
  - B-024 art. 2.6 lid 1 onder e [F]; B-062 [F]: de codes voor het type verwijzer.
  - B-057, BW art. 1:245 [F]: wie het gezag heeft, vertegenwoordigt het kind. B-058, UAVG art. 5 lid 4 [F]: vanaf twaalf heeft een kind ook eigen rechten.
  - B-007 art. 2:8 [F]: elektronisch alleen als de geadresseerde dat liet weten.
  - Dezelfde tabel met een andere weg, en alleen brieven: eigen productregel [P] (ADR-0058).
- Geldig: vanaf 2027-01-02.
- Regel:
  - Een Jeugdzaak heeft één **weg**: `portaal`, `verwijzing` of `spoed`. Bij `portaal` is er altijd precies één aanvrager en een hulpvraag. Bij de andere twee is er nooit een aanvrager.
  - Bij `verwijzing` staat op de zaak: de aanbieder, zijn referentie, de verwijzer (het type, en de naam of AGB-code als het bericht die heeft), het gevraagde product, de periode, de omvang en het
    commentaar van de aanbieder. Alleen de consulent met de zaak leest dat; de besluitvormer ziet
    wat er is gevraagd en het type verwijzer, niet de naam of het commentaar.
  - Deze ronde verwerkt alleen de verwijzers `huisarts` (02), `jeugdarts` (03) en `medisch specialist` (05). Elk ander type gaat volgens R-116.
  - Is het kind op de datum van ontvangst twaalf of ouder, dan gaat de zaak ook volgens R-116. Wordt het twaalf tijdens de behandeling, dan loopt ze gewoon door: alles gaat toch al per brief.
  - Verdelen, oppakken, overdragen en wie de zaak ziet, gaan zoals bij R-041. De lijsten tonen de weg van de zaak.
  - Het portaal toont een zaak zonder aanvrager aan niemand. "Wie zag mijn gegevens" ook niet; de vaste zin daar noemt ook hulp na een verwijzing en na spoed.
  - Een document vrijgeven kan niet: er is geen ouder die aanvroeg. [P]
  - Intrekken (R-049), een aanvulling vragen aan de ouder (R-094) en doorsturen (R-095) kunnen niet: er is geen aanvraag van een ouder. Is een verzoek dubbel of is het kind
    overleden, dan gaat het volgens R-116: de aanbieder moet een antwoord hebben. Na een spoedstart kan sluiten volgens R-096 alleen als het kind is overleden; er is dan hulp verstrekt, dus de
    bewaartermijn van R-046 geldt. [P]
- Open vragen:
  - [Q] Moet een ouder een verwijzing in het portaal kunnen volgen? Deze ronde niet.
- Golden case: GC-350. Concept-case: V-J38.
- Code: `domain/verwijzing.ts`, `application/na-verwijzing.ts` en `application/jeugdzaken-behandelen.ts`. In de werkplek `JeugdVerwijzing.tsx`; in het portaal de vaste zin in
  `RaadplegingenScherm.tsx`. Nog niet gebouwd: wat volgens R-116 gaat (stap 3). Tot dan ziet de consulent waarom zo'n zaak niet verder kan, en is er geen besluit mogelijk

## R-112 De termijnen na een verzoek

- Bron:
  - B-061 OP274 [F]: per product binnen vijf werkdagen een toewijzing of een antwoord; bij "in onderzoek" binnen acht weken na de dagtekening van het verzoek de uitkomst. TR360 en TR365 [F]:
    hoogstens één keer "in onderzoek".
  - B-024 art. 8.2.1 lid 1 en B-060 art. 1a.1 [F]: op de vraag welke gemeente verantwoordelijk is, in ieder geval binnen twee weken. B-061 OP359 [F]: dat geldt ook voor een afwijzing om die reden.
  - B-007 art. 4:13 [F]: een redelijke termijn voor een besluit, in ieder geval voorbij na acht weken.
  - De telwijze en het niet opschuiven: eigen productregel [P].
- Geldig: vanaf 2027-01-02.
- Regel:
  - De **uiterste antwoorddag** is de vijfde werkdag na de datum van ontvangst. De dag van ontvangst is dag 0, zoals bij de retourtermijn (R-045).
  - Zet de consulent het verzoek **in onderzoek**, dan gaat er een JW319 met dat antwoord weg en is de uiterste antwoorddag acht weken na de dagtekening van het verzoek. Dat kan één keer, en niet
    meer als het besluit is aangeboden. Hij legt vast wat hij uitzoekt; dat staat niet in het bericht.
  - Valt die dag in een weekend of op een feestdag, dan schuift hij **niet** op. Het is een termijn uit de standaard, en zo rekent het systeem nooit te ruim. [P]
  - Deze dag vervangt bij een verwijzing de uiterste beslisdatum van R-038, met dezelfde termijnstatus. Bij een termijn van vijf werkdagen is die vanaf het begin `let op`.
  - Legt de consulent vast dat een andere gemeente verantwoordelijk is (R-047), dan is de uiterste antwoorddag hoogstens twee weken na ontvangst, ook als het verzoek in onderzoek staat.
  - Een antwoord is op tijd als de JW301 of JW319 op die dag **klaarstaat**. Dat is bij het bekendmaken (R-114, R-115).
  - Gaat de dag voorbij, dan blijft de zaak open en staat ze op `verstreken`. Het systeem stuurt nooit uit zichzelf een antwoord.
- Open vragen:
  - [Q] Jurist: geldt een verzoek van een aanbieder als aanvraag in de zin van de Awb, en begint de beslistermijn dan op de dag van ontvangst?
- Concept-case: V-J37.
- Golden case: GC-350.
- Code: `domain/verwijzing.ts` en `application/beslissing.ts`. Nog niet gebouwd: in onderzoek zetten en de twee weken bij een andere gemeente (stap 3).

## R-113 De toets van een verwijzing

- Bron:
  - B-130 [F]: de gemeente accepteert de verwijzing als toegang; de aanbieder bepaalt inhoud, frequentie en duur, binnen het contract en de verordening.
  - B-024 art. 1.1 en 2.3 lid 1 [F]: een jeugdige met zijn woonplaats in de gemeente. B-061 OP296 [F]: het verzoek past binnen het contract.
  - B-136 art. 6a lid 6 [F]: er zijn gemeenten die ook soort, omvang en duur mogen nagaan.
  - Geen inhoudelijke beoordeling: eigen productregel [P] (ADR-0058, akkoord van Matthijs op 2027-01-02).
- Geldig: vanaf 2027-01-02.
- Regel:
  - De consulent beantwoordt drie vragen, elk met ja of nee en zo nodig een toelichting: heeft het kind zijn woonplaats in deze gemeente (R-047), is er een verwijzing van een arts die mag
    verwijzen, en past het verzoek binnen het contract en de verordening. Dit komt in de plaats van de beoordeling van R-042.
  - Het systeem zet erbij wat het zelf weet: de leeftijd, of de aanbieder en het product in de inrichting staan en op de ingangsdatum gelden (R-043), en of er voor dit kind al een toewijzing van hetzelfde
    product loopt. Het geeft geen oordeel.
  - Er is geen vraag of de hulp nodig of passend is. Het scherm zegt dat.
  - Zonder drie antwoorden kan geen besluit worden aangeboden. Is het antwoord over de woonplaats of het contract nee, dan kan alleen een afwijzing (R-115). Is het antwoord over de
    verwijzing nee, dan gaat de zaak volgens R-116: de standaard heeft daar geen reden van afwijzing voor (B-062 [F]).
- Open vragen:
  - [Q] Een gemeente die wel inhoudelijk wil toetsen, kan dat niet vastleggen. Dat vraagt een eigen besluit.
- Golden case: GC-352. Concept-case: V-J36.
- Code: `domain/verwijzingstoets.ts` en `application/verwijzing-toetsen.ts`. In de werkplek `JeugdverwijzingScherm.tsx`. Na een nee is er nog geen uitweg (stap 3)

## R-114 Het besluit na een verwijzing

- Bron:
  - B-133 art. 3 lid 1 en B-134 art. 2.1 lid 4 [F]: twee gemeenten leggen de hulp na een verwijzing vast in een beschikking. B-135 art. 3 en B-136 art. 6 [F]: twee noemen die niet. B-061 UP007 [F]:
    de gemeente legt het recht op hulp vast in een beschikking.
  - B-007 art. 3:41, 3:45, 3:46, 6:7 en 6:8 lid 1 [F]: bekendmaken aan de belanghebbenden, motiveren, en bezwaar binnen zes weken.
  - B-061 IV094 en TR379 [F]: de toewijzing volgt het oordeel van de gemeente en draagt de referentie van de aanbieder. OP002x1 [F]: kent de aanbieder de gezagsdrager al, dan hoeft die niet mee.
  - Altijd een beschikking, met twee mensen, en een brief aan elke ouder met gezag: eigen productregel [P] (ADR-0058, akkoord van Matthijs op 2027-01-02).
- Geldig: vanaf 2027-01-02.
- Regel:
  - Na een verwijzing volgt **altijd** een besluit, ook bij een toekenning zonder wijziging. Voorbereiden, aanbieden, terugsturen, vaststellen, de ondertekening en de scheiding van functies gaan zoals
    bij R-043. Wie een antwoord bij R-113 gaf, stelt het besluit niet vast.
  - Het concept begint met wat de aanbieder vroeg. De consulent mag het product, de periode en de omvang wijzigen om het binnen het contract of de verordening te laten passen. Het besluit
    noemt dan wat er was gevraagd. Een motivering is altijd verplicht, zoals bij R-043; bij een wijziging legt zij ook het verschil uit.
  - **Wie de brief krijgt:** elke ouder die volgens de gezagsbron op dat moment het ouderlijk gezag heeft (ADR-0043, aanvulling 2027-01-02). Ieder krijgt een eigen brief, die de andere ouder en diens adres niet
    noemt. Er is geen vraag vooraf of er bezwaar is. Geldt er een blokkade voor een van hen (R-039), dan krijgt de consulent eerst een taak.
  - Staat het gezag niet vast, dan kan het besluit niet worden vastgesteld en krijgt de consulent een taak `gezag vaststellen`. Lukt dat niet, dan gaat de zaak volgens R-116.
  - Het besluit gaat per post, zoals bij R-043. De consulent legt voor alle brieven samen **één dag van versturen** vast. Dat kan pas als elke brief met gezag is geopend. Die dag is de dag van bekendmaken.
  - In dezelfde transactie ontstaat de toewijzing (R-044), met de `ReferentieAanbieder` uit het verzoek en een nummer uit de eigen reeks.
  - **De gezagsdrager in de JW301:** zei de aanbieder dat hij die kent, dan gaat er niemand mee. Anders gaat de ouder mee die op hetzelfde adres woont als het kind; wonen beide ouders daar, dan kiest de
    consulent. Woont geen van beiden daar, dan geldt de regel over het contactgegeven uit R-044.
- Open vragen:
  - [Q] Jurist: is een beschikking na een verwijzing altijd nodig?
  - [Q] Jurist: is een brief aan beide ouders genoeg, zonder vraag vooraf?
- Golden case: GC-352.
- Code: `domain/gezagsdragers.ts`, `application/gezagsdragers-vragen.ts`, `application/gezag-opvragen.ts`, `application/brief-na-verwijzing.ts` en `application/jeugdbesluiten.ts`. In de
  werkplek `JeugdbesluitScherm.tsx` en `JeugdBesluitVersturen.tsx`. Nog niet gebouwd: een ouder blokkeren vanuit een zaak na een verwijzing; een blokkade uit een andere zaak telt wel

## R-115 Een verzoek afwijzen

- Bron:
  - B-061 OP274 en OP359, B-062 [F]: een afwijzing gaat met een JW319 en een reden uit een vaste lijst; bij woonplaats met de gemeente die wel verantwoordelijk is.
  - B-130 en B-135 art. 3 lid 2 [F]: een aanbieder zonder contract hoeft de gemeente niet te vergoeden als een gecontracteerde soortgelijke hulp kan leveren.
  - B-024 art. 1.1 en 2.3 lid 1 [F]: de woonplaats.
  - B-007 art. 4:8 lid 1 [F]: wie een besluit niet aanvroeg en er naar verwachting bedenkingen tegen heeft, mag eerst reageren als het steunt op gegevens over hem die hij niet zelf gaf.
  - Welke redenen het systeem aanbiedt: eigen productregel [P] (ADR-0058).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De consulent kiest één of meer gronden, met altijd een motivering:

    | Grond | Antwoord in R-113 | Reden in de JW319 |
    | --- | --- | --- |
    | `aanbieder zonder contract` | past niet binnen het contract | 3, geen contract |
    | `past niet binnen het contract` | past niet binnen het contract | 4, past niet binnen contract |
    | `andere gemeente` | woonplaats in een andere gemeente, met welke | 8, woonplaatsbeginsel, met die gemeente |

  - Het bericht kent één reden. Bij meer gronden gaat de eerste uit deze volgorde mee: `andere gemeente`, `aanbieder zonder contract`, `past niet binnen het contract`.
  - De andere redenen van de standaard biedt het systeem niet aan. `Zorginhoudelijke afkeur` niet, omdat de gemeente de hulp niet inhoudelijk beoordeelt (R-113). `Past niet binnen budget` en `stapeling`
    niet, omdat er geen wettelijke grond voor is gevonden om het gezin daarom hulp te weigeren. `Leeftijdsgrens is bereikt` niet, omdat elk kind vanaf twaalf al volgens R-116 gaat.
  - Bij `aanbieder zonder contract` legt de consulent vast dat een gecontracteerde aanbieder soortgelijke hulp kan leveren, en noemt het besluit dat. Kan dat niet, dan is deze grond niet te kiezen.
  - **Eerst reageren.** De consulent beantwoordt bij elke afwijzing of ze steunt op gegevens over het kind of de ouders die zij niet zelf gaven. Zo ja, dan krijgen de ouders met gezag eerst een brief met
    de gelegenheid om te reageren, met de termijn en de vastlegging van R-094. Bij `andere gemeente` is het antwoord altijd ja. [P]
  - Het besluit gaat zoals bij R-114: twee mensen, per post, aan elke ouder met gezag, met bezwaar. Bij het bekendmaken staat in dezelfde transactie de JW319 klaar.
  - Afkeur of uitblijven van de JW320 geeft een taak, zoals bij R-045.
- Open vragen:
  - [Q] Jurist: mag de JW319 al weg vóór het besluit aan de ouders, als duidelijk is dat een andere gemeente verantwoordelijk is? Nu niet; reageren en twee weken zitten elkaar dan in de weg.
  - [Q] Hoelang bewaart de gemeente een afgewezen verzoek? Archivaris. Tot dan geen categorie, zoals bij R-093.
- Concept-case: V-J36.
- Code: nog niet gebouwd (stap 3).

## R-116 Buiten het platform afhandelen

- Bron: B-061 OP274 [F]: er moet altijd een toewijzing of een afwijzing volgen. B-058 art. 5 lid 4 [F]. Dat het systeem hier niets beslist en een mens vastlegt hoe het afliep: eigen productregel [P]
  (ADR-0058, akkoord van Matthijs op 2027-01-02).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Het geldt voor een verzoek met een kind van twaalf of ouder, een andere verwijzer dan de drie artsen (R-111), een dubbel verzoek of een overleden kind, een verwijzing die er volgens de consulent niet is of niet geldt (R-113), of gezag dat niet is vast te stellen of niet bij de ouders ligt.
  - De zaak komt gewoon bij het team en wordt toegewezen. De consulent krijgt de taak `buiten het platform afhandelen`, met de reden uit die lijst. **Er gaat nooit vanzelf een afwijzing weg.**
  - Een besluit voorbereiden kan in het systeem dan niet. In onderzoek zetten (R-112) wel, want ook deze aanbieder moet binnen vijf werkdagen iets horen.
  - De consulent sluit de taak af met een uitkomst, `toegewezen`, `afgewezen` of `anders`, en een toelichting van hoogstens 500 tekens (zoals R-045). Hij bevestigt dat de aanbieder antwoord heeft. Daarmee gaat het
    dossier dicht, zonder categorie.
  - De teamleider ziet hoeveel zaken zo zijn afgehandeld, per reden en zonder namen.
- Open vragen:
  - [Q] Bij `toegewezen` is er hulp verstrekt, maar staat het besluit ergens anders. Welke bewaartermijn geldt dan hier? Archivaris.
- Concept-case: V-J38.
- Code: nog niet gebouwd (stap 3).

## R-117 Spoedhulp starten

- Bron:
  - B-024 art. 2.6 lid 1 onder b [F]: jeugdhulp is altijd bereikbaar en beschikbaar als onmiddellijk iets moet gebeuren. B-130 [F]: dag en nacht.
  - B-135 art. 4 lid 7 en B-136 art. 5 lid 6 [F]: in spoedeisende gevallen zo spoedig mogelijk een passende voorziening; volgens de eerste is die tijdelijk.
  - B-024 art. 7.4.0 lid 1 onder a [F]; B-020, AVG art. 5 lid 1 onder c en f [F].
  - Eén consulent met een apart recht, en starten zonder vastgesteld gezag: eigen productregel [P] (ADR-0059, akkoord van Matthijs op 2027-01-02).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Wie de rollen `jeugdconsulent` en `jeugdspoed` heeft en in een Jeugdteam zit, legt spoedhulp vast. Een ander krijgt `403`, met een auditregel.
  - Hij zoekt het kind op BSN. Het systeem toont alleen de naam, de geboortedatum en of het in de gemeente staat ingeschreven. Elke zoekvraag geeft een auditregel, ook als er niets mee gebeurt. Zoeken op naam kan
    niet.
  - Kent de BRP het kind niet, antwoordt ze niet, of is het kind twaalf of ouder, dan kan het niet in het platform. Het scherm zegt dat de hulp dan buiten het platform begint; het houdt niemand tegen om te bellen.
  - Verplicht zijn: wie belde en in welke hoedanigheid (`ouder`, `verwijzer`, `aanbieder` of `ander`), waarom het niet kan wachten, de aanbieder, het product, de omvang, de start en de einddatum.
  - De start is vandaag, of hoogstens zeven dagen geleden: de hulp kan zijn begonnen voordat iemand haar vastlegde [P]. De einddatum ligt niet vóór de uiterste beslisdag (R-119), en hoogstens twaalf weken na de
    start.
  - Het systeem vraagt het gezag op. Staat het niet vast, dan kan de hulp toch starten, met een verplichte reden. Er ontstaat dan een taak `gezag nagaan`. Heeft de beller volgens de bron geen gezag, dan zegt het scherm
    dat, en geldt hetzelfde.
  - Bij het vastleggen ontstaan in één transactie de zaak met de weg `spoed`, de toewijzing aan deze consulent en de tijdelijke toewijzing aan de aanbieder (R-118).
  - Niemand keurt vooraf goed. De jeugdteamleider ziet elke spoedstart van het eigen team in een overzicht: het zaaknummer, de dag, wie startte, de aanbieder, de einddatum, of het gezag
    vaststaat en de uiterste beslisdag. Ook het aantal zoekvragen zonder spoedstart, per consulent.
  - De reden staat bij de zaak. Ze staat niet in de audit, de log, het overzicht of het bericht.
- Open vragen:
  - [Q] Jurist: mag vrijwillige spoedhulp starten als het gezag niet is nagegaan?
  - [Q] Ondernemingsraad (B-111): het aantal zoekvragen per consulent is een cijfer per medewerker, en dat heeft het platform verder nergens. Het staat er omdat hij alleen werkt.
- Concept-case: V-J39.
- Code: nog niet gebouwd (stap 4).

## R-118 De tijdelijke toewijzing

- Bron: B-061 OP086 en OP274 [F]; B-062 [F]: de JW301 heeft geen veld voor een beschikking. B-061 OP002 [F]: de gezagsdrager gaat mee. Versturen zonder gezagsdrager als die nog niet vaststaat: eigen productregel [P]
  (ADR-0059).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Een spoedstart geeft precies één toewijzing en één JW301, die meteen klaarstaat. Retour, opnieuw versturen en zelf afronden gaan zoals bij R-044 en R-045.
  - In het bericht staat niets over spoed, de reden of de beller.
  - Staat het gezag vast, dan gaat de gezagsdrager mee volgens de regel van R-114. Staat het niet vast, dan gaat er geen relatie mee. Ons eigen systeem eist die hier niet; de XSD ook niet.
  - Voor deze toewijzing houdt een verandering in het gezag het bericht niet tegen, behalve als er een ouder in staat: dan geldt R-039.
  - De hulp kan eerder beginnen dan het bericht aankomt. De consulent belt de aanbieder zelf; het scherm zegt dat het bericht daar geen vervanging voor is.
- Open vragen:
  - [Q] Servicedesk iStandaarden: accepteert een aanbieder een toewijzing zonder gezagsdrager als hij er niet om vroeg?
- Concept-case: V-J39.
- Code: nog niet gebouwd (stap 4).

## R-119 Het besluit na spoed

- Bron:
  - B-135 art. 4 lid 7 en B-136 art. 5 lid 6 [F]: een beschikking binnen vier weken na de start. De wet noemt geen termijn (B-024).
  - B-007 art. 3:41, 3:46 en 6:7 [F]. B-063 [F]: het onderzoek dat nodig is voor verdere hulp.
  - Dat het besluit de tijdelijke hulp altijd bevestigt: eigen productregel [P] (ADR-0059).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De **uiterste beslisdag** is vier weken na de start. De gemeente kan één tot en met acht weken instellen. Die dag schuift niet op voor een weekend of feestdag. [P]
  - Het besluit **bevestigt de tijdelijke hulp** van de start tot en met de einddatum, en zegt of er **vervolghulp** komt. De tijdelijke hulp achteraf weigeren kan niet: ze is al gegeven.
  - Zonder vervolghulp is een korte motivering genoeg, en de woonplaats (R-047). Is de woonplaats een andere gemeente, dan houdt dat dit besluit niet tegen; de consulent krijgt een taak om de kosten met die gemeente te
    bespreken.
  - Vervolghulp vraagt de volledige beoordeling van R-042, en een woonplaats in deze gemeente. Ze begint op de dag na de einddatum van de tijdelijke hulp, en krijgt een eigen toewijzing (R-044).
  - Wijst de gemeente vervolghulp af terwijl een ouder erom vroeg, dan gelden de gronden van R-093.
  - Is het onderzoek niet op tijd klaar, dan gaat het besluit over de tijdelijke hulp alleen. Het noemt dan dat de ouder voor verdere hulp een aanvraag kan doen, en tot wanneer de hulp loopt.
  - **Het gezag** moet vaststaan. Zo niet, dan kan het besluit niet worden vastgesteld en blijft de taak `gezag nagaan` open. Elke ouder met gezag krijgt een eigen brief, zoals bij R-114.
  - Bij gezamenlijk gezag kan vervolghulp alleen als de laatste uitkomst over de andere ouder `geen bezwaar gebleken` is (R-040). De andere ouder is wie niet belde; belde geen van beiden, dan geldt het voor allebei. Het
    bevestigen van de tijdelijke hulp wacht daar niet op.
  - Twee weken vóór de einddatum krijgt de consulent een taak `tijdelijke hulp loopt af`, als er geen vervolghulp is toegekend. De hulp stopt dan op die dag. Verlengen kan niet.
  - Het dossier sluiten en bewaren gaat zoals bij R-046: er is hulp verstrekt.
- Open vragen:
  - [Q] Jurist: kan de gemeente tijdelijke hulp die al is gegeven, later nog weigeren, bijvoorbeeld als de ouders er niet mee instemden? Nu niet.
- Concept-case: V-J40.
- Code: nog niet gebouwd (stap 4).

## R-120 Een pgb wensen

- Bron:
  - B-024 art. 8.1.1 lid 1 [F]: op wens van de jeugdige of zijn ouders. Art. 8.1.6 [F]: het college licht hen vooraf volledig, objectief en begrijpelijk in over de gevolgen.
  - B-135 art. 16 en 17 [F]: een plan met een motivering, en vaste punten voor wat een budgethouder moet kunnen. Een openbaar voorbeeld, geen regel voor elke gemeente.
  - B-130 [F]: na een verwijzing geen aanspraak op een budget. B-135, toelichting [F]: bij spoed nog geen pgb.
  - Het budgetplan in het portaal: eigen productregel [P] (ADR-0060).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Bij een aanvraag in het portaal kiest de ouder hoe hij de hulp wil: `via een aanbieder van de gemeente` of `met een pgb`. Vóór die keuze staat de uitleg. Kiest hij een pgb, dan bevestigt hij dat hij de uitleg las; het systeem
    bewaart welke versie van de tekst dat was.
  - Het **budgetplan** vraagt: wie de hulp geeft en of dat een `professional` of iemand uit het `eigen netwerk` is, welke hulp en hoe vaak, waarom hulp via een aanbieder van de gemeente niet past, hoe de ouder de kwaliteit bewaakt, en wie de
    administratie doet. Het vraagt geen BSN, rekeningnummer of contract.
  - De ouder kan de wens en het plan wijzigen tot het besluit is aangeboden, ook van en naar een pgb. Elke versie blijft staan. Elke keer geldt R-039.
  - Een wens zonder plan blijft een wens. De consulent vraagt het plan dan op als aanvulling (R-094).
  - Wil de ouder het niet in het portaal doen, dan is er deze ronde geen andere weg; de gemeente helpt hem dan zelf.
  - Bij een verwijzing of spoed is er geen wens voor een pgb. Daarna kan de ouder wel een eigen aanvraag doen.
- Open vragen:
  - [Q] De tekst van de uitleg stelt Matthijs vast, in begrijpelijk Nederlands.
  - [Q] Privacyfunctionaris: de naam van iemand uit het eigen netwerk staat in het plan zonder dat diegene dat weet. Moet hij bericht krijgen (B-020)?
- Concept-case: V-J41.
- Code: nog niet gebouwd (stap 5).

## R-121 De voorwaarden voor een pgb

- Bron:
  - B-024 art. 8.1.1 lid 2 [F]: de taken aankunnen, zelf of met hulp; gemotiveerd vinden dat natura niet past; en naar het oordeel van het college gewaarborgde kwaliteit. Lid 3 [F]: de verordening kan voorwaarden stellen aan
    hulp uit het eigen netwerk. Lid 4 [F]: weigeren voor zover duurder dan natura, of na een eerdere herziening of intrekking.
  - B-007 art. 3:46 [F]: een motivering.
  - Dat weigeren hulp in natura niet uitsluit: eigen productregel [P] (ADR-0060).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Eerst staat vast dat het kind hulp nodig heeft, met de beoordeling van R-042. Pas dan komt de vraag hoe.
  - De consulent geeft per voorwaarde een oordeel, `voldaan` of `niet voldaan`, met altijd een motivering: `taken aankunnen`, `motivering van de ouder` en `kwaliteit`. Bij de tweede toetst hij of er een motivering is, niet of hij het
    ermee eens is.
  - Zijn ze alle drie `voldaan`, dan is het besluit een pgb. Is er één `niet voldaan`, dan kan het geen pgb zijn. Het systeem dwingt dat verband af, en stelt zelf geen oordeel voor.
  - Hulp uit het `eigen netwerk` kan alleen als de gemeente het artikel uit haar verordening invulde dat dit regelt. Anders is `422`, `artikel eigen netwerk ontbreekt`, en zegt het scherm waarom.
  - **Weigeren.** Het besluit kent dan hulp in natura toe, met een aanbieder, en zegt welke voorwaarde niet is gehaald en waarom. Wil de ouder geen hulp in natura, dan trekt hij de aanvraag in (R-049) of maakt hij bezwaar.
  - De gronden van lid 4 biedt het systeem deze ronde niet aan. Duurder dan natura kan niet voorkomen zolang de gemeente haar pgb-tarief niet boven dat van natura zet (R-122); een eerder ingetrokken pgb kent het systeem niet.
- Open vragen:
  - [Q] Jurist: hoe ver mag de gemeente gaan bij de motivering van de ouder, als die niets zegt over de hulp die de gemeente zelf kan bieden?
- Concept-case: V-J42.
- Code: nog niet gebouwd (stap 5).

## R-122 De hoogte van een pgb

- Bron:
  - B-024 art. 2.9 onder c [F]: de verordening regelt hoe de hoogte wordt vastgesteld. Art. 8.1.1 lid 1 [F]: het budget stelt in staat de hulp in te kopen.
  - B-137 [F]: toereikend, ook bij jeugdhulp; een tarief op het minimumloon voor het eigen netwerk is niet alleen daarom onverbindend.
  - B-135 art. 21 [F]: een lager tarief voor informele hulp. B-131 OP533 [F]: een functiebudget geldt hoogstens één kalenderjaar.
  - De rekenwijze, het afronden en hoogstens één jaar: eigen productregel [P] (ADR-0060).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De gemeente legt per product twee tarieven per uur vast, voor een `professional` en voor het `eigen netwerk`, in centen, met een ingangsdag en een geschiedenis (ADR-0051, ADR-0052). Zonder tarief voor die soort kan een pgb niet worden aangeboden.
  - **Het bedrag** is het aantal uren maal het tarief dat op de ingangsdatum geldt. Het tarief blijft de hele periode gelijk.
  - De omvang is in uren of minuten, `per week` of `totaal`. Bij `per week` tellen de dagen van de periode, de eerste en de laatste mee, gedeeld door zeven. Pas het totaal wordt afgerond, op hele centen; een halve cent gaat omhoog.
  - Loopt de periode over de jaarwisseling, dan is er een deel per kalenderjaar, naar het aantal dagen. De delen zijn samen precies het totaal: het laatste deel is wat er overblijft.
  - De periode is hoogstens één jaar: de einddatum ligt vóór dezelfde dag een jaar later.
  - Vraagt de hulpverlener uit het plan meer dan het tarief, dan verandert het bedrag niet. Het scherm en het besluit zeggen dat de ouder het verschil zelf betaalt.
  - Het besluit noemt het aantal uren, het tarief, het bedrag per kalenderjaar en het artikel uit de verordening.
  - Het systeem toetst niet of het tarief toereikend is, en ook niet of het onder dat van natura blijft. Dat zegt het scherm waar de gemeente het invult.
- Open vragen:
  - [Q] Jurist: mag het tarief gelijk blijven als het minimumloon tijdens de periode stijgt?
- Concept-case: V-J41.
- Code: nog niet gebouwd (stap 5).

## R-123 Een besluit met een pgb

- Bron: B-007 art. 3:41, 3:45 en 3:46 [F]. B-061 OP043 [F]: geen toewijzing naast een pgb voor hetzelfde product op hetzelfde moment. B-024 art. 8.1.8 lid 1 [F]: de SVB betaalt. De leveringsvorm in hetzelfde besluit: eigen productregel [P] (ADR-0060).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Een toekenning heeft één **leveringsvorm**: `natura` of `pgb`. Bij `pgb` is er geen aanbieder en ontstaat er geen toewijzing. Bij `natura` is er geen bedrag.
  - Alles uit R-043 geldt ook hier: twee mensen, terugsturen, per post, en de uitkomst over de andere ouder (R-040).
  - Wijzigt het tarief of het artikel na het aanbieden zo dat het bedrag of de grond verandert, dan vervalt de aanbieding (`inrichting veranderd`), zoals bij de ondertekening.
  - Het besluit noemt ook de plichten: wijzigingen doorgeven (B-024 art. 8.1.2 lid 1 [F]), en dat de SVB betaalt nadat er een zorgovereenkomst is.
  - Bij het bekendmaken ontstaat in dezelfde transactie de melding aan de SVB (R-124).
  - Sluiten (R-046) kan als die melding is geaccepteerd of door een mens is afgehandeld. De bewaartermijn is die van een verstrekte voorziening.
- Open vragen: die van ADR-0060.
- Concept-cases: V-J41, V-J42.
- Code: nog niet gebouwd (stap 5).

## R-124 Een pgb melden bij de SVB

- Bron:
  - B-024 art. 8.1.8 lid 1 en B-060 art. 8b [F]: de SVB betaalt namens het college, volgens de beschikking en de overeenkomst.
  - B-131 OP090, OP508, OP516, OP532 en OP533, B-132 [F]: de JW501 en JW502, en wat daarin moet.
  - Dezelfde opvolging als R-045: eigen productregel [P].
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Een bekendgemaakt pgb geeft één JW501 aan de nagebootste SVB, met één budget en per kalenderjaar één functiebudget: het bedrag, de periode en zorgfunctie 45 (ambulante jeugdhulp).
  - **Het kind is de budgethouder, de ouder die aanvroeg is de vertegenwoordiger.** Het kind kan niet zelf handelen (OP516). De ouder is minstens achttien (OP532); is hij dat niet, dan kan het pgb niet worden aangeboden.
  - Het bericht noemt niet wie de hulp geeft, de motivering, het budgetplan of de andere ouder.
  - Al bij het aanbieden toetst het systeem of er een geldig bericht te maken is, zoals bij R-044.
  - Vlak voor elke poging geldt R-039. Klopt het gezag niet, dan blijft het bericht liggen, met een taak.
  - De standen, de retourtermijn van drie werkdagen, opnieuw versturen en zelf afronden gaan zoals bij R-045. Een budget houdt bij opnieuw versturen dezelfde identificatie.
  - `Geaccepteerd` betekent dat de SVB de toekenning heeft. Het zegt niet dat er een overeenkomst is of dat er is betaald. Dat staat er zo bij.
  - Er gaat geen geld ergens heen, en er is geen bedrag over te maken vanuit het platform.
- Open vragen:
  - [Q] SVB: wat is er nodig voor een echte aansluiting?
- Concept-case: V-J43.
- Code: nog niet gebouwd (stap 5).
