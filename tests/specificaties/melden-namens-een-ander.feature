# language: nl
# Goedgekeurd door Matthijs, 2026-12-08.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-006, R-007, R-014); ADR-0024 (P3, P6), ADR-0026, ADR-0028;
#   B-001 art. 1.1.1 (de cliënt is degene door of namens wie de melding is gedaan) en art. 2.3.2 lid 8; B-007 art. 2:8.
#   De code: de use cases apps/api/src/wmo-melding/application/melding-indienen.ts, eigen-zaak-inzien.ts,
#   eigen-verslag-inzien.ts en verslag-verstrekken.ts; de route POST /portaal/meldingen met melding.voor "ander" en het
#   BSN van de cliënt (portaal.controller.ts). Het gedrag staat al in melden.test.ts, verstrekken.test.ts en
#   verstrekken.integratie.test.ts.
# Testgebruikers (LES-0011): Marieke stemt nooit in met berichten via het portaal. De instemming bij een melding namens
#   een ander geldt voor de melder zelf (R-007; melding-indienen.ts legt haar vast bij de melder): Marieke meldt hier dus
#   nooit met instemming. Kees heeft al ingestemd; dat kan niet terug. Daarom meldt Marieke namens Kees als de cliënt
#   moet hebben ingestemd, en Kees namens Marieke als de cliënt niet mag hebben ingestemd. De driver neemt het BSN van de
#   cliënt uit apps/api/src/personen/adapters/testinwoners.ts; het BSN staat niet in de specificatie.
# Voorstel voor de bouw: alleen via de API (ALLEEN_VIA_DE_API), voor alle scenario's in dit bestand, met de reden "het
#   portaal biedt melden namens een ander nog niet aan; elk scenario begint met zo'n melding". Het meldscherm meldt alleen
#   voor zichzelf (ADR-0026). Gaat het portaal dat wel bieden, dan kunnen de weigeringen via het adres van de zaak en van
#   het verslag naar de browser, zoals "Een inwoner van een andere gemeente ziet een melding niet".
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): melden namens een ander (als Als en als Gegeven, met en zonder
#   instemming), "staat de melding van … bij de zaken van …", "ziet … de melding die zij/hij namens … deed niet bij de
#   eigen zaken", de melding en het verslag "die zij namens … deed" proberen te bekijken of te lezen, het verslag bij die
#   melding lezen als cliënt, en de auditregel van het melden namens een ander. Na te gaan of de bestaande stappen voor
#   het verslag (verslag.stappen.ts) de melding namens een ander vinden: ze zoeken de melding op de naam van de inwoner.
#   "staat de geweigerde poging in de audittrail" (werkvoorraad.stappen.ts) moet bij het verslag objecttype "verslag"
#   verwachten (GC-066), niet "melding".
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Melden namens een ander
  Als inwoner wil ik een melding doen voor iemand die het zelf niet doet, zodat de gemeente die persoon kan helpen,
  terwijl de inhoud van de zaak en het verslag alleen van die persoon blijven.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"

  # --- Melden -----------------------------------------------------------------------

  # R-007 (twee personen: de melder met de rol "melder namens", de ander met de rol "cliënt"; de lijst van eigen
  # meldingen toont alleen meldingen waarin de inwoner cliënt is), R-008 (de melder krijgt de ontvangstbevestiging),
  # R-005; B-001 art. 1.1.1; GC-024 (de betrokkenheden en de auditregel "melding indienen" met de melder als actor en
  # doel "melden"). Dat de melding bij de zaken van Kees staat en niet bij die van Marieke: R-007; [Q] geen golden case
  # (de unittest "de melder namens ziet de melding niet in de lijst" toetst het). Een bericht met de bevestiging voor
  # een van beiden toetst dit scenario niet: een [Q] in R-021.
  Scenario: Een inwoner meldt namens een ander; de melding staat bij de zaken van de cliënt
    Als "Marieke" zich meldt namens "Kees" zonder in te stemmen met berichten via het portaal
    Dan ziet "Marieke" de ontvangstbevestiging na het melden
    En staat de melding van "Marieke" bij de zaken van "Kees" met de status "nieuw"
    En ziet "Marieke" de melding die zij namens "Kees" deed niet bij haar eigen zaken
    En staat in de audittrail van gemeente "Vlietdorp" dat "Marieke" namens een ander een melding heeft ingediend, met doel "melden" en tijdstip

  # --- Wat de melder namens niet ziet -----------------------------------------------

  # R-007 (de inhoud ziet in het portaal alleen de cliënt; de melder namens krijgt een weigering met een auditregel),
  # R-005; ADR-0024 P3 en P6; GC-026: "raadplegen geweigerd", objecttype "melding", actor Marieke, doel "eigen zaak
  # volgen", en geen hulpvraag of gegevens van Kees in het antwoord.
  Scenario: Wie namens een ander meldde, ziet de inhoud van de melding niet
    Gegeven "Marieke" heeft zich gemeld namens "Kees" zonder in te stemmen met berichten via het portaal
    Als "Marieke" probeert de melding die zij namens "Kees" deed te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-014 (in het portaal ziet alleen de cliënt het verslag; wie de melding namens een ander deed, krijgt een
  # weigering), R-007, R-005; GC-066: "raadplegen geweigerd", objecttype "verslag", actor Marieke, doel "eigen zaak
  # volgen". Verstrekken kan hier: Kees is de cliënt en heeft ingestemd met berichten via het portaal (R-014; de
  # instemming van de cliënt telt, verslag-verstrekken.ts). Dat Kees het verslag wel leest: R-014; GC-065 toetst het
  # bij een melding voor zichzelf, [Q] geen golden case bij een melding namens hem.
  Scenario: Wie namens een ander meldde, leest het verslag niet; de cliënt wel
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En "Marieke" heeft zich gemeld namens "Kees" zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En "Fatima" heeft het verslag verstrekt
    Als "Marieke" probeert het verslag te lezen bij de melding die zij namens "Kees" deed
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"
    En leest "Kees" het verslag bij de melding die "Marieke" namens hem deed

  # --- De instemming hoort bij de melder --------------------------------------------

  # R-007 (de instemming met berichten via het portaal geldt voor de inwoner zelf, nooit voor de cliënt namens wie hij
  # meldt), R-014 (verstrekken kan alleen als de cliënt heeft ingestemd; een melding namens een ander kan dus nog niet
  # worden verstrekt tot de cliënt zelf instemt); B-007 art. 2:8. De reden "geen instemming" (ADR-0028, aanvulling
  # 2026-11-14). Kees stemt in bij het melden; Marieke, de cliënt, heeft nooit ingestemd. [Q] Geen golden case.
  Scenario: Instemmen bij een melding namens een ander geldt niet voor de cliënt
    Gegeven "Kees" heeft zich gemeld namens "Marieke" en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    Als "Fatima" probeert het verslag te verstrekken
    Dan wordt dat geweigerd, omdat "Marieke" niet heeft ingestemd met berichten via het portaal
    En kan "Marieke" geen verslag lezen in het portaal

  # --- Alleen als de gemeente het aanzet --------------------------------------------

  # R-007 (melden namens een ander staat uit tot de gemeente het aanzet; AUD-031, akkoord van Matthijs op 2026-12-24), R-005;
  # GC-222: "melding indienen geweigerd", doel "melden". Vlietdorp heeft het aan, Heuvelstad niet. Er komt geen melding, dus
  # testbeheer merkt de audittrail vóór de poging. Alleen via de API, zoals de rest van dit bestand.
  Scenario: Melden namens een ander kan niet in een gemeente die dat niet aanzette
    Gegeven inwoner "Anita" woont in gemeente "Heuvelstad"
    Als "Anita" probeert zich te melden namens "Kees"
    Dan wordt dat geweigerd
    En staat in de audittrail van gemeente "Heuvelstad" dat "Anita" probeerde te melden namens een ander, met doel "melden"

# Niet opgenomen
# - Mag de melder namens de status van de melding zien (V1)? Een [Q] in R-007, bij de privacy officer; GC-025 wacht
#   daarop. Daarom ook geen scenario over wat Marieke na het melden nog van de zaak ziet, behalve de weigeringen.
# - Hoe een melder aantoont namens een ander te mogen melden (P3): een [Q] in R-007.
# - Een opgegeven BSN dat de BRP niet bevestigt (RG10): een [Q] in R-007. [F] De code weigert het nu wel (422, met een
#   auditregel "melding indienen geweigerd", #290); een scenario volgt als de vraag beantwoord is.
# - Namens een ander melden met het eigen BSN (RG12): [F] de code weigert het nu, maar melding-indienen.ts noemt
#   corrigeren of als zelfmelding behandelen een [Q]; regels.md noemt het niet.
# - Namens een ander zonder BSN, met naam, geboortedatum en adres (R-006, met een taak bij een mogelijke dubbel,
#   GC-021): gebouwd, maar het gedrag zit in het koppelen (R-006), en de [Q]'s V7 en V8 daar gaan over wie die taak
#   afhandelt en hoe namen worden vergeleken.
# - Een bericht met de bevestiging bij een melding namens een ander, en aan wie: een [Q] in R-021.
# - Een nummer dat de elfproef niet haalt (R-006): geen gedrag van melden namens een ander; een fout in de invoer aan de
#   grens (400, bsn-invoer.ts), vóór de use case.
