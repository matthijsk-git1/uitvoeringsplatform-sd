# language: nl
# Goedgekeurd door Matthijs, 2026-12-08.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-011, R-013; R-017 voor de correctie); ADR-0015, ADR-0020,
#   ADR-0028. De code: de use case apps/api/src/wmo-melding/application/melding-inzien.ts (GET /meldingen/:id) en
#   onderzoekUitgevoerd in domain/verslag.ts. Getoetst in voorbereiden.test.ts (GC-052, GC-053), de unittests van
#   verslag.ts (GC-063, GC-064) en verstrekken.integratie.test.ts en correctie.integratie.test.ts (uitgevoerdOp).
# Geen kernhandeling uit ADR-0006. De werkplek toont de zaak met de hulpvraag en "Onderzoek uitgevoerd"
#   (ZaakScherm.tsx, W2).
# Voorstel voor de bouw: alle scenario's via de API en via de werkplek in de browser, met de DSL van
#   werkvoorraad.feature en verslag-en-correctie.feature. De zaak toont wat de stappen toetsen; een weigering geeft
#   "niet gevonden", zoals in "Een consulent kan een melding van een teamgenoot niet inzien".
# [Q] Voor de bouw, scenario 3 en 4: de API zet het tijdstip van verstrekken met de echte klok (ADR-0015), dus een
#   verstrekking op 2026-11-09 of 2026-11-10 kan alleen als testgegeven, zoals verstrekVerslagAlsTestgegeven en
#   vraagCorrectieAlsTestgegeven in tests/drivers/database/testgegevens-via-de-database.ts (een cliënt zonder BSN,
#   versie 1 met een vast tijdstip, zonder auditregel). Het tijdstip moet in Nederlandse tijd op die dag vallen (R-013,
#   zoals besluit B4), bijvoorbeeld 10:00 in de ochtend. Akkoord met zo'n testgegeven in een specificatie, of liever
#   alleen de unittests van GC-063 en GC-064?
# [Q] Voor de bouw, scenario 1 en 2: twee meldingen van dezelfde inwoner, een toegewezen aan Fatima en een afgeronde
#   aan Daan. Dat kan als testgegeven (Kees als cliënt koppelen aan meldingen uit wijsMeldingToe, met de status
#   afgerond), of door Kees twee keer te laten melden en de tweede af te ronden; afronden kan niet via de API. "En
#   afgerond" is dezelfde nieuwe stap als in overdragen.feature.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): een melding "van" een inwoner "met een hulpvraag" en "en
#   afgerond"; het verslag "is verstrekt op" een datum (testgegeven); een melding bekijken (het geslaagde bekijken;
#   "probeert … te bekijken" bestaat); de hulpvraag zien en niets van een andere melding; "het onderzoek is uitgevoerd
#   op … binnen/na de termijn", "nog niet uitgevoerd", "nog steeds uitgevoerd op de dag van het eerste verstrekken";
#   "de uiterste datum van het onderzoek is …" voor de consulent (de bestaande stap "nog steeds" in
#   herverdelen.stappen.ts leest de teamwerkvoorraad van de teamleider). De stap "staat in de audittrail dat …
#   geraadpleegd, met doel en tijdstip" bestaat; het bekijken zet het doel `onderzoek` in raadpleegdoel.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Een zaak voorbereiden
  Als consulent wil ik bij het voorbereiden van het gesprek de melding met de hulpvraag zien, en of het onderzoek is
  uitgevoerd en of dat binnen de termijn was, zodat ik weet waar ik sta zonder meer te zien dan mijn taak vraagt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En inwoner "Kees" woont in gemeente "Vlietdorp"

  # --- Alleen de eigen melding --------------------------------------------------------

  # R-011, R-005, T3; GC-052: de melding met de hulpvraag, niets van een andere melding van dezelfde inwoner, één
  # auditregel `raadplegen` met doel `onderzoek`. Voorstel: API en browser (werkplek, de zaak).
  Scenario: De consulent bereidt het gesprek voor met alleen de eigen melding
    Gegeven de peildatum is 2026-11-16
    En melding "M-1" van "Kees" met een hulpvraag is toegewezen aan "Fatima"
    En melding "M-2" van "Kees" is toegewezen aan "Daan" en afgerond
    Als "Fatima" melding "M-1" bekijkt
    Dan ziet zij de hulpvraag bij melding "M-1"
    En ziet zij niets van melding "M-2"
    En staat in de audittrail dat "Fatima" melding "M-1" heeft geraadpleegd, met doel en tijdstip

  # R-052; GC-245 (AUD-019, 2026-12-25): alleen de toegewezen consulent ziet van wie de zaak is; voor een ander is de zaak
  # er niet (GC-053 hieronder). Kees meldt zich zelf, dus de gemeente kent zijn naam. API en browser (werkplek, de zaak).
  Scenario: De consulent ziet op de eigen zaak van wie die is
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    Als "Fatima" de melding van "Kees" bekijkt
    Dan ziet zij op de zaak de naam en de geboortedatum van "Kees"

  # R-011, T3, ADR-0020; GC-053: dezelfde inwoner geeft geen toegang; een weigering met een auditregel
  # `raadplegen geweigerd`. Voorstel: API en browser (werkplek, het adres van de zaak; "niet gevonden").
  Scenario: Een eerdere melding van dezelfde inwoner is niet zichtbaar
    Gegeven melding "M-1" van "Kees" met een hulpvraag is toegewezen aan "Fatima"
    En melding "M-2" van "Kees" is toegewezen aan "Daan" en afgerond
    Als "Fatima" probeert melding "M-2" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Een mogelijke dubbele persoon --------------------------------------------------

  # R-006; GC-247 (AUD-076, akkoord van Matthijs op 2026-12-25): de consulent van de zaak ziet van de andere persoon alleen
  # wat gelijk is en wat niet, en legt met een vaste reden vast dat het iemand anders is. API en browser (werkplek, Mijn taken).
  Scenario: De consulent legt vast dat een mogelijke dubbele persoon iemand anders is
    Gegeven melding "M-1" van 2026-11-02 is toegewezen aan "Fatima"
    En de cliënt van melding "M-1" lijkt op iemand die de gemeente al kent, op een ander adres
    Als "Fatima" vastlegt dat de cliënt van melding "M-1" iemand anders is, omdat de gegevens verschillen
    Dan zag zij van de ander alleen dat de voornamen gelijk zijn en dat het adres verschilt
    En heeft "Fatima" geen open taak meer over een mogelijke dubbele persoon bij melding "M-1"

  # --- Is het onderzoek uitgevoerd ----------------------------------------------------

  # R-013, R-001; GC-063: verstrekt op de laatste dag van de termijn is binnen de termijn; de einddatum blijft.
  # Zie de [Q] in de kop over het testgegeven. Voorstel: API en browser (werkplek, de zaak).
  Scenario: Verstrekt op de laatste dag van de termijn is binnen de termijn
    Gegeven de peildatum is 2026-11-16
    En melding "M-1" van 2026-09-28 is toegewezen aan "Fatima"
    En het verslag van melding "M-1" is verstrekt op 2026-11-09
    Als "Fatima" melding "M-1" bekijkt
    Dan ziet zij dat het onderzoek is uitgevoerd op 2026-11-09, binnen de termijn
    En is de uiterste datum van het onderzoek van melding "M-1" 2026-11-09

  # R-013, R-001; GC-064: een dag na de termijn is na de termijn; een concept dat eerder klaarstond, telt niet (dat
  # toetst de unittest; een concept zonder verstrekking verandert hier niets aan de uitkomst). Zie de [Q] in de kop.
  # Voorstel: API en browser (werkplek, de zaak).
  Scenario: Verstrekt een dag na de termijn is na de termijn
    Gegeven de peildatum is 2026-11-16
    En melding "M-1" van 2026-09-28 is toegewezen aan "Fatima"
    En het verslag van melding "M-1" is verstrekt op 2026-11-10
    Als "Fatima" melding "M-1" bekijkt
    Dan ziet zij dat het onderzoek is uitgevoerd op 2026-11-10, na de termijn
    En is de uiterste datum van het onderzoek van melding "M-1" 2026-11-09

  # R-013 (uitgevoerd is het tijdstip van de eerste verstrekte versie; zonder verstrekking niet uitgevoerd). Een
  # concept telt niet (GC-064, toelichting). [Q] Geen golden case voor "nog niet uitgevoerd"; voorbereiden.test.ts
  # toetst het bij GC-052. Voorstel: API en browser (werkplek, de zaak).
  Scenario: Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    Als "Fatima" de melding van "Kees" bekijkt
    Dan ziet zij dat het onderzoek nog niet is uitgevoerd

  # R-013, R-017 (een latere correctie verandert de dag van uitvoeren niet); GC-059. Zonder vaste datum: verstrekken
  # gaat hier via de API, met de echte klok, en de stap vergelijkt met de dag van de eerste verstrekking (keuze B in
  # README.md). Voorstel: API en browser (werkplek, de zaak).
  Scenario: Een correctie verandert niet wanneer het onderzoek is uitgevoerd
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft het verslag verstrekt
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie verwerkt in een onderwerp
    Als "Fatima" de melding van "Kees" bekijkt
    Dan ziet zij dat het onderzoek is uitgevoerd op de dag van het eerste verstrekken

  # --- Niet opgenomen -----------------------------------------------------------------
  # - R-013, "binnen de termijn onbekend als de einddatum niet te bepalen is" (bijvoorbeeld een meldingsdatum na de
  #   laatste bekende feestdagen): gebouwd en getoetst in de unittests; een scenario vraagt een melding ver in de
  #   toekomst en een verstrekking als testgegeven. Klein gehouden.
  # - R-013, [Q] in regels.md: de termijnstatus in de werkvoorraad houdt nog geen rekening met een uitgevoerd onderzoek
  #   (R-002). Geen scenario.
  # - R-011, "de hulpvraag wordt pas gelezen als de toegang klopt": intern gedrag, niet zichtbaar voor een actor;
  #   voorbereiden.test.ts toetst het.
  # - Eerdere meldingen bewust raadplegen (I-009, GC-053 toelichting): niet gebouwd.
