# language: nl
# Opgesteld door Claude Code, 2026-12-25; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Aangevuld door Claude Code, 2026-12-28: wijzigen wie een besluit ondertekent (R-074, ADR-0052).
# Aangevuld door Claude Code, 2026-12-28: beheren welke aanbieder welke hulp levert (R-075, ADR-0052, tweede aanvulling).
# Bron: docs/context/wmo-melding/regels.md (R-005, R-050, R-074, R-075); ADR-0035 en ADR-0051, aanvullingen 2026-12-25; ADR-0052; besluiten van
#   Matthijs, 2026-12-24 (AUD-014) en 2026-12-28. Eigen productregel [P], geen wettelijke regel.
#   De code: apps/api/src/beheer/ (domain/inrichting.ts, application/inrichting-bekijken.ts), de route GET /beheer/inrichting,
#   en het scherm apps/werkplek/src/BeheerInrichtingScherm.tsx (/beheer/inrichting). De ondertekening: domain/ondertekening-wijzigen.ts,
#   application/ondertekening-beheren.ts en BeheerOndertekeningScherm.tsx (/beheer/inrichting/ondertekening/wmo). Het aanbod:
#   domain/aanbod-wijzigen.ts, application/aanbod-beheren.ts en BeheerAanbodScherm.tsx (/beheer/inrichting/aanbod).
# Een wijziging in deze scenario's gaat pas over een maand in, en wordt na afloop ingetrokken: een andere ondertekening van vandaag laat de
#   aangeboden besluiten van andere scenario's vervallen. Wat er op de ingangsdag gebeurt: GC-257 en ondertekening.test.ts.
# De scenario's kijken alleen naar de toets en de ondertekening van de Wmo. Die staan vast in de testgegevens (migratie 0029):
#   Vlietdorp toetst altijd en Heuvelstad nooit (R-029 in docs/context/wmo-aanvraag/regels.md). Elk onderdeel, met de datum van
#   de laatste wijziging: GC-244 en beheer.integratie.test.ts.

Functionaliteit: De inrichting van de gemeente bekijken en beheren
  Als beheerder van een gemeente wil ik zien hoe mijn gemeente is ingericht en zelf wijzigen wie een besluit ondertekent en welke
  aanbieder welke hulp levert, zodat het platform de afspraken van mijn gemeente volgt.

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

  # R-074, R-005; GC-258. API en browser.
  Scenario: Een beheerder legt vast wie over een maand een besluit ondertekent
    Als "Bram" vastlegt dat "afdelingshoofd Wmo" over 30 dagen een besluit van de Wmo ondertekent
    Dan ziet "Bram" dat "teammanager Wmo" nu nog een besluit van de Wmo ondertekent
    En ziet "Bram" dat "afdelingshoofd Wmo" dat over 30 dagen doet
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de ondertekening heeft vastgelegd, met doel "inrichting beheren"

  # R-074; GC-258. API en browser.
  Scenario: Een beheerder trekt een wijziging van de ondertekening in voordat ze ingaat
    Gegeven "Bram" heeft vastgelegd dat "afdelingshoofd Wmo" over 31 dagen een besluit van de Wmo ondertekent
    Als "Bram" de wijziging van over 31 dagen intrekt
    Dan ziet "Bram" dat over 31 dagen niemand anders een besluit van de Wmo ondertekent
    En ziet "Bram" dat "teammanager Wmo" nu nog een besluit van de Wmo ondertekent

  # R-074, R-005; GC-258: een besluit is ondertekend zoals het die dag gold. API en browser.
  Scenario: Een andere ondertekening gaat nooit in het verleden in
    Als "Bram" probeert vast te leggen dat "afdelingshoofd Wmo" vanaf gisteren een besluit van de Wmo ondertekent
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-075, R-005; GC-264. API en browser.
  Scenario: Een beheerder voegt een aanbieder toe
    Als "Bram" een nieuwe aanbieder toevoegt
    Dan ziet "Bram" die aanbieder in het aanbod van de gemeente
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" het aanbod heeft gewijzigd, met doel "inrichting beheren"

  # R-075; GC-264. API en browser.
  Scenario: Een beheerder geeft een voorziening over een maand een andere productcode
    Als "Bram" vastlegt dat "begeleiding" over 40 dagen productcode "VB09" krijgt
    Dan ziet "Bram" dat "begeleiding" nu nog productcode "VB01" heeft
    En ziet "Bram" dat "begeleiding" over 40 dagen productcode "VB09" krijgt

  # R-075; GC-264. API en browser.
  Scenario: Een beheerder trekt een wijziging van een product in voordat ze ingaat
    Gegeven "Bram" heeft vastgelegd dat "begeleiding" over 41 dagen productcode "VB09" krijgt
    Als "Bram" de wijziging van "begeleiding" van over 41 dagen intrekt
    Dan ziet "Bram" dat er over 41 dagen niets verandert aan "begeleiding"
    En ziet "Bram" dat "begeleiding" nu nog productcode "VB01" heeft

  # R-075, R-005; GC-264. API en browser.
  Scenario: Een ander product gaat nooit in het verleden in
    Als "Bram" probeert vast te leggen dat "begeleiding" vanaf gisteren productcode "VB09" krijgt
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"
