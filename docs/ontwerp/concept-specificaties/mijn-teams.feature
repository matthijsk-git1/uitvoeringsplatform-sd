# language: nl
# Goedgekeurd door Matthijs, 2026-12-08. Concept van Claude Code, 2026-12-05 (opdracht van Matthijs: concept-specificaties voor gebouwd gedrag zonder
#   specificatie). Wacht op het verplaatsen door Matthijs naar tests/specificaties/ (zie README.md in deze
#   map). Cucumber leest deze map niet.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-022); besluiten-teamleider.md (T1, T5, T6); ADR-0020, ADR-0034.
#   Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk in teams organiseert, regelt de Wmo niet.
#   De code: de use case apps/api/src/wmo-melding/application/mijn-teams-bekijken.ts en consulentenVan en
#   teamsAlsTeamleider in domain/team.ts; de route GET /mijn-teams. Getoetst in mijn-teams.integratie.test.ts en
#   mijn-teams.test.ts.
# Geen kernhandeling uit ADR-0006. De werkplek gebruikt de route voor de keuzelijsten bij herverdelen en overdragen en
#   voor de naam in de teamwerkvoorraad (ADR-0034); "Werk overdragen" toont de eigen teams en per team de consulenten
#   op naam (OverdragenScherm.tsx).
# Voorstel voor de bouw: via de API en via de werkplek in de browser (het scherm Werk overdragen: de keuze van het team
#   en "Van consulent"). [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden): "Een consulent kan de teams niet
#   bekijken": zonder de rol teamleider staat Werk overdragen niet in de kop, dezelfde reden als
#   HERVERDELEN_NIET_AANGEBODEN in tests/scenarios.ts. [Q] Voor de bouw: met één team toont het scherm geen keuze van
#   het team maar "Het werk gaat over binnen …"; de browserdriver moet beide vormen lezen, want Tara kan in een gedeelde
#   omgeving ook teamleider zijn van het team uit de demo (LES-0011).
# Geen golden case: GC-016 tot en met GC-018 gaan over de teamwerkvoorraad, niet over deze route. Elk scenario
#   noemt daarom [Q].
# De stappen kijken alleen naar de teams van dit scenario, nooit naar "alle teams" of "de enige": Tara en Hanna kunnen
#   in een gedeelde omgeving teamleider zijn van teams uit de demo of een andere run (LES-0011; zo doet
#   mijn-teams.integratie.test.ts het ook).
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): de eigen teams bekijken en het proberen; een team zien met
#   de consulenten op naam, een team niet zien, een medewerker niet bij de consulenten van een team zien; "team …
#   heeft geraadpleegd" en "niets over" een team in de audittrail. Bestaand en bruikbaar: "staat er geen raadpleging in de audittrail van
#   gemeente …" (teamwerkvoorraad.stappen.ts; de driver telt alleen regels over objecten van dit scenario).

Functionaliteit: Mijn teams
  Als teamleider wil ik mijn teams zien met de consulenten op naam, zodat ik bij herverdelen en overdragen een collega
  kies op naam en niet op een intern nummer.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En teamleider "Hanna" werkt voor gemeente "Heuvelstad"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Team West" is een team van gemeente "Heuvelstad"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"

  # --- Wat een teamleider ziet --------------------------------------------------------

  # R-022 (de leden met de rol consulent in dát team), ADR-0034 (per consulent de weergavenaam; geen teamleiders). De
  # teamleider zelf staat er niet bij: zij is in Team Noord alleen teamleider. [Q] Geen golden case.
  # Voorstel: API en browser (werkplek, Werk overdragen).
  Scenario: Een teamleider ziet het eigen team met de consulenten op naam
    Gegeven "Daan" is consulent in "Team Noord"
    Als "Tara" haar teams bekijkt
    Dan ziet zij "Team Noord" met de consulenten "Fatima" en "Daan", op naam
    En staat "Tara" niet bij de consulenten van "Team Noord"

  # R-022, T5: alleen teams met een lidmaatschap als teamleider; lid zijn met een andere rol is niet genoeg.
  # [Q] Geen golden case; teamwerkvoorraad.feature toetst T5 voor de teamwerkvoorraad. Voorstel: API en browser.
  Scenario: Een team waarin de teamleider alleen consulent is, hoort niet bij haar teams
    Gegeven "Tara" is consulent in "Team Zuid"
    Als "Tara" haar teams bekijkt
    Dan ziet zij "Team Noord"
    En ziet zij "Team Zuid" niet

  # R-022: per team alleen de consulenten van dát team. [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een consulent van een ander team staat niet bij de consulenten
    Gegeven "Daan" is consulent in "Team Zuid"
    Als "Tara" haar teams bekijkt
    Dan ziet zij "Team Noord" met de consulent "Fatima", op naam
    En staat "Daan" niet bij de consulenten van "Team Noord"

  # R-005, ADR-0034: de namen zijn persoonsgegevens van medewerkers; per team in het antwoord één auditregel
  # `raadplegen` op het team, doel `werk verdelen`, en niets over een team dat er niet bij staat. [Q] Geen golden case.
  # Voorstel: API en browser.
  Scenario: Elk team dat de teamleider te zien krijgt, staat in de audittrail met doel en tijdstip
    Gegeven "Tara" is consulent in "Team Zuid"
    Als "Tara" haar teams bekijkt
    Dan staat in de audittrail van gemeente "Vlietdorp" dat "Tara" team "Team Noord" heeft geraadpleegd, met doel "werk verdelen" en tijdstip
    En staat er niets over "Team Zuid" in de audittrail van gemeente "Vlietdorp"

  # --- Andere gemeente ----------------------------------------------------------------

  # R-022, T1 (een team hoort bij één gemeente), ADR-0003, ADR-0012 (geen pad naar de database van een andere
  # gemeente). [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een teamleider ziet alleen teams van de eigen gemeente
    Gegeven "Hanna" is teamleider van "Team West"
    En "Iris" is consulent in "Team West"
    Als "Hanna" haar teams bekijkt
    Dan ziet zij "Team West" met de consulent "Iris", op naam
    En ziet zij "Team Noord" niet
    En staat er geen raadpleging in de audittrail van gemeente "Vlietdorp"

  # --- Wie het niet mag ---------------------------------------------------------------

  # R-005, R-022, T6, ADR-0034: zonder de rol teamleider een weigering zonder auditregel, zoals de teamwerkvoorraad.
  # Fatima is lid van Team Noord, zodat de weigering uit de rol komt en niet uit het lidmaatschap. [Q] Geen golden case
  # voor deze route; GC-018 toetst het voor de teamwerkvoorraad. Voorstel: alleen via de API (zie de kop).
  Scenario: Een consulent kan de teams niet bekijken
    Als "Fatima" probeert haar teams te bekijken
    Dan wordt dat geweigerd
    En staat er geen raadpleging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - Een teamleider zonder team krijgt een lege lijst, zonder auditregel (ADR-0034): gebouwd, maar Tara en Hanna
  #   kunnen in een gedeelde omgeving teams uit de demo hebben (LES-0011), en een verse teamleider zonder team is er
  #   niet in de realms. mijn-teams.integratie.test.ts toetst het met de use case en een vers ID.
  # - Een consulent zonder naam (`naam` null, achteraan): gebouwd en getoetst in de integratietest; elke consulent in
  #   de testgegevens krijgt een naam (wordtLid), dus een scenario vraagt een nieuw testgegeven. Klein gehouden.
  # - Een inwoner die de route aanroept (403, en de BFF van het portaal zet haar niet door): getoetst in de
  #   integratietest en de BFF; geen handeling van een inwoner.
