# language: nl
# Opgesteld door Claude Code, 2026-12-25; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: docs/context/wmo-melding/regels.md (R-005, R-009, R-010, R-022); ADR-0027, aanvulling 2026-12-25; besluit van Matthijs,
#   2026-12-24 (AUD-069). Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk verdeelt, regelt de Wmo niet.
#   De code: apps/api/src/wmo-melding/application/afwezigheid-bijhouden.ts, de routes onder /teams/:team/afwezigheid en het scherm
#   Afwezigheid (/team/afwezigheid).
# In toewijzen-en-verdelen.feature is een afwezigheid een testgegeven; hier legt de teamleider haar zelf vast. "Dat team" is het team dat
#   de meldingen uit het portaal krijgt. "Vandaag" en "gisteren" zijn dagen in Nederland op het moment van het scenario (ADR-0015).
# De afwezigheid gaat na het scenario weg: Fatima en Daan zijn in een gedeelde omgeving ook van andere scenario's (LES-0011).

Functionaliteit: Afwezigheid van een consulent vastleggen
  Als teamleider wil ik vastleggen wanneer een consulent er niet is, zodat er in die periode geen nieuwe meldingen bij iemand
  terechtkomen die er niets mee kan.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"

  # R-009, R-005; GC-240. Fatima zou op caseload winnen.
  Scenario: Een consulent die de teamleider afwezig meldt, krijgt geen nieuwe melding
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden verdeeld op caseload
    En "Tara" is teamleider van het team dat die meldingen krijgt
    En "Fatima" is consulent in het team dat die meldingen krijgt
    En "Daan" is consulent in het team dat die meldingen krijgt
    En "Fatima" heeft in dat team minder openstaande meldingen dan "Daan"
    Als "Tara" in dat team vastlegt dat "Fatima" vanaf vandaag afwezig is, zonder laatste dag
    En "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Daan"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" de afwezigheid heeft vastgelegd, met doel "werk verdelen"

  # R-009; GC-240
  Scenario: Is de consulent er weer, dan krijgt zij weer nieuwe meldingen
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden verdeeld op caseload
    En "Tara" is teamleider van het team dat die meldingen krijgt
    En "Fatima" is consulent in het team dat die meldingen krijgt
    En "Daan" is consulent in het team dat die meldingen krijgt
    En "Fatima" heeft in dat team minder openstaande meldingen dan "Daan"
    En "Tara" heeft in dat team vastgelegd dat "Fatima" vanaf gisteren afwezig is, zonder laatste dag
    Als "Tara" in dat team vastlegt dat gisteren de laatste dag van "Fatima" was
    En "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Fatima"

  # R-009, R-010 (overdragen doet de teamleider, niet het systeem); GC-240
  Scenario: Meldingen die al op naam staan, blijven bij een afwezige consulent
    Gegeven "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" in "Team Noord" vastlegt dat "Fatima" vanaf vandaag afwezig is, zonder laatste dag
    Dan is melding "M-1" nog steeds toegewezen aan "Fatima"

  # R-022, R-005; GC-241
  Scenario: Een teamleider kan in een ander team geen afwezigheid vastleggen
    Gegeven "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Zuid"
    En "Fatima" is consulent in "Team Noord"
    Als "Tara" probeert in "Team Noord" vast te leggen dat "Fatima" vanaf vandaag afwezig is
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - Na de laatste dag krijgt de consulent vanzelf weer meldingen: de API leest de echte klok. Getoetst met GC-240.
  # - De fouten in de datums en twee perioden die samenvallen: GC-241, afwezigheid.test.ts en de componenttest.
  # - Zonder de rol teamleider (403): de routetest en de componenttest; het scherm staat dan niet in de kop.
  # - Bij Jeugd in één keer overdragen (R-041 van jeugd): alle scenario's van Jeugd delen één team, en deze handeling zou het werk
  #   van andere scenario's meenemen (LES-0011). Getoetst met GC-242, jeugdwerk.integratie.test.ts en de componenttest.
