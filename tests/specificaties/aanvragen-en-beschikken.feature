# language: nl
# Goedgekeurd door Matthijs op 2026-12-12 (concept van Claude Code, fase A stap A5, bijgewerkt in fase B).
# Bijgewerkt op 2026-12-10 na de bouw (fase B, stap B1 tot en met B9): zie "Veranderd na de bouw" hieronder.
# Bron: docs/context/wmo-aanvraag/regels.md (R-025 tot en met R-030, gebouwd in fase B), met daarin de
#   artikelen uit B-001 (Wmo 2015) en B-007 (Awb); de besluiten 1 tot en met 11 in
#   docs/context/wmo-aanvraag/besluiten-briefing-e.md en PL1 tot en met PL9 in docs/ontwerp/plan-stap-8-en-9.md [P].
#   ADR-0037 (besloten 2026-12-10).
# Golden cases: GC-129 tot en met GC-157, en GC-192 tot en met GC-195, in docs/context/wmo-aanvraag/golden-cases/. Elk
#   scenario noemt de zijne.
# Voorstel voor de bouw: via de API en via portaal en werkplek in de browser. De datums zijn "vandaag": de API leest
#   de echte klok (ADR-0015). De vaste datums, het weekend en de feestdagen (GC-137 tot en met GC-141) blijven in de
#   unittests. Een verstrekt verslag is nodig voor elke aanvraag; een onderzoekstermijn die verstreken is (GC-132) kan
#   alleen als testgegeven via de database-driver.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen melding. Marieke stemt nooit in
#   met berichten via het portaal; het scenario zonder instemming gebruikt daarom Marieke.
# Nieuwe testgebruikers of rollen zijn niet nodig, wel nieuwe rollen bij bestaande gebruikers (besluit 5 en 7, stap
#   B1): Tara is in Vlietdorp teamleider, toetser en besluitvormer; Hanna is in Heuvelstad teamleider en
#   besluitvormer. Vlietdorp toetst altijd, Heuvelstad nooit.
# [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden), als de schermen er zijn: elke weigering waarvoor het scherm
#   geen knop toont (aanvragen terwijl het onderzoek loopt, een tweede aanvraag, een andere inwoner, vaststellen
#   zonder toets, zonder de rol), en de e-mail.
# Nieuwe stappen bij de bouw: bijna alle. Bestaand en bruikbaar: melden, toewijzen, het verslag verstrekken, de
#   werkvoorraad en de teamwerkvoorraad bekijken, berichten bekijken, de kennisgeving, en de stappen over de audittrail.
# [F] Besloten met ADR-0037 (Matthijs, 2026-12-10): stap 8 kent alleen de aangevraagde voorziening toe (R-028).
# Veranderd na de bouw:
#   - AUD-020 (R-029): terugsturen geeft de toegewezen consulent een afgeleide open taak tot opnieuw
#     aanbieden. De integratietest bij GC-148 controleert ook tussentijds opslaan en herverdelen.
#   - De kennisgeving noemt "binnen zes weken" en de laatste dag (R-030, [A] voor de juridische toets).
# Veranderd bij de acceptatielaag (stap B10, 2026-12-10); zonder deze wijzigingen kan het scenario niet slagen:
#   - Marieke stemt niet in, en zonder instemming wordt een verslag niet verstrekt (R-014, Awb 2:8). Een aanvraag voor
#     haar kan dus alleen nadat de onderzoekstermijn is verstreken (R-016, GC-132). De twee scenario's met Marieke
#     zeggen dat nu, met een testgegeven: "de onderzoekstermijn bij de melding van ... is verstreken zonder verslag".
#   - "Alleen de cliënt zelf kan aanvragen" gebruikt de melding van Kees zelf en Marieke als andere inwoner. Bij een
#     melding namens Kees zou verstrekken afhangen van een instemming van Kees uit een ander scenario (LES-0011). De
#     melder namens (GC-136) blijft in de unittest.
#   - Een dag van ontvangst in de toekomst, en terugsturen zonder reden, zijn eigen scenario's: na een geslaagde
#     registratie of na terugsturen weigert de API om een andere reden (er is al een aanvraag; de stand is veranderd).
#   - De e-mail bij de beschikking is een eigen scenario, alleen via de API: de kennisgever draait alleen naast de
#     API-run. De e-mail noemt vóór 2027-01-01 alleen dat er een bericht klaarstaat (Awb 2:10 lid 2, ADR-0031); het
#     scenario toetst daarom dat er een e-mail komt zonder de voorziening of de uitkomst. De zin over zes weken toetst
#     de unittest van de kennisgeving.
#   - "Kees wil een e-mail" gebruikt de bestaande stap "krijgt een e-mail op een eigen adres als er een bericht
#     klaarstaat".
#   - "Nog in behandeling" is "nog niet afgerond": zonder oppakken is de status van de melding `nieuw` (R-004).
# Toegevoegd op 2026-12-23 (AUD-001, #533; ADR-0037, aanvulling; GC-192 tot en met GC-195): de twee scenario's over een
#   nieuwe versie van het verslag na de goedkeuring. De bestaande scenario's zijn niet veranderd.
# Toegevoegd op 2026-12-23 (AUD-004; ADR-0037, aanvulling "later alsnog instemmen"; GC-201): "Alsnog kiezen voor het
#   portaal voordat het besluit er is". Marieke mag nooit instemmen; dit scenario gebruikt daarom Karel. Een instemming
#   blijft staan, dus de eerste stap haalt weg wat een eerdere run bij Karel vastlegde.
# Toegevoegd op 2026-12-26 (AUD-065; R-004, GC-254 en GC-255): een stap in "In Vlietdorp gaat het concept naar de toets" over op wie de
#   zaak wacht, en een in "Vaststellen en bekendmaken: ..." over de lijst Afgerond. In een bestaand scenario, omdat dezelfde
#   voorgeschiedenis via de browser anders nog eens een minuut kost. De andere stappen zijn niet veranderd.
# Toegevoegd op 2026-12-28 (ADR-0052, aanvulling; GC-260): "Een andere aanbieder laat de goedkeuring vervallen". De bestaande
#   scenario's zijn niet veranderd.
# Toegevoegd op 2026-12-31 (AUD-003; R-088 en R-089, ADR-0055; GC-305, GC-308 en GC-309): de vier scenario's onder "Afwijzen, eerst laten reageren
#   en uitstel". De bestaande scenario's zijn niet veranderd; in de browser kiest de consulent nu eerst toekennen of afwijzen.
# Toegevoegd op 2027-01-01 (AUD-003; R-090, ADR-0055; GC-316): de drie scenario's onder "Om een aanvulling vragen en niet behandelen". De bestaande
#   scenario's zijn niet veranderd.
# Toegevoegd op 2027-01-01 (AUD-003; R-091 en R-092, ADR-0055; GC-318, GC-319, GC-320 en GC-321): de vijf scenario's onder "Doorsturen, sluiten en
#   weer openen". De bestaande scenario's zijn niet veranderd.
# [Q] Open bij dit concept, voor Matthijs:
#   1. Het doel `aanvraag doen` voor de inwoner (R-025) is een voorstel.
#   2. Of de kennisgeving de laatste dag van de bezwaartermijn noemt of alleen "zes weken" (R-030). Het scenario
#      toetst alleen dat de termijn genoemd wordt.

Functionaliteit: Aanvragen en beschikken
  Als inwoner wil ik na het onderzoek een aanvraag doen en binnen twee weken een beschikking krijgen, en als gemeente
  wil ik dat een besluit pas uitgaat als het getoetst en door de juiste persoon vastgesteld is.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En inwoner "Anita" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"
    En toetser en besluitvormer "Tara" werkt voor gemeente "Vlietdorp"
    En besluitvormer "Hanna" werkt voor gemeente "Heuvelstad"
    En gemeente "Vlietdorp" toetst elke beschikking en gemeente "Heuvelstad" geen

  # --- De aanvraag (R-025, R-026) -----------------------------------------------------

  # R-025, R-026, R-016; B-007 art. 4:2 lid 1, 2:17 en 2:20; B-001 art. 2.3.5 lid 2 [F]; besluit 1 [P]. GC-129.
  # Voorstel: API en browser (portaal, mijn zaak).
  Scenario: De inwoner vraagt aan na het verslag en krijgt een bevestiging met de uiterste datum
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft het verslag verstrekt
    Als "Kees" een aanvraag doet voor "hulp bij het huishouden"
    Dan is vandaag de aanvraagdatum
    En noemt de bevestiging de uiterste datum van de beslissing die bij die aanvraagdatum hoort
    En heeft "Kees" een bericht "ontvangstbevestiging aanvraag" met de voorziening en die datum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" een aanvraag heeft gedaan, met doel "aanvraag doen"

  # R-025, R-016; B-001 art. 2.3.2 lid 9 [F]. GC-131. Voorstel: alleen via de API (mijn zaak toont de knop dan niet).
  Scenario: Aanvragen kan niet zolang het onderzoek loopt
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    Als "Kees" probeert een aanvraag te doen voor "hulp bij het huishouden"
    Dan wordt de aanvraag geweigerd omdat het onderzoek nog loopt
    En staat de geweigerde poging van "Kees" in de audittrail van gemeente "Vlietdorp"

  # R-025, R-016; B-007 art. 4:1 [F]; besluit 1 [P]. GC-132 en GC-133. Voorstel: API en browser (werkplek, de zaak).
  Scenario: De consulent registreert een aanvraag die op papier binnenkwam
    Gegeven "Marieke" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En de onderzoekstermijn bij de melding van "Marieke" is verstreken zonder verslag
    Als "Fatima" een aanvraag van "Marieke" registreert voor "begeleiding", ontvangen vandaag
    Dan is vandaag de aanvraagdatum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de aanvraag heeft geregistreerd

  # R-025; B-007 art. 4:1 [F]. GC-134. Voorstel: API en browser (werkplek).
  Scenario: Een aanvraag met een dag van ontvangst in de toekomst wordt niet geregistreerd
    Gegeven "Marieke" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En de onderzoekstermijn bij de melding van "Marieke" is verstreken zonder verslag
    Als "Fatima" probeert een aanvraag van "Marieke" te registreren voor "begeleiding", ontvangen morgen
    Dan wordt de aanvraag geweigerd omdat de dag van ontvangst in de toekomst ligt

  # R-025 [P] één aanvraag per melding. GC-135. Voorstel: alleen via de API.
  Scenario: Een tweede aanvraag bij dezelfde melding wordt geweigerd
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Kees" probeert nog een aanvraag te doen bij die melding
    Dan wordt de aanvraag geweigerd omdat er al een aanvraag is
    En blijft de eerste aanvraag ongewijzigd, met dezelfde aanvraagdatum

  # R-025, R-005; B-001 art. 2.3.5 lid 1 [F]: alleen de cliënt. GC-136. Voorstel: alleen via de API.
  Scenario: Alleen de cliënt zelf kan aanvragen
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft het verslag verstrekt
    Als "Marieke" probeert een aanvraag te doen bij de melding van "Kees"
    Dan krijgt zij te horen dat de melding niet gevonden is
    En staat de geweigerde poging van "Marieke" in de audittrail van gemeente "Vlietdorp"

  # --- De beslistermijn in de werkvoorraad (R-027) ------------------------------------

  # R-027, R-026; besluit 3 [P]. GC-142 en GC-143. Voorstel: API en browser (werkplek).
  Scenario: Na de aanvraag telt de beslistermijn in de werkvoorraad en de teamwerkvoorraad
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan staat de melding van "Kees" erin met de termijn "beslistermijn" en de uiterste datum van de beslissing
    En ziet teamleider "Tara" in de teamwerkvoorraad dezelfde termijn en datum, zonder de gevraagde voorziening

  # --- Voorbereiden en toetsen (R-028, R-029) -----------------------------------------

  # R-028, R-029; B-007 art. 3:46 [F]; besluit 5 en 7 [P]. GC-144 en GC-146. Voorstel: API en browser (werkplek).
  Scenario: In Vlietdorp gaat het concept naar de toets
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een toekenning voorbereid met een motivering, een ingangsdatum, een einddatum en een omvang
    Als "Fatima" de conceptbeschikking aanbiedt
    Dan wacht de conceptbeschikking op de toets
    En ziet "Tara" de zaak van "Kees" in de lijst Besluiten met de uiterste datum van de beslissing
    En wacht de melding van "Kees" op de "toetser", in de lijst van "Fatima" en in die van teamleider "Tara"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de beschikking heeft voorbereid, met doel "besluit voorbereiden"

  # R-028; B-007 art. 3:46 en 3:47 [F]. GC-146. Voorstel: API en browser.
  Scenario: Zonder motivering kan het concept niet worden aangeboden
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een toekenning voorbereid zonder motivering
    Als "Fatima" probeert de conceptbeschikking aan te bieden
    Dan wordt dat geweigerd omdat de motivering ontbreekt

  # R-029, R-005; besluit 5 [P]: op rol en doel, alleen wat nodig is. GC-150. Voorstel: API en browser.
  Scenario: De toetser ziet het concept, de aanvraag en het verstrekte verslag, en niet meer
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" wacht op de toets
    Als "Tara" de conceptbeschikking bekijkt om te toetsen
    Dan ziet zij de aanvraag, de laatst verstrekte versie van het verslag en het concept met de motivering
    En ziet zij geen documenten bij de melding
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" de beschikking heeft geraadpleegd, met doel "besluit toetsen"

  # R-029; besluit 5 [P]. GC-148. Voorstel: API en browser.
  Scenario: De toetser stuurt het concept terug met een reden
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" wacht op de toets
    Als "Tara" de conceptbeschikking terugstuurt met de reden "de omvang is niet gemotiveerd"
    Dan ligt de conceptbeschikking weer bij "Fatima", met die reden

  # R-029; besluit 5 [P]. GC-149. Voorstel: API en browser.
  Scenario: Terugsturen zonder reden kan niet
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" wacht op de toets
    Als "Tara" probeert de conceptbeschikking terug te sturen zonder reden
    Dan wordt dat geweigerd omdat de reden ontbreekt
    En wacht de conceptbeschikking op de toets

  # R-029; besluit 5 [P]: wie voorbereidde, toetst niet. GC-147. Voorstel: API en browser (de API beslist, het scherm
  # toont de weigering).
  # Tara krijgt voor dit scenario ook de rol consulent en de melding (testgegevens), en slaat zelf een versie op.
  Scenario: Wie de beschikking voorbereidde, kan haar niet zelf toetsen
    Gegeven een conceptbeschikking voor "Kees" wacht op de toets, en "Tara" werkte mee aan de voorbereiding
    Als "Tara" probeert de conceptbeschikking goed te keuren
    Dan wordt dat geweigerd omdat zij de beschikking mee voorbereidde
    En staat de geweigerde poging van "Tara" in de audittrail van gemeente "Vlietdorp"

  # --- Vaststellen en bekendmaken (R-030) ---------------------------------------------

  # R-030; besluit 9 [P]. GC-144. Voorstel: alleen via de API (de knop staat er vóór de toets niet).
  Scenario: In Vlietdorp kan een beschikking niet worden vastgesteld vóór de toets
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" wacht op de toets
    Als "Tara" probeert de beschikking vast te stellen en bekend te maken
    Dan wordt dat geweigerd omdat de toets ontbreekt
    En is de melding van "Kees" nog niet afgerond

  # R-030, R-004, R-021; B-007 art. 3:40, 3:41 lid 1, 2:8, 3:45 en 6:7 [F]; besluit 4, 6 en 9 [P]. GC-151,
  # GC-155 en GC-156. Voorstel: API en browser (werkplek en portaal).
  Scenario: Vaststellen en bekendmaken: de inwoner krijgt de beschikking en de melding is afgerond
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    Als "Tara" de beschikking vaststelt en bekendmaakt
    Dan heeft "Kees" een bericht "beschikking" met vandaag als dagtekening, het besluit en de motivering
    En noemt de beschikking dat bezwaar kan, binnen welke termijn en bij wie
    En is de beschikking ondertekend met de functie, zonder de naam van een medewerker
    En is de melding van "Kees" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En staat de melding van "Kees" in de lijst Afgerond van "Fatima", met vandaag en "besluit bekendgemaakt"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" de beschikking heeft vastgesteld en bekendgemaakt, met doel "besluit nemen"

  # R-030, R-021; B-007 art. 2:10 [F]; dreigingsmodel `besluit.md` BS-I4. GC-151. Voorstel: alleen via de API, zoals de
  # e-mail in berichten-en-kennisgeving.feature.
  Scenario: Bij de beschikking krijgt de inwoner een e-mail zonder de voorziening of de uitkomst
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    En "Kees" krijgt een e-mail op een eigen adres als er een bericht klaarstaat
    Als "Tara" de beschikking vaststelt en bekendmaakt
    Dan krijgt "Kees" een e-mail dat de beschikking klaarstaat, zonder de voorziening of de uitkomst

  # R-030, R-029; besluit 5 en 7 [P]. GC-145. Voorstel: API en browser.
  Scenario: In Heuvelstad stelt de besluitvormer vast zonder toets
    Gegeven "Anita" heeft een aanvraag gedaan voor "begeleiding" bij een melding van "Iris"
    En "Iris" heeft een toekenning voorbereid en aangeboden
    Als "Hanna" de beschikking vaststelt en bekendmaakt
    Dan heeft "Anita" een bericht "beschikking"
    En legt de beschikking vast dat er geen toets gold

  # R-030, R-027; B-007 art. 2:8 en 3:40 [F]; ADR-0037, aanvulling 2026-12-23 [P]. GC-152. API en browser.
  Scenario: Zonder instemming met het portaal is de beschikking vastgesteld, maar nog niet bekendgemaakt
    Gegeven "Marieke" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En de onderzoekstermijn bij de melding van "Marieke" is verstreken zonder verslag
    En voor "Marieke" is een aanvraag geregistreerd en een conceptbeschikking goedgekeurd
    Als "Tara" de beschikking vaststelt voor verzending per post
    Dan heeft "Fatima" bij de melding van "Marieke" een open taak "besluit versturen"
    En heeft "Marieke" geen bericht "beschikking"
    En is er geen toewijzing bij de beschikking
    En staat de melding van "Marieke" nog in de werkvoorraad met de termijn "beslistermijn"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" de beschikking heeft vastgesteld, met doel "besluit nemen"

  # R-030, R-004, R-031; B-007 art. 2:8 en 3:41 [F]; ADR-0037, aanvulling 2026-12-23 [P]. GC-199. API en browser.
  Scenario: Een beschikking per post bekendmaken
    Gegeven "Marieke" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En de onderzoekstermijn bij de melding van "Marieke" is verstreken zonder verslag
    En voor "Marieke" is een aanvraag geregistreerd en een conceptbeschikking goedgekeurd
    En "Tara" heeft de beschikking vastgesteld voor verzending per post
    Als "Fatima" de brief met de beschikking opent en vastlegt dat hij vandaag is verstuurd
    Dan ziet "Marieke" bij haar melding dat het besluit vandaag per post is verstuurd
    En heeft "Marieke" geen bericht "beschikking"
    En is de melding van "Marieke" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En is er één toewijzing bij de beschikking, met één toewijzingsnummer
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de verzending heeft vastgelegd, met doel "besluit voorbereiden"

  # R-025, R-030; B-007 art. 2:8 en 3:41 [F]; ADR-0037, aanvulling "later alsnog instemmen" [P]. GC-201. API en browser.
  Scenario: Alsnog kiezen voor het portaal voordat het besluit er is
    Gegeven inwoner "Karel" woont in gemeente "Vlietdorp"
    En "Karel" heeft nog nooit ingestemd met berichten via het portaal
    En "Karel" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Karel" is toegewezen aan "Fatima"
    En de onderzoekstermijn bij de melding van "Karel" is verstreken zonder verslag
    En voor "Karel" is een aanvraag geregistreerd en een conceptbeschikking goedgekeurd
    Als "Karel" bij zijn aanvraag alsnog kiest voor berichten in het portaal
    En "Tara" de beschikking vaststelt en bekendmaakt
    Dan heeft "Karel" een bericht "beschikking"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Karel" alsnog instemde met het portaal, met doel "aanvraag doen"

  # R-048, R-004, R-021; B-007 art. 1:3 lid 3 en 2:8 [F]; ADR-0045 [P]. GC-203. API en browser.
  Scenario: De inwoner trekt de aanvraag in voordat het besluit er is
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    Als "Fatima" vastlegt dat "Kees" de aanvraag vandaag per telefoon introk
    Dan ziet "Kees" bij zijn melding dat de aanvraag vandaag is ingetrokken
    En heeft "Kees" een bericht "aanvraag ingetrokken" met vandaag als dag
    En heeft "Kees" geen bericht "beschikking"
    En is de melding van "Kees" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En ziet "Tara" de zaak van "Kees" niet in de lijst Besluiten
    En is er geen toewijzing bij de beschikking
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het intrekken heeft vastgelegd, met doel "besluit voorbereiden"

  # --- Afwijzen, eerst laten reageren en uitstel (R-088, R-089) -----------------------

  # R-088, R-030, R-031; B-001 art. 2.3.5 lid 3 en B-007 art. 3:45 en 3:46 [F]; ADR-0055 [P]. GC-305. Alleen via de API: afwijzen loopt via de
  # browser in "Wijken de gegevens af, dan mag de inwoner eerst reageren".
  Scenario: Een aanvraag afwijzen: de inwoner leest waarom en de aanbieder krijgt niets
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een afwijzing voorbereid omdat "Kees" het zelf of met anderen kan oplossen
    Als "Fatima" de conceptbeschikking aanbiedt
    Dan kan "Tara" haar goedkeuren, vaststellen en bekendmaken
    En leest "Kees" in het bericht "beschikking" dat de aanvraag is afgewezen, met de grond, het artikel en de motivering
    En noemt de beschikking dat bezwaar kan, binnen welke termijn en bij wie
    En is de melding van "Kees" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En is er geen toewijzing bij de beschikking

  # R-088; B-007 art. 3:46 en 3:47 [F]; ADR-0055 [P]. GC-305. Alleen via de API.
  Scenario: Zonder grond kan een afwijzing niet worden aangeboden
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een afwijzing voorbereid zonder grond
    Als "Fatima" probeert de conceptbeschikking aan te bieden
    Dan wordt dat geweigerd omdat de grond van de afwijzing ontbreekt

  # R-089, R-088, R-029; B-007 art. 4:7 en 4:9 [F]; ADR-0055 [P]. GC-308. API en browser.
  Scenario: Wijken de gegevens af, dan mag de inwoner eerst reageren
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een afwijzing voorbereid die steunt op gegevens die afwijken van wat "Kees" gaf
    Als "Fatima" probeert de conceptbeschikking aan te bieden
    Dan wordt dat geweigerd omdat "Kees" eerst mag reageren
    Als "Fatima" "Kees" vraagt om uiterlijk morgen te reageren
    Dan leest "Kees" in een bericht wat er afwijkt en dat reageren kan tot en met morgen
    Als "Fatima" probeert de conceptbeschikking aan te bieden
    Dan wordt dat geweigerd omdat "Kees" nog kan reageren
    Als "Fatima" vastlegt wat "Kees" vandaag per telefoon zei
    En "Fatima" de conceptbeschikking aanbiedt
    Dan ziet "Tara" bij de conceptbeschikking wat "Kees" zei
    En kan "Tara" haar goedkeuren, vaststellen en bekendmaken
    En leest "Kees" in het bericht "beschikking" dat de aanvraag is afgewezen, met de grond, het artikel en de motivering
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de reactie heeft vastgelegd, met doel "besluit voorbereiden"

  # R-089, R-026, R-027; B-007 art. 4:15 lid 2 onder a [F]; ADR-0055 [P]. GC-309. API en browser.
  Scenario: Stemt de inwoner in met uitstel, dan beslist de gemeente later
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Fatima" vastlegt dat "Kees" vandaag per e-mail instemde met een week uitstel
    Dan schuift de uiterste datum van de beslissing een week op
    Als "Fatima" haar werkvoorraad bekijkt
    Dan staat de melding van "Kees" erin met de termijn "beslistermijn" en de uiterste datum van de beslissing
    En leest "Kees" bij zijn melding dezelfde uiterste datum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het uitstel heeft vastgelegd, met doel "besluit voorbereiden"

  # --- Om een aanvulling vragen en niet behandelen (R-090) -----------------------------

  # R-090, R-026, R-027; B-007 art. 4:5 en 4:15 lid 1 onder a [F]; ADR-0055 [P]. GC-316. API en browser.
  Scenario: Ontbreekt er iets, dan staat de beslistermijn stil tot de inwoner het geeft
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Fatima" "Kees" vraagt om de aanvraag binnen een week aan te vullen
    Dan leest "Kees" in een bericht wat er ontbreekt en dat aanvullen een week kan
    En leest "Kees" bij zijn melding nog geen uiterste datum
    Als "Fatima" haar werkvoorraad bekijkt
    Dan staat de beslistermijn bij de melding van "Kees" stil
    Als "Fatima" vastlegt dat de aanvulling van "Kees" vandaag per e-mail binnenkwam
    Dan leest "Kees" bij zijn melding dezelfde uiterste datum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de aanvulling heeft vastgelegd, met doel "besluit voorbereiden"

  # R-090, R-030, R-031; B-007 art. 4:5 en 3:45 [F]; ADR-0055 [P]. GC-316. Alleen via de API. De laatste dag is als testgegeven voorbij.
  Scenario: Komt de aanvulling niet, dan kan de gemeente de aanvraag niet behandelen
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft "Kees" om een aanvulling gevraagd, en de tijd daarvoor is voorbij
    En "Fatima" heeft voorbereid om de aanvraag van "Kees" niet te behandelen
    Als "Fatima" de conceptbeschikking aanbiedt
    Dan kan "Tara" haar goedkeuren, vaststellen en bekendmaken
    En leest "Kees" in het bericht "beschikking" dat de aanvraag niet wordt behandeld, met wat er ontbreekt en dat opnieuw aanvragen kan
    En noemt de beschikking dat bezwaar kan, binnen welke termijn en bij wie
    En is de melding van "Kees" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En is er geen toewijzing bij de beschikking

  # R-090; B-007 art. 4:5 lid 1 [F]; ADR-0055 [P]. GC-316. Alleen via de API.
  Scenario: Zolang de inwoner kan aanvullen, blijft niet behandelen dicht
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft "Kees" om een aanvulling gevraagd
    Als "Fatima" probeert voor te bereiden om de aanvraag niet te behandelen
    Dan wordt dat geweigerd omdat de tijd om aan te vullen nog loopt

  # --- Doorsturen, sluiten en weer openen (R-091 en R-092) -----------------------------

  # R-091, R-004; B-007 art. 2:3 lid 1 [F]; ADR-0055 [P]. GC-318. API en browser.
  Scenario: Gaat een andere gemeente erover, dan stuurt de consulent de aanvraag door
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Fatima" vastlegt dat zij de aanvraag van "Kees" vandaag naar een andere gemeente doorstuurde
    Dan leest "Kees" in een bericht naar welke gemeente zijn aanvraag ging en waarom
    En leest "Kees" bij zijn melding geen uiterste datum meer
    En is de melding van "Kees" afgerond en staat ze niet meer in de werkvoorraad van "Fatima"
    En staat de melding van "Kees" in de lijst Afgerond van "Fatima", met vandaag en "doorgestuurd"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het doorsturen heeft vastgelegd, met doel "besluit voorbereiden"

  # R-091; ADR-0055 [P]. GC-318. Alleen via de API.
  Scenario: Ligt het besluit bij een ander, dan kan doorsturen niet
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" wacht op de toets
    Als "Fatima" probeert de aanvraag van "Kees" door te sturen
    Dan wordt dat geweigerd omdat het besluit bij een ander ligt
    En is de melding van "Kees" nog niet afgerond

  # R-092, R-004, R-027; B-001 art. 2.3.2 lid 9 [F]; ADR-0055 [P]. GC-319. API en browser.
  Scenario: Wil de inwoner niet verder, dan sluit de zaak, en een latere aanvraag opent haar weer
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft het verslag verstrekt
    Als "Fatima" de zaak van "Kees" sluit omdat hij vandaag per telefoon zei dat hij niet verder wil
    Dan leest "Kees" in een bericht waarom de zaak is gesloten en dat een aanvraag nog kan
    En staat de melding van "Kees" niet meer in de werkvoorraad van "Fatima"
    Als "Kees" een aanvraag doet voor "hulp bij het huishouden"
    En "Fatima" haar werkvoorraad bekijkt
    Dan staat de melding van "Kees" erin met de termijn "beslistermijn" en de uiterste datum van de beslissing
    En staat in de audittrail van gemeente "Vlietdorp" dat de zaak door de aanvraag van "Kees" weer openging

  # R-092, R-030; ADR-0055 [P]. GC-321. Alleen via de API.
  Scenario: Is de inwoner overleden, dan gaat er niets meer uit
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    En "Tara" heeft de beschikking open om haar vast te stellen
    En "Fatima" heeft de zaak van "Kees" gesloten omdat hij is overleden
    Als "Tara" vanaf dat scherm probeert de beschikking vast te stellen en bekend te maken
    Dan wordt dat geweigerd omdat de zaak is gesloten
    En ziet "Tara" de zaak van "Kees" niet in de lijst Besluiten
    En heeft "Kees" geen bericht "beschikking"
    En heeft "Kees" geen bericht dat de zaak is gesloten

  # R-092, R-027; ADR-0055 [P]. GC-320. Alleen via de API.
  Scenario: Was sluiten een vergissing, dan gaat de zaak weer open met dezelfde uiterste datum
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft de zaak van "Kees" gesloten omdat hij is overleden
    Als "Fatima" de zaak van "Kees" weer opent
    En "Fatima" haar werkvoorraad bekijkt
    Dan staat de melding van "Kees" erin met de termijn "beslistermijn" en de uiterste datum van de beslissing
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de zaak heeft gesloten en weer geopend

  # R-028, R-029, R-030; ADR-0037, aanvulling 2026-12-23 [P]. GC-192. API en browser: Tara heeft het scherm al open.
  Scenario: Een nieuwe versie van het verslag laat de goedkeuring vervallen
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    En "Tara" heeft de beschikking open om haar vast te stellen
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie verwerkt in een onderwerp
    Als "Tara" vanaf dat scherm probeert de beschikking vast te stellen en bekend te maken
    Dan wordt dat geweigerd omdat het verslag is veranderd
    En heeft "Kees" geen bericht "beschikking"
    En is de melding van "Kees" nog niet afgerond
    En is de aanbieding van de conceptbeschikking vervallen
    En ziet "Tara" de zaak van "Kees" niet in de lijst Besluiten
    En staat de geweigerde poging van "Tara" in de audittrail van gemeente "Vlietdorp"

  # R-028, R-029, R-030; ADR-0037, aanvulling 2026-12-23 [P]. GC-192. Alleen via de API: het scherm toetsen de
  # componenttests, en de stappen via de browser staan in de scenario's hierboven.
  Scenario: Na een nieuwe versie van het verslag biedt de consulent opnieuw aan
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie verwerkt in een onderwerp
    Als "Fatima" de conceptbeschikking aanbiedt
    Dan wacht de conceptbeschikking op de toets
    En kan "Tara" haar goedkeuren, vaststellen en bekendmaken
    En noemt de beschikking voor "Kees" versie 2 van het verslag

  # R-028, R-030, R-031; ADR-0052, aanvulling 2026-12-28 [P]. GC-260. Alleen via de API: de teksten op het scherm toetsen de componenttests.
  Scenario: Een andere aanbieder laat de goedkeuring vervallen
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    En "Tara" heeft de beschikking open om haar vast te stellen
    En gemeente "Vlietdorp" heeft een andere aanbieder gekozen voor "hulp bij het huishouden"
    Als "Tara" vanaf dat scherm probeert de beschikking vast te stellen en bekend te maken
    Dan wordt dat geweigerd omdat de gemeente een andere aanbieder koos
    En heeft "Kees" geen bericht "beschikking"
    En is de aanbieding van de conceptbeschikking vervallen
    En heeft "Fatima" bij de melding van "Kees" een open taak "besluit opnieuw aanbieden"

  # R-030, R-005; besluit 7 [P]. GC-153. Voorstel: alleen via de API.
  Scenario: Zonder de rol besluitvormer kan niemand een beschikking vaststellen
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    Als "Fatima" probeert de beschikking vast te stellen en bekend te maken
    Dan wordt dat geweigerd omdat zij de rol niet heeft
    En staat de geweigerde poging van "Fatima" in de audittrail van gemeente "Vlietdorp"

  # R-030, R-021; GC-105 (een bericht van een ander: niet gevonden). GC-155. Voorstel: API en browser, zoals in
  # berichten-en-kennisgeving.feature.
  Scenario: Alleen de cliënt leest de beschikking
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    Als "Marieke" probeert het bericht met de beschikking van "Kees" te openen
    Dan krijgt zij te horen dat het bericht niet gevonden is
    En staat de geweigerde poging van "Marieke" in de audittrail van gemeente "Vlietdorp"

  # R-024, R-029, R-030 [P]: ook de toetser en de besluitvormer staan in "wie zag mijn gegevens", met hun rol en doel.
  # [Q] Geen concept-case; de teksten van de nieuwe doelen komen in DOEL_TEKST (stap B8). Voorstel: API en browser.
  Scenario: De inwoner ziet dat een toetser en een besluitvormer zijn gegevens zagen
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn melding van vandaag een regel voor het toetsen van het besluit en een regel voor het nemen van het besluit
    En staat bij geen regel een naam of een tijdstip

  # Niet opgenomen:
  # - De beslistermijn op vaste dagen: in het weekend, op een feestdag, en de grenzen van de termijnstatus (GC-137 tot
  #   en met GC-141), aanvragen kort na middernacht (GC-130) en bekendmaken op de laatste dag en de dag erna (GC-154): de
  #   API leest de echte klok; in de unittests met de concept-cases.
  # - De inwoner zelf vraagt aan na een te laat onderzoek (GC-132): in de unittest; de consulent die dan registreert,
  #   staat hierboven.
  # - "Ziet af van aanvragen" en toch in de werkvoorraad (GC-157): gedrag van R-015 en R-027 samen; in de unittest.
  # - Iets anders toekennen dan aangevraagd en een pgb: buiten stap 8 (R-028, ADR-0037).
  # - Afwijzen omdat de inwoner niet meewerkt (GC-306) of in een andere gemeente woont (GC-307), en de vaste datums bij het uitstel (GC-309): in de
  #   unittests en de componenttests.
  # - De vaste datums bij een aanvulling, een stuk dat na het aanbieden komt en een tweede vraag (GC-316): in de unittests en de integratietests.
  # - Sluiten omdat er zes weken geen aanvraag kwam, op vaste dagen (GC-319), een dubbele zaak (GC-320) en de mail die na een overlijden niet weggaat
  #   (GC-321): in de unittests, de componenttests en de integratietests.
  # - Twee verzoeken tegelijk: in de `*-gelijktijdig`-tests (ADR-0033), niet in een specificatie.
