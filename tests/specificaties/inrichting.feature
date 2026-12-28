# language: nl
# Opgesteld door Claude Code, 2026-12-25; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: docs/context/wmo-melding/regels.md (R-005, R-050); ADR-0035 en ADR-0051, aanvullingen 2026-12-25; besluit van
#   Matthijs, 2026-12-24 (AUD-014). Eigen productregel [P], geen wettelijke regel.
#   De code: apps/api/src/beheer/ (domain/inrichting.ts, application/inrichting-bekijken.ts), de route GET /beheer/inrichting,
#   en het scherm apps/werkplek/src/BeheerInrichtingScherm.tsx (/beheer/inrichting).
# De scenario's kijken alleen naar de toets en de ondertekening van de Wmo. Die staan vast in de testgegevens (migratie 0029):
#   Vlietdorp toetst altijd en Heuvelstad nooit (R-029 in docs/context/wmo-aanvraag/regels.md). Elk onderdeel, met de datum van
#   de laatste wijziging: GC-244 en beheer.integratie.test.ts.

Functionaliteit: De inrichting van de gemeente bekijken
  Als beheerder van een gemeente wil ik zien hoe mijn gemeente is ingericht, zodat ik weet welke afspraken het platform volgt
  en kan melden dat er iets niet klopt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En beheerder "Bram" werkt voor gemeente "Vlietdorp"
    En beheerder "Lotte" werkt voor gemeente "Heuvelstad"

  # R-050, R-005; GC-244. API en browser.
  Scenario: Een beheerder ziet hoe de gemeente is ingericht
    Als "Bram" de inrichting van de gemeente bekijkt
    Dan ziet "Bram" dat een collega "altijd" een besluit van de Wmo toetst
    En ziet "Bram" dat "teammanager Wmo" een besluit van de Wmo ondertekent
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de inrichting heeft geraadpleegd, met doel "inrichting beheren"

  # R-050, ADR-0003. API en browser.
  Scenario: Een beheerder ziet de inrichting van de eigen gemeente en niet die van een andere
    Als "Lotte" de inrichting van de gemeente bekijkt
    Dan ziet "Lotte" dat een collega "nooit" een besluit van de Wmo toetst
