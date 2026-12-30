# language: nl
# Geschreven door Claude Code op 2026-12-26 (stap I5 van docs/ontwerp/plan-bijzondere-bijstand.md); de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-061, R-063, R-072 en, sinds 2026-12-30, R-085), met per regel de openbare bron; ADR-0050.
#   Concept-cases: V-I14 en V-I25 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft ze nog niet bevestigd.
# De mensen: Kees is een gefingeerd persoon uit de testset van RvIG (B-030). Imke, Ivo en Daan zijn testgebruikers.
# Het team van Inkomen en de vermogensgrens voor vandaag zijn een testgegeven, zoals in bijzondere-bijstand-aanvragen.feature.
# Rekenen staat hier niet: de rekenregels gelden vanaf 1 januari 2027 en de API leest de echte klok (ADR-0015). Een scenario kan pas
#   daarna. Tot dan toetsen de unittests van de rekenregels, de integratietests en de componenttests het.
# Via de browser (ADR-0006): het eerste scenario. De andere alleen via de API; de redenen staan in tests/scenarios.ts.

Functionaliteit: Een aanvraag voor bijzondere bijstand behandelen
  De consulent bij wie de aanvraag ligt, vraagt de inwoner één keer om wat er ontbreekt. Wie niet bij Inkomen werkt, ziet
  niets van de aanvraag.

  Achtergrond:
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt

  # R-061, R-063; B-007 art. 4:5 lid 1 en 4:15 lid 1 [F]. V-I25.
  Scenario: De gemeente vraagt om stukken die ontbreken
    Als "Ivo" de inwoner om het besluit van de Raad en een bewijs van inkomen vraagt
    Dan ziet "Kees" bij de aanvraag bijzondere bijstand dat de gemeente op 2 stukken wacht
    En vindt "Kees" de vraag om stukken met dezelfde laatste dag bij de berichten

  # R-063; B-007 art. 4:15 lid 1 [F].
  Scenario: Een gevraagd stuk dat de inwoner stuurt, is er meteen voor de consulent
    Gegeven "Ivo" heeft de inwoner om het besluit van de Raad en een bewijs van inkomen gevraagd
    Als "Kees" het besluit van de Raad bij die aanvraag toevoegt
    Dan ziet "Ivo" dat het besluit van de Raad er is en het bewijs van inkomen nog niet

  # R-072; B-073 art. 65 en B-020 art. 5 lid 1 onder f [F]. V-I14.
  Scenario: Een consulent van de Wmo ziet niets van de aanvraag bijzondere bijstand
    Als consulent "Daan" van de Wmo die aanvraag bijzondere bijstand probeert te openen
    Dan krijgt consulent "Daan" hetzelfde antwoord als bij een aanvraag bijzondere bijstand die niet bestaat

  # R-085 [P]; ADR-0053. V-I37.
  Scenario: De teamleider van Inkomen ziet dat een aanvraag op de inwoner wacht
    Als "Ivo" de inwoner om het besluit van de Raad en een bewijs van inkomen vraagt
    Dan ziet teamleider "Imke" die aanvraag bijzondere bijstand in de stap "Stukken aanleveren", zonder de naam van "Ivo"
    En ziet teamleider "Imke" die aanvraag bijzondere bijstand niet in de stap "Besluit voorbereiden"

  # R-085 [P]; ADR-0053.
  Scenario: Een consulent van Inkomen ziet niet waar het werk van het team ligt
    Dan krijgt "Ivo" niet te zien waar het werk van het team van Inkomen ligt
