# language: nl
# CONCEPT, opgesteld door Claude Code op 2026-10-27 (drift-check #134, punt 3).
# Inhoudelijk goedgekeurd door Matthijs op 2026-10-28 (herstelplan 3.2). Hij verplaatst het naar tests/specificaties/
# en vervangt deze drie regels door "Goedgekeurd door Matthijs, 2026-10-28". Overdragen (C-R06) bewust nog niet.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-010, R-022); ADR-0027.
#   Voorbeeld 4 in docs/ontwerp/flows-walking-skeleton.md.
# Kernhandeling (ADR-0006, aanvulling 2026-10-27). Eerst alleen via de API: de werkplek heeft nog geen
# scherm voor de teamleider (ALLEEN_VIA_DE_API, met reden).
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust.

Functionaliteit: Herverdelen van een melding
  Als teamleider wil ik een melding van mijn team bij een andere consulent leggen, met een reden,
  zodat het onderzoek doorloopt als een consulent afwezig of te zwaar belast is.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"

  # --- Herverdelen ------------------------------------------------------------------

  # R-010, R-022; GC-044
  Scenario: Een teamleider herverdeelt een melding met een reden
    Gegeven de peildatum is 2026-11-16
    En "Daan" is consulent in "Team Noord"
    En melding "M-1" van 2026-11-02 bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" melding "M-1" herverdeelt naar "Daan" met reden "te hoge belasting"
    Dan is melding "M-1" toegewezen aan "Daan"
    En heeft "Daan" een open taak voor de overdracht van melding "M-1"
    En is de uiterste datum van het onderzoek van melding "M-1" nog steeds 2026-12-14
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-1" heeft herverdeeld, met doel "werk verdelen" en tijdstip

  # --- Invoer -----------------------------------------------------------------------

  # R-010; GC-045
  Scenario: Herverdelen zonder reden kan niet
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" te herverdelen naar "Daan" zonder reden
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010; bij de reden "anders" is een toelichting verplicht (GC-044, toelichting)
  Scenario: Met de reden "anders" is een toelichting nodig
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" te herverdelen naar "Daan" met reden "anders" zonder toelichting
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Wie, en naar wie ---------------------------------------------------------------

  # R-010 (T3: alleen naar een consulent in het team waar de melding ligt); GC-046
  Scenario: Herverdelen naar een consulent buiten het team kan niet
    Gegeven "Daan" is consulent in "Team Zuid"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" te herverdelen naar "Daan" met reden "te hoge belasting"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-022: teamleider van dát team
  Scenario: Een teamleider kan een melding van een ander team niet herverdelen
    Gegeven "Daan" is consulent in "Team Zuid"
    En melding "M-5" bij "Team Zuid" is toegewezen aan "Daan"
    Als "Tara" probeert melding "M-5" te herverdelen naar "Fatima" met reden "afwezig"
    Dan wordt dat geweigerd
    En is melding "M-5" nog steeds toegewezen aan "Daan"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010, R-005: een consulent verdeelt geen werk
  Scenario: Een consulent kan een melding niet herverdelen
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Fatima" probeert melding "M-1" te herverdelen naar "Daan" met reden "te hoge belasting"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"
