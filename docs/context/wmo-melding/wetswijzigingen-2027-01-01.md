# Wetswijzigingen per 2027-01-01 (vrijdag)

Nagelezen op 2026-12-05 (zaterdag).

Uitkomst: drie van de vier aangekondigde wijzigingen zijn gevonden en gelezen. Alleen de Awb raakt iets dat al
gebouwd is: per 2027-01-01 treedt art. 2:10 lid 2 in werking. Dan moet de kennisgeving het bericht ontsluiten, of
de aard en de rechtsgevolgen van het bericht noemen en, waar dat zo is, de termijn voor een handeling van de
inwoner. De mail van de kennisgever (R-021, ADR-0031) noemt nu alleen dat er een bericht klaarstaat en linkt naar
de lijst met berichten. Of dat genoeg is, is een [Q] voor de eigenaar en een jurist, en het moet beslist zijn vóór
1 januari. Art. 2:13 verliest lid 4; dat raakt niets in de repo. In de Wmo 2015 verandert art. 2.3.2 niet; wel
veranderen 2.1.4, 2.1.4a, 2.4.1, 5.1.1, 5.2.5 en een nieuw 5.2.5b, maar geen regel R-001 t/m R-022 rust op die
onderdelen. De Archiefwet 1995 (B-021) en de Archiefregeling (B-023) vervallen per 2027-01-01. Ze worden vervangen
door de Archiefwet 2026 en de Archiefregeling 2026, waarnaar alle plekken die over bewaren en vernietigen gaan,
moeten verwijzen. GC-031 en GC-032 (in 2027) blijven kloppen: art. 2.3.2 Wmo, art. 2:20 Awb en de Algemene
termijnenwet veranderen per die datum niet.

## Hoe gezocht

- Per wet de `manifest.xml` en het WTI-bestand (`<BWB-ID>.WTI`, wetstechnische informatie) uit
  `repository.officiele-overheidspublicaties.nl/bwb/`. Er is nog geen geconsolideerde versie met ingangsdatum
  2027-01-01; het WTI-bestand noemt wel per artikel de wijzigingen met `datum waarde="2027-01-01"`, met de wijzigingswet
  en het inwerkingtredingsbesluit.
- Die wetten en besluiten zelf gelezen als XML op `zoek.officielebekendmakingen.nl/<id>.xml`, en vergeleken met de
  geldende geconsolideerde tekst (Awb `2026-11-10_0`, Wmo 2015 `2026-07-01_0`).
- Downloads staan buiten de repo (in de scratchpad van de sessie), niet in de repository.

## 1. Awb art. 2:10: de kennisgeving krijgt een inhoudseis

- Bron: Wet modernisering elektronisch bestuurlijk verkeer, Stb. 2023, 183 (Kamerstukken 35 261), art. I onderdeel D
  (de nieuwe afdeling 2.3), https://zoek.officielebekendmakingen.nl/stb-2023-183.html. Inwerkingtreding: Besluit van
  2024-10-22, Stb. 2024, 321, https://zoek.officielebekendmakingen.nl/stb-2024-321.html, punt 4: art. 2:10 lid 2
  per 2027-01-01 (de rest van afdeling 2.3 al per 2026-01-01). Gelezen: ja, 2026-12-05. Ook gelezen: de geldende tekst
  (BWBR0005537, versie `2026-11-10_0`), waar lid 2 nog "nog niet in werking getreden" is.
- Wat verandert [F]: lid 1 (binnen 48 uur een kennisgeving, tenzij de geadresseerde die niet wil) en lid 3 (een
  kennisgeving in de berichtenvoorziening van de overheid is genoeg) blijven gelijk. Nieuw is lid 2: de kennisgeving
  ontsluit het bericht, of zegt wat voor bericht het is en wat de rechtsgevolgen zijn. Waar dat van toepassing is,
  noemt ze ook de termijn waarbinnen de geadresseerde iets moet doen. Het WTI-bestand noemt geen ander overgangsrecht
  voor dit lid. Art. XV van Stb. 2025, 445 laat de oude afdeling 2.3 alleen gelden voor enkele fiscale regelingen,
  niet voor de Wmo.
- Wat het raakt:
  - R-021 (regel "De mail noemt alleen de gemeente en de link naar de berichten; niets over de zaak") en de open vraag
    over de aangekondigde wijziging.
  - ADR-0031 ("De mail zelf: geen persoonsgegevens en geen gegevens over de zaak"; open vraag over 2:10 per 2027).
  - Code: `apps/api/src/wmo-melding/domain/kennisgeving.ts` (`kennisgevingsmail`) en de test
    `kennisgeving.test.ts`; de link komt uit `apps/api/src/kennisgever/instellingen.ts` (`PORTAAL_URL` + `/berichten`,
    de lijst, niet het bericht zelf).
  - R-008 en R-VB1: de ontvangstbevestiging is nu het enige bericht. Ze noemt het einde van de plangelegenheid voor
    het persoonlijk plan (art. 2.3.2 lid 2 Wmo). [A] Dat is een "termijn voor het verrichten van een handeling door
    de geadresseerde" in de zin van lid 2, ook al weigert het product een later plan nooit (R-VB3).
  - GC-051 toetst alleen lid 1 en valt in 2026. Volgens de toelichting komt er een wijziging per 2027-01-01. Er is nog
    geen case voor een kennisgeving in 2027.
  - Dreigingsmodel `docs/dreigingsmodel/kennisgeving.md`: elke inhoud in de mail is inhoud buiten het portaal.
  - Bronregister B-007, rij art. 2:10 ("Lid 2 is nog niet in werking"): klopt niet meer vanaf 2027-01-01.
- [Q] Ontsluit een link naar de berichtenlijst (achter DigiD-inloggen) het bericht? Of is een link naar het bericht
  zelf nodig (`/berichten/:id`)? Of moet de mail de aard, de rechtsgevolgen en de termijn noemen?
- Hoe lid 2 in de wet kwam en wat de toelichting zegt (nagelezen 2026-12-05; dit vervangt de eerdere [A] dat lid 2
  later bij amendement of nota van wijziging kwam, en de eerdere zin dat de memorie van toelichting lid 2 niet uitlegt):
  - [F] Lid 2 stond al woordelijk in het wetsvoorstel zoals het in 2019 werd ingediend (Kamerstukken II 2018/19,
    35 261, nr. 2). De nota van wijziging (nr. 8) voegde alleen lid 3 toe (de kennisgeving in MijnOverheid is genoeg).
    In het gewijzigde voorstel na de Tweede Kamer (nr. A) staat lid 2 ongewijzigd. Geen van de amendementen (nr. 11,
    13, 15, 16, 18 en 21) gaat over art. 2:10 lid 1 of 2 (B-048).
  - [F] De memorie van toelichting (nr. 3, par. 3.4.1 en de toelichting bij art. 2:10, B-048):
    - de notificatie moet een indicatie geven van de aard van het bericht. Een neutrale notificatie van DUO over een
      terugvordering leidde ertoe dat duizenden studenten het bericht niet lazen;
    - daarom noemt de notificatie het bestuursorgaan dat het bericht plaatste, de aard en de rechtsgevolgen, met als
      voorbeelden "een ontvangstbevestiging, een beschikking, een betalingsverplichting, een uitnodiging voor een
      zienswijze of een hoorzitting", en waar van toepassing de termijn om te reageren;
    - geen vertrouwelijke gegevens in de notificatie, maar ook niet zo summier dat ze haar doel mist. Een zekere
      abstractie is onvermijdelijk, bijvoorbeeld "betaling nodig" en niet "betaling boete nodig". Hoe informatiever, hoe
      privacygevoeliger: het bestuursorgaan zoekt een balans;
    - "ontsluiten" wordt alleen genoemd bij een notificatie via een app, waar te weinig ruimte is voor afzender, aard
      en termijn. Dan voldoet de notificatie aan art. 2:10 "als via de app het bericht in de berichtenbox kan worden
      ontsloten". De inhoud van het bericht is dan zo toegankelijk dat gegevens over de inhoud in de notificatie minder
      nodig zijn.
  - [F] De memorie van antwoord aan de Eerste Kamer (nr. D, B-049): art. 2:10 werd na het advies van de Raad van State
    "dwingender en specifieker" geformuleerd, zodat de notificatie informatiever en effectiever is.
  - [F] Waarom lid 2 pas per 2027-01-01 ingaat en de rest per 2026-01-01, staat niet in het inwerkingtredingsbesluit
    (Stb. 2024, 321, zonder toelichting). Elders niet gevonden.
  - [A] Eigen lezing, geen juridisch oordeel: in de toelichting staat "ontsluiten" voor een kanaal waarin de
    geadresseerde vanuit de notificatie het bericht zelf opent. Een link naar de lijst met berichten na het inloggen
    lijkt daar minder op dan een link naar het bericht zelf. Of een link die eerst om DigiD vraagt "ontsluit", zegt de
    toelichting niet. Optie (b) hieronder sluit aan bij het voorbeeld "ontvangstbevestiging" en de abstractie die de
    toelichting noemt. Dit verandert de [Q] niet, maar de jurist kan nu de toelichting lezen.
- [P] Vóór 2027-01-01 een besluit van de eigenaar, juridisch getoetst. Er zijn twee opties:
  - (a) Een link naar het bericht zelf, als een jurist bevestigt dat dat "ontsluiten" is. Er komt dan geen inhoud in
    de mail, dus het dreigingsmodel blijft gelijk.
  - (b) Per soort bericht een vaste omschrijving (bijvoorbeeld "ontvangstbevestiging van uw melding"), wat het
    rechtsgevolg is en, als die er is, de datum van de termijn. Daarvoor is een aanvulling op ADR-0031 nodig, en een
    herziening van `kennisgeving.md` in het dreigingsmodel, omdat een datum en de soort zaak dan in de mailbox staan.

  Daarna R-021 aanpassen met een geldigheid vanaf 2027-01-01, een golden case schrijven voor een kennisgeving in
  2027 (door Claude Code; de merge door de eigenaar is de goedkeuring, ADR-0006, aanvulling 2026-12-22), en `kennisgevingsmail` aanpassen, met de
  peildatum als parameter, want een bericht van vóór 2027-01-01 valt onder de oude regel.

## 2. Awb art. 2:13: lid 4 vervalt

- Bron: dezelfde wet, Stb. 2023, 183, art. Ia, en het inwerkingtredingsbesluit Stb. 2024, 321, punt 4: per 2027-01-01.
  Gelezen: ja, 2026-12-05.
- Wat verandert [F]: lid 4 verdwijnt. Daarmee kon de minister van BZK bij tijdelijke regeling bepaalde berichten aan
  bepaalde bestuursorganen uitzonderen van het recht om elektronisch te berichten (lid 1). Lid 1 t/m 3 blijven gelijk:
  iedereen mag een bericht in een procedure elektronisch sturen, en het bestuursorgaan wijst per soort bericht een
  betrouwbare en vertrouwelijke manier aan.
- Wat het raakt: geen regel, ADR of code. [A] Er is geen tijdelijke regeling op grond van lid 4 die een gemeente of de
  Wmo raakt. In het WTI-bestand van de Awb staan bij 2:13 alleen aanwijzingsbesluiten van andere organen (op grond van
  lid 2); niet uitputtend gezocht.
- [P] Alleen de vermelding in `bronnen-briefing-b.md` en `twijfels-briefing-b.md` is daarmee afgehandeld. Wel een [Q]
  voor later (niet per 2027): welke verzendwijze wijst de gemeente aan voor een melding (lid 2)? Dat is nu niet
  vastgelegd.

## 3. Wmo 2015: art. 2.4.1, 5.1.1, 5.2.5 en nieuw 5.2.5b

- Bron: Verzamelwet gegevensverwerking VWS II.b, Stb. 2026, 175 (Kamerstukken 36 621), art. II,
  https://zoek.officielebekendmakingen.nl/stb-2026-175.html. Inwerkingtreding: Besluit van 2026-09-19, Stb. 2026, 282,
  https://zoek.officielebekendmakingen.nl/stb-2026-282.html: per 2027-01-01, behalve onder meer art. II onderdeel C
  onder 1. Gelezen: ja, 2026-12-05. Vergeleken met BWBR0035362, versie `2026-07-01_0`.
- Wat verandert [F]:
  - Art. 5.1.1 lid 5 onder b: het college mag gezondheidsgegevens van de cliënt die het van het CIZ krijgt (5.2.5 lid 3)
    voor dezelfde Wmo-taken ook verwerken als ze van het zorgkantoor (Wlz) komen (nieuw 5.2.5 lid 4). Lid 1 t/m 4,
    waar de repo op rust, veranderen niet.
  - Art. 5.2.5 nieuw lid 4: het zorgkantoor geeft het college de leveringsvorm van Wlz-zorg met begin- en einddatum,
    om dubbele verstrekking te voorkomen bij onder meer het onderzoek (2.3.2) en de beschikking (2.3.5). De wijziging
    in lid 3 (onderdeel C onder 1) treedt nog niet in werking.
  - Nieuw art. 5.2.5b: zorgaanbieders geven het college op verzoek gegevens over iemand zonder zorgverzekering die
    medisch noodzakelijke zorg kreeg, om te beoordelen of openbare geestelijke gezondheidszorg nodig is.
  - Art. 2.4.1 lid 1: terugvorderen van een ten onrechte genoten voorziening of pgb bij de cliënt alleen als hij de
    onjuiste gegevens opzettelijk gaf ("dubbel opzetvereiste" geschrapt); rekening houden met draagkracht. Met
    overgangsrecht voor lopend bezwaar en beroep (art. VI).
- Wat het raakt:
  - Geen regel R-001 t/m R-022. Het bronregister (B-001, rij art. 5.1.1 lid 1–4) en `besluiten-teamleider.md` T4,
    `besluiten-personen-en-doelen.md` P1, P5, P7 en ADR-0024 rusten op lid 1–4: die blijven gelijk.
  - [A] Lid 5 onder b en 5.2.5 lid 4 worden pas van belang als het platform gegevens bij het zorgkantoor ophaalt voor
    het onderzoek. Dat is nu niet zo.
  - Art. 2.4.1 valt buiten de melding (terugvordering na een beschikking).
- [P] De open vraag in `besluiten-personen-en-doelen.md` ("Wijzigt art. 5.1.1 per 2027-01-01?") en in
  `besluiten-teamleider.md` kunnen dicht: ja, alleen lid 5 onder b, niet lid 1–4. Het bronregister B-001 bijwerken
  (zie onder). Komt er een Wlz-check in het onderzoek, dan 5.1.1 lid 5 onder b en 5.2.5 lid 4 als bron.

## 4. Wmo 2015: art. 2.1.4 en 2.1.4a (abonnementstarief)

- Bron: Regeling van de minister van Langdurige Zorg, Jeugd en Sport van 2026-10-08, Stcrt. 2026, 36050, art. I,
  https://zoek.officielebekendmakingen.nl/stcrt-2026-36050.html; in werking per 2027-01-01. Gelezen: ja, 2026-12-05.
- Wat verandert [F]: de bijdrage van art. 2.1.4 lid 3 en art. 2.1.4a lid 4 (het abonnementstarief per maand) gaat van
  € 21,80 naar € 22,40. De regeling indexeert ook bedragen in het Uitvoeringsbesluit Wmo 2015 (art. II), voor de
  eigen bijdrage bij beschermd wonen.
- Wat het raakt: geen regel en geen code; de repo noemt geen bedrag. `zeven-onderwerpen.md` (onderdeel g van art.
  2.3.2 lid 4, dat naar 2.1.4 en 2.1.4a verwijst) blijft kloppen: art. 2.3.2 zelf verandert niet.
- [P] Komt de bijdrage ooit in een uitleg of verslag, dan het bedrag uit een tabel met geldigheid per jaar, niet in de
  tekst. Dit is ook het antwoord op de vraag in `twijfels-briefing-d.md` en `zeven-onderwerpen.md` of 2.1.4a meeverandert:
  ja, alleen het bedrag.

## 5. Archiefwet 1995 en Archiefregeling: vervangen

- Bronnen:
  - Archiefwet 2026, Stb. 2026, 149 (Kamerstukken 35 968), https://zoek.officielebekendmakingen.nl/stb-2026-149.html.
    Gelezen: ja, 2026-12-05 (art. 1.1, 1.3, 2.2, 4.1–4.4, 5.1–5.4, 12.1–12.3).
  - Inwerkingtreding van de Archiefwet 2026, het Archiefbesluit 2026 en het Besluit diploma's archivarissen per
    2027-01-01: Besluit van 2026-10-29, Stb. 2026, 375, https://zoek.officielebekendmakingen.nl/stb-2026-375.html.
    Gelezen: ja, 2026-12-05.
  - Archiefwet 1995 (BWBR0007376): het manifest geeft `datum_intrekking` 2027-01-01; het WTI-bestand noemt als bron van
    de intrekking Stb. 2026, 149 en 375. Gelezen: ja (metadata), 2026-12-05. Het BWB-ID klopt.
  - Archiefregeling 2026, Stcrt. 2026, 40895, https://zoek.officielebekendmakingen.nl/stcrt-2026-40895.html: trekt de
    Archiefregeling (BWBR0027041, B-023) in, in werking samen met het Archiefbesluit 2026 (dus 2027-01-01), behalve art.
    3.2 en 3.3 (per 2029-01-01). Gelezen: ja, 2026-12-05 (art. 2.1–2.8, 4.1, 4.2 en slotbepalingen).
  - Archiefbesluit 2026, Stb. 2026, 321 (besluit van 2026-09-23), https://zoek.officielebekendmakingen.nl/stb-2026-321.html:
    trekt het Archiefbesluit 1995 in, in werking per 2027-01-01 (Stb. 2026, 375). Gelezen: ja, 2026-12-05 (art. 1.1,
    2.1–2.5, 3.1–3.13, 4.1–4.3, 5.1 en 7.1–7.5, en uit de nota van toelichting de passages over modelselectiebesluiten en
    het begin van een bewaartermijn). Dit was eerst een [Q] (niet gelezen, vindplaats niet opgezocht).
- Wat verandert [F]:
  - Het begrip wordt "document" in plaats van "archiefbescheiden". Voor de documenten van een gemeente is het college
    verantwoordelijk, volgens een verordening van de raad (art. 2.2 lid 2).
  - De plicht tot een goede, geordende en toegankelijke staat (art. 3 oud) wordt duurzame toegankelijkheid met
    passende maatregelen (art. 4.1). Nieuw zijn openbare beheerregels per categorie documenten (art. 4.2).
  - Selectielijsten worden selectiebesluiten (art. 5.1). Een selectielijst die op grond van art. 5 oud is vastgesteld,
    geldt als selectiebesluit (art. 12.2). Vernietigen na afloop van de bewaartermijn is een plicht met passende
    maatregelen (art. 5.3).
  - Wat blijvend bewaard wordt, gaat na tien jaar naar de archiefdienst (art. 5.4). Voor documenten van vóór
    2027-01-01 blijft dat twintig jaar (art. 12.3).
  - Archiefregeling 2026:
    - opslag en verwerking binnen de EU, de EER of een land met een adequaatheidsbesluit (art. 2.1);
    - een metadataschema volgens NEN-ISO 23081-1 en per document ten minste onder meer een uniek kenmerk; wanneer,
      door wie en voor welke taak het is ontvangen of opgemaakt; de beheeractiviteiten; de categorie uit het
      selectiebesluit en de bewaartermijn (art. 2.5);
    - extra metadata voor digitale documenten die langer dan tien jaar bewaard worden (art. 2.7, 2.8);
    - een procesbeschrijving van vernietiging en een verklaring van vernietiging (art. 4.1, 4.2).
  - Archiefbesluit 2026 (B-039):
    - het college beheert documenten zo dat ze, zolang het selectiebesluit zegt, te vinden, beschikbaar en leesbaar zijn,
      dat vast te stellen is wanneer, door wie en voor welke taak ze zijn opgemaakt of ontvangen, dat de oorspronkelijke
      inhoud vast te stellen en beschermd is tegen ongecontroleerde verandering, en met passende beveiliging (art. 2.1);
    - migratie met een migratieplan en een verklaring (art. 2.2);
    - bij het waarderen in een selectiebesluit telt ook de bescherming van persoonsgegevens volgens de AVG mee
      (art. 3.4 lid 2); een selectiebesluit geldt hoogstens tien jaar (art. 3.1 lid 4), een oude selectielijst hoogstens
      twintig jaar na haar inwerkingtreding (art. 7.2 lid 1);
    - het college kan van een selectiebesluit afwijken, onder meer om documenten eerder te vernietigen voor een wettelijk
      voorschrift of langer te bewaren, met motivering aan de rijksarchivaris (art. 3.9, 3.10);
    - vernietigen volgens een vastgestelde procesbeschrijving, met een verklaring van vernietiging, behalve voor
      categorieën die op elk moment vernietigd mogen worden (art. 4.1);
    - volgens de nota van toelichting hoeft een bewaartermijn niet te beginnen bij het sluiten van het dossier; het
      selectiebesluit moet wel duidelijk zeggen vanaf welk moment geteld wordt.
- Wat het raakt:
  - Bronregister B-021, B-022 en B-023, en I-016: de koppeling aan art. 3 Archiefwet 1995 en art. 19 Archiefregeling
    vervalt per 2027-01-01.
  - ADR-0030 (vernietigen volgens een selectielijst, B-021).
  - `regels.md` R-018 (open vraag bewaartermijn en vernietigen, B-021).
  - `besluiten-briefing-d.md`; `besluiten-personen-en-doelen.md` P9 en open vragen.
  - `docs/ontwerp/scan-walking-skeleton.md` stap 6 en 10; `flows-walking-skeleton.md`; `plan-werkplek-documenten.md`
    (kolom "Bewaren"); `docs/context/wmo-melding/wacht-op-plan/GC-069-werkaantekening-blijft.md`.
- [P]
  - Vanaf 2027-01-01 verwijzen naar de Archiefwet 2026 (art. 4.1, 5.1, 5.3) en de Archiefregeling 2026 (art. 2.5),
    met de oude bronnen geldig tot en met 2026-12-31.
  - "Selectielijst" wordt "selectiebesluit" in nieuwe tekst (art. 12.2 maakt de oude lijsten tot selectiebesluit).
  - De metadata van art. 2.5 (categorie uit het selectiebesluit, bewaartermijn, beheeractiviteiten) zijn de eis voor de
    "bewaarmetadata" uit stap 10 van de scan: daar eerst een plan, en een ADR als het het datamodel raakt.
  - Art. 2.1 (opslag binnen de EU) als eis opnemen bij een uitrol buiten de lokale omgeving (ADR-0030, objectopslag).

## Wat de repo noemde maar wat niet bevestigd of niet gelezen is

- [Q] Art. 2.3.2 Wmo en art. 2:20 Awb: geen wijziging per 2027-01-01 gevonden. Gezocht in de WTI-bestanden van beide
  wetten (alle datums vanaf 2027-01); daar staan alleen de artikelen hierboven. Bevestigt `bronnen-briefing-b.md` en het
  bronregister ("niet bij art. 2.3.2 of 2.3.5"). Algemene termijnenwet (BWBR0002448, B-006): in het WTI-bestand geen
  wijziging vanaf 2027. B-009 (gelijkgestelde dagen) niet opnieuw gecontroleerd.
- [Q] Andere Awb-wijzigingen per 2027-01-01 buiten afdeling 2.3: art. 4:113, 8:41 en 8:109 (Stcrt. 2026, 41128) en de
  bijlagen 1 en 2 (onder meer door de Archiefwet 2026). Niet gelezen. [A] Ze raken geen regel, want de repo gebruikt
  ze niet (subsidies, griffierecht, bevoegde rechter).
- Archiefbesluit 2026: gevonden en gelezen op 2026-12-05 (B-039), zie paragraaf 5.
- De toelichting op Awb art. 2:10 lid 2: gevonden en gelezen op 2026-12-05 (B-048, B-049), zie paragraaf 1.
- [Q] Jeugdwet (B-024): Stb. 2026, 282 noemt ook wijzigingen van de Jeugdwet per 2027-01-01 (door de Verzamelwet VWS
  II.b). Buiten deze vraag; niet gelezen.
- [Q] De pagina van de Eerste Kamer (35 968) niet geraadpleegd: het Staatsblad en het inwerkingtredingsbesluit zijn
  een sterkere bron.

## Voorstel voor het bronregister

[F] Verwerkt in `docs/bronnen/bronregister.md` op 2026-12-05, na het opnieuw lezen van elke bron (B-035 t/m B-039,
en de rijen van B-001, B-007, B-021, B-022 en B-023). B-039 (Archiefbesluit 2026) staat er als "niet gelezen". Het
voorstel hieronder blijft staan als verslag; het register is leidend.

Openbare bronnen (kolommen ID, Bron, Vindplaats, Versie, Geverifieerd op, Status):

| ID | Bron | Vindplaats | Versie | Geverifieerd op | Status |
| --- | --- | --- | --- | --- | --- |
| B-001 | Wet maatschappelijke ondersteuning 2015 (Wmo 2015) | (ongewijzigd) | Geldend vanaf 2026-07-01; per 2027-01-01 gewijzigd in art. 2.1.4, 2.1.4a, 2.4.1, 5.1.1 lid 5, 5.2.5 en nieuw 5.2.5b (B-036, B-037); art. 2.3.2 en 2.3.5 niet | 2026-12-05 | (bestaande status) + wijzigingen per 2027-01-01 nagelezen in Stb. 2026, 175 en Stcrt. 2026, 36050 |
| B-007 | Algemene wet bestuursrecht (Awb) | (ongewijzigd) | Geldend vanaf 2026-11-10; per 2027-01-01 art. 2:10 lid 2 in werking en art. 2:13 lid 4 vervallen (B-035) | 2026-12-05 | (bestaande status) + art. 2:10 en 2:13 nieuwe tekst nagelezen |
| B-021 | Archiefwet 1995 | (ongewijzigd) | Geldend vanaf 2024-06-19 tot en met 2026-12-31; ingetrokken per 2027-01-01 door B-022 | 2026-12-05 | Geverifieerd (intrekking in manifest en WTI) |
| B-022 | Archiefwet 2026, Stb. 2026, 149 (Kamerstukken 35 968); inwerkingtreding Stb. 2026, 375 | [zoek.officielebekendmakingen.nl/stb-2026-149.html](https://zoek.officielebekendmakingen.nl/stb-2026-149.html) | In werking per 2027-01-01 | 2026-12-05 | Geverifieerd (art. 1.1, 1.3, 2.2, 4.1–4.4, 5.1–5.4, 12.1–12.3 en het inwerkingtredingsbesluit) |
| B-023 | Archiefregeling | (ongewijzigd) | Tot en met 2026-12-31; ingetrokken per 2027-01-01 door B-038 | 2026-12-05 | Intrekking geverifieerd; art. 19 nog steeds alleen via een zoekresultaat |
| B-035 | Wet modernisering elektronisch bestuurlijk verkeer, Stb. 2023, 183 (Kamerstukken 35 261); inwerkingtreding Stb. 2024, 321 | [zoek.officielebekendmakingen.nl/stb-2023-183.html](https://zoek.officielebekendmakingen.nl/stb-2023-183.html) | Art. 2:10 lid 2 en art. Ia per 2027-01-01 | 2026-12-05 | Geverifieerd (art. I onderdeel D: 2:10 en 2:13; art. Ia; besluit punt 4) |
| B-036 | Verzamelwet gegevensverwerking VWS II.b, Stb. 2026, 175 (Kamerstukken 36 621); inwerkingtreding Stb. 2026, 282 | [zoek.officielebekendmakingen.nl/stb-2026-175.html](https://zoek.officielebekendmakingen.nl/stb-2026-175.html) | Art. II per 2027-01-01, behalve onderdeel C onder 1 | 2026-12-05 | Geverifieerd (art. II, VI, VIA, VII en het inwerkingtredingsbesluit) |
| B-037 | Regeling indexering bijdragen Wmo en Wlz 2027, Stcrt. 2026, 36050 | [zoek.officielebekendmakingen.nl/stcrt-2026-36050.html](https://zoek.officielebekendmakingen.nl/stcrt-2026-36050.html) | In werking per 2027-01-01 | 2026-12-05 | Geverifieerd (art. I en inwerkingtreding) |
| B-038 | Archiefregeling 2026, Stcrt. 2026, 40895 | [zoek.officielebekendmakingen.nl/stcrt-2026-40895.html](https://zoek.officielebekendmakingen.nl/stcrt-2026-40895.html) | In werking met het Archiefbesluit 2026 (2027-01-01); art. 3.2 en 3.3 per 2029-01-01 | 2026-12-05 | Geverifieerd (art. 2.1–2.8, 4.1, 4.2, intrekking en inwerkingtreding) |
| B-039 | Archiefbesluit 2026 | Nog op te zoeken | In werking per 2027-01-01 (Stb. 2026, 375) | – | Niet gelezen; review nodig |

Artikelen (kolommen Bron, Artikel, Inhoud in eigen woorden, Gebruikt in):

| Bron | Artikel | Inhoud in eigen woorden | Gebruikt in |
| --- | --- | --- | --- |
| B-007 | Art. 2:10 lid 2 (vanaf 2027-01-01) | De kennisgeving ontsluit het bericht, of noemt de aard en de rechtsgevolgen ervan en, waar dat zo is, de termijn voor een handeling van de geadresseerde. Gelezen 2026-12-05 in B-035 | R-021; ADR-0031; `wetswijzigingen-2027-01-01.md` |
| B-007 | Art. 2:13 lid 4 | Vervalt per 2027-01-01: de minister kan geen berichten meer tijdelijk uitzonderen van elektronisch verkeer. Gelezen 2026-12-05 in B-035 | `wetswijzigingen-2027-01-01.md` |
| B-001 | Art. 5.1.1 lid 5 onder b (vanaf 2027-01-01) | Gezondheidsgegevens van het CIZ of, nieuw, van het zorgkantoor (art. 5.2.5 lid 3 of 4) mag het college gebruiken voor onder meer het onderzoek en de beschikking. Lid 1–4 ongewijzigd. Gelezen 2026-12-05 in B-036 | `wetswijzigingen-2027-01-01.md` |
| B-022 | Art. 4.1, 4.2, 5.1, 5.3, 12.2 | Documenten duurzaam toegankelijk met passende maatregelen; openbare beheerregels; selectiebesluiten (oude selectielijsten gelden als selectiebesluit); vernietigen na afloop van de bewaartermijn | ADR-0030; R-018 (open vraag); scan stap 6 en 10 |
| B-038 | Art. 2.1, 2.5 | Opslag binnen EU, EER of adequaat land; per document metadata volgens een schema (NEN-ISO 23081-1), met onder meer kenmerk, wie en wanneer, beheeractiviteiten, categorie uit het selectiebesluit en bewaartermijn | scan stap 10; ADR-0030 |
