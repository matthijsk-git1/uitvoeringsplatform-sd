# language: nl
# CONCEPT van Claude Code (fase A van stap 10, stap A5, 2026-12-20). Nog niet goedgekeurd; alleen Matthijs keurt goed
#   en verplaatst naar tests/specificaties/.
# Bron: docs/context/archief/regels.md (R-034, R-035, R-036), met daarin B-001 art. 5.3.4 lid 1, B-022 art. 5.3,
#   B-038 art. 2.5 en 4.2, B-039 art. 4.1 en B-052 (8.1.1) [F]; de besluiten ST1 tot en met ST8 in
#   docs/ontwerp/plan-stap-10.md [P]. ADR-0040 en ADR-0041 (voorgesteld, nog niet besloten).
# Concept-cases: V-B1 tot en met V-B8 en V-V1 tot en met V-V12 in docs/context/archief/wacht-op-plan/ (voorstellen; de
#   golden cases schrijft Matthijs). Elk scenario noemt de zijne.
# Er is nog niets gebouwd. De namen tussen aanhalingstekens ("geen categorie", "wacht op controle", "geen akkoord",
#   "niet aan de beurt") zijn een voorstel tot de ADR's besloten zijn.
# Vijftien jaar wachten kan een test niet. Een zaak "van zestien jaar geleden" is een testgegeven via de database, met
#   alle datums en auditregels zoveel teruggezet; de lijst en het vernietigen rekenen met de echte klok (R-036).
# Vernietigen is een beheercommando, geen route (ADR-0041, optie 6A). Een stap start het commando voor één gemeente,
#   zoals de stappen voor back-up en herstel. [Q] Of dat in de job omgeving kan (daar is geen cluster), of alleen in
#   de job cluster: bij de bouw van stap C8.
# Via de browser (ADR-0006) [P]: "De consulent ziet bij de zaak hoe lang ze bewaard wordt" (werkplek), "De inwoner
#   ziet hoe lang de gemeente bewaart" (portaal) en "De teamleider geeft akkoord" (werkplek). De andere alleen via de
#   API: het commando, de verklaring en de audittrail hebben geen scherm.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen zaak.
# [Q] Open, voor Matthijs: 29 februari wordt 1 maart (V-B4; alleen in de unittests, niet hier). Het doel van de
#   teamleider bij de lijst ("bewaartermijn bewaken", ADR-0041 optie 2A).

Functionaliteit: Bewaren en vernietigen
  Als gemeente wil ik bij elke zaak weten hoe lang ze bewaard moet worden en waarom, en wil ik een zaak pas
  vernietigen als de termijn voorbij is en iemand van de afdeling ernaar heeft gekeken, zodat ik niets te vroeg en
  niets te lang bewaar.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Anita" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En gemeente "Vlietdorp" bewaart een verstrekte Wmo-voorziening vijftien jaar, op grond van "Wmo 2015 art. 5.3.4"

  # --- Bewaren (R-034) ----------------------------------------------------------------

  # R-034; B-001 art. 5.3.4 lid 1; B-052 (8.1.1); B-038 art. 2.5 [F]; ST3 [P]. V-B1. Via de API en de werkplek.
  Scenario: De consulent ziet bij de zaak hoe lang ze bewaard wordt
    Gegeven de beschikking voor "Kees" is vandaag bekendgemaakt
    Als "Fatima" de zaak van "Kees" bekijkt
    Dan ziet zij de categorie "8.1.1" en de grondslag "Wmo 2015 art. 5.3.4"
    En ziet zij als laatste wijziging vandaag
    En ziet zij als vroegste dag van vernietigen vandaag over vijftien jaar

  # R-034; B-001 art. 5.3.4 lid 1 [F]; ST3 [P]. V-B2 en V-B3. Via de API.
  Scenario: Vastleggen schuift de vroegste dag op, bekijken niet
    Gegeven een afgeronde zaak van "Kees" met de laatste wijziging een jaar geleden
    En bij die zaak staat een open taak "retourbericht" voor "Fatima"
    Als "Fatima" de zaak bekijkt
    Dan is de laatste wijziging van de zaak nog een jaar geleden
    Als "Fatima" de toewijzing opnieuw verstuurt vanuit de taak
    Dan is de laatste wijziging van de zaak vandaag
    En is de vroegste dag van vernietigen vandaag over vijftien jaar

  # R-034; B-052 par. 1.4 [F]; ST4 [P]. V-B5. Via de API.
  Scenario: Een melding die nog loopt, heeft geen categorie
    Gegeven een melding van "Kees" in behandeling bij "Fatima"
    Als "Fatima" de zaak van "Kees" bekijkt
    Dan ziet zij "geen categorie" en geen vroegste dag van vernietigen

  # R-034, R-018; B-052 par. 1.5; B-038 art. 2.5 [F]. V-B6. Via de API.
  Scenario: Een document neemt de categorie en de dag van zijn zaak over
    Gegeven de beschikking voor "Kees" is vandaag bekendgemaakt
    En bij de zaak hoort een document dat "Fatima" een maand geleden toevoegde
    Als "Fatima" de documenten van de zaak bekijkt
    Dan ziet zij bij het document de categorie "8.1.1"
    En ziet zij bij het document als vroegste dag van vernietigen vandaag over vijftien jaar

  # R-034; B-020 art. 15 lid 1 onder d [F]; ST8 [P]. V-B8. Via de API en het portaal.
  Scenario: De inwoner ziet hoe lang de gemeente bewaart
    Gegeven de beschikking voor "Kees" is vandaag bekendgemaakt
    Als "Kees" zijn zaak bekijkt
    Dan ziet hij dat de gemeente zijn gegevens vijftien jaar na de laatste wijziging bewaart, op grond van de Wmo 2015
    En ziet hij geen datum van vernietigen

  # --- De lijst en de controle (R-035) ------------------------------------------------

  # R-035, R-005; B-022 art. 5.3 [F]; ST5 [P]; ADR-0020. V-V1 en V-V2. Via de API.
  Scenario: De teamleider ziet op de lijst wat aan de beurt is, zonder inhoud
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    En een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging veertien jaar geleden
    Als "Tara" de vernietigingslijst bekijkt
    Dan staat de zaak van zestien jaar geleden op de lijst, met de categorie, de grondslag, de laatste wijziging en de vroegste dag van vernietigen
    En staat de zaak van veertien jaar geleden niet op de lijst
    En staat er geen naam, geen BSN en geen tekst uit de zaak op de lijst
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" de zaak heeft geraadpleegd

  # R-035; ST5 [P]; ADR-0020. V-V2. Via de API.
  Scenario: Een consulent krijgt de vernietigingslijst niet
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    Als "Fatima" de vernietigingslijst opvraagt
    Dan wordt dat geweigerd

  # R-035; ST5 [P]. V-V1. Via de API en de werkplek.
  Scenario: De teamleider geeft akkoord
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    Als "Tara" akkoord geeft op het vernietigen van de zaak
    Dan staat de zaak op de lijst met "akkoord, nog niet vernietigd"
    En bestaat de zaak nog
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" akkoord heeft gegeven

  # R-035; B-001 art. 5.3.4 lid 1 [F]; ST5 [P]. V-V3 en V-V4. Via de API.
  Scenario: Uitzonderen vraagt een reden en een einddatum
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    Als "Tara" de zaak uitzondert zonder reden
    Dan wordt dat geweigerd
    Als "Tara" de zaak uitzondert met een reden en een einddatum over een jaar
    Dan staat de zaak niet meer op de vernietigingslijst

  # --- Vernietigen (R-036) ------------------------------------------------------------

  # R-036, R-035; B-039 art. 4.1 [F]; ST5 [P]. V-V5. Via de API.
  Scenario: Zonder akkoord wordt er niets vernietigd
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    Als het vernietigen draait voor gemeente "Vlietdorp"
    Dan bestaat de zaak nog
    En staat in de audittrail van gemeente "Vlietdorp" dat het vernietigen van de zaak is geweigerd, met de reden "geen akkoord"

  # R-035, R-036, R-034; ST5 [P]. V-V6. Via de API.
  Scenario: Een akkoord vervalt als de zaak daarna verandert
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    En bij die zaak staat een open taak "retourbericht" voor "Fatima"
    En "Tara" heeft akkoord gegeven op het vernietigen van de zaak
    Als "Fatima" de toewijzing opnieuw verstuurt vanuit de taak
    En het vernietigen draait voor gemeente "Vlietdorp"
    Dan bestaat de zaak nog
    En staat de zaak niet meer op de vernietigingslijst

  # R-036; B-022 art. 5.3; B-038 art. 4.2 [F]; ST5 [P]. V-V7. Via de API.
  Scenario: Met akkoord gaat de zaak weg en blijft er een verklaring
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    En bij de zaak hoort een document
    En "Tara" heeft akkoord gegeven op het vernietigen van de zaak
    Als het vernietigen draait voor gemeente "Vlietdorp"
    Dan bestaat de zaak niet meer, en het verslag, de beschikking en het document ook niet
    En is het document niet meer op te halen uit de objectopslag
    En is er één verklaring van vernietiging voor de zaak, met de categorie "8.1.1" en het akkoord van "Tara"
    En staat in de verklaring geen naam en geen BSN
    En ziet "Kees" de zaak niet meer in het portaal

  # R-036, R-024; ST6 [P]; LES-0009. V-V9. Via de API.
  Scenario: De auditregels van een vernietigde zaak blijven
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    En "Tara" heeft akkoord gegeven op het vernietigen van de zaak
    Als het vernietigen draait voor gemeente "Vlietdorp"
    Dan staan de auditregels van de zaak nog in de audittrail van gemeente "Vlietdorp"
    En staat in de audittrail van gemeente "Vlietdorp" dat beheer de zaak heeft vernietigd

  # R-036; P9 [P]; B-020 art. 5 lid 1 onder e [F]. V-V8. Via de API.
  Scenario: De persoon blijft zolang hij nog een zaak heeft
    Gegeven een afgeronde zaak van "Kees" in het team van "Tara" met de laatste wijziging zestien jaar geleden
    En een melding van "Kees" in behandeling bij "Fatima"
    En "Tara" heeft akkoord gegeven op het vernietigen van de afgeronde zaak
    Als het vernietigen draait voor gemeente "Vlietdorp"
    Dan ziet "Kees" in het portaal alleen de melding die nog loopt

  # R-036; ADR-0003; ADR-0012. V-V11. Via de API.
  Scenario: Vernietigen in de ene gemeente raakt de andere niet
    Gegeven een afgeronde zaak van "Anita" in gemeente "Heuvelstad" met de laatste wijziging zestien jaar geleden en een akkoord
    Als het vernietigen draait voor gemeente "Vlietdorp"
    Dan bestaat de zaak van "Anita" nog

# Niet opgenomen:
# - 29 februari (V-B4), de dag zelf tegenover de dag erna (V-V1) en de uitzondering die na de einddatum terugkomt
#   (V-V4): vaste datums, in de unittests van het domein.
# - Een contactmoment zonder melding (V-B7): er is geen scherm dat "geen categorie" bij een contactmoment toont.
# - Het herstel uit een back-up van vóór de vernietiging (V-V10): in scripts/cluster/oefen-herstel.sh (LES-0009).
# - Twee runs tegelijk (V-V12): een integratietest met twee echte transacties (LES-0015).
# - Het object dat blijft liggen als de objectopslag faalt (ADR-0041, optie 4A): een integratietest.
# - Vernietigen op verzoek van de inwoner (B-001 art. 5.3.5): buiten stap 10.
