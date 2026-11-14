# language: nl
# CONCEPT van Claude Code, 2026-11-14 (C1, plan-werkplek-contactmoment.md). Nog niet goedgekeurd; Matthijs
#   verplaatst het naar tests/specificaties/ (keuze 4 van het plan van aanpak). Cucumber leest deze map niet.
# Bijgewerkt 2026-11-14 (avond): goedgekeurd door Matthijs ("Alles akkoord en doen"), ook het voorstel [P] hieronder
#   om drie scenario's alleen via de API te draaien. "Nog niet goedgekeurd" hierboven is daarmee ingehaald. Wacht op
#   het verplaatsen; dat doet Matthijs, en hij vervangt dan deze kopregels (README.md, "Overnemen"). Daarna C2.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-019; R-VB2 en de besluiten voor de bouw B1 en B4 in
#   besluiten-briefing-b.md); ADR-0032; docs/dreigingsmodel/contactmoment.md (CM1 tot en met CM7).
# Voorstel voor de bouw (C2): via de API en via de werkplek in de browser, met een DSL voor het contactmoment.
#   [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden): "maar één keer een melding" en "een anoniem contactmoment
#   kan geen melding worden". De werkplek biedt die poging niet aan: na het registreren en bij een anoniem
#   contactmoment is er geen knop, en het contactmoment van een collega is in de werkplek niet te vinden (er is geen
#   route die een contactmoment teruggeeft, CM2 en CM12). Om dezelfde reden alleen via de API: "een consulent
#   registreert het contactmoment van een collega" (ADR-0032). Dat scenario is een achtste, naast de zeven uit het
#   plan (review #243, K5): zonder dat scenario toetst geen scenario dat de uitzondering van ADR-0032 ook echt mag.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust.
# Geen vaste datum: de API leest bij het vastleggen de echte klok (ADR-0015), zoals bij melden in het portaal
#   (keuze B, 2026-10-28). De vaste datums van GC-034 staan in de golden cases en de unittests.

Functionaliteit: Contactmoment vastleggen
  Als consulent wil ik een vraag die geen melding is vastleggen als contactmoment, anoniem of bij een inwoner
  die de gemeente al kent, en zo'n contactmoment als melding registreren als het al een melding was, zodat er
  zicht is op wat er binnenkomt zonder dat een melding wordt weggezet.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Sam" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"

  # --- Vastleggen -------------------------------------------------------------------

  # R-019, R-VB2; GC-033. Anoniem: geen persoonsgegevens, dus geen regel in de audittrail (R-005, B1.2)
  Scenario: Een consulent legt een anonieme vraag vast, zonder regel in de audittrail
    Als "Fatima" een anoniem contactmoment vastlegt over een algemene voorziening, binnengekomen per telefoon
    Dan is het contactmoment vastgelegd, aan geen inwoner
    En is er geen melding voor het contactmoment
    En staat het contactmoment niet in de werkvoorraad van "Fatima"
    En staat er niets over het contactmoment in de audittrail van gemeente "Vlietdorp"

  # R-019, R-VB2, R-005; ADR-0032 (het antwoord noemt alleen of het aan een inwoner hangt, CM1 en CM5)
  Scenario: Een consulent legt een vraag vast bij een inwoner die de gemeente kent
    Gegeven "Sam" heeft zich gemeld
    Als "Fatima" een contactmoment vastlegt over een algemene voorziening bij "Sam", binnengekomen aan de balie
    Dan is het contactmoment vastgelegd aan een inwoner, zonder te noemen wie
    En is er geen melding voor het contactmoment
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het contactmoment heeft vastgelegd, met doel "contact vastleggen" en tijdstip

  # R-019 (geen nieuwe persoon bij een onbekend BSN); ADR-0032 (het orakel, CM1); CM5 (het BSN in geen auditregel)
  Scenario: Een BSN dat de gemeente niet kent, wordt geweigerd, met een regel in de audittrail
    Als "Fatima" probeert een contactmoment vast te leggen bij een BSN dat gemeente "Vlietdorp" niet kent
    Dan wordt dat geweigerd
    En kent gemeente "Vlietdorp" die persoon daarna nog steeds niet
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp", zonder het BSN

  # --- Registreren als melding ------------------------------------------------------

  # R-019, R-001; besluit B4; GC-034
  Scenario: Een contactmoment wordt een melding met de meldingsdatum van het contactmoment
    Gegeven "Sam" heeft zich gemeld
    En "Fatima" heeft een contactmoment vastgelegd bij "Sam"
    Als "Fatima" het contactmoment als melding registreert
    Dan is er een melding met "Sam" als cliënt
    En is de meldingsdatum van die melding de dag van het contactmoment
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" de melding heeft geregistreerd, met doel "melding ontvangen" en tijdstip

  # R-019; GC-034; ADR-0032 (elke consulent van de gemeente mag het, ook bij het contactmoment van een collega, CM2).
  # Registreren geeft geen toegang tot de melding: die volgt de verdeelregel (R-009) en de toewijzing (ADR-0015)
  Scenario: Een consulent registreert het contactmoment van een collega als melding
    Gegeven "Sam" heeft zich gemeld
    En "Fatima" heeft een contactmoment vastgelegd bij "Sam"
    Als "Daan" het contactmoment als melding registreert
    Dan is er een melding met "Sam" als cliënt
    En staat in de audittrail van gemeente "Vlietdorp" dat "Daan" de melding heeft geregistreerd, met doel "melding ontvangen" en tijdstip

  # R-019; GC-034 (één melding per contactmoment, CM7)
  Scenario: Een contactmoment wordt maar één keer een melding
    Gegeven "Sam" heeft zich gemeld
    En "Fatima" heeft een contactmoment vastgelegd bij "Sam"
    En "Fatima" heeft het contactmoment als melding geregistreerd
    Als "Daan" probeert het contactmoment nog eens als melding te registreren
    Dan wordt dat geweigerd
    En is er nog steeds één melding voor het contactmoment
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-019, R-VB2; GC-033 en GC-035 (zonder cliënt geen melding; de inwoner meldt zelf)
  Scenario: Een anoniem contactmoment kan geen melding worden
    Gegeven "Fatima" heeft een anoniem contactmoment vastgelegd
    Als "Daan" probeert het contactmoment als melding te registreren
    Dan wordt dat geweigerd
    En is er geen melding voor het contactmoment
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Wie ----------------------------------------------------------------------------

  # R-005 (het doel "contact vastleggen" hoort bij de rol consulent); ADR-0032 (CM3)
  Scenario: Een teamleider kan geen contactmoment vastleggen
    Als "Tara" probeert een anoniem contactmoment vast te leggen
    Dan wordt dat geweigerd
