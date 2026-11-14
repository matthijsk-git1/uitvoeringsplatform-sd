# language: nl
# CONCEPT van Claude Code, 2026-11-14 (D1; docs/ontwerp/plan-werkplek-documenten.md). Ter goedkeuring door
#   Matthijs; daarna verplaatst naar tests/specificaties/ (zie README.md in deze map). Cucumber leest deze map niet.
# Bijgewerkt 2026-11-14 (avond): goedgekeurd door Matthijs ("Alles akkoord en doen"). "Ter goedkeuring" hierboven
#   is daarmee ingehaald. Wacht op het verplaatsen; dat doet Matthijs, en hij vervangt dan deze kopregels (README.md,
#   "Overnemen"). Daarna D2.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-018, R-020); ADR-0020, ADR-0030.
# Stap 6 van de walking skeleton. Eerst via de API; daarna via de werkplek en het portaal in de browser, wat daar
# niet kan in ALLEEN_VIA_DE_API, met reden (D2).
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
# dan staat er [Q].

Functionaliteit: Documenten bij een melding
  Als consulent wil ik documenten bij een melding bewaren en bewust delen met de inwoner, zodat de inwoner ziet wat
  voor het onderzoek van belang is en er niets per ongeluk in het portaal komt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En inwoner "Sam" woont in gemeente "Vlietdorp"
    En inwoner "Noor" woont in gemeente "Vlietdorp"
    # De instemming met berichten via het portaal is geen voorwaarde voor documenten: R-018 en R-020 noemen haar
    # niet. Dit is de bestaande stap waarmee Sam zich meldt; Sam heeft al ingestemd in andere tests en dat kan niet
    # terug (LES-0011), dus de stap past bij de echte toestand.
    En "Sam" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Sam" is toegewezen aan "Fatima"

  # --- Toevoegen en vrijgeven -------------------------------------------------------

  # R-018, R-005; GC-067 (toevoegen, niet zichtbaar, één auditregel); GC-068 (een niet-vrijgegeven document
  # ophalen wordt geweigerd). Dat het document ook niet in de lijst van het portaal staat: R-018, [Q] geen golden case.
  Scenario: De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven
    Als "Fatima" een offerte van een externe partij toevoegt aan de melding van "Sam"
    Dan staat de offerte bij de documenten van de melding, niet zichtbaar voor de inwoner
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de offerte heeft toegevoegd, met doel "onderzoek" en tijdstip
    En ziet "Sam" de offerte niet bij zijn melding in het portaal
    En kan "Sam" de offerte niet ophalen

  # R-018: de consulent geeft het één keer vrij; in het portaal haalt de cliënt het op, altijd als bijlage.
  # [Q] Geen golden case voor het ophalen na het vrijgeven.
  Scenario: Na het vrijgeven haalt de inwoner het document op
    Gegeven "Fatima" heeft een offerte toegevoegd aan de melding van "Sam"
    Als "Fatima" de offerte vrijgeeft
    Dan ziet "Sam" de offerte bij zijn melding in het portaal
    En haalt "Sam" de offerte op, met de inhoud die "Fatima" toevoegde

  # R-018: in het portaal ziet alleen de cliënt de vrijgegeven documenten; een ander krijgt een weigering met een
  # auditregel. GC-068 toetst dat voor een document dat niet is vrijgegeven. [Q] Geen golden case voor een andere
  # inwoner bij een vrijgegeven document.
  Scenario: Alleen de cliënt ziet een vrijgegeven document
    Gegeven "Fatima" heeft een offerte toegevoegd aan de melding van "Sam" en vrijgegeven
    Als "Noor" probeert de offerte bij de melding van "Sam" op te halen
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-018: één keer vrijgeven, daarna een weigering met een auditregel; intrekken bestaat nog niet.
  # [Q] Geen golden case.
  Scenario: Een document wordt maar één keer vrijgegeven
    Gegeven "Fatima" heeft een offerte toegevoegd aan de melding van "Sam" en vrijgegeven
    Als "Fatima" probeert de offerte nog eens vrij te geven
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-018: alleen PDF, JPEG of PNG, herkend aan de inhoud en niet aan de naam (eigen productregel [P]); een
  # invoerfout is een weigering met een auditregel. [Q] Geen golden case.
  Scenario: Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd
    Als "Fatima" probeert een tekstbestand toe te voegen aan de melding van "Sam"
    Dan wordt dat geweigerd, omdat alleen PDF, JPEG of PNG kan
    En is er geen document bijgekomen bij de melding van "Sam"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Toegang en audit -------------------------------------------------------------

  # R-018 (alleen de consulent aan wie de melding is toegewezen), T3, ADR-0020; zoals GC-049 voor de melding zelf.
  # [Q] Geen golden case voor de documenten.
  Scenario: Een andere consulent ziet de documenten bij een melding van een collega niet
    Gegeven "Fatima" heeft een offerte toegevoegd aan de melding van "Sam"
    Als "Daan" probeert de documenten bij de melding van "Sam" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-018 (de lijst schrijft een regel `raadplegen` per document), R-005. [Q] Geen golden case.
  Scenario: Elk document dat de consulent in de lijst ziet, staat in de audittrail
    Gegeven "Fatima" heeft een offerte en een medisch advies toegevoegd aan de melding van "Sam"
    Als "Fatima" de documenten bij de melding van "Sam" bekijkt
    Dan ziet zij de offerte en het medisch advies
    En staat in de audittrail van gemeente "Vlietdorp" voor beide documenten dat "Fatima" het heeft geraadpleegd, met doel "onderzoek"

  # --- Het persoonlijk plan ---------------------------------------------------------

  # R-020 (de consulent ziet het plan in de lijst van documenten, als persoonlijk plan van de inwoner). Verwant:
  # GC-037 (een plan na de zevende dag wordt aangenomen, R-VB3); dat toetst dit scenario niet. [Q] Geen golden case
  # voor het plan in de lijst van de consulent. [Q] Kan de portaal-driver het plan indienen zonder veel nieuw werk;
  # anders alleen via de API, met een reden (plan-werkplek-documenten.md, open punten).
  Scenario: Het persoonlijk plan van de inwoner staat bij de documenten van de consulent
    Als "Sam" een persoonlijk plan indient bij zijn melding
    Dan staat bij de documenten van de melding een persoonlijk plan van de inwoner
    En ziet "Sam" dat zijn persoonlijk plan is ontvangen
