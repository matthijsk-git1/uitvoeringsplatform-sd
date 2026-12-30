# language: nl
# Goedgekeurd door Matthijs, 2026-10-28.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-007, R-008, R-021; R-VB1 in besluiten-briefing-b.md);
#   ADR-0026. Voorbeelden 11, 13, 14 en 15 in docs/ontwerp/flows-walking-skeleton.md.
# Kernhandeling (ADR-0006, aanvulling 2026-10-27): via de API en via het portaal in de browser.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust.

Functionaliteit: Melden in het portaal
  Als inwoner wil ik mij in het portaal melden met mijn hulpvraag, en meteen zien tot wanneer
  de gemeente onderzoekt en wat ik zelf kan doen, zodat ik weet waar ik aan toe ben.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En inwoner "Anita" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"

  # --- De ontvangstbevestiging -----------------------------------------------------

  # R-001, R-008, R-VB1. Zonder vaste datum: de API leest de echte klok (ADR-0015). Keuze B uit de README,
  # Matthijs 2026-10-28. De vaste datums, ook het doorschuiven van zaterdag naar maandag, staan in de golden
  # cases (GC-001 t/m GC-003, GC-027 t/m GC-032) en de unittests.
  Scenario: De bevestiging noemt de uiterste datums en de cliëntondersteuning
    Als "Kees" zich meldt voor zichzelf
    Dan noemt de ontvangstbevestiging vandaag als meldingsdatum
    En noemt de bevestiging de uiterste datum van het onderzoek bij die meldingsdatum
    En noemt de bevestiging tot wanneer een persoonlijk plan in elk geval kan
    En noemt de bevestiging de gratis cliëntondersteuning, ook voor de mantelzorger

  # R-021, R-VB1; Awb art. 2:8: een bericht in het portaal alleen met instemming (GC-051)
  Scenario: Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten
    Als "Kees" zich meldt voor zichzelf en instemt met berichten via het portaal
    Dan staat de ontvangstbevestiging bij de berichten van "Kees"

  # R-021; Awb art. 2:8
  Scenario: Wie niet instemt met berichten via het portaal, krijgt de bevestiging niet als bericht
    Als "Marieke" zich meldt voor zichzelf zonder in te stemmen met berichten via het portaal
    Dan ziet "Marieke" de ontvangstbevestiging na het melden
    En staat er geen bericht bij de berichten van "Marieke"

  # --- De eigen zaken ---------------------------------------------------------------

  # R-007; R-004 voor de status
  Scenario: Een nieuwe melding staat bij de eigen zaken, met status en uiterste datum
    Als "Kees" zich meldt voor zichzelf
    Dan staat de melding bij de zaken van "Kees" met de status "nieuw"
    En met de uiterste datum van het onderzoek uit de bevestiging

  # R-007 (P3: alleen meldingen waarin de inwoner cliënt is)
  Scenario: Een inwoner ziet alleen de eigen meldingen
    Gegeven "Kees" heeft zich gemeld
    En "Marieke" heeft zich gemeld
    Als "Kees" de eigen zaken bekijkt
    Dan ziet "Kees" de eigen melding
    En ziet "Kees" de melding van "Marieke" niet

  # R-005, R-007: elke raadpleging en wijziging staat in de audittrail, met doel
  Scenario: Het melden staat in de audittrail, met doel en tijdstip
    Als "Kees" zich meldt voor zichzelf
    Dan staat in de audittrail van gemeente "Vlietdorp" dat "Kees" een melding heeft ingediend, met doel "melden" en tijdstip

  # --- Na het melden: het werk verdelen ---------------------------------------------
  # Toegevoegd door Claude Code op 2026-10-28 (herstelplan, stap 2.4; audit T-02). Het gedrag staat al in een
  # integratietest (keten-melden-verdelen.integratie.test.ts); deze scenario's maken het een kernhandeling.
  # Welk team meldingen uit het portaal krijgt, en met welke regel, is inrichting per gemeente (ADR-0027).

  # R-009, C-R02 (GC-039), ADR-0027
  Scenario: In Heuvelstad komt een melding bij de consulent met de minste openstaande meldingen
    Gegeven meldingen uit het portaal in gemeente "Heuvelstad" worden verdeeld op caseload
    En "Iris" heeft in dat team de minste openstaande meldingen
    Als "Anita" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Iris"
    En staat in de audittrail van gemeente "Heuvelstad" dat het systeem de melding heeft toegewezen, met doel "werk verdelen"

  # R-081 en R-082 (GC-038), ADR-0027, aanvulling 2026-12-29. Het team heeft hier geen verdeelregel, dus de teamleider wijst toe.
  Scenario: Een melding komt bij het team van de wijk waar de inwoner woont
    Gegeven "Team Duin" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Duin"
    En de wijk waar "Kees" woont hoort bij "Team Duin"
    Als "Kees" zich meldt voor zichzelf
    Dan ligt de melding zonder consulent bij "Team Duin"
    En ziet "Tara" de melding in de teamwerkvoorraad

  # R-082 (GC-041), ADR-0027, aanvulling 2026-12-29. Bij een onbekend adres gebeurt hetzelfde; dat toetsen de golden cases.
  Scenario: Een melding uit een wijk zonder team komt bij het team dat de nieuwe meldingen krijgt
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden niet automatisch verdeeld
    En "Tara" is teamleider van het team dat die meldingen krijgt
    En de wijk waar "Kees" woont hoort bij geen team
    Als "Kees" zich meldt voor zichzelf
    Dan is de melding aan niemand toegewezen
    En ziet "Tara" de melding in de teamwerkvoorraad

  # --- Weigeren ---------------------------------------------------------------------

  # ADR-0003, ADR-0012: geen pad naar de database van een andere gemeente; een weigering is 404 met een auditregel
  Scenario: Een inwoner van een andere gemeente ziet een melding niet, ook niet met het nummer
    Gegeven "Kees" heeft zich gemeld
    Als "Anita" probeert de melding van "Kees" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"

  # ADR-0026: het portaal is alleen voor inwoners
  Scenario: Een medewerker kan zich niet melden in het portaal
    Als "Fatima" probeert zich te melden in het portaal
    Dan wordt dat geweigerd
