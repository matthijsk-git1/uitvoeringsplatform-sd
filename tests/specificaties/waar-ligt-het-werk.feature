# language: nl
# Opgesteld door Claude Code, 2026-12-30; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: productkeuze, geen wettelijke bron. R-083 in docs/context/wmo-melding/regels.md en ADR-0053; akkoord van Matthijs op
#   het voorstel, 2026-12-30.
# Hoelang een zaak in haar stap ligt, rekenen de golden cases GC-292 tot en met GC-295 uit. Hier staat wat de teamleider ziet en
# wie het niet mag zien.

Functionaliteit: Waar ligt het werk
  Als teamleider wil ik zien in welke stap het werk van mijn team ligt en hoelang al,
  zodat ik help waar het blijft liggen. Ik zie nooit cijfers per consulent.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En teamleider "Hanna" werkt voor gemeente "Heuvelstad"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"
    En "Daan" is consulent in "Team Noord"
    En de peildatum is 2026-11-16
    En melding "M-1" van 2026-11-02 bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-2" van 2026-10-12 bij "Team Noord" is toegewezen aan "Daan"
    En melding "M-3" van 2026-11-13 bij "Team Noord" is aan niemand toegewezen
    En melding "M-5" van 2026-10-05 bij "Team Zuid" is aan niemand toegewezen

  # --- Wat een teamleider ziet ---------------------------------------------------

  # R-083
  Scenario: Een teamleider ziet per stap hoeveel zaken er liggen en hoelang de langst wachtende
    Als "Tara" bekijkt waar het werk van "Team Noord" ligt
    Dan liggen er 2 zaken in de stap "Onderzoek", de langst wachtende al 35 dagen
    En ligt er 1 zaak in de stap "Toewijzen", de langst wachtende al 3 dagen
    En ligt er niets in de stap "Besluit voorbereiden"

  # R-083
  Scenario: In een stap staat de langst wachtende zaak bovenaan, zonder de naam van de consulent
    Als "Tara" de zaken van "Team Noord" in de stap "Onderzoek" bekijkt
    Dan ziet zij in deze volgorde zaak "M-2" van 35 dagen en zaak "M-1" van 14 dagen
    En staat er niet bij welke consulent de zaak heeft

  # R-083, ADR-0053
  Scenario: Wie aantallen bekijkt, raadpleegt het team en geen zaak
    Als "Tara" bekijkt waar het werk van "Team Noord" ligt
    Dan staat in de audittrail dat "Tara" de stappen van "Team Noord" bekeek
    En staat er niets in de audittrail over "Tara" bij melding "M-1"

  # R-083, ADR-0053
  Scenario: Wie een stap opent, raadpleegt elke zaak die erin ligt
    Als "Tara" de zaken van "Team Noord" in de stap "Onderzoek" bekijkt
    Dan staat in de audittrail dat "Tara" melding "M-1" heeft geraadpleegd, met doel en tijdstip
    En staat in de audittrail dat "Tara" melding "M-2" heeft geraadpleegd, met doel en tijdstip
    En staat er niets in de audittrail over "Tara" bij melding "M-3"

  # --- Wie het niet ziet ---------------------------------------------------------

  # R-083, R-022
  Scenario: Een teamleider ziet niet waar het werk van een ander team ligt
    Als "Tara" probeert de zaken van "Team Zuid" in de stap "Toewijzen" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-083, R-022
  Scenario: Een teamleider ziet niet waar het werk van een andere gemeente ligt
    Als "Hanna" probeert de zaken van "Team Noord" in de stap "Onderzoek" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"

  # R-083
  Scenario: Een consulent ziet niet waar het werk van het team ligt
    Als "Fatima" probeert de zaken van "Team Noord" in de stap "Onderzoek" te bekijken
    Dan wordt dat geweigerd
