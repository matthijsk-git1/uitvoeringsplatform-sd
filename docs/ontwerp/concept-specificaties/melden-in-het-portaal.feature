# language: nl
# CONCEPT, opgesteld door Claude Code op 2026-10-27 (drift-check #134, punt 3). Nog niet goedgekeurd.
# Na goedkeuring door Matthijs naar tests/specificaties/, met "Goedgekeurd door Matthijs, <datum>".
# Bron: docs/context/wmo-melding/regels.md (R-001, R-007, R-008, R-021; R-VB1 in besluiten-briefing-b.md);
#   ADR-0026. Voorbeelden 11, 13, 14 en 15 in docs/ontwerp/flows-walking-skeleton.md.
# Kernhandeling (ADR-0006, aanvulling 2026-10-27): via de API en via het portaal in de browser.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust.

Functionaliteit: Melden in het portaal
  Als inwoner wil ik mij in het portaal melden met mijn hulpvraag, en meteen zien tot wanneer
  de gemeente onderzoekt en wat ik zelf kan doen, zodat ik weet waar ik aan toe ben.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Sam" woont in gemeente "Vlietdorp"
    En inwoner "Noor" woont in gemeente "Vlietdorp"
    En inwoner "Lotte" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"

  # --- De ontvangstbevestiging -----------------------------------------------------

  # R-001, R-008, R-VB1; het einde van het onderzoek en van de plangelegenheid schuift van zaterdag
  # naar maandag (GC-002, GC-028). [Q] De API heeft geen testklok: zie de README bij dit concept.
  Scenario: De bevestiging noemt de uiterste datums en de cliëntondersteuning
    Gegeven het is zaterdag 7 november 2026
    Als "Sam" zich meldt voor zichzelf
    Dan noemt de ontvangstbevestiging 7 november 2026 als meldingsdatum
    En noemt de bevestiging 21 december 2026 als uiterste datum van het onderzoek
    En noemt de bevestiging dat een persoonlijk plan in elk geval tot en met 16 november 2026 kan
    En noemt de bevestiging de gratis cliëntondersteuning, ook voor de mantelzorger

  # R-021, R-VB1; Awb art. 2:8: een bericht in het portaal alleen met instemming (GC-051)
  Scenario: Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten
    Als "Sam" zich meldt voor zichzelf en instemt met berichten via het portaal
    Dan staat de ontvangstbevestiging bij de berichten van "Sam"

  # R-021; Awb art. 2:8
  Scenario: Wie niet instemt met berichten via het portaal, krijgt de bevestiging niet als bericht
    Als "Noor" zich meldt voor zichzelf zonder in te stemmen met berichten via het portaal
    Dan ziet "Noor" de ontvangstbevestiging na het melden
    En staat er geen bericht bij de berichten van "Noor"

  # --- De eigen zaken ---------------------------------------------------------------

  # R-007; R-004 voor de status
  Scenario: Een nieuwe melding staat bij de eigen zaken, met status en uiterste datum
    Als "Sam" zich meldt voor zichzelf
    Dan staat de melding bij de zaken van "Sam" met de status "nieuw"
    En met de uiterste datum van het onderzoek uit de bevestiging

  # R-007 (P3: alleen meldingen waarin de inwoner cliënt is)
  Scenario: Een inwoner ziet alleen de eigen meldingen
    Gegeven "Sam" heeft zich gemeld
    En "Noor" heeft zich gemeld
    Als "Sam" de eigen zaken bekijkt
    Dan ziet "Sam" de eigen melding
    En ziet "Sam" de melding van "Noor" niet

  # R-005, R-007: elke raadpleging en wijziging staat in de audittrail, met doel
  Scenario: Het melden staat in de audittrail, met doel en tijdstip
    Als "Sam" zich meldt voor zichzelf
    Dan staat in de audittrail van gemeente "Vlietdorp" dat "Sam" een melding heeft ingediend, met doel "melden" en tijdstip

  # --- Weigeren ---------------------------------------------------------------------

  # ADR-0003, ADR-0012: geen pad naar de database van een andere gemeente; een weigering is 404 met een auditregel
  Scenario: Een inwoner van een andere gemeente ziet een melding niet, ook niet met het nummer
    Gegeven "Sam" heeft zich gemeld
    Als "Lotte" probeert de melding van "Sam" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"

  # ADR-0026: het portaal is alleen voor inwoners
  Scenario: Een medewerker kan zich niet melden in het portaal
    Als "Fatima" probeert zich te melden in het portaal
    Dan wordt dat geweigerd
