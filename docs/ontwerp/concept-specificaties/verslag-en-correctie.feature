# language: nl
# CONCEPT, opgesteld door Claude Code op 2026-10-27 (drift-check #134, punt 3).
# Inhoudelijk goedgekeurd door Matthijs op 2026-10-28 (herstelplan 3.2). Hij verplaatst het naar tests/specificaties/
# en vervangt deze drie regels door "Goedgekeurd door Matthijs, 2026-10-28".
# Bron: docs/context/wmo-melding/regels.md (R-012, R-014, R-017); ADR-0028, ADR-0029.
#   Voorbeeld 6 in docs/ontwerp/flows-walking-skeleton.md.
# Kernhandeling (ADR-0006, aanvulling 2026-10-27). Eerst alleen via de API: de werkplek heeft nog geen
# scherm voor het verslag (ALLEEN_VIA_DE_API, met reden).
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust.

Functionaliteit: Het verslag van het onderzoek en een correctie
  Als inwoner wil ik het verslag van het onderzoek lezen en om een correctie vragen als het niet
  klopt, en zien wat de consulent daarmee deed, zodat het verslag weergeeft wat er besproken is.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En inwoner "Sam" woont in gemeente "Vlietdorp"
    En inwoner "Noor" woont in gemeente "Vlietdorp"
    En "Sam" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Sam" is toegewezen aan "Fatima"

  # --- Verstrekken ------------------------------------------------------------------

  # R-014; GC-054, GC-065
  Scenario: De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal
    Gegeven "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    Als "Fatima" het verslag verstrekt
    Dan leest "Sam" het verslag in het portaal, met de zeven onderwerpen en de dag van verstrekken
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het verslag heeft verstrekt, met doel "onderzoek" en tijdstip

  # R-014; GC-055
  Scenario: Een verslag met een leeg onderwerp kan niet worden verstrekt
    Gegeven "Fatima" heeft zes van de zeven onderwerpen van het verslag ingevuld
    Als "Fatima" probeert het verslag te verstrekken
    Dan wordt dat geweigerd, met de letter van het lege onderwerp
    En kan "Sam" geen verslag lezen in het portaal

  # R-014; Awb art. 2:8 (B-007): elektronisch alleen als de cliënt uitdrukkelijk heeft ingestemd. Verstrekken per
  # post bestaat nog niet. Geen golden case. Toegevoegd op verzoek van Matthijs, 2026-10-28. Noor stemt nooit in
  # (LES-0011).
  Scenario: Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt
    Gegeven "Noor" heeft zich gemeld zonder in te stemmen met berichten via het portaal
    En de melding van "Noor" is toegewezen aan "Fatima"
    En "Fatima" heeft alle zeven onderwerpen van het verslag bij de melding van "Noor" ingevuld
    Als "Fatima" probeert het verslag bij de melding van "Noor" te verstrekken
    Dan wordt dat geweigerd, omdat "Noor" niet heeft ingestemd met berichten via het portaal
    En kan "Noor" geen verslag lezen in het portaal

  # R-014: in het portaal ziet alleen de cliënt het verslag
  Scenario: Alleen de cliënt leest het verslag
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Noor" probeert het verslag bij de melding van "Sam" te lezen
    Dan wordt dat geweigerd

  # --- Een correctie ----------------------------------------------------------------

  # R-017; GC-058
  Scenario: Een correctieverzoek wordt een taak voor de consulent
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Sam" om een correctie vraagt
    Dan heeft "Fatima" een open taak voor het correctieverzoek
    En is het verslag niet veranderd

  # R-017; GC-059, GC-061
  Scenario: De consulent past het verslag aan en de inwoner ziet de nieuwe versie
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Sam" heeft om een correctie gevraagd
    Als "Fatima" de correctie verwerkt in een onderwerp
    Dan leest "Sam" de nieuwe versie van het verslag
    En ziet "Sam" dat het correctieverzoek is verwerkt
    En is de taak van "Fatima" afgehandeld

  # R-017; GC-060, GC-061
  Scenario: De consulent neemt de correctie niet over en de inwoner leest waarom
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Sam" heeft om een correctie gevraagd
    Als "Fatima" de correctie niet overneemt, met een uitleg
    Dan ziet "Sam" dat het correctieverzoek niet is overgenomen, met de uitleg
    En leest "Sam" nog steeds dezelfde versie van het verslag

  # R-017
  Scenario: Een correctieverzoek wordt maar één keer afgehandeld
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Sam" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie niet overgenomen, met een uitleg
    Als "Fatima" probeert de correctie alsnog te verwerken
    Dan wordt dat geweigerd

  # R-017, R-010: de taak gaat mee met de melding
  Scenario: Een andere consulent kan een correctie op een melding van een collega niet afhandelen
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Sam" heeft om een correctie gevraagd
    Als "Daan" probeert de correctie te verwerken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"
