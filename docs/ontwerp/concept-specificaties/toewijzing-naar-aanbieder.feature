# language: nl
# CONCEPT van Claude Code, 2026-12-10 (fase A, stap A5), bijgewerkt op 2026-12-12 bij de bouw (fase C, stap C8). Nog
#   niet goedgekeurd; Cucumber leest deze map niet. Matthijs keurt goed en zet het bestand in tests/specificaties/.
# Bron: docs/context/wmo-aanvraag/regels.md (R-031, R-032, R-033), met daarin B-001 art. 5.2.1 [F] en de regels van
#   iWmo 3.2 uit B-002 [F]; de besluiten K1 tot en met K9 in docs/context/wmo-aanvraag/besluiten-briefing-e.md [P].
#   ADR-0038 en ADR-0039 (besloten 2026-12-10).
# Concept-cases: V-K1 tot en met V-K13 in docs/context/wmo-aanvraag/wacht-op-plan/ (voorstellen; de golden cases
#   schrijft Matthijs). Elk scenario noemt de zijne.
# Er gaat niets echt naar buiten: de keten is nagebootst (ADR-0038, optie 5A). De aanbieder per gemeente is
#   synthetisch. Een scenario stuurt de nagebootste keten per aanvraag (besluit van Matthijs, 2026-12-12): goedkeuren,
#   afkeuren, niet antwoorden of een transportfout, als testgegeven via de database (er is geen testroute).
# De ketenverzender draait naast de specificaties, zoals de kennisgever; een stap wacht op wat de verzender schrijft.
#   In dit bestand houdt "de beschikking is bekendgemaakt" het bericht eerst vast (een transportfout), tot de volgende
#   stap zegt wat de aanbieder doet: anders is het bericht al goedgekeurd voor de stap het kan sturen.
# Via de browser (ADR-0006): "De inwoner ziet dat zijn gegevens naar de aanbieder gingen" (portaal) en "Na een afkeur
#   verstuurt de consulent de toewijzing opnieuw" (werkplek, Mijn taken). De andere alleen via de API: de wachtrij, het
#   bericht en de audittrail hebben geen scherm, en elk scenario via de browser kost de job omgeving ongeveer een
#   minuut (ADR-0021); de redenen per scenario staan in tests/scenarios.ts.
# De datums zijn "vandaag" (ADR-0015). De retourtermijn op vaste dagen (V-K5) staat in de unittests; hier is de
#   verzending twee weken teruggezet, als testgegeven.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen melding en toewijzing.
# Gewijzigd ten opzichte van het concept van 2026-12-10: "niet via het berichtenverkeer zonder reden" is een eigen
#   scenario (de weigering komt bij het voorbereiden, niet na het bekendmaken); "vijf werkdagen geleden" is "twee
#   weken geleden"; herverdelen noemt de reden; "geen retourbericht" heet "uitgebleven", zoals de taak het noemt.
# [Q] Open, voor Matthijs: het doel van `opnieuw versturen` (R-033; gebouwd met `besluit voorbereiden`).

Functionaliteit: De toewijzing naar de aanbieder
  Als gemeente wil ik dat de aanbieder na een toekenning in natura vanzelf de opdracht krijgt, met niet meer gegevens
  dan nodig, en dat een consulent het merkt als de opdracht niet aankomt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En toetser en besluitvormer "Tara" werkt voor gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft één aanbieder voor "hulp bij het huishouden"

  # --- De toewijzing (R-031) ----------------------------------------------------------

  # R-031, R-005; B-001 art. 5.2.1 lid 1 en lid 2 onder a; B-007 art. 3:40; B-002 (WMO301) [F]; K1, K6, K9 [P]. V-K1.
  # Via de API.
  Scenario: Na de bekendmaking gaat er één toewijzing naar de aanbieder
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    Als "Tara" de beschikking vaststelt en bekendmaakt
    Dan is er één toewijzing bij de beschikking, met één toewijzingsnummer
    En gaat er één bericht "WMO301" naar de aanbieder van gemeente "Vlietdorp"
    En staat in de audittrail van gemeente "Vlietdorp" dat het systeem de toewijzing heeft gemaakt, met doel "levering door aanbieder"
    En staat in de audittrail van gemeente "Vlietdorp" dat het systeem gegevens van "Kees" aan de aanbieder heeft verstrekt, met doel "levering door aanbieder"

  # R-031; B-007 art. 3:40 [F]; K1 [P]. V-K2. Via de API.
  Scenario: Vóór de bekendmaking gaat er niets naar de aanbieder
    Gegeven een conceptbeschikking voor "Kees" van "Fatima" is goedgekeurd door "Tara"
    Dan is er geen toewijzing bij de beschikking
    En is er geen bericht voor de aanbieder

  # R-031; B-001 art. 5.2.1 lid 2 onder a; B-020 art. 5 lid 1 onder c; B-002 (WMO301, TR061, OP191) [F]; K6 [P]. V-K4.
  # Via de API. De volledige lijst van elementen en de validatie tegen de XSD toetst de unittest (stap C1).
  Scenario: Het bericht bevat alleen wat de aanbieder nodig heeft
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    Als het bericht "WMO301" voor "Kees" is verzonden
    Dan bevat het bericht het BSN, de naam, de geboortedatum, het geslacht en het adres van "Kees"
    En bevat het bericht het product, de ingangsdatum, de einddatum en de omvang uit de beschikking
    En bevat het bericht geen motivering, geen tekst uit het verslag en geen commentaar

  # R-031; B-002 OP003 [F]; K1 [P]. V-K3. Alleen via de API.
  Scenario: Met "niet via het berichtenverkeer" gaat er geen bericht uit
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    En "Fatima" heeft een toekenning voorbereid met "niet via het berichtenverkeer" en een reden
    En de conceptbeschikking is aangeboden en goedgekeurd door "Tara"
    Als "Tara" de beschikking vaststelt en bekendmaakt
    Dan heeft "Kees" een bericht "beschikking"
    En is er een toewijzing bij de beschikking zonder bericht voor de aanbieder

  # R-031; B-002 OP003 [F]; K1 [P]. V-K3. Alleen via de API: het scherm kent de keuze alleen met een reden.
  Scenario: "Niet via het berichtenverkeer" vraagt een reden
    Gegeven "Kees" heeft een aanvraag gedaan voor "hulp bij het huishouden" bij een melding van "Fatima"
    Als "Fatima" probeert een toekenning voor te bereiden met "niet via het berichtenverkeer" zonder reden
    Dan wordt dat geweigerd omdat de reden voor "niet via het berichtenverkeer" ontbreekt

  # R-031, R-024; B-020 art. 15 lid 1; B-019 dictum 2 [F]; K6 [P]. V-K13. Via de API en de browser (portaal).
  Scenario: De inwoner ziet dat zijn gegevens naar de aanbieder gingen
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En het bericht "WMO301" voor "Kees" is verzonden
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn melding van vandaag dat zijn gegevens automatisch zijn verstrekt aan de aanbieder, met de naam van de aanbieder
    En staat er geen medewerker, geen tijdstip en geen kenmerk van het bericht bij

  # --- Het retourbericht (R-032) ------------------------------------------------------

  # R-032; B-002 IV028 [F]; K3 [P]. V-K8. Via de API.
  Scenario: Een goedkeurend retourbericht geeft geen taak
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En de aanbieder keurt het bericht goed
    Als het retourbericht is verwerkt
    Dan is het bericht "WMO301" voor "Kees" goedgekeurd
    En heeft "Fatima" geen taak "retourbericht" bij de melding van "Kees"

  # R-032; B-002 IV028, OP286, OP065 [F]; K3 [P]. V-K7. Via de API; het scherm Mijn taken loopt mee in "Na een afkeur verstuurt de consulent de toewijzing opnieuw".
  Scenario: Een afkeurend retourbericht wordt een taak voor de consulent
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En de aanbieder keurt het bericht af
    Als het retourbericht is verwerkt
    Dan heeft "Fatima" een open taak "retourbericht" bij de melding van "Kees", met de aanleiding "afgekeurd" en de retourcode
    En noemt de taak geen gegevens van "Kees"
    En houdt de toewijzing haar toewijzingsnummer

  # R-032; B-002 IV028, OP090 [F]; K2 en K3 [P]. V-K5 en V-K6. Via de API; de verzenddag in het verleden is
  # een testgegeven via de database-driver.
  Scenario: Blijft het retourbericht uit, dan komt er na de retourtermijn een taak
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En het bericht "WMO301" voor "Kees" is twee weken geleden verzonden en er kwam geen retourbericht
    Als de ketenverzender zijn ronde doet
    Dan heeft "Fatima" een open taak "retourbericht" bij de melding van "Kees", met de aanleiding "uitgebleven"

  # R-032; R-010; ADR-0029 (de eigenaar van een taak is afgeleid) [F]; K3 [P]. V-K9. Via de API.
  # ADR-0038 optie 6A [F] (besloten 2026-12-10): de melding is na de bekendmaking afgerond; met een open taak kan ze
  # nog worden herverdeeld.
  Scenario: De taak volgt de consulent van de melding
    Gegeven "Fatima" heeft een open taak "retourbericht" bij de melding van "Kees", met de aanleiding "afgekeurd"
    Als teamleider "Tara" de melding van "Kees" herverdeelt naar "Daan" met reden "te hoge belasting"
    Dan staat de taak "retourbericht" bij de taken van "Daan"
    En staat ze niet meer bij de taken van "Fatima"

  # --- Opnieuw versturen (R-033) ------------------------------------------------------

  # R-033, R-032; B-002 TR056, IV066 [F]; K4 [P]. V-K11. Via de API en de browser (werkplek, vanuit de taak).
  Scenario: Na een afkeur verstuurt de consulent de toewijzing opnieuw
    Gegeven "Fatima" heeft een open taak "retourbericht" bij de melding van "Kees", met de aanleiding "afgekeurd"
    Als "Fatima" de toewijzing opnieuw verstuurt
    Dan staat er een nieuw bericht "WMO301" voor de aanbieder klaar, met een ander kenmerk en hetzelfde toewijzingsnummer
    En is de taak "retourbericht" afgehandeld
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de toewijzing opnieuw heeft verstuurd

  # R-033; B-002 OP090 [F]; K4 [P]: na een transportfout hetzelfde bericht, vanzelf. V-K10. Via de API.
  Scenario: Na een transportfout biedt de verzender hetzelfde bericht opnieuw aan
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En de eerste poging om het bericht te versturen mislukte door een transportfout
    Als de ketenverzender zijn volgende ronde doet
    Dan is hetzelfde bericht verzonden, met hetzelfde kenmerk
    En is er één verstrekking aan de aanbieder in de audittrail van gemeente "Vlietdorp", niet twee

  # R-033, R-005 [P]: alleen de consulent van de melding. [Q] Geen concept-case; negatieve test uit security.md.
  # Alleen via de API (Daan ziet de taak niet).
  Scenario: Een andere consulent kan de toewijzing niet opnieuw versturen
    Gegeven "Fatima" heeft een open taak "retourbericht" bij de melding van "Kees", met de aanleiding "afgekeurd"
    Als "Daan" probeert de toewijzing opnieuw te versturen
    Dan wordt dat geweigerd alsof de melding niet bestaat
    En staat de geweigerde poging van "Daan" in de audittrail van gemeente "Vlietdorp"

  # Niet opgenomen:
  # - De retourtermijn op vaste dagen, over een weekend en een feestdag (V-K5): in de unittests met de concept-cases.
  # - Twee keer tegelijk opnieuw versturen (V-K12): in een `*-gelijktijdig`-test (ADR-0033).
  # - Elk element van de WMO301 en de validatie tegen de XSD: de unittest van stap C1 (ADR-0039).
  # - Heuvelstad: hetzelfde gedrag met een andere aanbieder en een ander product; in de integratietest.
  # - Wijzigen en intrekken van een toewijzing, een pgb en de andere berichten van iWmo: buiten stap 9.
