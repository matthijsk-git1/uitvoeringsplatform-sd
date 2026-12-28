# language: nl
# Geschreven door Claude Code op 2026-12-26 (stap I4 van docs/ontwerp/plan-bijzondere-bijstand.md); de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-060 tot en met R-062 en R-072), met per regel de openbare bron; ADR-0047 en ADR-0050.
#   Concept-cases: V-I1, V-I16 en V-I25 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft ze nog niet bevestigd.
# De mensen: Kees en Karel zijn gefingeerde personen uit de testset van RvIG (B-030). Het rekeningnummer is het voorbeeld uit het register van
#   IBAN's (B-104).
# Het team en de vermogensgrens voor vandaag zijn een testgegeven: de landelijke bedragen beginnen op 1 januari 2027.
# Via de browser (ADR-0006): de eerste twee scenario's. De andere alleen via de API; de redenen staan in tests/scenarios.ts.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen aanvraag.

Functionaliteit: Bijzondere bijstand aanvragen voor de eigen bijdrage
  Een inwoner krijgt een advocaat met een toevoeging en vraagt bijzondere bijstand aan voor de eigen bijdrage. Het
  portaal zegt wanneer de gemeente uiterlijk beslist, en wijst niemand af.

  Achtergrond:
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Karel" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan

  # R-060, R-061; B-007 art. 4:13 [F]. V-I1.
  Scenario: Een inwoner vraagt bijzondere bijstand aan
    Als "Kees" bijzondere bijstand aanvraagt met berichten via het portaal
    Dan noemt de bevestiging voor "Kees" vandaag als dag van ontvangst en de uiterste beslisdatum
    En staat de aanvraag bijzondere bijstand bij de zaken van "Kees"
    En vindt "Kees" de ontvangstbevestiging van die aanvraag bij de berichten

  # R-060; B-090 r.o. 4.4.2 [F]. V-I25.
  Scenario: Het besluit van de Raad voor Rechtsbijstand komt later
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd zonder het besluit van de Raad
    Als "Kees" het besluit van de Raad bij die aanvraag toevoegt
    Dan staat het besluit van de Raad bij die aanvraag van "Kees"

  # R-062; B-073 art. 3 lid 3, 11 lid 4 en 43 lid 2 [F]. V-I16.
  Scenario: Wie samenwoont, krijgt geen afwijzing maar een medewerker
    Als "Kees" bijzondere bijstand aanvraagt en met een partner woont
    Dan zegt de bevestiging voor "Kees" dat een medewerker de aanvraag behandelt
    En staat de aanvraag bijzondere bijstand bij de zaken van "Kees"

  # R-072; B-020 art. 32 [F].
  Scenario: Een andere inwoner kan de aanvraag bijzondere bijstand niet openen
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd zonder het besluit van de Raad
    Als "Karel" die aanvraag bijzondere bijstand probeert te openen
    Dan krijgt "Karel" hetzelfde antwoord als bij een aanvraag bijzondere bijstand die niet bestaat
    En staat in de audittrail van gemeente "Vlietdorp" dat "Karel" de aanvraag bijzondere bijstand niet mocht openen
