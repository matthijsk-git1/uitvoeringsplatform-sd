# language: nl
# Goedgekeurd door Matthijs, 2026-12-08. Concept van Claude Code, 2026-11-14 (besluit van Matthijs, 2026-11-14: "een concept-specificatie voor overdragen:
#   doen"). Wacht op het verplaatsen door Matthijs naar tests/specificaties/ (zie README.md in deze map).
#   Cucumber leest deze map niet.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-005, R-010, R-022); besluiten-briefing-c.md (C-R05, C-R06 met
#   4a en 4b); ADR-0020, ADR-0027; docs/dreigingsmodel/verdelen.md (R3, T3, T4, E3). De code: de use case
#   apps/api/src/wmo-melding/application/werk-overdragen.ts en de route POST /teams/:team/overdragen in
#   werkvoorraad.controller.ts.
# Geen kernhandeling uit ADR-0006. Het scherm /team/overdragen (T3) is getoetst in componenttests, axe en het
#   schermenboek, de route in herverdelen.integratie.test.ts; dit concept zet het gedrag in domeintaal.
# Voorstel voor de bouw: via de API en via de werkplek in de browser, met de DSL van herverdelen.feature.
#   [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden): "Overdragen aan een consulent buiten het team kan niet",
#   "Een teamleider kan het werk in een ander team niet overdragen" en "Een consulent kan geen werk overdragen". Het
#   scherm biedt die pogingen niet aan: Naar consulent biedt alleen de consulenten van het gekozen team, de keuze van
#   het team alleen de eigen teams, en zonder de rol teamleider staat Werk overdragen niet in de kop. Dezelfde reden
#   als bij herverdelen (HERVERDELEN_NIET_AANGEBODEN in tests/scenarios.ts, T2).
# [F] Opgelost in #339 (2026-12-04, besluit B4): de database dwingt de vorm van het team-ID af (migratie 0023:
#   letters, cijfers en streepjes), en de testgegevens maken het ID met teamId in tests/drivers/context.ts, zonder
#   spatie. "Team Noord" in een scenario is de naam; het ID in het pad van de route is daarvan afgeleid. De vraag
#   van 2026-11-14 over een vormfout vóór de use case (#264) is daarmee vervallen.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): een melding "toegewezen aan … en afgerond", het werk
#   overdragen en het proberen, "nul meldingen overgedragen", "geen open taak voor de overdracht", "niets over melding
#   … in de audittrail" en "niets over het overdragen in … in de audittrail". Na te gaan of "staat er niets over in
#   de audittrail" (werkvoorraad.stappen.ts) bruikbaar is; die leest de laatste consulent en melding, niet het team.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q]. Alleen GC-047 en GC-048 gaan over overdragen; GC-044 tot en met GC-046 over herverdelen.

Functionaliteit: Werk overdragen
  Als teamleider wil ik al het werk van een consulent in mijn team in één keer bij een collega in dat team leggen,
  met een reden, zodat het onderzoek doorloopt als een consulent afwezig is, uit dienst gaat of te zwaar belast is.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"

  # --- Overdragen -------------------------------------------------------------------

  # R-010, C-R06 (4b: alles wat niet afgerond is, gaat over; per melding een toewijzing, een taak en een auditregel
  # "overdragen" met doel "werk verdelen"); GC-047. De termijn loopt door: R-010 en R-001 (status, meldingsdatum en
  # onderzoekstermijn blijven gelijk); [Q] geen golden case voor de termijn bij overdragen (GC-044 toetst hem bij
  # herverdelen, met dezelfde datums). Dat het werk niet vanzelf teruggaat (4a, GC-048), toetst geen scenario: er
  # gebeurt dan niets dat een actor doet; de unittest van GC-048 toetst het. Geen taak en geen auditregel voor de
# afgeronde M-3: GC-047.
  Scenario: Een teamleider draagt het werk van een consulent over aan een collega in het team
    Gegeven de peildatum is 2026-11-16
    En "Daan" is consulent in "Team Noord"
    En melding "M-1" van 2026-11-02 bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-2" bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-3" bij "Team Noord" is toegewezen aan "Fatima" en afgerond
    Als "Tara" het werk van "Fatima" in "Team Noord" overdraagt aan "Daan" met reden "afwezig"
    Dan is melding "M-1" toegewezen aan "Daan"
    En is melding "M-2" toegewezen aan "Daan"
    En is melding "M-3" nog steeds toegewezen aan "Fatima"
    En heeft "Daan" een open taak voor de overdracht van melding "M-1"
    En heeft "Daan" een open taak voor de overdracht van melding "M-2"
    En heeft "Fatima" geen open taak voor de overdracht van melding "M-3"
    En is de uiterste datum van het onderzoek van melding "M-1" nog steeds 2026-12-14
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-1" heeft overgedragen, met doel "werk verdelen" en tijdstip
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-2" heeft overgedragen, met doel "werk verdelen" en tijdstip
    En staat er niets over melding "M-3" in de audittrail van gemeente "Vlietdorp"

  # R-010: een teamleider die in het team ook consulent is, mag het werk van een andere consulent aan zichzelf
  # overdragen, met een reden, zichtbaar in audit en geschiedenis; eigen productregel [P], besluit van de eigenaar
  # (Matthijs, 2026-11-13; E1 en W1 in docs/dreigingsmodel/verdelen.md). [F] werk-overdragen.ts toetst niet dat de
  # nieuwe consulent een ander is dan de teamleider; geen unit- of integratietest toetst dit pad nu. [Q] Geen golden
  # case. De taak van Tara toetst dit scenario niet: die leest ze alleen met de rol consulent in het token.
  Scenario: Een teamleider die ook consulent is in het team, draagt het werk aan zichzelf over
    Gegeven "Tara" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" het werk van "Fatima" in "Team Noord" overdraagt aan "Tara" met reden "afwezig"
    Dan is melding "M-1" toegewezen aan "Tara"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-1" heeft overgedragen, met doel "werk verdelen" en tijdstip

  # R-010, C-R06 (4b). [F] Zonder meldingen die niet afgerond zijn, draagt de API niets over en noemt ze geen
  # melding; er komt dan ook geen auditregel, want die komt per overgedragen melding (werk-overdragen.ts). Het scherm
  # zegt dan dat er niets is overgedragen. [Q] Geen golden case.
  Scenario: Zonder werk dat niet is afgerond, gaat er niets over
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-3" bij "Team Noord" is toegewezen aan "Fatima" en afgerond
    Als "Tara" het werk van "Fatima" in "Team Noord" overdraagt aan "Daan" met reden "afwezig"
    Dan zijn er nul meldingen overgedragen
    En is melding "M-3" nog steeds toegewezen aan "Fatima"

  # --- Invoer -----------------------------------------------------------------------

  # R-010, C-R05 (een reden uit de vaste lijst); een invoerfout is een weigering met een auditregel "overdragen
  # geweigerd" op het team, want er is nog geen melding gekozen [P] (R-010; ADR-0027, aanvulling 2026-11-12).
  # [Q] Geen golden case voor overdragen; GC-045 toetst het bij herverdelen.
  Scenario: Overdragen zonder reden kan niet
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert het werk van "Fatima" in "Team Noord" over te dragen aan "Daan" zonder reden
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010, C-R05: bij de reden "anders" is een toelichting verplicht. [Q] Geen golden case voor overdragen; GC-044
  # noemt het als vervolgcase bij herverdelen.
  Scenario: Met de reden "anders" is een toelichting nodig
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert het werk van "Fatima" in "Team Noord" over te dragen aan "Daan" met reden "anders" zonder toelichting
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010: van gelijk aan naar is een invoerfout, en er verandert niets; eigen productregel [P], besluit van de
  # eigenaar (Matthijs, 2026-11-13; T4 en W5 in docs/dreigingsmodel/verdelen.md). [Q] Geen golden case.
  Scenario: Overdragen aan dezelfde consulent kan niet
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert het werk van "Fatima" in "Team Noord" over te dragen aan "Fatima" met reden "afwezig"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En heeft "Fatima" geen open taak voor de overdracht van melding "M-1"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Wie, en naar wie ---------------------------------------------------------------

  # R-010 (T3: alleen naar een consulent in het team), met een auditregel "overdragen geweigerd" op het team.
  # [Q] Geen golden case voor overdragen; GC-046 toetst het bij herverdelen.
  Scenario: Overdragen aan een consulent buiten het team kan niet
    Gegeven "Daan" is consulent in "Team Zuid"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert het werk van "Fatima" in "Team Noord" over te dragen aan "Daan" met reden "afwezig"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-022 (teamleider van dát team), R-010; een weigering met een auditregel "overdragen geweigerd" op het team
  # (ADR-0027). Fatima is ook consulent in Team Zuid, zodat de weigering alleen uit het team van Tara kan komen.
  # [Q] Geen golden case; de unittest "overdragen door een teamleider van een ander team" toetst het.
  Scenario: Een teamleider kan het werk in een ander team niet overdragen
    Gegeven "Daan" is consulent in "Team Zuid"
    En "Fatima" is consulent in "Team Zuid"
    En melding "M-5" bij "Team Zuid" is toegewezen aan "Daan"
    Als "Tara" probeert het werk van "Daan" in "Team Zuid" over te dragen aan "Fatima" met reden "afwezig"
    Dan wordt dat geweigerd
    En is melding "M-5" nog steeds toegewezen aan "Daan"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-010, R-005: een consulent verdeelt geen werk. Zonder de rol teamleider is overdragen een weigering zonder
  # auditregel, zoals de teamwerkvoorraad (T6; R-010, ADR-0027; GC-018 voor de teamwerkvoorraad). [F] Getoetst in
  # herverdelen.integratie.test.ts. Anders dan bij herverdelen, waar het een weigering met een auditregel is.
  # [Q] Geen golden case voor overdragen. Voor de bouw: de laatste stap filtert zoals de integratietest, op de actor
  # en daarbinnen op het team als object of een handeling die met "overdragen" begint; niet op de actor alleen, want
  # Daan heeft in een gedeelde omgeving ook andere regels (LES-0011; review #278, K2).
  Scenario: Een consulent kan geen werk overdragen
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Daan" probeert het werk van "Fatima" in "Team Noord" over te dragen aan "Daan" met reden "afwezig"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat er niets over het overdragen in "Team Noord" in de audittrail van gemeente "Vlietdorp"
