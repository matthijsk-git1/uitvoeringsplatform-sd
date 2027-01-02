# language: nl
# Geschreven door Claude Code op 2027-01-02; de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-097, R-061, R-063 en R-072), met per regel de openbare bron; ADR-0050.
#   Concept-case: V-I39 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft haar nog niet bevestigd.
# De mensen: Kees is een gefingeerd persoon uit de testset van RvIG (B-030). Imke, Ivo en Daan zijn testgebruikers. De scan is een klein synthetisch bestand.
# Het team van Inkomen en de vermogensgrens zijn een testgegeven, zoals in bijzondere-bijstand-aanvragen.feature.
# Een brief van het kantoor van een advocaat, een inwoner met een ander BSN dan in de brief en een brief die twee keer wordt verstuurd, toetsen de unittests, de
#   componenttest en de integratietest.
# Via de browser (ADR-0006): het eerste scenario. De andere alleen via de API; de redenen staan in tests/scenarios.ts.

Functionaliteit: Bijzondere bijstand aanvragen op papier
  Wie geen DigiD heeft of liever een brief stuurt, kan ook bijzondere bijstand aanvragen. Een medewerker neemt de brief over. Wat er niet in
  staat, vult die niet zelf in: daar vraagt de gemeente de inwoner om.

  Achtergrond:
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En van "Kees" kwam gisteren een brief met een aanvraag voor bijzondere bijstand, zonder het vermogen en zonder rekeningnummer

  # R-097, R-061 en R-063; B-073 art. 41 lid 2 en 43 lid 1 [F]; B-007 art. 2:8, 4:1, 4:5, 4:13 en 4:15 [F]. V-I39, punten 1 tot en met 4.
  Scenario: Een aanvraag voor bijzondere bijstand op papier aannemen, en vragen wat erin ontbreekt
    Als "Ivo" die brief overneemt
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Dan ziet "Ivo" gisteren als dag van ontvangst van die aanvraag bijzondere bijstand, met de uiterste beslisdatum die daarbij hoort
    Als "Ivo" de inwoner vraagt om een opgave van het vermogen en van het rekeningnummer
    Dan ziet "Kees" bij de aanvraag bijzondere bijstand dat de gemeente op 2 stukken wacht
    En staat de vraag om stukken niet bij de berichten van "Kees", omdat die alleen berichten per post krijgt

  # R-097 en R-072; B-073 art. 65 en B-020 art. 5 lid 1 onder f [F].
  Scenario: Een consulent van de Wmo kan geen aanvraag voor bijzondere bijstand op papier aannemen
    Dan kan consulent "Daan" die brief met een aanvraag voor bijzondere bijstand niet overnemen

  # R-072, R-097 en R-024. V-I36 en V-I39.
  Scenario: De inwoner ziet dat een medewerker zijn brief over bijzondere bijstand overnam
    Gegeven "Kees" heeft al eens bekeken wie zijn gegevens zag
    En "Ivo" heeft die brief overgenomen
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn aanvraag bijzondere bijstand dat een consulent bijzondere bijstand vandaag iets vastlegde voor "een aanvraag voor bijzondere bijstand invoeren die op papier binnenkwam"
