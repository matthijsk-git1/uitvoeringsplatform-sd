# language: nl
# Geschreven door Claude Code op 2026-12-28 (het vernietigen van dossiers bijzondere bijstand, deel 4 van 4); de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-071 en R-073), met daarin B-022 art. 5.3 en B-052 (8.2) [F]; ADR-0041, aanvulling 2026-12-27. Het voorstel kreeg
#   op 2026-12-27 het akkoord van Matthijs.
#   Op 2026-12-28 kwam het overzicht van uitgezonderde dossiers erbij, met het akkoord van Matthijs van die dag.
#   Concept-cases: V-I31, V-I32 en V-I35 in docs/context/inkomen/wacht-op-plan/. Een archivaris en een jurist hebben ze nog niet bevestigd.
# De mensen: Imke en Ivo zijn testgebruikers. De inwoner van het oude dossier is verzonnen en heeft geen BSN.
# Vijf jaar wachten kan een test niet. Het dossier is een testgegeven via de database, met alle datums zes jaar terug: een afwijzing om de kosten, want die
#   vraagt geen berekening en geen betaling. De lijst en het vernietigen lezen de echte klok (ADR-0015).
# Vernietigen is een beheercommando, geen route. Het draait hier alleen voor het dossier van het eigen scenario (LES-0011). Het dossier met een betaling, een
#   berekening en documenten vernietigen de integratietests en pnpm cluster:oefen-herstel.
# Via de browser (ADR-0006): het eerste scenario en dat van uitzonderen. De andere alleen via de API; de redenen staan in tests/scenarios.ts.

Functionaliteit: Dossiers bijzondere bijstand vernietigen
  Is de bewaartermijn voorbij, dan beoordeelt de teamleider of een dossier weg mag. Beheer vernietigt alleen wat akkoord
  heeft, en er blijft een verklaring.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En het team van Inkomen van gemeente "Vlietdorp" heeft een afgewezen aanvraag voor bijzondere bijstand die zes jaar geleden is gesloten

  # R-073; B-022 art. 5.3 [F]; het nagaan van bezwaar en beroep [P] (A4). V-I31.
  Scenario: De teamleider van Inkomen geeft akkoord op het vernietigen van een dossier
    Dan staat dat dossier bij "Imke" op de vernietigingslijst met "wacht op controle"
    Als "Imke" nagaat dat er geen bezwaar loopt en akkoord geeft op het vernietigen van dat dossier
    Dan staat dat dossier bij "Imke" op de vernietigingslijst met "akkoord"
    En bestaat dat dossier nog in gemeente "Vlietdorp"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Imke" akkoord gaf op het vernietigen van dat dossier, met doel "bewaartermijn inkomen bewaken"

  # R-073 [P] (A4): het systeem weet niet of er bezwaar loopt, dus zegt de teamleider het erbij. V-I31.
  Scenario: Geen akkoord op het vernietigen zonder na te gaan of er bezwaar loopt
    Dan krijgt "Imke" geen akkoord vastgelegd zonder na te gaan of er bezwaar loopt
    En staat dat dossier bij "Imke" op de vernietigingslijst met "wacht op controle"

  # R-073 [P]; B-020 art. 5 lid 1 onder e [F]: niet langer bewaren dan nodig, dus een laatste dag en een reden. V-I31 en V-I35.
  Scenario: De teamleider van Inkomen zondert een dossier uit en kiest daarna een andere laatste dag
    Als "Imke" dat dossier uitzondert van vernietigen tot en met "2099-06-30" met de reden "Er loopt een klacht"
    Dan staat dat dossier bij "Imke" niet meer op de vernietigingslijst
    En staat dat dossier bij "Imke" als uitgezonderd tot en met "2099-06-30" met de reden "Er loopt een klacht"
    Als "Imke" voor dat uitgezonderde dossier "2099-04-30" als laatste dag kiest met de reden "De klacht is bijna klaar"
    Dan staat dat dossier bij "Imke" als uitgezonderd tot en met "2099-04-30" met de reden "De klacht is bijna klaar"

  # R-072 en R-073; ADR-0050 [P]: alleen de teamleider beoordeelt.
  Scenario: Een consulent van Inkomen krijgt de vernietigingslijst niet
    Dan krijgt "Ivo" de vernietigingslijst van bijzondere bijstand niet

  # R-073; B-022 art. 5.3 [F]: niets gaat weg zonder akkoord, en van wat weggaat blijft een verklaring. V-I32.
  Scenario: Een dossier bijzondere bijstand gaat pas weg met een akkoord
    Als beheer het vernietigen uitvoert voor dat dossier in gemeente "Vlietdorp"
    Dan laat het vernietigen dat dossier staan om "geen akkoord"
    En bestaat dat dossier nog in gemeente "Vlietdorp"
    Als "Imke" nagaat dat er geen bezwaar loopt en akkoord geeft op het vernietigen van dat dossier
    En beheer het vernietigen uitvoert voor dat dossier in gemeente "Vlietdorp"
    Dan is er van dat dossier in gemeente "Vlietdorp" alleen nog een verklaring, met de categorie "8.2" en het akkoord van "Imke"
    En staat dat dossier bij "Imke" niet meer op de vernietigingslijst
