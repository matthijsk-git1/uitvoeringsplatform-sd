# language: nl
# Geschreven door Claude Code op 2026-12-26 (stap I6 van docs/ontwerp/plan-bijzondere-bijstand.md); de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-063 en R-068), met per regel de openbare bron; ADR-0047 en ADR-0050.
#   Concept-cases: V-I1 en V-I28 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft ze nog niet bevestigd.
# De mensen: Kees is een gefingeerd persoon uit de testset van RvIG (B-030). Imke, Ivo en Ines zijn testgebruikers.
# Het team, de ondertekening en de vermogensgrens voor vandaag zijn een testgegeven, zoals in bijzondere-bijstand-aanvragen.feature.
# Elk inhoudelijk besluit hier is een afwijzing om de kosten: die vraagt geen berekening. De rekenregels gelden vanaf 1 januari 2027 en de API leest de echte
#   klok (ADR-0015); een toekenning toetsen tot dan de unittests, de integratietests en de componenttests.
# Via de browser (ADR-0006): het eerste scenario. De andere alleen via de API; de redenen staan in tests/scenarios.ts.

Functionaliteit: Besluiten over bijzondere bijstand
  De consulent bereidt het besluit voor en een ander stelt het vast. De inwoner leest wat de gemeente besluit, waarom, en
  tot wanneer bezwaar kan.

  Achtergrond:
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En besluitvormer "Ines" werkt voor gemeente "Vlietdorp"

  # R-068; B-007 art. 3:41, 3:45, 3:46, 6:7 en 6:8 [F]; B-080 r.o. 4.2 [F]: eerst de vraag of de kosten zich voordoen. V-I1.
  Scenario: Een besluit over bijzondere bijstand vaststellen en bekendmaken
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Ivo" een afwijzing aanbiedt omdat er geen eigen bijdrage is
    En "Ines" dat besluit over bijzondere bijstand vaststelt
    Dan leest "Kees" bij de aanvraag bijzondere bijstand de afwijzing en de reden
    En is de laatste dag voor bezwaar tegen dat besluit voor "Kees" zes weken na vandaag
    En vindt "Kees" dat besluit met dezelfde laatste dag bij de berichten

  # R-068; B-007 art. 2:8 en 3:41 lid 1 [F]: zonder instemming per post, en pas de verzending maakt het besluit bekend.
  Scenario: Een besluit over bijzondere bijstand per post
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd zonder het besluit van de Raad
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En "Ivo" heeft een afwijzing aangeboden omdat er geen eigen bijdrage is
    En "Ines" heeft dat besluit over bijzondere bijstand vastgesteld
    Dan ziet "Kees" bij de aanvraag bijzondere bijstand nog geen besluit
    Als "Ivo" vastlegt dat de brief met dat besluit vandaag op de post ging
    Dan leest "Kees" bij de aanvraag bijzondere bijstand de afwijzing en de reden

  # R-068 [P]: de besluitvormer kan het voorstel terugsturen, en de consulent leest waarom.
  Scenario: Een voorstel voor bijzondere bijstand terugsturen naar de consulent
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En "Ivo" heeft een afwijzing aangeboden omdat er geen eigen bijdrage is
    Als "Ines" dat voorstel voor bijzondere bijstand terugstuurt
    Dan leest "Ivo" waarom het voorstel voor bijzondere bijstand terugkwam
    En ziet "Kees" bij de aanvraag bijzondere bijstand nog geen besluit

  # R-063 en R-068; B-007 art. 4:5 lid 1 onder c en lid 4 [F]: er is een termijn gegeven om aan te vullen, en die is voorbij. V-I28.
  # De vraag om het stuk is een testgegeven: de laatste dag om aan te vullen ligt altijd na de dag van de vraag.
  Scenario: Een aanvraag voor bijzondere bijstand niet behandelen omdat een stuk uitbleef
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En gemeente "Vlietdorp" vroeg bij die aanvraag bijzondere bijstand om een bewijs van inkomen, en de termijn is voorbij
    Als "Ivo" voorstelt die aanvraag bijzondere bijstand niet te behandelen
    En "Ines" dat besluit over bijzondere bijstand vaststelt
    Dan leest "Kees" dat de gemeente de aanvraag bijzondere bijstand niet behandelt, en dat het bewijs van inkomen ontbreekt
    En is de laatste dag voor bezwaar tegen dat besluit voor "Kees" zes weken na vandaag

  # R-068 en R-072 [P]: wie het besluit voorbereidt, stelt het niet vast.
  Scenario: De consulent stelt het eigen voorstel voor bijzondere bijstand niet vast
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En "Ivo" heeft een afwijzing aangeboden omdat er geen eigen bijdrage is
    Als "Ivo" dat besluit over bijzondere bijstand probeert vast te stellen
    Dan krijgt "Ivo" hetzelfde antwoord als bij een besluit over bijzondere bijstand dat niet bestaat
    En ziet "Kees" bij de aanvraag bijzondere bijstand nog geen besluit
