# language: nl
# Goedgekeurd door Matthijs, 2026-12-07.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-023); ADR-0035 (BH1 tot en met BH10, akkoord 2026-12-07);
#   dreigingsmodel docs/dreigingsmodel/beheer.md. Eigen productregel [P], geen wettelijke regel: hoe een gemeente het
#   werk in teams organiseert, regelt de Wmo niet (R-022).
#   De code: apps/api/src/beheer/ (domain/beheer.ts, application/teams-beheren.ts, de routes onder /beheer), de
#   geschiedenis en de trigger in migratie 0026, de schermen apps/werkplek/src/BeheerScherm.tsx (/beheer) en
#   BeheerTeamScherm.tsx (/beheer/teams/:team; AUD-075). Getoetst in
#   beheer.test.ts, teams-beheren.test.ts, beheer.controller.test.ts, beheer.integratie.test.ts,
#   migratie-0026.integratie.test.ts en BeheerScherm.test.tsx.
# Geen kernhandeling uit ADR-0006. Voorstel voor de bouw: via de API en via de werkplek in de browser (het scherm Teams en
#   medewerkers), behalve waar een scenario "alleen via de API" zegt, met de reden erbij.
# Geen golden case: GC-016 tot en met GC-018 gaan over de teamwerkvoorraad, GC-038 tot en met GC-047 over verdelen en
#   herverdelen. Elk scenario noemt daarom [Q].
# De stappen kijken alleen naar de teams en medewerkers van dit scenario, nooit naar "alle teams" of "de enige": in een
#   gedeelde omgeving staan teams uit de demo en uit andere runs (LES-0011). Een team dat "Bram" aanmaakt, krijgt zijn
#   ID van het systeem (BH1); de driver legt dat ID vast, zoals bij een melding uit het portaal (legIdVast).
#   [Q] Voor de bouw: een team dat de beheerder aanmaakt, blijft na het scenario staan, want een team opheffen kan
#   niet (BH3). Dat is net als de teams uit de testgegevens (#275); de naam krijgt het achtervoegsel van het scenario.
# Wie Bram en Lotte zijn: testbeheerders in de realms met alleen de rol beheerder (ADR-0035, BH2), Bram in Vlietdorp en
#   Lotte in Heuvelstad. Een beheerder die ook consulent of teamleider is, staat niet in de realms; dat toetst de
#   unittest van de tokencontrole.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): beheerder ... werkt voor gemeente ...; een team aanmaken,
#   hernoemen, een lid toevoegen, een lidmaatschap beëindigen, een medewerker toevoegen en een naam wijzigen, en het
#   proberen; de teams bekijken; "is ... consulent in ..." als uitkomst; de geschiedenis van een team; "staat in de
#   audittrail ... dat ... team ... heeft ..., met doel ...". Bestaand en bruikbaar: "... is consulent in ...", "... is
#   teamleider van ...", "... is een team van gemeente ...", "wordt dat geweigerd", "staat er geen raadpleging in de
#   audittrail van gemeente ...", "staat er niets over in de audittrail van gemeente ...", en uit concepten:
#   "melding ... bij ... is toegewezen aan ..." (overdragen.feature) en "... haar teams bekijkt" (mijn-teams.feature).

Functionaliteit: Teams en medewerkers beheren
  Als beheerder van een gemeente wil ik teams inrichten en vastleggen wie er in welk team werkt, met welke rol, zodat
  het werk bij de goede mensen komt en elke wijziging na te gaan is.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En beheerder "Bram" werkt voor gemeente "Vlietdorp"
    En beheerder "Lotte" werkt voor gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team West" is een team van gemeente "Heuvelstad"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"

  # --- Wat een beheerder ziet ---------------------------------------------------------

  # R-023, BH9: alle teams van de eigen gemeente met de leden op naam en rol. R-005: per team in het antwoord één
  # auditregel `raadplegen`, doel `toegang inrichten`. ADR-0003: geen team van een andere gemeente. [Q] Geen golden case.
  # Voorstel: API en browser.
  Scenario: Een beheerder ziet de teams van de eigen gemeente met de leden op naam en rol
    Als "Bram" de teams bekijkt
    Dan ziet "Bram" "Team Noord" met "Tara" als teamleider en "Fatima" als consulent, op naam
    En ziet "Bram" "Team West" niet
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" team "Team Noord" heeft geraadpleegd, met doel "toegang inrichten" en tijdstip

  # --- Teams en lidmaatschappen inrichten ---------------------------------------------

  # R-023: een team-ID maakt het systeem (BH1), een naam is 1 tot 200 tekens; BH6: de wijziging komt in de geschiedenis
  # en in de audit, met de beheerder als actor. [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een beheerder maakt een team
    Als "Bram" een team "Team Oost" aanmaakt
    Dan is "Team Oost" een team van gemeente "Vlietdorp", nog zonder leden
    En staat in de geschiedenis van "Team Oost" dat "Bram" het team heeft aangemaakt
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" team "Team Oost" heeft toegevoegd, met doel "toegang inrichten" en tijdstip

  # R-023 (een naam is 1 tot 200 tekens); R-005: een geweigerde poging staat in de audit, met het doel van de
  # gevraagde handeling. [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een team zonder naam wordt niet aangemaakt
    Als "Bram" probeert een team zonder naam aan te maken
    Dan wordt dat geweigerd, omdat een team een naam van 1 tot 200 tekens heeft
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-023, R-022: een nieuw lid werkt meteen mee; de teamleider ziet de consulent op naam (ADR-0034). BH6: geschiedenis
  # en audit. [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een beheerder maakt een consulent lid van een team
    Als "Bram" "Daan" als consulent toevoegt aan "Team Noord"
    Dan is "Daan" consulent in "Team Noord"
    En ziet "Tara" bij haar teams "Team Noord" met de consulenten "Fatima" en "Daan", op naam
    En staat in de geschiedenis van "Team Noord" dat "Bram" "Daan" als consulent heeft toegevoegd
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" een lid van team "Team Noord" heeft toegevoegd, met doel "toegang inrichten" en tijdstip

  # R-023, BH8: alleen een lidmaatschap eindigt; de medewerker blijft bestaan. BH5: de geschiedenis houdt dat hij lid
  # was. [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een beheerder beëindigt een lidmaatschap zonder open werk
    Gegeven "Daan" is consulent in "Team Noord"
    Als "Bram" het lidmaatschap van "Daan" als consulent in "Team Noord" beëindigt
    Dan is "Daan" geen consulent meer in "Team Noord"
    En staat in de geschiedenis van "Team Noord" dat "Daan" er consulent was tot "Bram" het lidmaatschap beëindigde
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" een lid van team "Team Noord" heeft verwijderd, met doel "toegang inrichten" en tijdstip

  # R-023 (AUD-075, 2026-12-24): de pagina van een team toont de laatste wijzigingen: wat, wanneer en wie. R-005: dat de
  # beheerder ze bekijkt, geeft een eigen auditregel, want hij ziet wat een collega deed. GC-243 toetst elke soort
  # wijziging. API en browser.
  Scenario: Een beheerder ziet wie een team het laatst heeft gewijzigd
    Gegeven "Daan" is consulent in "Team Noord"
    En "Bram" het lidmaatschap van "Daan" als consulent in "Team Noord" beëindigt
    Als "Bram" de laatste wijzigingen van "Team Noord" bekijkt
    Dan ziet "Bram" als laatste wijziging dat "Bram" het lidmaatschap van "Daan" als consulent heeft beëindigd
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de geschiedenis van team "Team Noord" heeft geraadpleegd, met doel "toegang inrichten" en tijdstip

  # R-023 (2026-12-29): bij een wijziging staat de naam uit de inlog van de beheerder, ook als niemand hem als medewerker
  # toevoegde. GC-291 toetst ook een nieuwe naam en een inlogdienst zonder naam. API en browser.
  Scenario: Een beheerder die in geen team zit, staat met zijn naam bij een wijziging
    Gegeven "Daan" is consulent in "Team Noord"
    En "Bram" het lidmaatschap van "Daan" als consulent in "Team Noord" beëindigt
    Als "Bram" de laatste wijzigingen van "Team Noord" bekijkt
    Dan ziet "Bram" bij de laatste wijziging de naam van "Bram"

  # R-023, BH8 A: niet met meldingen in dat team die niet zijn afgerond; eerst overdragen (R-010). Een afgeronde melding
  # telt niet. De weigering noemt geen melding (BE-I1 in beheer.md). [Q] Geen golden case. Voorstel: API en browser.
  Scenario: Een consulent met open werk in het team blijft lid
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Bram" probeert het lidmaatschap van "Fatima" als consulent in "Team Noord" te beëindigen
    Dan wordt dat geweigerd, omdat "Fatima" in dat team nog meldingen heeft die niet zijn afgerond
    En is "Fatima" nog consulent in "Team Noord"
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-023, BH8 A: een team houdt een teamleider, anders ziet niemand de teamwerkvoorraad. [Q] Geen golden case.
  # Voorstel: API en browser.
  Scenario: De laatste teamleider van een team blijft lid
    Als "Bram" probeert het lidmaatschap van "Tara" als teamleider in "Team Noord" te beëindigen
    Dan wordt dat geweigerd, omdat "Team Noord" dan geen teamleider meer heeft
    En is "Tara" nog teamleider van "Team Noord"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Waar nieuwe meldingen binnenkomen ------------------------------------------------

  # R-023 (AUD-017, 2026-12-24): alleen een team met een teamleider, anders ziet niemand een melding zonder consulent. De
  # poging heeft een eigen doel, `inrichting beheren`: dit gaat over waar zaken binnenkomen, niet over wie toegang heeft.
  # De geslaagde keuze staat hier niet: in een gedeelde omgeving verandert die waar de meldingen van andere scenario's
  # binnenkomen (LES-0011); GC-237 en ander-team.integratie.test.ts toetsen haar. API en browser.
  Scenario: Bij een team zonder teamleider kunnen geen nieuwe meldingen binnenkomen
    Gegeven "Team Zuid" is een team van gemeente "Vlietdorp"
    Als "Bram" probeert nieuwe meldingen bij "Team Zuid" te laten binnenkomen
    Dan wordt dat geweigerd, omdat "Team Zuid" geen teamleider heeft
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Medewerkers ----------------------------------------------------------------------

  # R-023: een medewerker met het ID van zijn account en een weergavenaam (BH4 A, ADR-0034); een naam wijzigen komt in
  # de geschiedenis en de audit (BH6). Een nieuwe medewerker, zodat de naam van een gedeelde testgebruiker niet verandert
  # (LES-0011). [Q] Geen golden case. [Q] Voor de bouw: het ID van een nieuwe medewerker heeft de vorm van een
  # account-ID maar hoort bij geen account in de realm; de driver maakt per scenario een vers ID. Voorstel: API en
  # browser.
  Scenario: Een beheerder voegt een medewerker toe en wijzigt de naam
    Als "Bram" een nieuwe medewerker toevoegt met de naam "Ruben Synthetisch"
    En "Bram" de naam van die medewerker wijzigt in "Ruben Synthetisch-de Vries"
    Dan heet die medewerker "Ruben Synthetisch-de Vries"
    En staat in de geschiedenis van die medewerker dat "Bram" de naam heeft gewijzigd van "Ruben Synthetisch" in "Ruben Synthetisch-de Vries"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" die medewerker heeft toegevoegd en gewijzigd, met doel "toegang inrichten" en tijdstip

  # --- Andere gemeente ----------------------------------------------------------------

  # R-023 (alleen in de eigen gemeente), ADR-0003, ADR-0012: geen pad naar de database van een andere gemeente. Wat de
  # beheerder van Heuvelstad probeert, staat in de audit van Heuvelstad, niet in die van Vlietdorp. [Q] Geen golden
  # case. Voorstel: alleen via de API: het scherm biedt geen team van een andere gemeente aan.
  Scenario: Een beheerder kan een team van een andere gemeente niet wijzigen
    Als "Lotte" probeert "Team Noord" te hernoemen tot "Team Overgenomen"
    Dan wordt dat geweigerd
    En heet "Team Noord" nog steeds "Team Noord"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"

  # --- Wie het niet mag ---------------------------------------------------------------

  # R-005, R-023: alleen de rol beheerder; een teamleider deelt het werk in een team, maar richt het team niet in.
  # Zonder de rol een weigering zonder auditregel (BE-R2 in beheer.md, ADR-0020). [Q] Geen golden case. Voorstel: alleen
  # via de API: zonder de rol beheerder staat Teams en medewerkers niet in de kop, dezelfde reden als
  # HERVERDELEN_NIET_AANGEBODEN in tests/scenarios.ts.
  Scenario: Een teamleider kan geen lid aan een team toevoegen
    Als "Tara" probeert "Daan" als consulent toe te voegen aan "Team Noord"
    Dan wordt dat geweigerd
    En is "Daan" geen consulent in "Team Noord"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"

  # BH2 A, R-005: een beheerder heeft geen rol van een medewerker en ziet dus geen meldingen; het doel `toegang
  # inrichten` past niet bij het inzien van een melding. Een weigering op een melding staat in de audit (ADR-0020).
  # [Q] Geen golden case. Voorstel: alleen via de API: de werkplek biedt een beheerder geen melding aan.
  Scenario: Een beheerder ziet geen meldingen
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Bram" probeert melding "M-1" in te zien
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - Een team hernoemen door de eigen beheerder: gebouwd en getoetst (teams-beheren.test.ts, het schermenboek); het
  #   valt onder dezelfde stappen als de medewerker, en voegt in de specificatie weinig toe. Klein gehouden.
  # - Twee beheerders tegelijk, en "even bezet" (BE-T3, ADR-0033): getoetst met twee echte transacties en
  #   pg_blocking_pids in beheer.integratie.test.ts; geen gedrag dat een scenario betrouwbaar laat zien.
  # - Een ID dat niet de vorm van een account-ID heeft, of een onbekende rol (een vormfout, BH4): een fout in het
  #   verzoek, geen handeling; getoetst in beheer.controller.test.ts.
  # - Een wijziging buiten de API om, met de beheerrol (lokaal.sh, de testdrivers): de trigger schrijft dan geschiedenis en
  #   audit met actortype beheer (BE-T1); getoetst in migratie-0026.integratie.test.ts. Geen handeling van een gebruiker.
  # - Back-up en herstel met het doel `gegevens veiligstellen` (BH7): beheerscripts, geen handeling in de werkplek;
  #   getoetst in scripts/ci/test-herstel-schema.sh, test-herstel-audit.sh en scripts/cluster/oefen-herstel.sh.
  # - Accounts en rollen in Keycloak: buiten dit plan (beheer.md, BE-E2).
