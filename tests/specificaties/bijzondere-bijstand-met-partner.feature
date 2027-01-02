# language: nl
# Geschreven door Claude Code op 2027-01-02; de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-098, R-099, R-062 en R-063), met per regel de openbare bron; ADR-0056.
#   Concept-case: V-I40 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft haar nog niet bevestigd.
# De mensen: Marieke en Karel zijn gefingeerde personen uit de testset van RvIG (B-030). Dat ze een stel zijn, is verzonnen; in de testset horen ze niet bij elkaar. Ze vragen
#   nergens anders in deze specificaties alleen bijzondere bijstand aan: een draagkrachtperiode van één van hen zou dit stel buiten de route zetten (R-099).
# De bedragen: samen 2.400 euro inkomen. Dat ligt onder wat voor een stel vrij blijft, en boven wat voor een alleenstaande vrij blijft. Het team, de ondertekening en het beleid
#   van de gemeente zijn een testgegeven. De landelijke bedragen ook, als er voor vandaag geen zijn.
# Een partner die buiten de leeftijd valt, een andere draagkrachtperiode, een antwoord na het besluit en het aanvragen door de ander toetsen de unittests en de integratietest.
# Alleen via de API (ADR-0006): de schermen om een partner op te geven en te antwoorden komen in de volgende stap. De redenen staan in tests/scenarios.ts.

Functionaliteit: Bijzondere bijstand aanvragen met een partner
  Wie met een partner woont, vraagt bijzondere bijstand samen aan. De een vraagt aan en de ander zegt zelf of die het daarmee eens is. De gemeente
  kijkt naar wat ze samen hebben.

  Achtergrond:
    Gegeven inwoner "Marieke" woont in gemeente "Vlietdorp"
    En inwoner "Karel" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft vastgelegd hoe zij bijzondere bijstand berekent
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En besluitvormer "Ines" werkt voor gemeente "Vlietdorp"

  # R-098 en R-099; B-073 art. 43 lid 2, 21 onder b, 31, 32 en 34 [F]. V-I40, punten 1 tot en met 4.
  Scenario: Bijzondere bijstand voor een stel, nadat de partner toestemming gaf
    Gegeven "Marieke" heeft bijzondere bijstand aangevraagd met "Karel" als partner en samen 2400 euro inkomen
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Ivo" een eigen bijdrage van 196 euro overneemt en alle vragen van de beoordeling met ja beantwoordt
    Dan kan "Ivo" de bijzondere bijstand nog niet berekenen, omdat de partner niet heeft geantwoord
    Als "Karel" toestemming geeft voor die aanvraag bijzondere bijstand
    En "Ivo" de bijzondere bijstand berekent
    Dan komt de berekening uit op 196 euro bijzondere bijstand
    Als "Ivo" die toekenning van bijzondere bijstand aanbiedt
    En "Ines" dat besluit over bijzondere bijstand vaststelt
    Dan leest "Marieke" dat de gemeente 196 euro bijzondere bijstand toekent, met de motivering en de berekening
    En staat in die berekening voor "Marieke" het inkomen van haar en haar partner samen

  # R-098 en R-062; B-073 art. 43 lid 3 [F]. V-I40, punt 7.
  Scenario: De partner geeft geen toestemming voor de aanvraag bijzondere bijstand
    Gegeven "Marieke" heeft bijzondere bijstand aangevraagd met "Karel" als partner en samen 2400 euro inkomen
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Karel" geen toestemming geeft voor die aanvraag bijzondere bijstand
    Dan ziet "Ivo" dat een medewerker die aanvraag buiten het systeem behandelt, omdat de partner niet instemt
    En ziet "Marieke" bij de aanvraag bijzondere bijstand nog geen besluit

  # R-098 en R-072; B-073 art. 43 lid 2 en 65 [F]. V-I40, punt 3.
  Scenario: De aanvrager kan niet voor de partner toestemming geven
    Gegeven "Marieke" heeft bijzondere bijstand aangevraagd met "Karel" als partner en samen 2400 euro inkomen
    Als "Marieke" zelf toestemming probeert te geven voor die aanvraag bijzondere bijstand
    Dan krijgt "Marieke" hetzelfde antwoord als bij toestemming voor een aanvraag bijzondere bijstand die niet bestaat
    En staat in de audittrail van gemeente "Vlietdorp" dat "Marieke" geen toestemming mocht geven voor die aanvraag

  # R-098; B-020 art. 5 lid 1 onder c [F].
  Scenario: De gegevens van de partner kloppen niet
    Als "Marieke" bijzondere bijstand probeert aan te vragen met een verkeerde geboortedatum van "Karel"
    Dan hoort "Marieke" alleen dat de gegevens van de partner niet bij elkaar horen, en is er niets aangevraagd

  # R-098 en R-062.
  Scenario: Bij een rechtszaak tussen partners krijgt de partner niets te zien van de aanvraag bijzondere bijstand
    Gegeven "Marieke" heeft bijzondere bijstand aangevraagd, en gezegd dat de rechtszaak tussen haar en haar partner is
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Dan ziet "Ivo" dat een medewerker die aanvraag buiten het systeem behandelt, omdat de rechtszaak tussen de partners is
    Als "Karel" toestemming probeert te geven voor die aanvraag bijzondere bijstand
    Dan krijgt "Karel" hetzelfde antwoord als bij toestemming voor een aanvraag bijzondere bijstand die niet bestaat

  # R-098, R-097 en R-063; B-073 art. 43 lid 2 en B-007 art. 4:5 en 4:15 [F].
  Scenario: In een brief over bijzondere bijstand ontbreekt de handtekening van de partner
    Gegeven van "Marieke" kwam gisteren een brief met een aanvraag voor bijzondere bijstand, met "Karel" als partner die niet meetekende
    En "Ivo" heeft die brief overgenomen
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Ivo" de inwoner vraagt om een opgave van het vermogen en om de toestemming van de partner
    Dan ziet "Marieke" bij de aanvraag bijzondere bijstand dat de gemeente op 2 stukken wacht
    Als "Ivo" vastlegt dat de partner op papier toestemming gaf
    Dan ziet "Ivo" dat de toestemming van de partner er is en de opgave van het vermogen nog niet
