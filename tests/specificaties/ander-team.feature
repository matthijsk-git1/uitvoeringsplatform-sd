# language: nl
# Opgesteld door Claude Code, 2026-12-25; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: docs/context/wmo-melding/regels.md (R-005, R-010, R-022, R-023); ADR-0027 en ADR-0035, aanvullingen 2026-12-25;
#   besluit van Matthijs, 2026-12-24 (AUD-017). Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk in
#   teams organiseert, regelt de Wmo niet (R-022).
#   De code: apps/api/src/herverdeling/domain/ander-team.ts, apps/api/src/wmo-melding/application/melding-aan-ander-team.ts, de
#   route POST /meldingen/:id/ander-team, en op het scherm het formulier van herverdelen (HerverdeelFormulier.tsx).
# Aanvulling op herverdelen.feature: daar blijft de melding binnen het team, hier gaat ze naar een ander team.
# Daan is hier teamleider van Team Zuid. Hij doet in deze scenario's niets: een melding gaat alleen naar een team dat een
#   teamleider heeft, want daar wijst de teamleider haar toe.
# Voor Jeugd geldt hetzelfde (R-041 van jeugd): GC-238 en jeugdwerk.integratie.test.ts.

Functionaliteit: Een melding overdragen aan een ander team
  Als teamleider wil ik een melding die bij een ander team hoort daarheen brengen, met een reden, zodat ze bij de goede
  mensen komt en mijn team er daarna niet meer bij kan.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Daan" is teamleider van "Team Zuid"
    En "Fatima" is consulent in "Team Noord"

  # R-010, R-005; GC-236
  Scenario: Een teamleider draagt een melding over aan een ander team
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" melding "M-1" overdraagt aan "Team Zuid" met reden "hoort bij een ander team"
    Dan ligt melding "M-1" bij "Team Zuid", zonder consulent
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-1" aan een ander team heeft overgedragen, met doel "werk verdelen" en tijdstip

  # R-010, R-005, ADR-0020 (toegang alleen via de toewijzing); GC-236
  Scenario: Na het overdragen aan een ander team kan de consulent van het oude team de melding niet meer inzien
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En "Tara" heeft melding "M-1" overgedragen aan "Team Zuid" met reden "hoort bij een ander team"
    Als "Fatima" probeert melding "M-1" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010, R-022 (een teamleider ziet alleen de meldingen van het eigen team); GC-236
  Scenario: Na het overdragen aan een ander team ziet de teamleider van het oude team de melding niet meer
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En "Tara" heeft melding "M-1" overgedragen aan "Team Zuid" met reden "hoort bij een ander team"
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-1" niet

  # R-010 (altijd een reden), R-005; GC-236
  Scenario: Een melding overdragen aan een ander team zonder reden kan niet
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" over te dragen aan "Team Zuid" zonder reden
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - Overdragen naar een team zonder teamleider: het scherm biedt zo'n team niet aan. Getoetst in ander-team.test.ts,
  #   melding-aan-ander-team.test.ts en ander-team.integratie.test.ts.
  # - De beheerder laat nieuwe meldingen bij een ander team binnenkomen: in een gedeelde omgeving verandert dat waar de
  #   meldingen van andere scenario's binnenkomen (LES-0011). Getoetst met GC-237 en ander-team.integratie.test.ts; de
  #   weigering staat in beheer.feature.
  # - Twee teamleiders tegelijk, of een melding die intussen bij een ander ligt (409): ander-team.integratie.test.ts.
