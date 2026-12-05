# Twijfels briefing E, deel ketenbericht

Voor stap 9 van de walking skeleton (toewijzing WMO301, retourbericht WMO302). Stap 9 is niet
gebouwd. Hier staan de bronnen, de vragen met opties en een voorstel; er zijn geen regels of
golden cases. De bronnen staan in `bronnen-briefing-e-ketenbericht.md`.

## Bronnen

- [F] **Geldende release: iWmo 3.2** (B-nieuw-k1, B-nieuw-k4). Een iWmo 3.3 per 2027-01-01 hing
  aan het wetsvoorstel ivb; dat is controversieel verklaard en de planning is onbekend
  (B-nieuw-k3). De geplande inhoud raakt de tijdelijke stop, niet WMO301 of WMO302 (B-nieuw-k2).
  [P] Bouw op 3.2 en zet de versie in de header als gegeven, niet verspreid door de code.
- [F] **OP090 zegt meer dan "drie werkdagen"**: de verzender van het heenbericht moet zelf
  signaleren dat het retourbericht ontbreekt en actie ondernemen (B-002, OP090, toelichting). Het
  bronregister zegt dat al ("de verzender bewaakt dat het komt"); nu zelf nagelezen.
- [F] **Niet elk bericht krijgt een retourbericht.** Faalt de XSD-controle, dan komt er een
  foutmelding en geen retourbericht (B-002, IV028, IV032); in de echte keten keurt VECOZO dat al af
  (B-nieuw-k7). Een declaratie heeft tien werkdagen (OP090x4). De formulering in het
  bronregister ("op elk ontvangen bericht") is dus te ruim; zie het terugmelden.
- [Q] **Wat een werkdag is**, staat in geen van de gelezen bronnen. Vraag het de servicedesk van
  iStandaarden (een openbare partij, geen interne bron); tot dan een productkeuze (vraag 2).
- [Q] **Wmo per 2027.** Het manifest van de officiële repository heeft na 2026-07-01 geen nieuwe
  versie van de Wmo. Het register noemt een aangekondigde wijziging per 2027-01-01 (bij art.
  5.1.1); die heb ik niet gevonden of gelezen. Art. 5.2.1 is gelezen in de versie van 2026-07-01.
- [Q] **Het GGK** wordt in de begrippenlijst toegeschreven aan het Inlichtingenbureau
  (B-nieuw-k8); VECOZO noemt het schakelpunt nu BIDN, "voorheen Inlichtingenbureau"
  (B-nieuw-k7). De site zelf was niet bereikbaar. Voor de PoC maakt de naam niet uit.

## Vragen voor Matthijs

### 1. Wanneer gaat de toewijzing uit, en wie of wat stuurt haar?

- [F] De gemeente legt het recht vast in een beschikking en wijst op basis daarvan toe (B-002,
  UP007, UP004; B-nieuw-k5, §2.2.1). De toewijzing is de opdracht aan de aanbieder; de
  beschikking is voor de cliënt en gaat buiten het berichtenverkeer (B-nieuw-k6). Alleen bij
  inspannings- of outputgericht werken; taakgericht kent geen toewijzing (B-002, proces
  Toeleiden; OP086).
- [F] Geen gelezen bron zegt of de toewijzing pas na bekendmaking van de beschikking mag, of al
  bij het nemen van het besluit.
- [F] Een professional kan het berichtenverkeer uitzetten als de overdracht de cliënt in gevaar
  brengt (B-002, OP003).
- [F] R-005 kent het doel `levering door aanbieder` (grondslag B-001 art. 5.2.1 lid 1 en 2), maar
  het past nu bij geen rol; de systeemactor heeft `persoon koppelen`, `werk verdelen` en
  `kennisgeving sturen` (`regels.md`, R-005).
- Opties:
  - A. De systeemactor stuurt direct bij het vastleggen van een toekennend besluit in natura.
  - B. De systeemactor stuurt zodra de beschikking aan de cliënt is bekendgemaakt (verzonden of in
    het portaal gezet, zoals stap 8 dat vastlegt).
  - C. Een medewerker (consulent of administratie) zet de toewijzing zelf klaar en verstuurt haar.
- [P] **B**, door de systeemactor, met het bestaande doel `levering door aanbieder` (niet een
  nieuw doel "toewijzing aan aanbieder"), toegevoegd aan de rol systeemactor in P6. Waarom: de
  aanbieder levert dan niet op een besluit dat de cliënt nog niet kent, en het sluit aan bij hoe
  het portaal "verstrekt" al definieert. [A] Dat een besluit pas werkt na bekendmaking, is
  Awb-stof voor stap 8; niet door mij gelezen. Met een knop "niet via het berichtenverkeer" voor
  OP003, met reden en een auditregel. Raakt R-005 en P6: eerst een ADR.

### 2. Wat telt als werkdag voor de termijn van het retourbericht?

- [F] OP090: binnen drie werkdagen na ontvangst (B-002). Een definitie van werkdag staat er
  niet, ook niet in de begrippenlijst, de handreiking of het webinar (B-nieuw-k5, -k6, -k8).
- [F] De Atw-feestdagen staan al als tabel in `docs/context/wmo-melding/feestdagen.md` (B-006,
  B-009, B-017, B-018). [A] De Atw gaat over wettelijke termijnen; OP090 is een ketenafspraak,
  dus de Atw geldt niet vanzelf.
- [A] "Na ontvangst": de PoC weet alleen wanneer zij verstuurde. In de echte keten zit VECOZO
  ertussen en kan aflevering later zijn.
- Opties:
  - A. Maandag tot en met vrijdag.
  - B. Maandag tot en met vrijdag, zonder de feestdagen uit `feestdagen.md`.
  - C. Kalenderdagen, met de verschuiving van een einde in het weekend (zoals de Atw).
- [P] **B**, als eigen productregel met [P], tot de servicedesk antwoordt: de verzenddag telt
  niet mee, de termijn loopt tot het einde van de derde werkdag, en de taak verschijnt op de
  werkdag daarna. Waarom: dezelfde tabel als voor de onderzoekstermijn, en ruim genoeg om geen
  vals alarm te geven (een ontvanger met vrije feestdagen). Peildatum als parameter, zoals elders.

### 3. Wat gebeurt er als het retourbericht uitblijft of een afkeuring bevat?

- [F] De verzender moet het ontbreken signaleren en actie ondernemen (B-002, OP090). Kan de
  ontvanger geen retourbericht maken, dan meldt hij dat buiten het berichtenverkeer (OP090x2).
- [F] Een retourbericht zonder retourcodes is goedkeuring; met codes is het hele bericht
  afgekeurd en geldt het als niet verzonden (B-002, IV028, OP286). De toewijzing is dan niet
  afgegeven.
- [F] Kan de aanbieder niet leveren, dan meldt hij dat buiten het berichtenverkeer en trekt de
  gemeente de toewijzing in (B-nieuw-k6). Dat is iets anders dan afkeur.
- [F] Wie een uitgebleven WMO302 opvolgt, staat in geen enkele bron; bij één gemeente wordt het
  niet bewaakt (I-004), en een afwijzing kan als signaal in een werkvoorraad komen, ingericht door
  applicatiebeheer (I-014). Het bronregister noemt het "niet gevonden".
- Opties:
  - A. Een taak voor de consulent van de zaak (ADR-0029), zichtbaar in de teamwerkvoorraad.
  - B. Een taak voor een rol administratie of applicatiebeheer (bestaat nog niet).
  - C. Gesplitst: technische afkeur (XSD, XSLT) naar beheer, uitblijven en inhoudelijke afkeur naar
    de consulent.
- [P] **A** voor de PoC: een taak "retourbericht uitgebleven" of "toewijzing afgekeurd", met de
  retourcode en de aanleiding, voor de consulent die het besluit voorbereidde. Waarom: die kent
  cliënt en aanbieder, de taak past in het bestaande taakmodel en in W7. C is waarschijnlijk
  beter in productie, maar vraagt een nieuwe rol; dat is een vraag voor het klantpanel.

### 4. Opnieuw versturen zonder dubbel bericht

- [F] De berichtidentificatie is per berichtsoort uniek voor de verzender, met een dagtekening;
  een herhaalde identificatie wordt afgekeurd (B-002, TR056).
- [F] Opnieuw versturen verandert het toewijzingsnummer niet; een nieuwe toekenning krijgt een
  nieuw nummer (IV066). Elk toewijzingsbericht bevat alle actuele toewijzingen voor die cliënt
  en aanbieder (OP087), dus een tweede bericht maakt geen tweede toewijzing.
- [F] Per heenbericht één retourbericht (IV028); een tweede retourbericht keurt VECOZO af
  (B-nieuw-k7). Volgorde heeft geen betekenis; wacht op het retourbericht voor een vervolgbericht
  (OP080).
- Opties:
  - A. Hetzelfde bericht met dezelfde identificatie nog eens sturen.
  - B. Een nieuw bericht met een nieuwe identificatie, met dezelfde toewijzingsnummers.
  - C. B, plus een eigen uitgaande wachtrij: één bericht per versie van de toewijzingen, en een
    transportfout probeert hetzelfde bericht opnieuw tot het knooppunt het heeft aangenomen.
- [P] **C.** Twee soorten "opnieuw": opnieuw aanbieden na een transportfout (zelfde bericht,
  zelfde identificatie, het nagebootste knooppunt neemt een bekende identificatie niet twee keer
  aan) en opnieuw versturen na afkeur of uitblijven (nieuw bericht, nieuwe identificatie, zelfde
  toewijzingsnummers). "Geen dubbel" betekent dan: nooit twee toewijzingsnummers voor één
  toekenning, afgedwongen met een unieke sleutel en de lock op de melding (LES-0015). Opnieuw
  versturen is een handeling met een auditregel.

### 5. Wat simuleert de PoC, en wat moet echt zijn?

- [F] Berichten zijn XML, UTF-8 zonder BOM, met CRLF (B-002, OP192); de controle loopt in vier
  niveaus, met XSD's en XSLT's van het Zorginstituut (IV032). In de keten controleert VECOZO
  technisch en routeert via het schakelpunt voor gemeenten (B-nieuw-k7, B-nieuw-k8).
- [F] De Wmo-berichten routeren op Wmo-specifieke AGB-codes van de aanbieder (B-002, OP254); de
  gemeente heeft een gemeentecode (IV046, niet gelezen).
- Opties:
  - A. Een eigen JSON-vorm, alleen het idee van heen- en retourbericht.
  - B. Echte XML volgens de XSD van iWmo 3.2, gevalideerd tegen die XSD; knooppunt en aanbieder
    nagebootst in het proces of als lokale dienst.
  - C. B, plus aansluiten op de ketentestomgeving van VECOZO.
- [P] **B.** Echt: het formaat (XSD 3.2), de identificatie, de retourcodes en de termijn.
  Nagebootst: VECOZO, het schakelpunt en de aanbieder, met een knop voor "goedgekeurd",
  "afgekeurd met code", "technische fout" en "geen antwoord". C valt buiten de PoC (nooit deployen
  naar iets buiten de lokale omgeving). Synthetische AGB-codes en gemeentecodes. Een XML- of
  XSD-bibliotheek is een nieuwe dependency: eerst een ADR. [Q] Mogen de XSD's in de repo, of
  halen we ze bij de build op? De copyrightpagina van iStandaarden heb ik niet gelezen.

### 6. Welke gegevens van de cliënt gaan naar de aanbieder?

- [F] WMO301 bevat verplicht het BSN (OP079) en verder naam, geboortedatum, geslacht en per
  product de toewijzing; optioneel bijzondere communicatie, juridische status, wettelijke
  vertegenwoordiging, relaties met naam en adres of telefoon, en commentaar (B-002, WMO301; OP130).
  Commentaar zonder tot een persoon herleidbare gegevens, tenzij met toestemming (OP191).
- [F] Het college mag gegevens uit het onderzoek aan de aanbieder geven, alleen voor zover
  noodzakelijk voor de levering; gegevens uit Jeugdwet, Participatiewet en schuldhulp alleen met
  uitdrukkelijke toestemming (B-001, art. 5.2.1 lid 1 en lid 2 onder a).
- [F] Het retourbericht bij afkeur stuurt de cliënt met zijn berichtklassen terug (OP065).
- Opties:
  - A. Alles wat het bericht toestaat.
  - B. Het minimum: de verplichte elementen en de producten; een optioneel element alleen als de
    zaak het nodig maakt (tolk, wettelijk vertegenwoordiger); geen commentaar met
    persoonsgegevens; nooit het verslag of documenten.
  - C. B, en de consulent ziet vóór verzending wat er naar de aanbieder gaat.
- [P] **B**, en een auditregel per verstrekking: actor systeemactor, doel `levering door
  aanbieder`, de persoon, de aanbieder en de berichtidentificatie. Het binnenkomende retourbericht
  verwerken is geen raadpleging door een mens; [Q] of dat een auditregel vraagt. [Q] De inwoner ziet
  in "wie raadpleegde mijn gegevens" ook deze verstrekking, met de naam van de aanbieder? Dat is
  een vraag voor de privacy officer.

### 7. Alleen zorg in natura, of ook pgb?

- [F] De iWmo-berichten zijn voor levering in natura (B-002, UP001). Een pgb en een toewijzing
  voor hetzelfde product mogen niet tegelijk gelden (OP043). Het pgb gaat via de SVB (B-001, art.
  5.2.1 lid 2 onder c; art. 2.3.6), met een eigen standaard (iPgb, niet gelezen).
- Opties: A. Alleen natura in stap 9. B. Ook een pgb, met een bericht naar een nagebootste SVB.
- [P] **A.** Een besluit met een pgb stuurt geen WMO301, en dat staat in de uitleg bij het besluit.
  Een pgb is een eigen stap.

### 8. Welke uitvoeringsvariant en welke producten hebben de fictieve gemeenten?

- [F] Taakgericht kent geen toewijzing; inspannings- en outputgericht wel, met afspraken uit het
  contract (B-002, OP086, OP261; B-nieuw-k5).
- [P] Vlietdorp en Heuvelstad werken inspanningsgericht, met één of twee synthetische producten
  en één nagebootste aanbieder per gemeente. [Q] Gebruiken we codes uit de landelijke
  productcodelijst Wmo (op istandaarden.nl, niet gelezen) of eigen codes?

### 9. Wijzigen en intrekken van een toewijzing

- [F] Wijzigen mag beperkt, deels alleen in overleg met de aanbieder (OP033x1); bij elke wijziging
  gaat opnieuw het hele pakket voor die cliënt en aanbieder (OP087).
- [P] Buiten stap 9: de walking skeleton stuurt één eerste toewijzing. Wel de opslag zo kiezen dat
  het pakket per cliënt en aanbieder later uit de toewijzingen volgt.

## Interne bronnen en praktijk

Niet zelf gelezen; zoals het bronregister ze beschrijft, alleen als praktijk:

- I-006: na het besluit gaat de toewijzing met WMO301, het retourbericht is WMO302. Zegt niet of
  dat na bekendmaking is (vraag 1).
- I-004 §10.5: bij één gemeente wordt niet bewaakt of de WMO302 binnenkomt.
- I-014 §3.3: een afwijzing en technische foutberichten kunnen als signaal in een werkvoorraad
  komen; geen eigenaar, termijn of herstelprocedure beschreven.
- I-020: zorgberichten kunnen opnieuw worden verzonden, met een eigen werkwijze (niet beschreven).

Alleen te beantwoorden door anderen, niet verzonnen:

- Klantpanel of een interne bron: wie volgt in de praktijk een uitgebleven of afgekeurd
  retourbericht op (consulent, administratie, applicatiebeheer)? Wacht de toewijzing in de
  praktijk op de bekendmaking van de beschikking?
- Interne bron (I-020, I-014): hoe het product nu opnieuw verstuurt en welke signalen
  applicatiebeheer inricht.
- Privacy officer: welke optionele cliëntgegevens (relaties met contactgegevens, juridische
  status) mogen mee; of de inwoner de verstrekking aan de aanbieder ziet; of het verwerken van een
  retourbericht een auditregel vraagt.
- Servicedesk iStandaarden (openbaar): wat een werkdag is in OP090, en vanaf welk moment
  "ontvangst" telt als VECOZO ertussen zit.
