# Regels: Wmo-aanvraag, besluit en beschikking

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één golden case. Code verwijst naar het
regel-ID. De nummers lopen door na die van `docs/context/wmo-melding/regels.md` (R-001 tot en met R-024); een test
weigert een nummer dat in beide bestanden staat (PL1 in `docs/ontwerp/plan-stap-8-en-9.md`).

Stand 2026-12-10: **geen van deze regels is gebouwd.** De tekst volgt de besluiten in `besluiten-briefing-e.md`
("besluit 1" tot en met "besluit 11", "K1" tot en met "K9") en het plan ("PL1" tot en met "PL9"). De cases zijn
GC-129 tot en met GC-170 (eerder met een voorlopig nummer `V-E<n>` of `V-K<n>`); ze staan
in `golden-cases/`. Waar deze regels een bestaande regel van `wmo-melding` veranderen (R-002 tot en met R-005, R-016, R-021
en R-024), verandert die tekst pas in de pull request van de bouwstap.

Geldigheid, voor alle regels hieronder: [A] de regel geldt in het product vanaf de dag dat hij gebouwd is. De
wettelijke delen gelden zoals de wet luidt op 2026-12-10 (Wmo `2026-07-01_0`, Awb `2026-11-10_0`, Atw `2010-10-10_0`;
`bronnen-briefing-e.md`). Geen van de artikelen hieronder verandert per 2027-01-01, behalve dat art. 2:10 lid 2 Awb dan
in werking treedt (R-030).

Labels: [F] feit met bron, [P] voorstel of eigen productregel, [A] aanname, [Q] open vraag.

## R-025 De aanvraag

- Bron:
  - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek van een belanghebbende om een besluit te nemen. Art.
    4:1 [F]: schriftelijk. Art. 4:2 lid 1 [F]: ondertekend, met naam en adres, de dagtekening en een aanduiding van de
    gevraagde beschikking.
  - B-007, Awb art. 2:13 lid 1 en 2, 2:18 lid 1 [F]: elektronisch mag, op een aangewezen, voldoende betrouwbare wijze;
    een elektronische handtekening volstaat als de methode voldoende betrouwbaar is. Art. 2:20 [F]: ontvangen op het
    tijdstip waarop het bericht het systeem van het bestuursorgaan bereikt. Art. 2:17 lid 1 en 2 [F]: de ontvangst
    bevestigen, tenzij de verzender in hetzelfde systeem ziet dat het bericht beschikbaar is; bij rechtstreekse invoer
    de ingevoerde gegevens ter beschikking stellen.
  - B-001, Wmo 2015 art. 2.3.2 lid 9 [F]: een aanvraag kan pas nadat het onderzoek is uitgevoerd, tenzij het niet
    binnen de termijn is uitgevoerd (R-016). B-010, B-012, B-013 [F]: wat de melder bedoelde, maakt geen aanvraag.
  - B-050 r.o. 4.4 tot en met 4.6 [F]: wie stelt dat hij aanvroeg, moet dat aannemelijk maken.
  - De knop in het portaal, de registratie door de consulent, één aanvraag per melding en de keuze uit de lijst:
    eigen productregel [P] (besluit 1 en 2; PL2 en PL3).
- Geldig: zie boven.
- Regel:
  - Een aanvraag hoort bij precies één melding en vraagt precies één voorziening. Bij één melding hoort hoogstens één
    aanvraag; een tweede wordt geweigerd met `409` (PL2).
  - **In het portaal** doet de cliënt de aanvraag met de handeling `aanvragen`: hij kiest de voorziening uit de lijst
    van de gemeente (PL3; dezelfde lijst als in R-028 en R-031), ziet zijn naam en adres uit de BRP, ziet de
    instemming met het portaal opnieuw (besluit 9) en bevestigt. De reactie "wil aanvragen" (R-015) blijft een wens
    en maakt geen aanvraag.
  - Wie nog niet instemde met berichten via het portaal, kan dat bij het aanvragen alsnog doen, met een keuzevakje
    dat hij zelf aankruist (`instemmingPortaal: true`). [F] B-007 art. 2:8 lid 1 vraagt dat de geadresseerde zelf
    kenbaar maakt dat hij langs die weg bereikbaar is. [P] De instemming wordt vastgelegd in de transactie van de
    aanvraag, met het tijdstip van bevestigen en de herkomst `aanvragen in het portaal` (migratie 0040), en alleen
    als de aanvraag slaagt. Ze hoort bij de handeling `aanvragen` en krijgt geen eigen auditregel, zoals bij het
    melden (ADR-0028). De ontvangstbevestiging komt daarna als bericht (R-021). Kruist hij niets aan, dan slaagt de
    aanvraag zonder bericht en gaat het besluit per post (R-030). Concept-case: GC-171.
  - **Later alsnog instemmen** [P] (akkoord 2026-12-23; AUD-004): wie een aanvraag heeft en nog niet instemde, kan dat bij
    "mijn zaak" alsnog doen, ook als de consulent de aanvraag registreerde.
    - Dat kan tot het besluit is vastgesteld. Daarna niet meer: de brief ligt dan al klaar (R-030). De weigering is `409`,
      `al vastgesteld`, `al ingestemd` of `ingetrokken` (R-048). Ligt dit besluit klaar voor de post, dan is het `al vastgesteld`,
      ook als de cliënt intussen bij een andere zaak instemde.
    - Alleen de cliënt zelf; een ander krijgt `404`. Elke poging schrijft een auditregel `instemmen met het portaal`, ook
      geweigerd, met doel `aanvraag doen`.
    - De instemming hoort bij de persoon en geldt voor alle berichten van de Wmo, met de herkomst `later in het portaal`
      (migratie 0060). Wat er al per post of alleen op het scherm kwam, komt niet alsnog als bericht.
    - Instemmen en vaststellen wachten op elkaar met de lock op de melding (ADR-0033): de weg van het besluit staat vast op
      het moment van vaststellen.
    - [Q] De instemming intrekken kan niet. Het portaal zegt dat vóór de keuze. Moet het wel kunnen? Jurist.
  - Alleen de cliënt zelf. Een andere inwoner krijgt `404` met een auditregel, zoals bij "mijn zaak"; de melder
    namens kan niet aanvragen (besluit 1: namens een ander, met een machtiging, is een eigen stap).
  - **In de werkplek** registreert de consulent aan wie de melding is toegewezen een aanvraag die per post, per mail
    of aan de balie binnenkwam, met de handeling `aanvraag registreren`: de voorziening, de weg waarlangs ze
    binnenkwam en de dag van ontvangst.
  - **De aanvraagdatum** is de kalenderdag in Nederlandse tijd (Europe/Amsterdam) waarop de aanvraag binnenkomt. In
    het portaal is dat het tijdstip van bevestigen; het tijdstip wordt bewaard. Bij registreren is het de dag van
    ontvangst, niet de dag van registratie, en nooit een dag in de toekomst (`422`). [A] Bij registreren is er geen
    tijdstip van ontvangst, alleen de dag; het tijdstip van registreren wordt apart bewaard.
  - De aanvraag is onveranderlijk: de aanvraagdatum, het tijdstip en de gevraagde voorziening veranderen daarna niet,
    zoals de meldingsdatum (R-001, besluit B4). Intrekken is een eigen vastlegging (R-048).
  - **Alleen als R-016 "aanvragen mogelijk" zegt** op de aanvraagdatum; anders `422` met de auditregel
    `aanvragen geweigerd` (portaal) of `aanvraag registreren geweigerd` (werkplek), en de reden uit R-016 (besluit 2).
    [A] Bij registreren toetst het systeem R-016 op de dag van ontvangst, niet op de dag van registratie: het gaat om
    wanneer de aanvraag is gedaan. Een schriftelijke aanvraag die te vroeg binnenkwam, legt de consulent vast als
    contactmoment (R-019) of als melding, niet als aanvraag.
  - Een aanvraag na een te laat onderzoek is een gewone aanvraag: de beslistermijn (R-026) loopt vanaf de
    aanvraagdatum. Het onderzoek mag daarna nog af, maar verschuift de beslistermijn niet [A] (besluit 2).
  - **De ontvangstbevestiging.** Het portaal toont na het bevestigen het tijdstip van ontvangst, de gevraagde
    voorziening en de uiterste datum van de beslissing (R-026). Stemde de cliënt in met berichten via het portaal
    (R-021), dan ontstaat de bevestiging ook als bericht, zoals bij de melding (R-008). Bij registreren door de
    consulent ontstaat het bericht alleen als de cliënt al eerder instemde; registreren vraagt er niet om, zoals bij
    het contactmoment dat een melding wordt (R-021, besluit 10 van briefing D).
  - **De ondertekening.** [A] Inloggen met de gesimuleerde DigiD geldt als voldoende betrouwbare handtekening (art.
    2:18 lid 1) en als aangewezen wijze (art. 2:13 lid 2). Een echte gemeente legt dat vast in een besluit of
    verordening.
  - **De audit.** `aanvragen` en `aanvraag registreren`, elk met de geweigerde variant, met het objecttype
    `aanvraag` (besluit 11). Eerst de lock op de melding, dan toetsen, dan schrijven (ADR-0033).
- Uitleg aan de inwoner:
  - Mogelijk: "U kunt een aanvraag doen. De gemeente beslist binnen twee weken nadat zij uw aanvraag heeft ontvangen
    (Wmo 2015, art. 2.3.5 lid 2)."
  - Nog niet mogelijk: "U kunt nog geen aanvraag doen. Dat kan nadat het onderzoek is uitgevoerd, of als het
    onderzoek niet binnen zes weken klaar is (Wmo 2015, art. 2.3.2 lid 9)."
- Open vragen:
  - Besloten (Matthijs, 2026-12-20; ADR-0037, optie 6A): de audit schrijft bij `aanvragen` het doel `aanvraag doen`
    (grondslag B-001 art. 2.3.5 lid 1), omdat `reageren op eigen zaak` over het verslag gaat; bij
    `aanvraag registreren` het bestaande doel `besluit voorbereiden`.
  - [Q] Aanvragen namens een ander, met een machtiging (B-007 art. 2:1): een eigen stap.
- Golden cases: GC-129 tot en met GC-136
- Code: de aanvraagdatum en de dag van ontvangst in `apps/api/src/wmo-aanvraag/domain/aanvraagdatum.ts`; de toets en de
  ontvangstbevestiging in `domain/aanvraag.ts`; aanvragen in `application/aanvragen.ts` en registreren in
  `application/aanvraag-registreren.ts` (`POST /portaal/meldingen/:id/aanvraag` en `POST /meldingen/:id/aanvraag`,
  stap B4). In het portaal (stap B8): `application/eigen-aanvraag.ts` (`GET /portaal/meldingen/:id/aanvraag`: de lijst
  met voorzieningen, de instemming met het portaal, en met een aanvraag wat is aangevraagd en de uiterste beslisdatum)
  en het scherm `apps/portaal/src/AanvraagScherm.tsx` (`/meldingen/:id/aanvragen`), met het blok Aanvraag bij "mijn
  zaak" (`ZaakScherm.tsx`). Zonder instemming zegt het scherm dat het besluit nog niet via Mijn Wmo kan komen, en
  kan de inwoner daar alsnog instemmen met een keuzevakje (besluit 9; migratie 0040). Later instemmen:
  `application/alsnog-instemmen.ts` (`POST /portaal/meldingen/:id/aanvraag/instemming`) en `AlsnogInstemmen.tsx`. In de
  werkplek (stap B9) registreert de consulent op het scherm Besluit voorbereiden
  (`apps/werkplek/src/BesluitVoorbereidenScherm.tsx`, `/meldingen/:id/besluit`), met een link vanaf de zaak

## R-026 De beslistermijn

- Bron:
  - B-001, Wmo 2015 art. 2.3.5 lid 2 [F]: het college geeft de beschikking binnen twee weken na ontvangst van de
    aanvraag. B-007, Awb art. 4:13 lid 1 [F]: binnen de wettelijke termijn.
  - B-006, Algemene termijnenwet art. 1 lid 1, art. 2, art. 3 en art. 4 onder a [F]: een termijn van twee weken valt
    onder de Atw. B-014 [F]: een beslistermijn die op zondag eindigt, schuift naar maandag (een andere wet, dezelfde
    regel).
  - De telwijze (dag 0, dag 14): eigen productregel [P], dezelfde als R-001 (besluit 3; besluit B1).
- Geldig: zie boven.
- Regel:
  - De beslistermijn eindigt 14 kalenderdagen na de aanvraagdatum (R-025). De aanvraagdatum is dag 0.
  - Valt die dag op een zaterdag, zondag of algemeen erkende feestdag, dan eindigt de termijn op de eerstvolgende dag
    die dat niet is (Atw art. 1 lid 1). Dezelfde feestdagentabel als R-001
    (`docs/context/wmo-melding/feestdagen.md`), en dezelfde aanpak voor een jaar dat de tabel niet volledig dekt: een
    fout in plaats van een einddatum (ADR-0015). Een scherm dat de termijn alleen toont, zegt dan "onbekend", en of de
    beschikking binnen de termijn was, is dan ook onbekend; aanvragen geeft de fout door (aanvulling 2026-12-22).
  - Atw art. 2 (minstens twee werkdagen in de termijn) is niet gebouwd [A]: bij veertien dagen is dat nooit
    beslissend. Een test loopt elke aanvraagdatum in de jaren van de tabel na.
  - De termijn staat alleen stil als de wet dat zegt. Stemde de cliënt schriftelijk in met uitstel (B-007 art. 4:15 lid 2 onder a [F]), dan komen die dagen
    bij de veertien, vóór de toets op weekend en feestdag (R-089; GC-309).
  - Vroeg de gemeente om een aanvulling, dan staat de termijn stil zolang ze daarop wacht (B-007 art. 4:15 lid 1 onder a [F]; R-090; GC-316). Zolang is er geen
    einddatum: niemand weet nog wanneer de aanvulling komt. Daarna komen de dagen erbij, zoals bij uitstel. Een dag die ook onder uitstel valt, telt één keer.
  - Verder blijft de wettelijke einddatum staan (besluit 3; B3).
  - Geen dwangsom en geen aparte vlag. Het systeem leidt af of de beschikking binnen de termijn is bekendgemaakt: de
    dag van bekendmaken (R-030) ligt op of vóór het einde van de beslistermijn. Afgeleid, niet opgeslagen, zoals
    "onderzoek uitgevoerd" (R-013; ADR-0029).
  - De peildatum komt binnen als parameter; het domein leest de klok niet.
- Uitleg aan de gebruiker:
  - Gewoon: "De gemeente beslist uiterlijk op [datum]: twee weken na de aanvraag van [datum] (Wmo 2015, art. 2.3.5
    lid 2)."
  - Verschoven: "De gemeente beslist uiterlijk op [datum]: twee weken na de aanvraag van [datum] valt op een
    [zaterdag/zondag/feestdag], daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.5 lid 2;
    Algemene termijnenwet, art. 1)."
  - Met uitstel of na een aanvulling noemt de uitleg ook hoeveel dagen erbij komen en waarom (Algemene wet bestuursrecht, art. 4:15).
  - Terwijl de gemeente wacht: dat ze op een aanvulling wacht, vanaf welke dag de termijn stilstaat, en dat die dagen erbij komen.
- Open vragen:
  - [Q] De mededeling dat de termijn niet gehaald wordt (B-007 art. 4:14 lid 1): niet in deze stap.
- Golden cases: GC-137 tot en met GC-140; GC-132 en GC-154; GC-309; GC-316
- Code: `apps/api/src/wmo-aanvraag/domain/beslistermijn.ts`; de uiterste datum staat in de ontvangstbevestiging van de
  aanvraag (stap B4); nog niet in de werkvoorraad (stap B5)

## R-027 De beslistermijn in werkvoorraad en teamwerkvoorraad

- Bron: eigen productregel [P] (besluit 8). Twee termijnen met elk een eigen begin: B-001 art. 2.3.2 lid 1 en art.
  2.3.5 lid 2 [F].
- Geldig: zie boven.
- Regel:
  - De werkvoorraad en de teamwerkvoorraad tonen per melding één uiterste datum: die van de termijn die nu loopt,
    met haar naam erbij (`onderzoekstermijn` of `beslistermijn`).
  - Zonder aanvraag loopt de onderzoekstermijn en gelden R-002 en R-003 zoals ze zijn, ook de termijnstatus
    `onderzoek uitgevoerd`.
  - Zodra er een aanvraag is, loopt alleen de beslistermijn (R-026). De termijnstatus volgt dan uit de resterende
    kalenderdagen tot het einde van de beslistermijn op de peildatum:
    - `ruim`: meer dan 5 dagen
    - `let op`: 1 tot en met 5 dagen
    - `vandaag`: 0 dagen
    - `verstreken`: minder dan 0 dagen
    - `staat stil`: de gemeente wacht op een aanvulling (R-090). Er zijn dan geen resterende dagen, en de melding staat na de zaken met een einddatum.
  - Een gesloten zaak (R-092) staat niet in deze lijsten en heeft geen termijnstatus. Gaat ze weer open, dan geldt dezelfde einddatum als ervoor.
  - De 5 dagen gelden als de gemeente niets instelde. De beheerder kan een ander getal kiezen (R-077 van wmo-melding).
  - Een overschreden onderzoekstermijn blijft zichtbaar in de zaak, niet in de lijst.
  - De sortering (R-003) gebruikt de einddatum van de lopende termijn. Een melding met een aanvraag komt dus weer
    omhoog uit de groep `onderzoek uitgevoerd`. Bij gelijke einddatum blijft de volgorde van R-003: meldingsdatum,
    dan melding-ID.
  - Na bekendmaken is de melding `afgerond` en uit beide lijsten (R-030, R-004).
  - De teamleider ziet hetzelfde in de teamwerkvoorraad, met vaste velden en zonder inhoud (T4, GC-016).
  - De grenzen zijn een voorstel en worden later per gemeente instelbaar, zoals bij R-002.
- Golden cases: GC-141, GC-142 en GC-143; GC-157; GC-316; GC-319 en GC-320
- Code: de termijnstatus in `apps/api/src/wmo-aanvraag/domain/termijnstatus-beslistermijn.ts` en de lopende termijn in
  `apps/api/src/wmo-melding/domain/lopende-termijn.ts`; de regel per melding in
  `apps/api/src/wmo-melding/application/werkvoorraad-regel.ts`, met het veld `termijn` in `GET /werkvoorraad`,
  `GET /teamwerkvoorraad` en `GET /meldingen/:id` (stap B5). De zaak geeft ook `eindeOnderzoekstermijn`. In de
  werkplek (stap B9): de kolom "Einde termijn" in werkvoorraad en teamwerkvoorraad, de badge die de beslistermijn noemt
  (`apps/werkplek/src/Termijn.tsx`), en op de zaak het einde van het onderzoek en van de beslistermijn

## R-028 Besluit voorbereiden: de conceptbeschikking

- Bron:
  - B-007, Awb art. 3:46 en 3:47 lid 1 en 2 [F]: een deugdelijke motivering, vermeld bij de bekendmaking, zo mogelijk
    met het wettelijk voorschrift. Art. 3:45 [F]: bij de bekendmaking staat dat bezwaar kan, door wie, binnen welke
    termijn en bij welk orgaan. Art. 6:7 [F]: zes weken. Art. 10:10 [F]: een besluit in mandaat vermeldt namens welk
    bestuursorgaan.
  - B-001, Wmo 2015 art. 2.3.5 lid 1 en 3 [F]: het college beslist op de aanvraag en houdt rekening met de uitkomsten
    van het onderzoek. Art. 2.1.3 lid 2 [F]: criteria staan in de verordening; die is er hier niet.
  - B-051 r.o. 4.4.2 tot en met 4.4.4 [F]: de volgorde van het onderzoek.
  - B-088 [F]: het college verstrekt maatwerkvoorzieningen op grond van de Wmo 2015 vanaf 2015-01-01.
  - B-002 [F]: wat een toewijzing nodig heeft (ingangsdatum; omvang en einddatum onder voorwaarden; zie R-031).
  - Het vaste sjabloon, de lijst met voorzieningen en "alleen toekennen": eigen productregel [P] (besluit 7). I-013
    als praktijk: beschikkingen uit sjablonen met tekstonderdelen.
- Geldig: zie boven.
- Regel:
  - De consulent aan wie de melding is toegewezen, bereidt het besluit voor, met het doel `besluit voorbereiden`
    (R-005). Alleen als er een aanvraag is (R-025).
  - **Toekennen of afwijzen.** De consulent kiest: de aangevraagde voorziening wordt toegekend, in natura, of de aanvraag wordt afgewezen (R-088). Blijft
    uit wat de gemeente vroeg, dan kan hij ook kiezen om de aanvraag niet te behandelen (R-090). Het scherm kiest niets vooraf. Wat hieronder over de ingangsdatum, de einddatum, de omvang, de aanbieder en het product staat, geldt alleen bij een
    toekenning. Iets anders of minder toekennen dan gevraagd, en een pgb, zijn eigen stappen (besluit 7 en 10; K7).
  - De conceptbeschikking komt uit één vast sjabloon. Het systeem vult de vaste blokken; de consulent vult de rest.
  - **Vaste blokken** (door het systeem, niet te wijzigen):
    - de aanvraagdatum en de gevraagde voorziening (uit de aanvraag);
    - het wettelijk voorschrift: Wmo 2015, art. 2.3.5; bij een afwijzing het artikel van elke grond (R-088), en bij niet behandelen art. 4:5 van
      de Algemene wet bestuursrecht (R-090);
    - de rechtsmiddelenclausule: de belanghebbende kan binnen zes weken na de dag van bekendmaking bezwaar maken
      bij het college van burgemeester en wethouders van de gemeente;
    - namens wie: "namens het college van burgemeester en wethouders van [gemeente], [functie]", met de verwijzing
      naar het mandaatbesluit uit de configuratie van de gemeente (R-030);
    - de verwijzing naar het verstrekte verslag, met versie en datum, als er een verstrekt verslag is.
  - **Wat de consulent invult:**
    - de motivering: vrije tekst die niet leeg mag zijn. Het scherm biedt de volgorde van het onderzoek als kopjes
      ter hulp; het systeem dwingt die niet af;
    - de ingangsdatum, de einddatum en de omvang (volume, eenheid en frequentie) van de voorziening, omdat de
      toewijzing ze nodig heeft (R-031). [A] De einddatum ligt niet vóór de ingangsdatum. [P] Een
      ingangsdatum of einddatum vóór 2015-01-01 is `422` (`ingangsdatum voor 2015`, `einddatum voor 2015`; GC-218): toen gold de Wmo
      2015 nog niet (B-088 [F]), dus het is een typefout in het jaartal (AUD-047). [P] Het scherm noemt een ingangsdatum die vóór de
      aanvraag of meer dan een jaar erna ligt, en een einddatum meer dan tien jaar na de ingangsdatum; opslaan kan dan gewoon. [F] De eenheid en de
      frequentie komen uit de lijsten van de standaard (B-056): minuut, uur, etmaal, dagdeel, stuks (output), euro of
      stuks (inspanning); per dag, per week, per maand of totaal. Een andere waarde is `422`. Verder toetst het
      systeem de inhoud niet;
    - als het nodig is: "niet via het berichtenverkeer", met een verplichte reden (R-031).
  - De eigen bijdrage staat er niet in, tot er een bron is (besluit 7).
  - Het systeem toetst geen criteria uit een verordening en geen bedragen; het toetst alleen de vorm.
  - [P] Bij opslaan vereist `conceptversie` de gelezen `concept.versie` of null bij de eerste opslag.
    Een andere versie geeft 409 met reden `concept veranderd` en een auditregel voor de weigering.
  - Het concept mag onvolledig worden opgeslagen, zoals het concept van het verslag (R-012). **Aanbieden** (aan de
    toets of, zonder toets, aan de besluitvormer) kan alleen als elk verplicht deel er is; anders `422` met wat
    ontbreekt. [P] (akkoord van Matthijs, 2026-12-24; AUD-024) Het systeem maakt dan ook een proef van het bericht aan de aanbieder, met de
    cliënt uit de BRP. Kan dat bericht er niet komen, dan is het `422` met de reden (R-031), zodat de consulent het ziet vóór de toets.
    Van de proef blijft niets staan. Vaststellen toetst alles nog eens (R-030).
  - **Een aanbieding geldt voor één versie van het verslag.** [P] (eigen productregel, besloten door Matthijs op
    2026-12-23, ADR-0037; geen bron schrijft dit voor. Achtergrond: het college houdt rekening met de uitkomsten van
    het onderzoek, B-001 art. 2.3.5 lid 3 [F].) Het systeem legt bij het aanbieden vast welke versie van het verslag de
    laatst verstrekte was, of dat er geen was. Wordt daarna een nieuwe versie verstrekt, dan vervalt de aanbieding, met
    de goedkeuring als die er was. Elke nieuwe versie telt, ook een kleine correctie. Een open correctieverzoek of een
    correctie die niet wordt overgenomen verandert niets (R-017).
  - De consulent biedt daarna **opnieuw aan**, met dezelfde of een aangepaste tekst; de toets begint dan opnieuw. Het
    systeem doet dat nooit zelf. Zag de consulent bij het aanbieden een andere versie van het verslag dan de laatst
    verstrekte, dan weigert het systeem met `409` en de reden `verslag veranderd`.
  - **Een aanbieding geldt ook voor de inrichting van dat moment.** [P] (eigen productregel, besloten door Matthijs op 2026-12-24, ADR-0037;
    AUD-016.) Het systeem legt bij het aanbieden vast of de gemeente toetst, wie er ondertekent en op grond van welk mandaatbesluit. Is een daarvan
    veranderd, dan is de aanbieding vervallen, met de goedkeuring als die er was. Zet de gemeente de instelling terug voordat er opnieuw is
    aangeboden, dan geldt de aanbieding weer. De consulent krijgt de afgeleide taak `besluit opnieuw aanbieden`: de wijziging komt niet van hem.
    Veranderde ook het verslag, dan noemt het systeem dat.
  - **Een aanbieding geldt ook voor de aanbieder en het product van dat moment.** [P] (eigen productregel, besloten door Matthijs op 2026-12-28,
    ADR-0052, aanvulling 2026-12-28; geen openbare bron zegt wat er dan met een voorbereid besluit gebeurt.)
    - Wie aanbiedt, toetst of vaststelt, ziet vooraf welke aanbieder de hulp levert, met welk product.
    - Het systeem legt de aanbieder, de productcategorie en de productcode vast bij het aanbieden. Wijzigt de gemeente een daarvan, dan vervalt de
      aanbieding, met de goedkeuring als die er was, en krijgt de consulent de taak `besluit opnieuw aanbieden`. De reden is `aanbod veranderd`. Zet de
      gemeente het terug voordat er opnieuw is aangeboden, dan geldt de aanbieding weer.
    - Zag de consulent bij het aanbieden een andere aanbieder of een ander product dan de gemeente nu heeft, dan weigert het systeem met `409` en dezelfde reden.
    - Veranderde er meer, dan noemt het systeem het eerste uit deze rij: het verslag, een gestopt product, het aanbod, de inrichting.
    - Een vastgesteld besluit houdt de aanbieder en het product waarmee het is vastgesteld, ook als het nog op de post moet (R-031).
    - Van een aanbieding van vóór deze regel is niet bekend wat er gold. Die volgt het aanbod van nu, en vervalt er niet om.
    - **Welk product geldt, hangt af van de dag waarop de hulp ingaat** [P] (besloten door Matthijs op 2026-12-28, ADR-0052, tweede aanvulling 2026-12-28; R-075 van
      wmo-melding). Een wijziging die de gemeente plant, raakt dus meteen een aangeboden besluit waarvan de hulp op of na die dag ingaat, en een ander niet
      (GC-266). Staat er nog geen ingangsdatum in het concept, dan ziet de consulent het product van vandaag.
    - Gaat de hulp in vóór de eerste ingangsdag van het product, dan geeft aanbieden `422` met de reden `product nog niet ingegaan`.
  - **Een product of aanbieder stopt op een dag.** [P] (eigen productregel, besloten door Matthijs op 2026-12-25, ADR-0051; AUD-071.) De gemeente
    legt een laatste dag vast bij het product, bij de aanbieder of bij allebei; de vroegste telt. Op die dag zelf kan hulp nog ingaan, daarna niet
    meer.
    - Ligt de ingangsdatum na de laatste dag, dan geeft aanbieden `422` met de reden `product beëindigd`. De consulent ziet de laatste dag bij de
      ingangsdatum. Opslaan kan gewoon.
    - Is het besluit al aangeboden, dan vervalt de aanbieding, met de goedkeuring als die er was, en krijgt de consulent de taak `besluit opnieuw
      aanbieden`. Veranderde ook het verslag, dan noemt het systeem dat; veranderde ook de inrichting, dan noemt het systeem het product.
    - Haalt de gemeente de laatste dag weg of zet ze hem later voordat er opnieuw is aangeboden, dan geldt de aanbieding weer.
    - Een vastgesteld besluit verandert niet, ook niet als het nog op de post moet. Hulp die al is toegekend, loopt door.
    - De voorziening aanvragen kan een inwoner nog steeds: een contract dat stopt, zegt niets over wat hij nodig heeft. Een ander aanbod legt de
      gemeente vast door het product van de voorziening te wijzigen.
    - Een product gaat nooit weg. De database weigert dat, ook voor de beheerrol (R-075 van wmo-melding).
  - De audit: `beschikking voorbereiden`, met de geweigerde variant, objecttype `beschikking` (besluit 11).
- Open vragen:
  - [F] Besloten door Matthijs op 2026-12-10 (akkoord op ADR-0037): stap 8 kent alleen de aangevraagde voorziening
    toe. De vraag was: mag de consulent in stap 8 een andere voorziening toekennen dan de aangevraagde? Het plan
    (PL3) zegt dat het scherm toont "wat is aangevraagd naast wat de consulent toekent". Maar iets anders toekennen
    dan gevraagd is een gedeeltelijke afwijzing van de aanvraag (B-007 art. 1:3 lid 2), en afwijzen hoort niet bij
    stap 8 (besluit 7). [P] Daarom hierboven: in stap 8 kent het besluit de aangevraagde voorziening toe; past die
    niet, dan wijst de consulent de aanvraag af (R-088, ADR-0055).
  - [Q] Een aanvraag na een te laat onderzoek heeft geen verstrekt verslag om naar te verwijzen. [P] Het blok
    vervalt dan en de motivering draagt het besluit alleen; of dat aan art. 2.3.5 lid 3 voldoet, is een vraag voor de
    juridische toets.
  - [Q] Het verslag is geen advies in de zin van B-007 art. 3:49 [A] (besluit 7).
  - [Q] Sjablonen per gemeente en per voorziening (I-013): een wens zonder bron.
- Golden cases: GC-144, GC-145 en GC-146; GC-192, GC-194 en GC-195; GC-212, GC-213, GC-218, GC-220, GC-248 en GC-260; GC-316
- Code: het sjabloon, de vorm en wat ontbreekt in `apps/api/src/wmo-aanvraag/domain/conceptbeschikking.ts`; opslaan en
  aanbieden in `application/beschikking-voorbereiden.ts` (`GET /meldingen/:id/beschikking`,
  `PUT /meldingen/:id/beschikking/concept` en `POST /meldingen/:id/beschikking/aanbieden`, stap B6). Eenheid en
  frequentie van de omvang komen sinds stap C3 uit `EENHEDEN` en `FREQUENTIES` in `berichtenverkeer/domain/toewijzingsbericht.ts`; een
  waarde die stap 8 als vrije tekst opsloeg en die er niet in staat, telt als niet ingevuld. Het scherm
  `apps/werkplek/src/BesluitVoorbereidenScherm.tsx` (`/meldingen/:id/besluit`, stap B9): de vaste delen om te lezen
  (`Beschikkingdelen.tsx`), het formulier, opslaan en aanbieden

## R-029 Toetsen

- Bron: eigen productregel [P] (besluit 5). Geen openbare bron verplicht vier ogen op een primair besluit; wel
  zorgvuldigheid en een deugdelijke motivering (B-007 art. 3:2, 3:46 [F]). I-004 als praktijk: een toetsroute waarin
  de toetser nooit een eigen zaak toetst en met een reden terugstuurt. Wat de toetser ziet: minimale verwerking
  (B-020 art. 5 lid 1 onder c, art. 25 lid 2 [F]). De grondslag van het doel `besluit toetsen`: B-001 art. 5.1.1 lid
  1, voor art. 2.3.5 [A: dezelfde lezing als bij `besluit voorbereiden`].
- Geldig: zie boven.
- Regel:
  - Elke gemeente heeft één instelling voor de toets: `altijd` of `nooit`. Vlietdorp `altijd`, Heuvelstad `nooit`. De instelling heeft een ingangsdag, en de beheerder zet de
    toets zelf aan (R-078 van wmo-melding).
  - Bij `altijd` gaat een aangeboden conceptbeschikking naar de toets, en kan ze pas worden vastgesteld nadat ze is
    goedgekeurd (R-030). Bij `nooit` gaat ze na het aanbieden meteen naar de besluitvormer; toetsen wordt daar
    geweigerd met `422`.
  - Toetsen doet een medewerker met de rol `toetser`, met het doel `besluit toetsen`. De toegang volgt uit rol en
    doel, zonder toewijzing [P] (zoals PL4 voor de besluitvormer).
  - **De toetser is nooit wie het besluit voorbereidde.** [P] "Voorbereidde" is: wie deze conceptbeschikking opsloeg
    of aanbood. Anders `422` met de reden `eigen zaak` en een auditregel `toetsen geweigerd`.
  - De toetser doet één van twee dingen:
    - **goedkeuren** (handeling `toetsen`): de conceptbeschikking wacht daarna op vaststellen;
    - **terugsturen** (handeling `terugsturen`), met een reden die niet leeg mag zijn (`422` zonder reden). De
      consulent ziet de reden, past het concept aan en biedt het opnieuw aan.
      [P] Tot opnieuw aanbieden blijft bij de toegewezen consulent de taak `besluit teruggestuurd` open,
      ook na opslaan. De werkvoorraad toont het signaal zonder de reden (ADR-0037, AUD-020).
  - De toets gaat over het concept zoals het is aangeboden. Verandert de consulent het concept na het goedkeuren,
    dan vervalt de goedkeuring en moet het opnieuw worden aangeboden en getoetst.
  - De toets gaat ook over de versie van het verslag waarop is aangeboden. Komt er een nieuwe versie, dan vervallen de
    aanbieding en de goedkeuring (R-028) [P]. Goedkeuren of terugsturen vanaf een scherm met de oude versie weigert het
    systeem met `409`, de reden `verslag veranderd` en een auditregel met `geweigerd`.
  - Wijzigt de gemeente na het aanbieden de toets of de ondertekening, dan gebeurt hetzelfde (R-028) [P], met de reden `inrichting veranderd`. Een
    besluit dat op de toets wachtte, gaat dus niet ongetoetst door als de gemeente de toets uitzet. Stopt het product vóór de ingangsdatum, dan is de
    reden `product beëindigd`; wijzigde de gemeente de aanbieder of het product, dan `aanbod veranderd` (R-028) [P].
  - **Wat de toetser ziet:** de aanvraag, de laatst verstrekte versie van het verslag, de conceptbeschikking en welke aanbieder welk product levert. Niet
    de documenten en niet de werkaantekeningen. Elke raadpleging schrijft een auditregel met het doel `besluit
    toetsen`.
  - Ook ziet de toetser **hoeveel correctieverzoeken** van de cliënt bij het verslag nog openstaan (R-017), zonder de tekst [P] (GC-221; AUD-022,
    akkoord van Matthijs op 2026-12-24). Het houdt het toetsen niet tegen: of een open verzoek ertoe doet voor dit besluit, weegt de toetser
    (B-007 art. 3:2 [F]: de relevante feiten verzamelen). Het aantal is er zonder de tekst, omdat die niet nodig is om te weten dat de
    consulent nog iets moet afhandelen (B-020 art. 5 lid 1 onder c [F]).
  - De toetser en de besluitvormer vinden hun werk in één lijst (PL6): wat wacht op toetsen of op vaststellen, met
    vaste velden zonder inhoud (zaaknummer, voorziening, uiterste datum; onbekend staat onderaan), en een auditregel per getoonde zaak.
  - De stand van een conceptbeschikking wordt afgeleid uit wat er is gebeurd, niet apart bijgehouden (ADR-0029): [P]
    `concept`, `wacht op toets`, `teruggestuurd`, `aanbieding vervallen`, `wacht op vaststellen`, `vastgesteld, nog te
    versturen` (alleen per post, R-030) en `bekendgemaakt`.
    De namen en de opslag staan in ADR-0037. `aanbieding vervallen` is iets anders dan `teruggestuurd`: niemand
    beoordeelde het concept, het verslag eronder of de inrichting van de gemeente veranderde. Een vervallen aanbieding staat niet in de lijst.
- Open vragen:
  - [Q] Voor het klantpanel of Centric: op welke kenmerken gemeenten laten toetsen (besluit 5, optie C).
  - [Q] Voor de privacy officer: is wat de toetser ziet genoeg, bijvoorbeeld als het besluit op een medisch advies
    steunt?
  - [Q] De flows zeiden: "wil de consulent afwijken van de standaardroute, dan vraagt het systeem een motivering".
    Dat vervalt in stap 8: de instelling is altijd of nooit (plan, aannames).
- Golden cases: GC-144; GC-147 tot en met GC-150; GC-192 en GC-195; GC-221
- Code: de stand en "eigen zaak" in `apps/api/src/wmo-aanvraag/domain/conceptbeschikking.ts`; de lijst, inzien,
  goedkeuren en terugsturen in `application/besluiten.ts` (`GET /besluiten`, `GET /besluiten/:aanvraag`,
  `POST /besluiten/:aanvraag/goedkeuren` en `.../terugsturen`, stap B6). De rollen in de tokencontrole (stap B1). Het scherm Besluiten
  (`apps/werkplek/src/BesluitenScherm.tsx`, `/besluiten` en `/besluiten/:aanvraag`, stap B9), met de link in de kop voor
  wie toetser of besluitvormer is

## R-030 Vaststellen en bekendmaken

- Bron:
  - B-001, Wmo 2015 art. 2.3.5 lid 1 [F]: het college beslist. B-007, Awb art. 10:3 lid 1 en 10:5 lid 2 [F]: het
    college kan mandaat verlenen; een algemeen mandaat schriftelijk. Art. 10:10 [F]: het besluit vermeldt namens
    wie.
  - B-007, Awb art. 3:40 [F]: een besluit werkt pas na bekendmaking. Art. 3:41 lid 1 [F]: bekendmaken door toezending
    of uitreiking aan de aanvrager. Art. 2:8 [F]: elektronisch verzenden alleen als de geadresseerde uitdrukkelijk
    liet weten zo bereikbaar te zijn. Art. 2:19 onder b [F]: verzonden zodra het bericht in het systeem toegankelijk
    wordt. Art. 2:10 lid 1 [F]: binnen 48 uur een kennisgeving; lid 2, vanaf 2027-01-01 [F, B-035]: de kennisgeving
    noemt wat voor bericht het is, de rechtsgevolgen en de termijn voor een handeling.
  - B-007, Awb art. 3:45, 3:47 lid 1, 6:7 en 6:8 lid 1 [F]: de rechtsmiddelen en de motivering staan bij de
    bekendmaking; de bezwaartermijn is zes weken en begint de dag na de bekendmaking.
  - Zonder die instemming per post, in twee handelingen: eigen productregel [P], besloten door Matthijs op 2026-12-23
    (ADR-0037). Dat er geen instemming is, zegt niets over het recht op hulp.
  - De rol `besluitvormer`, één handeling, geen naam op de beschikking, en `afgerond` bij bekendmaken: eigen
    productregel [P] (besluit 4, 6 en 9; PL4, PL5). Geen naam past bij R-024 (B-019 dictum 2).
  - Dat de instemming met het portaal ook voor de beschikking geldt: [A] eigen lezing van art. 2:8, dat geen soorten
    berichten onderscheidt (besluit 9).
- Geldig: zie boven. Art. 2:10 lid 2 Awb geldt vanaf 2027-01-01.
- Regel:
  - Via het portaal is het één handeling, `vaststellen en bekendmaken`; per post heet ze `vaststellen` en volgt het
    bekendmaken later (hieronder). Ze gebeurt door een medewerker met de rol `besluitvormer`, met het doel
    `besluit nemen` (PL4; grondslag B-001 art. 5.1.1 lid 1, voor art. 2.3.5 [A]). De toegang volgt uit rol en doel,
    zonder toewijzing. De besluitvormer ziet hetzelfde als de toetser (R-029). Staan er nog correctieverzoeken open, dan zegt ook de
    vraag vóór het vaststellen dat; vaststellen blijft mogelijk [P] (AUD-022).
  - **Wie voorbereidde, stelt niet vast** [P] (AUD-032, akkoord van Matthijs op 2026-12-24; dit vervangt PL5 op dit punt). "Voorbereidde" is hier:
    wie een versie van het verslag verstrekte, wie het concept van het verslag het laatst opsloeg, en wie een versie van de
    conceptbeschikking opsloeg of aanbood. Anders `422` met `eigen zaak` (GC-223). Geen openbare bron eist dit bij een eerste besluit. Een
    gemeente mag het daarom uitdrukkelijk toestaan. Zonder die keuze mag het niet; in Vlietdorp en Heuvelstad ook niet. De beheerder verbiedt het zelf weer, met een
    ingangsdag (R-078 van wmo-melding).
    [A] Wie eerder in het concept van het verslag schreef en het daarna overdroeg, telt niet mee: het verslag bewaart alleen wie het
    het laatst opsloeg.
  - De toetser mag dezelfde beschikking vaststellen (PL5).
  - Het systeem toetst, in deze volgorde, en weigert bij de eerste die niet klopt, elk met een auditregel
    `vaststellen en bekendmaken geweigerd`:
    1. de rol `besluitvormer`: zonder die rol `403`;
    2. er is een aangeboden conceptbeschikking, en bij de instelling `altijd` is ze goedgekeurd en daarna niet
       veranderd (R-029): anders `422`. Is de aanbieding vervallen door een nieuwe versie van het verslag, of zag
       de besluitvormer een andere versie dan die waarop is aangeboden, dan `409` met de reden `verslag veranderd`
       (R-028) [P]. Wijzigde de gemeente na het aanbieden de toets of de ondertekening, dan `409` met `inrichting veranderd`;
       stopt het product of de aanbieder vóór de ingangsdatum, dan `409` met `product beëindigd`; wijzigde de gemeente de aanbieder of het product,
       dan `409` met `aanbod veranderd`;
    3. niet de eigen zaak (hierboven): anders `422` met `eigen zaak`;
    4. elk verplicht deel is er (R-028): anders `422` met wat ontbreekt;
    5. de toewijzing voor de aanbieder kan worden gemaakt (R-031): anders `422`. Per post toetst het systeem dit bij het
       vaststellen en nog eens bij het vastleggen van de verzending.
  - Slaagt het en stemde de cliënt in met berichten via het portaal, dan gebeurt in één transactie:
    - de beschikking wordt vastgelegd en verandert daarna nooit meer;
    - **bij de beschikking staan de versie van het programma en de rol waarin de medewerker besloot** [P] (eigen productregel, besloten door
      Matthijs op 2026-12-25, ADR-0037; AUD-073), naast de versie van het sjabloon. Ook per post. Geen van beide staat in de tekst of in het
      bericht. De versie is de commit waarvan het image is gebouwd; buiten een image staat er `onbekend`. Een beschikking van vóór die dag houdt
      beide velden leeg;
    - de **dagtekening** is de dag van bekendmaken, in Nederlandse tijd; het tijdstip wordt bewaard;
    - voor de cliënt ontstaat een bericht van de soort `beschikking`, met de volledige tekst van de beschikking,
      toegankelijk op dat tijdstip (R-021). [A] De beschikking is een bericht met de tekst uit het sjabloon, geen PDF
      in de objectopslag;
    - de melding gaat naar `afgerond` (R-004) en verdwijnt uit werkvoorraad en teamwerkvoorraad;
    - bij een toekenning in natura ontstaat de toewijzing voor de aanbieder (R-031).
  - **Per post**, als de cliënt op dat moment niet instemde met berichten via het portaal [P] (GC-152, GC-199):
    - Vaststellen legt de beschikking vast, met de dag van vaststellen als dagtekening. De stand is `vastgesteld, nog te
      versturen`. Er is nog geen bericht, geen toewijzing en geen laatste dag voor bezwaar. De melding blijft `in
      behandeling` en de beslistermijn loopt door: een besluit dat de cliënt niet bereikt, werkt niet (art. 3:40 [F]).
    - De consulent van de melding krijgt de afgeleide taak `besluit versturen` (ADR-0029). Hij opent de brief: de
      vastgestelde tekst met de naam van de cliënt, zonder adres en zonder laatste dag voor bezwaar. Openen mag zo vaak
      als nodig. Het systeem drukt niets af en verstuurt niets.
    - Hij legt één keer vast op welke dag de brief op de post ging. Die dag is geen dag in de toekomst en ligt niet vóór
      het vaststellen; anders `422`. Het is de dag van bekendmaken: de bezwaartermijn begint de dag erna, en "binnen de
      beslistermijn" (R-026) kijkt naar deze dag. In dezelfde transactie gaat de melding naar `afgerond` en ontstaat de
      toewijzing voor de aanbieder.
    - Audit: `vaststellen` (doel `besluit nemen`), `brief openen` en `verzending vastleggen` (doel `besluit
      voorbereiden`), elk ook geweigerd. Een tweede keer geeft `409`, `al vastgesteld` of `al bekendgemaakt`.
    - Alleen de consulent aan wie de melding is toegewezen; de besluitvormer verstuurt niet.
    - Het portaal toont de cliënt dat er een besluit is en wanneer het is verstuurd, niet de tekst.
  - Na vaststellen ziet de consulent de vaste delen zoals ze in de beschikking staan: met de ondertekening, het
    mandaatbesluit en het verslag van toen [P]. Wijzigt de gemeente daarna haar mandaat, dan verandert dat beeld niet
    (AUD-074).
  - De kennisgever stuurt binnen 48 uur een kennisgeving, tenzij de cliënt zich afmeldde (R-021). Vanaf 2027-01-01
    zegt de mail dat het om een beschikking gaat, dat de cliënt bezwaar kan maken, en binnen welke termijn. [P] De
    mail noemt "zes weken" en de laatste dag; [A] die laatste dag is de dagtekening plus 42 dagen, verschoven volgens
    Atw art. 1. Is die dag niet te bepalen (een jaar buiten de feestdagentabel), dan mislukt het bekendmaken als geheel:
    er wordt geen datum gegokt (ADR-0015).
  - **De ondertekening** noemt alleen de functie en het college: "namens het college van burgemeester en wethouders
    van [gemeente], [functie]". Geen naam van een medewerker.
  - **Het mandaat.** De rol `besluitvormer` staat per gemeente in de realm. De verwijzing naar het (synthetische)
    mandaatbesluit en de functie staan in de configuratie van de gemeente. Synthetische testgegevens: in Vlietdorp
    heeft Tara de rollen `besluitvormer` en `toetser`, in Heuvelstad heeft Hanna de rol `besluitvormer`. Een token
    met een van beide rollen samen met `inwoner` of `beheerder` is ongeldig.
  - Alleen de cliënt leest de beschikking in het portaal; een ander krijgt `404` met een auditregel.
  - Afronden op "ziet af" bestaat niet: zo'n melding blijft in de werkvoorraad met `onderzoek uitgevoerd` (besluit 4;
    R-027), tot de consulent de zaak sluit (R-092).
- Open vragen:
  - [Q] Voor het klantpanel: hoeveel gemeenten hebben de uitzondering nodig dat wie voorbereidde ook vaststelt?
  - [Q] Voor de privacy officer: namen van medewerkers op de beschikking (besluit 6).
  - [Q] Voor de juridische toets: de laatste dag van de bezwaartermijn in de kennisgeving (hierboven [A]); en of de
    instemming van art. 2:8 de beschikking dekt (besluit 9).
  - [Q] Jurist: aangetekend versturen, of ander bewijs dat de brief is verstuurd en aangekomen.
  - [Q] Privacy officer: het adres op de brief, ook bij een geheim adres.
  - [Q] Een vergissing in de verzenddag is in het systeem niet te herstellen.
- Golden cases: GC-144, GC-145 en GC-151 tot en met GC-157; GC-192 tot en met GC-194; GC-199; GC-201; GC-223; GC-250
- Code: het domein in `apps/api/src/wmo-aanvraag/domain/beschikking.ts` (de tekst van de beschikking, wat ontbreekt
  en de laatste dag van de bezwaartermijn); de use case in `apps/api/src/wmo-aanvraag/application/vaststellen.ts`
  (`POST /besluiten/:aanvraag/vaststellen`, stap B7); het bericht `beschikking` met `bezwaar_tot` in migratie 0031 en
  de tekst van de kennisgeving in `apps/api/src/wmo-melding/domain/kennisgeving.ts`; het portaal toont het bericht
  (`apps/portaal/src/BerichtenScherm.tsx`) en bij "mijn zaak" dat er een besluit is, met de dagtekening en een link
  naar de berichten (stap B8). De rollen in de tokencontrole (stap B1). De toewijzing voor de aanbieder
  ontstaat in dezelfde transactie (R-031, stap C3). In de werkplek stelt de besluitvormer vast op het scherm Besluiten
  (`apps/werkplek/src/BesluitenScherm.tsx`, stap B9), na de vraag of hij het zeker weet. Per post:
  `application/beschikking-per-post.ts` (`POST /meldingen/:id/beschikking/brief` en `.../verzending`), de verzenddag in
  `apps/api/src/kalender/domain/verzenddag.ts` (gedeeld met R-043 van jeugd), migratie 0059 en het scherm
  `apps/werkplek/src/BesluitVersturen.tsx`

## R-031 De toewijzing naar de aanbieder

- Bron:
  - B-001, Wmo 2015 art. 5.2.1 lid 1 en lid 2 onder a [F]: het college mag gegevens verstrekken aan de aanbieder die
    zich tot de levering heeft verbonden, voor zover noodzakelijk voor die levering. Art. 5.1.1 lid 6 [F]: verwerken
    voor de uitvoering van de overeenkomst met een aanbieder. B-020, AVG art. 5 lid 1 onder c en art. 25 lid 2 [F]:
    minimale verwerking; art. 15 lid 1 [F]: de betrokkene heeft recht op de ontvangers.
  - B-007, Awb art. 3:40 [F]: een besluit werkt pas na bekendmaking.
  - B-002, iWmo 3.2 [F]: de WMO301 is de toewijzing aan een aanbieder; UP001: voor maatwerkvoorzieningen in natura;
    OP086: inspannings- en outputgerichte producten worden altijd met een bericht toegewezen; OP003: geen
    berichtenverkeer als de overdracht de veiligheid van de cliënt ernstig in gevaar brengt; OP191: zo weinig mogelijk
    vrije tekst; TR332 en OP275: een toewijzingsnummer is uniek per gemeente per domein; TR061: ten minste één adres
    van de cliënt; CD041, CD076, CD079: product, omvang en einddatum onder voorwaarden. B-056 [F]: de XSD.
  - B-045 [F]: de toewijzing is niet de beschikking; de beschikking gaat buiten het berichtenverkeer.
  - Dat de systeemactor stuurt, meteen na bekendmaking, en één toewijzing per toekenning: eigen productregel [P] (K1,
    K7, K8, K9).
- Geldig: zie boven. iWmo 3.2 is de release in productie (B-040, B-043).
- Regel:
  - Wordt een toekennende beschikking in natura bekendgemaakt (R-030; per post is dat het vastleggen van de verzending), dan
    maakt de systeemactor in dezelfde transactie één toewijzing en zet één toewijzingsbericht (WMO301) in de uitgaande
    wachtrij van de gemeente. Vóór
    bekendmaking gaat er niets uit.
  - **De toewijzing gaat naar de aanbieder en met het product waarmee het besluit is vastgesteld.** [P] (besloten door Matthijs op 2026-12-28, ADR-0052,
    aanvulling 2026-12-28.) Per post kan de gemeente het aanbod nog wijzigen tussen het vaststellen en het versturen; dat verandert de toewijzing niet.
  - Het doel is `levering door aanbieder`; dat doel hoort vanaf deze stap bij de systeemactor (R-005; ADR-0038).
  - Eén toekenning heeft precies één toewijzing en één toewijzingsnummer: een getal van hoogstens negen cijfers, uniek
    binnen de gemeente. Opnieuw versturen verandert het nummer niet (R-033).
  - **Wat erin gaat:** de verplichte delen en het product, niet meer (K6):
    - de header: afzender (de synthetische gemeentecode), ontvanger (de synthetische AGB-code van de aanbieder), de
      berichtidentificatie met de dagtekening, en de release als één gegeven;
    - de cliënt: BSN, geboortedatum, geslacht, naam en het adres uit de BRP;
    - het toegewezen product: het toewijzingsnummer, het product uit de lijst van de gemeente, de toewijzingsdatum en
      -tijd, de ingangsdatum, de einddatum en de omvang uit de beschikking (R-028). [P] De toewijzingsdatum en -tijd
      zijn het tijdstip van bekendmaken; per post het tijdstip waarop de verzending is vastgelegd.
  - **Wat er nooit in gaat:** het verslag, documenten, de motivering, commentaar met persoonsgegevens, relaties en
    andere optionele gegevens. Een optioneel gegeven alleen als de zaak het nodig maakt; in stap 9 is dat nooit.
  - **De verstrekking** schrijft een auditregel op het moment van verzenden: de systeemactor, het doel `levering door
    aanbieder`, de persoon, de aanbieder en de berichtidentificatie. De inwoner ziet de verstrekking in "wie zag
    mijn gegevens" als "automatisch", met het doel en de naam van de aanbieder (R-024; K6).
  - **Niet via het berichtenverkeer** (OP003): een handeling met een verplichte reden en een auditregel; zonder reden
    `422`. Er ontstaat dan geen toewijzingsbericht. [P] De consulent zet dit bij het voorbereiden van het besluit,
    vóór het aanbieden, zodat er bij het bekendmaken niets in de wachtrij komt. [P] Het staat in de versie van het
    concept, zodat de toetser en de besluitvormer het zien; de auditregel `niet via het berichtenverkeer`
    (objecttype `beschikking`) komt erbij als de reden er voor het eerst staat of verandert, zonder de reden zelf.
    [P] Er ontstaat dan wel een toewijzing met een toewijzingsnummer en de reden, zonder bericht (ADR-0038,
    aanvulling C3).
  - **De cliënt in het bericht** komt op het moment van bekendmaken uit de BRP (K6): geslacht, naam en adres. [P]
    Gaat de toewijzing met een bericht en heeft de cliënt geen BSN, of kent de BRP hem niet, dan weigeren het aanbieden, het vaststellen en
    het bekendmaken met `422` (`cliënt zonder BSN`, `cliënt niet in de BRP`): zonder die gegevens is er geen geldig
    bericht, en het besluit bekendmaken zonder toewijzing zou de regel "één toekenning, één toewijzing" breken. Ook
    zonder gemeentecode of zonder product bij de voorziening: `422` (`gemeente niet ingesteld`). Passen de gegevens niet in het formaat,
    zoals een straatnaam van meer dan 24 posities: `422` (`bericht niet geldig`). Elke weigering staat in de audit. Hetzelfde geldt bij
    opnieuw versturen (R-033).
  - Alleen natura. Een pgb stuurt geen WMO301; stap 8 kent geen pgb (K7).
  - Elke gemeente heeft één nagebootste aanbieder en één of twee synthetische producten, inspanningsgericht (K8). [A]
    Hulp bij het huishouden (productcategorie 01) en begeleiding (02), elk met een eigen code van hoogstens vijf
    posities. De XSD toetst de code niet op de landelijke lijst (B-056).
  - Wijzigen en intrekken van een toewijzing horen niet bij stap 9 (K9). De opslag is per toewijzing.
- Open vragen:
  - [Q] Voor de privacy officer: welke optionele gegevens mee mogen, en de verstrekking in "wie zag mijn gegevens"
    (K6). Het adres en het geslacht zijn verplicht in de standaard (TR061; de klasse Client), dus geen keuze.
  - [Q] Voor de servicedesk van iStandaarden: mogen de codes uit de landelijke productcodelijst en de XSD's in de
    repository (K5, K8)? Tot dan eigen codes en de XSD's niet in de repository (ADR-0039).
  - [Q] Wie beslist "niet via het berichtenverkeer", en wanneer? OP003 noemt "een professional"; hierboven [P] de
    consulent, bij het voorbereiden.
  - [P] Besloten door Matthijs op 2026-12-12 ("BRP uitbreiden, eigen naam"), en zo gebouwd in stap C3: het contract van de
    gesimuleerde BRP geeft ook het geslacht, het voorvoegsel en de geslachtsnaam los, en het huisnummer als getal
    met een losse huisletter, uit de testset (B-030; ADR-0025, aanvulling 2026-12-12). De WMO301 vraagt ze los
    (B-056).
  - [Q] Een cliënt zonder BSN, of een die de BRP niet kent: nu weigert het aanbieden (zie de regel). Of de
    gemeente zo'n toewijzing dan buiten het berichtenverkeer doet, of het besluit toch bekendmaakt en later toewijst,
    staat in geen gelezen bron. OP003 gaat over de veiligheid van de cliënt, niet over een ontbrekend BSN.
  - [Q] De BRP wordt bevraagd binnen de transactie van het bekendmaken, met de lock op de melding. Met de
    gesimuleerde BRP kost dat niets; een echte bevraging hoort vóór de lock (ADR-0033) of krijgt een eigen time-out.
  - [Q] De XSD laat een straatnaam van hoogstens 24 posities toe (B-056). Wat de gemeente stuurt bij een langere
    straatnaam, staat in geen gelezen bron; nu weigert het aanbieden, met `bericht niet geldig` (GC-220).
  - [P] Het naamgebruik is verplicht in de XSD; de gesimuleerde BRP kent het niet. De adapter schrijft "eigen naam"
    (besluit van Matthijs, 2026-12-12; de naam van een partner komt niet in het contract).
    De testset kent het wel (B-030): Marieke Zaal en Paula Prins hebben er een ander naamgebruik, zonder dat het
    contract de naam van een partner geeft.
  - [Q] Jurist: mag een toekenning naar een andere aanbieder gaan dan de cliënt verwachtte, en moet de beschikking de aanbieder noemen? In de Wmo
    noemt ze hem niet, bij Jeugd wel (R-043 van jeugd). [P] Tot dan staat hij alleen op het scherm van de medewerkers.
  - [Q] Wat er gebeurt als een aanbieder failliet gaat tussen het vaststellen en het versturen. De toewijzing gaat dan naar hem.
- Golden cases: GC-158 tot en met GC-161; GC-170, GC-220 en GC-261
- Code: wat er in het bericht gaat in `apps/api/src/berichtenverkeer/domain/toewijzingsbericht.ts`; de poort
  `application/berichtenformaat.ts`; de WMO301 schrijven en tegen de XSD toetsen in
  `apps/api/src/berichtenverkeer/adapters/istandaard/`, met de codes en checksums van iWmo in `adapters/iwmo/xsd.ts` (stap C1, ADR-0039;
  gedeeld met iJw sinds ADR-0044). De tabellen, de sleutels en de rechten
  per rol in migratie 0032 (`apps/api/src/database/migraties/0032-toewijzing-en-uitgaande-wachtrij.ts`, stap C2). De
  toewijzing en het bericht bij het bekendmaken (stap C3): `domain/toewijzing.ts` (`maakToewijzing`,
  `stelToewijzingsberichtOp`), in de transactie van `application/vaststellen.ts`, met de systeemactor
  `ketenverzender`; "niet via het berichtenverkeer" in `domain/conceptbeschikking.ts` en
  `application/beschikking-voorbereiden.ts`. Het verzenden (stap C4): zie R-033. De verstrekking in "wie zag mijn gegevens"
  (stap C6): zie R-024 in `docs/context/wmo-melding/regels.md`

## R-032 Het retourbericht

- Bron:
  - B-002, iWmo 3.2 OP090 [F]: op elk bericht volgt binnen drie werkdagen na ontvangst een retourbericht; wie het
    heenbericht stuurde, moet zelf opmerken dat het ontbreekt en actie ondernemen. IV028 [F]: per heenbericht precies
    één retourbericht; zonder retourcodes is het bericht volledig goedgekeurd. OP286 [F]: een afgekeurd bericht geldt
    als niet verzonden. OP065 [F]: het retourbericht bevat alleen cliënten met een afgekeurde berichtklasse.
  - Wat een werkdag is, staat in geen bron (B-044, B-045, B-047 gelezen). De definitie hieronder, de taak en wie
    opvolgt: eigen productregel [P] (K2, K3). I-004 en I-014 als praktijk: het retourbericht wordt nu niet bewaakt, en
    een afwijzing kan als signaal in een werkvoorraad komen.
- Geldig: zie boven.
- Regel:
  - Een werkdag is maandag tot en met vrijdag, behalve de feestdagen uit `docs/context/wmo-melding/feestdagen.md`.
    Voor een dag in een jaar dat de tabel niet volledig dekt, geeft de code een fout, zoals bij R-001 (ADR-0015).
  - De retourtermijn loopt tot het einde van de derde werkdag na de dag van verzenden; de dag van verzenden telt niet
    mee. De peildatum komt binnen als parameter.
  - **Blijft het retourbericht uit,** dan ontstaat op de eerste werkdag na de retourtermijn een taak van de soort
    `retourbericht`, met de aanleiding `uitgebleven`.
  - **Keurt het retourbericht het bericht af,** dan ontstaat meteen een taak van dezelfde soort, met de aanleiding
    `afgekeurd` en de retourcode.
  - **Keurt het retourbericht het bericht goed,** dan ontstaat geen taak.
  - **Is het bericht zelf nog niet verzonden** (elke poging gaf een transportfout, R-033), dan ontstaat op de eerste
    werkdag na de retourtermijn, gerekend vanaf de dagtekening van het bericht, een taak van dezelfde soort met de
    aanleiding `niet verzonden`, en de auditregel `bericht niet verzonden`. [P] Eigen productregel (ADR-0038,
    aanvulling 2026-12-20; migratie 0042): zonder signaal merkt niemand dat de aanbieder de toewijzing niet kreeg. De
    verzender blijft het bericht aanbieden. Tot de aanbieder antwoordt, kan opnieuw versturen vanuit deze taak niet (`409` met
    de reden `bericht nog niet verzonden`): een tweede bericht ernaast zou de aanbieder dubbel bereiken zodra het transport
    weer werkt. De consulent handelt de taak af met een reden (R-033).
  - **Is er al een taak bij het bericht,** dan geldt: naast een open taak komt geen tweede, en per aanleiding is er hoogstens één. Is de
    vorige taak afgehandeld en keurt de aanbieder het bericht daarna af, of blijft zijn antwoord uit, dan is dat een nieuwe taak. [P]
    (ADR-0038, aanvulling 2026-12-24; akkoord van Matthijs, AUD-023)
  - **Geeft het verwerken van een bericht een onverwachte fout,** dan gaat de verzender door met de andere berichten. Het bericht
    staat elke ronde in de log en krijgt na de retourtermijn dezelfde taak als hierboven: `niet verzonden` als geen keten het
    aannam, anders `uitgebleven`. [P] Eigen productregel (AUD-043). Alleen als de database weg is, stopt de ronde.
  - Het verwerken van elk retourbericht schrijft een auditregel met de systeemactor als actor en het doel `levering
    door aanbieder` (K6).
  - De taak hoort bij de consulent aan wie de zaak nu is toegewezen; de eigenaar wordt afgeleid uit de toewijzing van
    de melding (ADR-0029). Na herverdelen hoort ze dus bij de nieuwe consulent. Ze staat in mijn taken (W7) en telt
    mee in de teamwerkvoorraad.
  - Een technische fout van de keten (geen retourbericht, wel een foutmelding) is een transportfout: zie R-033.
- Open vragen:
  - [Q] Voor de servicedesk van iStandaarden: wat een werkdag is, en wanneer "ontvangst" telt als VECOZO ertussen
    zit (K2).
  - [Q] Voor het klantpanel: technische afkeur naar beheer vraagt een rol die er niet is (K3).
  - Beantwoord: de melding is na bekendmaken `afgerond` (R-030) en staat niet meer in de werkvoorraad. De taak `retourbericht` blijft
    bij de consulent van de laatste toewijzing en staat in mijn taken; de teamwerkvoorraad toont de melding zolang de taak open is
    (ADR-0038, optie 6A, besloten 2026-12-10).
- Golden cases: GC-162 tot en met GC-166, GC-210
- Code: een retourbericht lezen (goedgekeurd of afgekeurd, met de codes) in
  `apps/api/src/berichtenverkeer/adapters/istandaard/bericht-302.ts`, na de toets tegen de XSD (stap C1). Het verwerken: het
  verzendproces (`apps/api/src/berichtenverkeer/application/verzendproces.ts`, stap C4; gedeeld sinds ADR-0044) vraagt de keten om het retourbericht bij elk bericht dat is
  aangenomen, toetst het, bewaart de uitkomst en de retourcodes en schrijft de auditregel `retourbericht verwerken`
  (object: het uitgaande bericht). Wat bij een bericht hoort: `domain/verzending.ts` in dezelfde module. De retourtermijn:
  `domain/retourtermijn.ts` daar (`bepaalRetourtermijn`, `retourberichtUitgebleven`; de verzenddag is de dag van de poging
  `aangenomen`, in Nederlandse tijd). De taak: de verzender maakt haar in dezelfde ronde (`application/ketenverzender.ts` van `wmo-aanvraag`; de rol
  mag alleen toevoegen aan `taak`, migratie 0034), hoogstens één per bericht en aanleiding (unieke index, migratie 0064;
  `domain/retourtaak.ts`); bij `uitgebleven` met de
  auditregel `retourbericht uitgebleven`. Elk bericht los van de andere: `apps/api/src/wachtrij/per-bericht.ts`. De taak in mijn taken en bij de zaak, met de aanleiding en de retourcodes:
  `apps/api/src/wmo-melding/domain/taak.ts` (`Retourtaak`). Een afgeronde melding met een open taak staat in de
  teamwerkvoorraad en kan worden herverdeeld en overgedragen (ADR-0038, optie 6A; R-010 van wmo-melding), zonder
  termijn en onderaan (stap C5)
- Open vragen bij de bouw (stap C5):
  - Een bericht dat alleen transportfouten geeft, krijgt na de retourtermijn een taak `niet verzonden` (R-032;
    besloten op 2026-12-20, klein gebouwd).
    - [Q] De taak komt bij de consulent, die aan een storing in het transport niets kan doen; of ze bij beheer hoort,
      hangt aan dezelfde vraag als de technische afkeur (K3).
    - Neemt de keten het bericht na de taak alsnog aan, dan blijft de taak open tot de consulent haar afhandelt. Keurt de aanbieder het
      daarna af, dan toont de open taak dat en kan de consulent opnieuw versturen (R-033).
  - [Q] Na een taak `uitgebleven` blijft de verzender het retourbericht van dat bericht ophalen, zonder einde (#485). Komt het alsnog, dan
    wordt het bewaard. Een afkeur staat dan bij de open taak, of geeft een nieuwe taak als die al was afgehandeld.
  - [A] Valt de verzenddag of een dag van de retourtermijn in een jaar dat de feestdagentabel niet dekt, dan staat
    dat bericht elke ronde met een fout in de log (zoals R-001); de andere gaan door.

## R-033 Opnieuw versturen zonder dubbel bericht

- Bron:
  - B-002, iWmo 3.2 TR056 [F]: de identificatie van een bericht is per berichtsoort uniek voor de verzender; een
    herhaalde identificatie wordt afgekeurd. IV066 [F]: opnieuw versturen verandert het toewijzingsnummer niet. OP087
    [F]: een toewijzingsbericht bevat alle actuele toewijzingen voor één cliënt en één aanbieder. OP080 [F]: aan
    volgorde van ontvangst hecht niemand betekenis; advies: wacht op het retourbericht voor een vervolgbericht. OP286
    [F]: een afgekeurd bericht geldt als niet verzonden.
  - De eigen wachtrij en de twee soorten opnieuw versturen: eigen productregel [P] (K4). LES-0015, ADR-0033.
- Geldig: zie boven.
- Regel:
  - Elk toewijzingsbericht staat in de uitgaande wachtrij met een eigen berichtidentificatie (een tot twaalf
    posities), uniek binnen de gemeente voor deze berichtsoort.
  - **Na een transportfout** (het bericht kwam niet aan, of de keten gaf een technische fout) biedt de verzender
    hetzelfde bericht opnieuw aan, met dezelfde identificatie. Dat is geen nieuwe verstrekking en geen handeling van
    een medewerker.
  - **Elke poging staat vast voordat het bericht weggaat,** met een eigen auditregel `verstrekken aan aanbieder begonnen`. Valt de database
    daarna weg, dan blijft een poging staan waarvan de uitkomst niet bekend is (`onbekend`). De consulent ziet dat bij het bericht, ook als
    een latere poging wel lukte: de aanbieder kan het bericht twee keer hebben gekregen. De verzender biedt na de gewone wachttijd hetzelfde
    bericht opnieuw aan. [P] Eigen productregel (AUD-044, akkoord 2026-12-24)
  - **Na afkeur of uitblijven** maakt het systeem een nieuw bericht met een nieuwe identificatie en hetzelfde
    toewijzingsnummer. Dat is de handeling `opnieuw versturen`, door de consulent van de zaak vanuit de taak
    (R-032), met een auditregel; ze handelt de taak af. [P] De naam van de handeling en haar doel komen in ADR-0038.
  - Nooit twee toewijzingsnummers voor één toekenning: een unieke sleutel, en de handeling neemt eerst de lock op de
    melding (ADR-0033). Vragen twee medewerkers tegelijk om opnieuw versturen, dan ontstaat één bericht; de tweede
    krijgt `409`.
  - Zolang een bericht op zijn retourbericht wacht, wordt er geen nieuw bericht voor dezelfde toewijzing gemaakt
    (OP080).
- Golden cases: GC-167, GC-168, GC-169 en GC-231
- Code: de unieke sleutels in migratie 0032 (stap C2). De stand van een bericht en opnieuw aanbieden na een
  transportfout in `apps/api/src/berichtenverkeer/domain/verzending.ts` ([A] na vijf minuten, zoals de kennisgever); het
  verzendproces in `apps/api/src/berichtenverkeer/application/verzendproces.ts` (gedeeld, ADR-0044), met wat van de Wmo is in
  `application/ketenverzender.ts`, als eigen proces (`apps/api/src/ketenverzender/main.ts`) met de rol
  `ketenverzender_<gemeente>`: per bericht een slot, een rij per poging (vooraf, met de uitkomst erna: migratie
  `0072-verzendpoging-zonder-uitkomst`) en een auditregel `verstrekken aan aanbieder`
  (bij een transportfout `verstrekken aan aanbieder mislukt`); de nagebootste keten in
  `berichtenverkeer/adapters/keten/nagebootste-keten.ts` (stap C4). De handeling `opnieuw versturen`:
  `application/opnieuw-versturen.ts` met het oordeel in `domain/opnieuw-versturen.ts`, route
  `POST /meldingen/:id/taken/:taak/opnieuw-versturen` (stap C5). Ze maakt het bericht opnieuw uit de toewijzing en de
  cliënt zoals de BRP hem dan kent, want de app-rol leest de XML van het oude bericht niet (ADR-0038, optie 3A); de
  dagtekening is de dag van de handeling, de toewijzingsdatum en -tijd blijven het tijdstip van bekendmaken. Het doel
  is `besluit voorbereiden` [A] (ADR-0038, optie 7A). Twee tegelijk: `beschikking.integratie.test.ts` (GC-169)
- Open vragen bij de bouw (stap C5):
  - Besloten (Matthijs, 2026-12-20; ADR-0038, aanvulling 2026-12-20): keurde de aanbieder het bericht intussen toch
    goed (na een taak `uitgebleven`), dan maakt de handeling geen nieuw bericht en handelt ze alleen de taak af, met
    de auditregel `taak afhandelen`. De taak vervalt niet vanzelf.
  - Besloten (Matthijs, 2026-12-20) en gebouwd: wil de consulent niet opnieuw versturen (bijvoorbeeld omdat de zorg
    anders is geregeld), dan handelt ze de taak af met een verplichte reden:
    `POST /meldingen/:id/taken/:taak/niet-opnieuw-versturen`. Er komt geen bericht bij; de reden (hoogstens 500
    tekens) staat bij de afhandeling (migratie 0035), niet in de audit; één auditregel `taak afhandelen` op de taak,
    met het doel `besluit voorbereiden`. Zonder reden 422, al afgehandeld 409 (ADR-0038, aanvulling 2026-12-20,
    "Gebouwd"). [P] De reden is nog op geen scherm terug te lezen; [P] de teksten in Mijn taken.
  - [Q] Na opnieuw versturen blijft de verzender ook het retourbericht van het oude bericht ophalen; een late
    goedkeuring daarvan zou naast het nieuwe bericht staan.
  - [Q] De cliënt zonder BSN of onbekend in de BRP op het moment van opnieuw versturen: `422`, de taak blijft open.
  - [Q] Een echte keten kan een bericht dat zij al aannam de tweede keer afkeuren om de herhaalde identificatie (TR056). De nagebootste keten
    doet dat niet. Hoe je bij de keten nagaat of een bericht aankwam: servicedesk iStandaarden (GC-231).

## R-048 Een aanvraag intrekken

- Bron:
  - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek van een belanghebbende om een besluit te nemen. Art. 2:8 [F]:
    elektronisch berichten alleen als de geadresseerde dat liet weten.
  - B-052, resultaat 8.4.1 [F]: een afgebroken voorziening in het sociaal domein, zes weken.
  - B-020, AVG art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig. Daarom geen reden.
  - Dat de consulent het vastlegt, tot het vaststellen, zonder besluit en met een bevestiging: eigen productregel [P], besloten door
    Matthijs op 2026-12-23 (ADR-0045).
- Geldig: vanaf 2026-12-23; productregel, geen wettelijke ingangsdatum.
- Regel:
  - De cliënt laat weten dat hij niet verder wil. De consulent aan wie de melding is toegewezen, legt dat vast met het doel `besluit
    voorbereiden`: de dag, en de manier (`brief`, `e-mail`, `telefoon` of `balie`). Geen reden en geen vrije tekst.
  - De dag ligt niet in de toekomst en niet vóór de aanvraagdatum; anders `422` met de reden.
  - Het kan tot het besluit is vastgesteld (R-030). Daarna `409`, `al vastgesteld` of `al bekendgemaakt`. Een tweede keer: `409`,
    `ingetrokken`. Zonder aanvraag `422`, `geen aanvraag`. Wie de zaak niet heeft, krijgt `404`.
  - In dezelfde transactie gaat de melding naar `afgerond` (R-004): er loopt geen beslistermijn meer. Er komt geen beschikking, geen
    toewijzing en geen termijn voor bezwaar. De stand is `ingetrokken`.
  - Daarna weigeren opslaan, aanbieden, toetsen, vaststellen en alsnog instemmen met `409`, `ingetrokken`. De zaak staat niet meer in de
    lijst Besluiten, en de taak `besluit teruggestuurd` vervalt. Een taak over iets anders dan het besluit blijft staan, zoals na een besluit.
  - **De bevestiging** noemt de dag, de manier, de voorziening, dat er geen besluit komt, en wat de cliënt kan doen als het niet klopt. Stemde
    hij in met berichten via het portaal, dan is het een bericht `aanvraag ingetrokken`, met een kennisgeving die niet zegt dat er is
    ingetrokken (R-021). Anders opent de consulent een brief met dezelfde inhoud en de naam van de cliënt, zonder adres, zo vaak als nodig.
  - Intrekken is niet terug te draaien. Wil de cliënt toch ondersteuning, dan doet hij een nieuwe melding: een melding heeft hoogstens één
    aanvraag (R-025). Het scherm vraagt eerst om een bevestiging en noemt dit gevolg.
  - Audit: `aanvraag intrekken` en `brief openen` op de aanvraag, elk ook geweigerd; is de melding bezet, dan `... bezet` (ADR-0033).
  - Een ingetrokken zaak heeft geen categorie en wordt niet vernietigd (R-034).
- Open vragen:
  - [Q] Jurist: is een telefoontje genoeg, of moet intrekken schriftelijk?
  - [Q] Archivaris: zes weken (8.4.1) of de vijftien jaar van de Wmo?
- Golden cases: GC-203
- Code: `apps/api/src/intrekking/domain/intrekking.ts` (de dag en de manier, gedeeld met R-049 van jeugd);
  `apps/api/src/wmo-aanvraag/domain/intrekking.ts` (de bevestiging); `application/aanvraag-intrekken.ts`
  (`POST /meldingen/:id/aanvraag/intrekking` en `.../intrekking/brief`); migratie `0061-aanvraag-intrekken`; de tekst van de kennisgeving in
  `apps/api/src/wmo-melding/domain/kennisgeving.ts`. In de werkplek `AanvraagIntrekken.tsx` op het scherm Besluit voorbereiden,
  met een link vanaf de zaak ("Minder vaak nodig"); in het
  portaal bij "mijn zaak" (`ZaakScherm.tsx`) en bij de berichten (`BerichtenScherm.tsx`)

## Een zaak anders laten eindigen (R-088 tot en met R-092)

Besloten door Matthijs op 2026-12-31 (ADR-0055). R-088 en R-089 zijn gebouwd in stap 2, R-090 in stap 4, en R-091 en R-092 in stap 5.
De wettelijke delen zijn gelezen op 2026-12-31 (Wmo `2026-07-01_0`, Awb `2026-12-17_0`).

## R-088 Een aanvraag afwijzen

- Bron:
  - B-001, Wmo 2015 art. 2.3.5 lid 1 [F]: het college beslist op een aanvraag van een ingezetene van de gemeente; bij opvang en beschermd wonen op die
    van een ingezetene van Nederland. Lid 3 en 4 [F]: een maatwerkvoorziening komt er voor zover de cliënt het niet zelf, met zijn netwerk of met een
    algemene voorziening oplost. Lid 6 [F]: weigeren mag bij recht op verblijf met zorg uit de Wet langdurige zorg.
  - B-001 art. 2.3.8 lid 3 [F]: de cliënt werkt mee voor zover dat redelijkerwijs nodig is. B-115 r.o. 4.4 en 4.5, B-116 r.o. 4.1 en B-117 r.o. 4.3 [F]:
    doet hij dat niet, dan is het recht niet vast te stellen en mag de gemeente afwijzen. In die zaken kon zij laten zien wat zij vroeg.
  - B-007, Awb art. 3:45, 3:46 en 3:47 [F]: een motivering, zo mogelijk met het wettelijk voorschrift, en de rechtsmiddelen.
  - De vaste lijst met gronden, en dat het systeem geen afwijzing voorstelt: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Het besluit heeft een uitkomst: `toekenning` of `afwijzing`. De consulent kiest haar. Het systeem stelt nooit een afwijzing voor.
  - Bij een afwijzing kiest de consulent één of meer gronden, en schrijft hij altijd een motivering. Het systeem zet het wetsartikel erbij:

    | Grond | Artikel in de Wmo 2015 | Voorwaarde |
    | --- | --- | --- |
    | `eigen mogelijkheden` | 2.3.5 lid 3; bij opvang en beschermd wonen lid 4 | geen |
    | `andere wet` | 2.3.5 lid 6 | Alleen de Wet langdurige zorg. Het scherm noemt de uitzondering van lid 7 |
    | `andere gemeente` | 2.3.5 lid 1 onder a | Niet bij opvang en beschermd wonen, te zien aan de productcategorie. [A] Heeft de gemeente nog geen product bij de voorziening, dan telt ze niet als opvang |
    | `werkt niet mee` | 2.3.8 lid 3 | Wat de gemeente vroeg, en op welke dag of dagen |

  - "Eigen mogelijkheden" omvat eigen kracht, iets dat algemeen gebruikelijk is, gebruikelijke hulp, mantelzorg, het netwerk en een algemene
    voorziening. Welke het is, staat in de motivering.
  - De dagen bij `werkt niet mee` liggen niet vóór de melding en niet in de toekomst. Het zijn er hoogstens twintig [P], tegen een vergissing.
  - Of het om opvang gaat, legt het systeem vast bij het opslaan. Wijzigt de gemeente de productcategorie zodat dat verandert, dan moet de consulent opnieuw
    opslaan: aanbieden geeft `409`, `aanbod veranderd`.
  - Een afwijzing heeft geen ingangsdatum, einddatum, omvang, aanbieder of product. Er ontstaat geen toewijzing (R-031), en het systeem maakt geen
    proef van het bericht aan de aanbieder.
  - **Aanbieden** kan als er minstens één grond is, de motivering er is, wat bij de grond hoort er is, en de vraag van R-089 is beantwoord. Anders `422`
    met wat ontbreekt.
  - Daarna geldt alles van R-028, R-029 en R-030: de toets, terugsturen, wie voorbereidde stelt niet vast, bekendmaken via het portaal of per post, en
    `afgerond`. De aanbieding vervalt ook hier bij een nieuwe versie van het verslag of een andere inrichting. Een ander product of een andere
    aanbieder verandert er niets aan.
  - De brief noemt dat de aanvraag is afgewezen, de gronden met hun artikel, de motivering en hoe en tot wanneer bezwaar kan. De mail bij het bericht zegt
    alleen dat er een besluit is, nooit welk.
  - Het scherm zegt bij de keuze dat een nieuwe aanvraag na een afwijzing nieuwe feiten moet noemen (B-007 art. 4:6 [F]).
  - Een afgewezen zaak heeft geen categorie en wordt niet vernietigd (R-034).
  - Audit: dezelfde handelingen als bij een toekenning. De auditregel noemt de uitkomst en de grond niet.
- Open vragen:
  - [Q] Archivaris: vijf jaar (B-052, 8.2) of vijftien (B-001 art. 5.3.4)?
  - Iets anders of minder toekennen dan gevraagd is de eerste stap na deze reeks. Tot dan wijst de consulent af.
- Golden cases: GC-305, GC-306 en GC-307
- Code: de lijst en wat ontbreekt in `apps/api/src/afwijzen/domain/gronden.ts`, gedeeld met Jeugd; het artikel en de zin in `apps/api/src/wmo-aanvraag/domain/afwijzing.ts`; het concept in `domain/conceptbeschikking.ts`, de tekst
  in `domain/beschikking.ts`; migratie 0129. In de werkplek `apps/werkplek/src/Afwijzingvelden.tsx` op Besluit voorbereiden, in het portaal
  `apps/portaal/src/Besluittekst.tsx`

## R-089 Eerst laten reageren, en uitstel met instemming

- Bron:
  - B-007, Awb art. 4:7 lid 1 [F]: steunt een afwijzing op gegevens over de aanvrager die afwijken van wat hij zelf gaf, dan kan hij eerst zijn
    zienswijze geven. Art. 4:9 [F]: naar keuze schriftelijk of mondeling.
  - B-007 art. 4:15 lid 2 onder a [F]: de beslistermijn staat stil gedurende het uitstel waarmee de aanvrager schriftelijk instemde.
  - De verplichte vraag, de termijn die de consulent kiest en het vastleggen van de reactie: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - Bij elke afwijzing beantwoordt de consulent de vraag: steunt ze op gegevens die afwijken van wat de cliënt zelf gaf? Zonder antwoord kan hij niet
    aanbieden.
  - Bij `ja` vraagt hij de cliënt om een reactie. Hij schrijft welke gegevens afwijken, en kiest de laatste dag om te reageren: na vandaag en hoogstens
    acht weken weg, tegen een tikfout. De cliënt krijgt dat als bericht, of als brief wanneer hij niet instemde met het portaal (R-030).
  - De cliënt reageert zoals hij wil. De consulent legt de dag vast, de manier (`brief`, `e-mail`, `telefoon` of `balie`) en in het kort wat hij zei.
  - Aanbieden kan pas als de reactie is vastgelegd, of vanaf de dag na de laatste dag. Eerder is het `422`, `reactie afwachten`.
  - De wettelijke uitzonderingen (art. 4:7 lid 2 en 4:11) biedt het systeem niet aan [P].
  - **De beslistermijn loopt tijdens de reactie door.** Het scherm zegt dat, met de uiterste datum, en waarschuwt als de laatste dag om te reageren daarna
    ligt, of op die dag zelf valt: dan is er geen tijd meer om te beslissen.
  - De consulent kan opnieuw vragen als er geen vraag openstaat. De laatste vraag telt.
  - **Uitstel met instemming.** De consulent legt vast op welke dag de cliënt schriftelijk instemde, de manier (`brief` of `e-mail` [A]) en de eerste en
    laatste dag van het uitstel. Zoveel dagen, beide meegeteld, komen bij de beslistermijn. Pas daarna telt of het einde op een gewone dag valt
    (R-026).
    - Het uitstel duurt hoogstens een jaar [P], tegen een typefout in het jaartal.
    - De eerste dag ligt niet vóór de dag van instemmen en niet na het einde van de termijn; anders `422`. Een termijn die al voorbij is, herleeft niet [P].
    - Het geldt voor elke aanvraag, ook als het een toekenning wordt.
    - Een dag die ook stilstaat door een vraag om aanvulling (R-090), telt één keer.
    - De werkvoorraad, de lijst Besluiten en "mijn zaak" in het portaal tonen de nieuwe uiterste datum. De cliënt ziet waarom die later is.
  - Een reactie hoort bij de vraag die de consulent voor zich had. Stelde een ander scherm intussen een nieuwe vraag, dan is het `409`, `er is een nieuwere
    vraag` [P].
  - Audit: `reactie vragen`, `brief openen`, `reactie vastleggen` en `uitstel vastleggen`, elk ook geweigerd, zonder de inhoud. `brief openen` is bij de Wmo
    dezelfde handeling voor elke brief; Jeugd heeft er een per soort brief, omdat het gezag per brief wordt getoetst.
- Open vragen: [Q] Jurist: is een e-mail schriftelijk genoeg voor uitstel?
- Golden cases: GC-308 en GC-309
- Code: `apps/api/src/afwijzen/domain/reactieverzoek.ts` en `uitstel.ts`, gedeeld met Jeugd; in `apps/api/src/wmo-aanvraag/` tellen de dagen mee in `domain/beslistermijn.ts`; de use cases in
  `application/reactie-en-uitstel.ts`; migratie 0130; de mail in `apps/api/src/wmo-melding/domain/kennisgeving.ts`. In de werkplek
  `apps/werkplek/src/Reactiekaart.tsx` en `Uitstelformulier.tsx` op Besluit voorbereiden; in het portaal het bericht `reactie gevraagd`

## R-090 Aanvulling vragen en niet behandelen

- Bron:
  - B-007, Awb art. 4:5 lid 1 onder c en lid 4 [F]: zijn de gegevens onvoldoende en kreeg de aanvrager een termijn om aan te vullen, dan mag het college
    besluiten de aanvraag niet te behandelen, bekend binnen vier weken nadat die termijn voorbij is. Art. 4:15 lid 1 onder a [F]: tot dan staat de
    beslistermijn stil.
  - B-105 r.o. 3.3 [F]: wat erbij komt, zijn de dagen van de vraag tot de aanvulling.
  - De uitwerking is die van R-061 en R-063 van inkomen: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De consulent vraagt één keer om wat ontbreekt, per stuk in eigen woorden, met een laatste dag: na vandaag en hoogstens acht weken weg. De vraag
    verandert daarna niet.
  - De cliënt krijgt een bericht of een brief: wat er nodig is, tot en met wanneer, dat de beslistermijn stilstaat, en wat er kan gebeuren als het uitblijft.
  - De beslistermijn staat stil vanaf de dag na de vraag, tot de dag waarop het laatste stuk binnenkwam of de gegeven termijn voorbij is. Zolang ze
    stilstaat, toont geen scherm een uiterste datum. Vraagt de consulent op of na de laatste dag, dan komt er niets bij.
  - De consulent legt per stuk vast op welke dag en langs welke weg het binnenkwam. Die dag telt, niet de dag van vastleggen.
  - **Niet behandelen** is een uitkomst van het besluit, naast `toekenning` en `afwijzing`. Ze kan vanaf de dag na de laatste dag, zolang er nog iets
    ontbreekt, en tot en met 28 dagen na de laatste dag. Komt het laatste stuk binnen of zijn de 28 dagen voorbij, dan vervalt de aanbieding en beslist
    de gemeente op de aanvraag zelf.
  - Het systeem stelt het niet voor. Het scherm legt het verschil met afwijzen uit: na niet behandelen hoeft een nieuwe aanvraag geen nieuwe feiten te
    noemen (B-007 art. 4:6 [F]).
  - De brief noemt wat er ontbreekt, wanneer de gemeente erom vroeg, artikel 4:5, dat een nieuwe aanvraag kan, en hoe en tot wanneer bezwaar kan. Verder
    loopt het besluit zoals bij R-088, zonder gronden en zonder de vraag van R-089.
  - Bij de Wmo is dit zeldzaam: het onderzoek is al gedaan vóór de aanvraag. Werkt de cliënt niet mee aan onderzoek, dan past `werkt niet mee`.
  - Audit: `aanvulling vragen`, `brief openen` en `aanvulling vastleggen`, elk ook geweigerd.
- Keuzes bij het bouwen (stap 4) [P]:
  - Hoogstens tien stukken, elk hoogstens 200 tekens, en geen twee gelijke.
  - Was de beslistermijn al voorbij op de dag van de vraag, dan zet de vraag niets stil. Komt alles nog dezelfde dag, dan komt er ook niets bij.
  - Gaat de vraag per post, dan drukt de consulent haar zelf af. De termijn staat stil vanaf de dag na de vraag, ook als hij de brief later opent.
  - Een stuk mag ook na de laatste dag binnenkomen. Het telt dan mee: is alles er, dan kan niet behandelen niet meer.
  - Wat als binnengekomen is vastgelegd, is niet terug te draaien. Het scherm vraagt daarom om een bevestiging.
  - Elk stuk dat binnenkomt nadat het besluit is aangeboden, laat de aanbieding vervallen, ook bij een toekenning of afwijzing: de toetser en de besluitvormer zagen het niet.
  - De lijst Besluiten noemt bij niet behandelen de vroegste van twee dagen: het einde van de beslistermijn, of de laatste dag waarop het besluit bekend kan zijn.
  - Per post is het besluit pas bekend op de dag van versturen. Bij de brief staat daarom tot en met welke dag hij de deur uit moet. Het systeem toetst de 28 dagen bij
    het vaststellen, en houdt een latere verzenddag niet tegen: die dag is dan een feit.
  - De brief zegt dat de cliënt opnieuw een aanvraag kan doen. In het portaal begint dat met een nieuwe melding; het bericht verwijst daarheen.
- Open vragen:
  - [Q] J16 van inkomen geldt ook hier: schuiven de vier weken door bij een weekend? Tot dan niet.
  - [Q] Jurist: kan de cliënt na niet behandelen meteen opnieuw aanvragen, zonder een nieuwe melding? Het onderzoek is dan al gedaan.
- Golden cases: GC-316
- Code: `apps/api/src/afwijzen/domain/aanvulling.ts` en `stilstand.ts`, gedeeld met Jeugd; in `apps/api/src/wmo-aanvraag/` `domain/aanvulvraag.ts` en
  `application/aanvullen.ts`; het besluit in `domain/conceptbeschikking.ts` en `domain/beschikking.ts`; migratie 0133; de mail in
  `apps/api/src/wmo-melding/domain/kennisgeving.ts`. In de werkplek `Aanvulkaart.tsx` en `WmoAanvulling.tsx` op Besluit voorbereiden; in het portaal
  `Aanvulvraag.tsx` en `Besluittekst.tsx`. De specificatie: `tests/specificaties/aanvragen-en-beschikken.feature`

## R-091 Een melding of aanvraag doorsturen

- Bron:
  - B-007, Awb art. 2:3 lid 1 [F]: is kennelijk een ander bestuursorgaan bevoegd, dan stuurt het college het bericht onverwijld door, met bericht aan de
    afzender. Lid 3 [F]: voor een elektronisch bericht geldt die plicht alleen als zonder nadere bewerking blijkt voor wie het is.
  - B-020, AVG art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig.
  - Dat het in het systeem alleen wordt vastgelegd, en tot wanneer het kan: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De consulent van de melding legt vast dat hij haar doorstuurde: naar een `andere gemeente` of een `andere instantie`, met de naam, de dag en waarom.
    Hij stuurt alleen de melding of de aanvraag zelf, niet het dossier. Dat gebeurt buiten het systeem.
  - Het kan met en zonder aanvraag, tot er een besluit is aangeboden. Daarna `409`, `besluit aangeboden`. De dag ligt niet vóór de melding en niet in de
    toekomst.
  - Doorsturen is voor als het **duidelijk** is. Bij twijfel, of als de cliënt het er niet mee eens is, wijst de consulent af (R-088), want daartegen kan
    bezwaar. Is er nog geen aanvraag, dan zegt hij de cliënt dat die kan aanvragen. Het scherm zegt dit vóór de keuze.
  - In dezelfde transactie gaat de melding naar `afgerond` (R-004). Er is geen besluit, geen toewijzing en geen termijn voor bezwaar.
  - De cliënt krijgt een bericht of een brief: naar wie, op welke dag, waarom, en wat hij kan doen als het niet klopt.
  - Doorsturen is niet terug te draaien. Het scherm vraagt eerst om een bevestiging.
  - Audit: `doorsturen`, ook geweigerd, zonder de naam van de ontvanger.
- Keuzes bij het bouwen (stap 5) [P]:
  - "Aangeboden" gaat over nu: het besluit ligt bij de toetser of de besluitvormer, of is vastgesteld. Is het teruggestuurd of is de aanbieding vervallen, dan
    kan doorsturen weer.
  - De naam van de ontvanger is hoogstens 200 tekens, waarom hoogstens 2000. Het scherm vraagt om de naam van een organisatie, niet van een persoon.
  - Het bericht heet `doorgestuurd`. Stemde de cliënt niet in met berichten via het portaal, dan opent de consulent een brief met dezelfde inhoud, zonder adres.
    De mail zegt alleen dat er een bericht is over de zaak, niet dat ze is doorgestuurd.
  - Het portaal toont op de zaak dat ze is doorgestuurd en op welke dag. Waarheen en waarom staat alleen in het bericht of de brief.
  - Wat de cliënt daarna bij deze melding wil doen, zoals een aanvraag, geeft `409`, `doorgestuurd`. Hij kan een nieuwe melding doen.
- Open vragen: [Q] Jurist: mag de gemeente nog doorsturen als ze al weken met de zaak bezig is?
- Golden cases: GC-318
- Code: `apps/api/src/zaakeinde/domain/doorsturen.ts` (wat er wordt vastgelegd, te delen met Jeugd); in `apps/api/src/wmo-aanvraag/` `domain/zaakeinde.ts` (de
  bevestiging), `application/zaak-doorsturen.ts`, `werk-aan-zaakeinde.ts` en `zaakeinde-inzien.ts`; migratie 0135, tabel `doorsturing`. In de werkplek
  `ZaakeindeScherm.tsx` (`/meldingen/:id/einde`); in het portaal `Eindebevestiging.tsx` en `ZaakScherm.tsx`. De specificatie:
  `tests/specificaties/aanvragen-en-beschikken.feature`

## R-092 Een zaak sluiten zonder besluit

- Bron:
  - B-001, Wmo 2015 art. 2.3.5 lid 1 [F]: op een aanvraag volgt een besluit. Daarom een vaste lijst redenen, en geen "overig".
  - B-001 art. 2.3.2 lid 9 [F]: aanvragen kan na het onderzoek. De wet noemt daar geen termijn bij.
  - De redenen, de zes weken, wie sluit en dat het terug te draaien is: eigen productregel [P] (ADR-0055).
- Geldig: vanaf de dag dat hij gebouwd is.
- Regel:
  - De consulent van de melding sluit de zaak, met één reden:

    | Reden | Zonder aanvraag | Met een open aanvraag |
    | --- | --- | --- |
    | `cliënt wil niet verder` | ja, met de dag en de manier zoals bij R-048 | nee: dat is intrekken (R-048) |
    | `geen aanvraag gedaan` | ja, als er zes weken na het laatst verstrekte verslag geen aanvraag is: vanaf dag 43 | nee |
    | `dubbel` | ja, met het nummer van de zaak die doorloopt | ja, met dat nummer |
    | `overleden` | ja | ja |

  - De zaak die doorloopt, is van dezelfde cliënt, in dezelfde gemeente, en is zelf niet afgerond of gesloten. Klopt dat niet, dan is het `422`, `andere zaak
    niet gevonden`, zonder te zeggen wat er mis is.
  - Sluiten kan tot het besluit is vastgesteld. Een aangeboden besluit gaat dan van de lijst Besluiten.
  - Een gesloten zaak staat niet in de werkvoorraad, de teamwerkvoorraad of "Waar ligt het werk", en er loopt geen termijn. De status van de melding
    verandert niet: gesloten is afgeleid uit de laatste rij. Bij intrekken, afwijzen en doorsturen is een zaak wel `afgerond`.
  - De cliënt krijgt een bericht of een brief met de reden, de dag en wat hij kan doen als het niet klopt. Bij `overleden` gaat er niets uit, ook geen
    bericht dat nog klaarstond.
  - **Heropenen** kan de consulent van de zaak altijd. De zaak staat dan weer waar ze stond, en de termijnen zijn niet opgeschoven. Sluiten en
    heropenen blijven allebei staan.
  - Doet de cliënt alsnog een aanvraag bij een zaak die zonder aanvraag is gesloten, dan gaat ze in dezelfde transactie weer open. Hij hoeft niet
    opnieuw te melden. Is het verslag ouder dan een half jaar, dan zegt het scherm de consulent dat hij moet nagaan of het nog klopt [P].
  - Audit: `zaak sluiten` en `zaak heropenen`, elk ook geweigerd.
- Open vragen:
  - [Q] Jurist: mag een open aanvraag bij overlijden zonder besluit dicht, of moeten de erfgenamen iets horen?
  - [Q] Archivaris: welke termijn krijgt een gesloten zaak? Tot dan geen categorie (R-034).
- Keuzes bij het bouwen (stap 5) [P]:
  - Zolang de zaak gesloten is, kan er niets aan gebeuren: opslaan, aanbieden, toetsen, vaststellen, intrekken, doorsturen en een verslag verstrekken geven `409`,
    `zaak gesloten`. Een correctieverzoek van de cliënt (R-017 van wmo-melding) kan de consulent wel afhandelen.
  - Taken van vóór het sluiten staan niet meer op de lijst en komen bij het heropenen terug. Komt er daarna nog iets binnen dat een taak geeft, dan ziet de
    consulent die taak wel, en staat de zaak onderaan in de teamwerkvoorraad.
  - Een gesloten zaak gaat bij het overdragen van werk mee naar de andere consulent, zonder taak `overdracht`.
  - De beheerder ziet hoeveel besluiten op een antwoord wachten en hoeveel aanvragen nog geen besluit hebben (R-074, R-075 en R-078 van wmo-melding). Een gesloten
    of doorgestuurde zaak telt daar niet mee.
  - Over het heropenen krijgt de cliënt geen bericht.
  - De dag van overlijden wordt niet gevraagd. Dat er na een overlijden niets uitgaat, geldt voor de berichten van deze zaak, niet voor andere zaken van dezelfde
    cliënt. Wat al in het portaal stond, blijft staan; alleen de mail die nog klaarstond, gaat niet weg.
  - De gesloten zaak staat zes weken bij Afgerond (R-004 van wmo-melding). Daarna is ze alleen nog te vinden met de link naar de zaak.
  - Het bericht heet `zaak gesloten`; zonder instemming is het een brief, zoals bij R-091. De mail zegt niet dat de zaak is gesloten.
  - "Ouder dan een half jaar" telt van de dag van het laatst verstrekte verslag tot de dag van de aanvraag.
- Golden cases: GC-319, GC-320 en GC-321. GC-157 zegt sinds stap 5 dat zo'n zaak dicht kan met R-092.
- Code: `apps/api/src/zaakeinde/domain/sluiten.ts` (de redenen en de toets, te delen met Jeugd); in `apps/api/src/wmo-aanvraag/` `domain/zaakeinde.ts`,
  `application/zaak-sluiten.ts`, `werk-aan-zaakeinde.ts` en `zaakeinde-inzien.ts`, en het heropenen bij een aanvraag in `aanvraag-vastleggen.ts`; migratie 0135, tabel
  `zaaksluiting` met de views `gesloten_melding`, `beeindigde_aanvraag` en `bericht_zonder_mail`. In de werkplek `ZaakeindeScherm.tsx`; in het portaal `Eindebevestiging.tsx` en
  `ZaakScherm.tsx`. De specificatie: `tests/specificaties/aanvragen-en-beschikken.feature`
