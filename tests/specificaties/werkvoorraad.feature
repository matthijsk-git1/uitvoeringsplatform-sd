# language: nl
# Goedgekeurd door Matthijs, 2026-10-16. Alleen door een mens te wijzigen.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-002, R-003)

Functionaliteit: Werkvoorraad Wmo-meldingen
  Als consulent wil ik zien welke meldingen aan mij zijn toegewezen en hoeveel tijd er
  nog is tot het einde van de onderzoekstermijn, zodat ik geen wettelijke termijn mis.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"

  Scenario: Een consulent ziet alleen de meldingen die aan haar zijn toegewezen
    Gegeven melding "M-1" bij gemeente "Vlietdorp" is toegewezen aan "Fatima"
    En melding "M-2" bij gemeente "Vlietdorp" is toegewezen aan "Daan"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan ziet zij melding "M-1"
    En ziet zij melding "M-2" niet

  Scenario: Meldingen staan op volgorde van de onderzoekstermijn
    Gegeven de peildatum is 2026-11-16
    En melding "M-1" van 2026-11-02 is toegewezen aan "Fatima"
    En melding "M-3" van 2026-10-12 is toegewezen aan "Fatima"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan staat melding "M-3" boven melding "M-1"

  Scenario: Een melding dicht bij het einde van de termijn krijgt een signaal
    Gegeven de peildatum is 2026-11-16
    En melding "M-3" van 2026-10-12 is toegewezen aan "Fatima"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan heeft melding "M-3" de termijnstatus "let op"
    En ziet zij waarom: de wettelijke onderzoekstermijn van zes weken

  Scenario: Een consulent pakt een taak op
    Gegeven melding "M-1" bij gemeente "Vlietdorp" is toegewezen aan "Fatima"
    Als "Fatima" melding "M-1" oppakt
    Dan staat melding "M-1" op "in behandeling"
    En staat in de audittrail dat "Fatima" melding "M-1" heeft opgepakt, met doel en tijdstip

  Scenario: Een consulent van een andere gemeente ziet niets
    Gegeven melding "M-1" bij gemeente "Vlietdorp" is toegewezen aan "Fatima"
    Als "Iris" probeert melding "M-1" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"
