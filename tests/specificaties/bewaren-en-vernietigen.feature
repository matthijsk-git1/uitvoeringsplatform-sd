# language: nl
# Goedgekeurd door Matthijs op 2026-12-21 (concept van Claude Code, fase A stap A5, bijgewerkt in fase C stap C8).
# Bron: docs/context/archief/regels.md (R-034, R-035, R-036), met daarin B-001 art. 5.3.4 lid 1, B-022 art. 5.3,
#   B-038 art. 2.5 en 4.2, B-039 art. 4.1 en B-052 (8.1.1) [F]; de besluiten ST1 tot en met ST8 in
#   docs/ontwerp/plan-stap-10.md [P]. ADR-0040 en ADR-0041 (besloten 2026-12-20).
# Op 2026-12-28 kwam het overzicht van uitgezonderde zaken erbij (geschreven door Claude Code; de merge door Matthijs is de goedkeuring).
# Golden cases: GC-172 tot en met GC-191, GC-267 en GC-268 in docs/context/archief/golden-cases/. Elk scenario noemt de zijne.
# Vijftien jaar wachten kan een test niet. Een zaak "van zestien jaar geleden" is een testgegeven via de database:
#   een afgeronde zaak met een toekenning, met alle datums en auditregels zoveel jaar terug. De lijst en het
#   vernietigen rekenen met de echte klok (R-036). De cliënt van zo'n zaak is een synthetische persoon zonder BSN,
#   geen testinwoner: het portaal kan een melding van vóór de feestdagentabel niet tonen ([Q] onderaan), en een
#   testinwoner is gedeeld (LES-0011).
# Vernietigen is een beheercommando, geen route (ADR-0041, optie 6A). De stap "beheer het vernietigen uitvoert" start
#   het gebouwde commando met --voer-uit, en alleen voor de zaken uit het verleden van het eigen scenario (--zaak):
#   zonder zou het elke zaak met akkoord in de gedeelde database vernietigen (LES-0011). Dat kan alleen waar het
#   commando naast de specificaties staat (de job omgeving); in het cluster vernietigt pnpm cluster:oefen-herstel.
# Via de browser (ADR-0006) [P]: "Een melding die nog loopt, heeft geen categorie" (werkplek), "De inwoner ziet hoe
#   lang de gemeente bewaart" (portaal), "De teamleider geeft akkoord" en "De teamleider ziet wat is uitgezonderd en
#   kiest een andere einddatum" (werkplek). De andere alleen via de API: het
#   commando, de verklaring en de audittrail hebben geen scherm, en elk scenario via de browser kost de job omgeving
#   ongeveer een minuut (ADR-0021); de redenen per scenario staan in tests/scenarios.ts.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen zaak.
# Gewijzigd ten opzichte van het concept van 2026-12-20: de zaken uit het verleden hebben een naam ("Z-1") en een
#   synthetische cliënt; "vastleggen" is een offerte toevoegen (opnieuw versturen vraagt een toewijzing met een bericht
#   van toen); de stand heet "akkoord"; de reden van een weigering staat in de uitvoer van het commando, niet in de
#   audit (R-036 [P]); het document in de objectopslag toetsen de integratietest en pnpm cluster:oefen-herstel; "de
#   persoon blijft" toetst de database, niet het portaal.
# [Q] Open, voor Matthijs: 29 februari wordt 1 maart (GC-175; alleen in de unittests, niet hier). Het portaal en het
#   scherm Besluit voorbereiden rekenen een termijn uit bij elke melding en falen op een datum buiten de
#   feestdagentabel (2026 tot en met 2028): een zaak blijft vijftien jaar, de tabel niet.

Functionaliteit: Bewaren en vernietigen
  Als gemeente wil ik bij elke zaak weten hoe lang ze bewaard moet worden en waarom, en wil ik een zaak pas
  vernietigen als de termijn voorbij is en iemand van de afdeling ernaar heeft gekeken, zodat ik niets te vroeg en
  niets te lang bewaar.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En toetser en besluitvormer "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Archief" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Archief"
    En gemeente "Vlietdorp" bewaart een verstrekte Wmo-voorziening vijftien jaar, op grond van "Wmo 2015 art. 5.3.4"

  # --- Bewaren (R-034) ----------------------------------------------------------------

  # R-034; B-001 art. 5.3.4 lid 1; B-052 (8.1.1); B-038 art. 2.5 [F]; ST3 [P]. GC-172. Via de API.
  Scenario: De consulent ziet bij de zaak hoe lang ze bewaard wordt
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    Als "Fatima" de melding van "Kees" bekijkt
    Dan ziet zij de categorie "8.1.1" en de grondslag "Wmo 2015 art. 5.3.4"
    En ziet zij als laatste wijziging vandaag
    En is de vroegste dag van vernietigen vijftien jaar na de laatste wijziging

  # R-034; B-001 art. 5.3.4 lid 1 [F]; ST3 [P]. GC-173 en GC-174. Via de API.
  Scenario: Vastleggen schuift de vroegste dag op, bekijken niet
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging een jaar geleden
    En "Fatima" heeft zaak "Z-1" bekeken
    Als "Fatima" zaak "Z-1" bekijkt
    Dan ziet zij als laatste wijziging de dag waarop zaak "Z-1" is afgehandeld
    Als "Fatima" een offerte toevoegt aan zaak "Z-1"
    En "Fatima" zaak "Z-1" bekijkt
    Dan ziet zij als laatste wijziging vandaag
    En is de vroegste dag van vernietigen vijftien jaar na de laatste wijziging

  # R-034; B-052 par. 1.4 [F]; ST4 [P]. GC-176. Via de API en de werkplek.
  Scenario: Een melding die nog loopt, heeft geen categorie
    Gegeven melding "M-1" van "Kees" met een hulpvraag is toegewezen aan "Fatima"
    Als "Fatima" melding "M-1" bekijkt
    Dan ziet zij dat de zaak geen categorie en geen vroegste dag van vernietigen heeft

  # R-034, R-018; B-052 par. 1.5; B-038 art. 2.5 [F]. GC-177. Via de API.
  Scenario: Een document neemt de categorie en de dag van zijn zaak over
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    En "Fatima" heeft een offerte toegevoegd aan de melding van "Kees"
    Als "Fatima" de documenten bij de melding van "Kees" bekijkt
    Dan ziet zij bij de offerte de categorie "8.1.1"
    En ziet zij bij de offerte als vroegste dag van vernietigen vandaag over vijftien jaar

  # R-034; B-020 art. 15 lid 1 onder d [F]; ST8 [P]. GC-179. Via de API en het portaal.
  Scenario: De inwoner ziet hoe lang de gemeente bewaart
    Gegeven de beschikking voor "Kees" is bekendgemaakt
    Als "Kees" bij zijn zaak leest hoe lang de gemeente bewaart
    Dan leest hij dat de gemeente de gegevens vijftien jaar bewaart, op grond van "Wmo 2015 art. 5.3.4"
    En leest hij geen datum van vernietigen

  # --- De lijst en de controle (R-035) ------------------------------------------------

  # R-035, R-005; B-022 art. 5.3 [F]; ST5 [P]; ADR-0020. GC-180 en GC-181. Via de API.
  Scenario: De teamleider ziet op de lijst wat aan de beurt is, zonder inhoud
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    En een afgeronde zaak "Z-2" bij "Fatima" in "Team Archief" met de laatste wijziging veertien jaar geleden
    Dan staat zaak "Z-1" op de vernietigingslijst van "Tara", met de categorie "8.1.1", de grondslag "Wmo 2015 art. 5.3.4", de laatste wijziging en de vroegste dag van vernietigen
    En staat zaak "Z-2" niet op de vernietigingslijst van "Tara"
    En staat er bij zaak "Z-1" op de vernietigingslijst van "Tara" geen hulpvraag en geen naam van de cliënt
    En staat in de audittrail van gemeente "Vlietdorp" dat een medewerker zaak "Z-1" op de vernietigingslijst heeft geraadpleegd, met doel "bewaartermijn bewaken"

  # R-035; ST5 [P]; ADR-0020. GC-181. Via de API.
  Scenario: Een consulent krijgt de vernietigingslijst niet
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    Als "Fatima" de vernietigingslijst probeert te bekijken
    Dan wordt dat geweigerd

  # R-035; ST5 [P]. GC-180. Via de API en de werkplek.
  Scenario: De teamleider geeft akkoord
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    Als "Tara" akkoord geeft op het vernietigen van zaak "Z-1"
    Dan staat zaak "Z-1" op de vernietigingslijst van "Tara" met de stand "akkoord"
    En bestaat zaak "Z-1" nog in gemeente "Vlietdorp"
    En staat in de audittrail van gemeente "Vlietdorp" dat een medewerker akkoord heeft gegeven op het vernietigen van zaak "Z-1", met doel "bewaartermijn bewaken"

  # R-035; B-001 art. 5.3.4 lid 1 [F]; ST5 [P]. GC-182 en GC-183. Via de API.
  Scenario: Uitzonderen vraagt een reden en een einddatum
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    Als "Tara" probeert zaak "Z-1" uit te zonderen zonder reden
    Dan wordt dat geweigerd
    Als "Tara" zaak "Z-1" uitzondert met een reden en een einddatum over een jaar
    Dan staat zaak "Z-1" niet meer op de vernietigingslijst van "Tara"

  # R-035 [P]; B-020 art. 5 lid 1 onder e [F]: niet langer bewaren dan nodig, dus een einddatum en een reden. GC-267 en GC-268.
  # Via de API en de werkplek.
  Scenario: De teamleider ziet wat is uitgezonderd en kiest een andere einddatum
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    Als "Tara" zaak "Z-1" uitzondert van vernietigen tot en met "2099-06-30" met de reden "Er loopt een klacht"
    Dan staat zaak "Z-1" niet meer op de vernietigingslijst van "Tara"
    En staat zaak "Z-1" bij "Tara" als uitgezonderd tot en met "2099-06-30" met de reden "Er loopt een klacht"
    Als "Tara" voor de uitgezonderde zaak "Z-1" "2099-04-30" als einddatum kiest met de reden "De klacht is bijna klaar"
    Dan staat zaak "Z-1" bij "Tara" als uitgezonderd tot en met "2099-04-30" met de reden "De klacht is bijna klaar"

  # --- Vernietigen (R-036) ------------------------------------------------------------

  # R-036, R-035; B-039 art. 4.1 [F]; ST5 [P]. GC-184. Via de API.
  Scenario: Zonder akkoord wordt er niets vernietigd
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    Als beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan bestaat zaak "Z-1" nog in gemeente "Vlietdorp"
    En noemt het commando bij zaak "Z-1" de reden "geen akkoord"
    En staat in de audittrail van gemeente "Vlietdorp" dat beheer het vernietigen van zaak "Z-1" heeft geweigerd, met doel "bewaartermijn bewaken"

  # R-035, R-036, R-034; ST5 [P]. GC-185. Via de API.
  Scenario: Een akkoord vervalt als de zaak daarna verandert
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    En "Tara" heeft akkoord gegeven op het vernietigen van zaak "Z-1"
    Als "Fatima" een offerte toevoegt aan zaak "Z-1"
    En beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan bestaat zaak "Z-1" nog in gemeente "Vlietdorp"
    En noemt het commando bij zaak "Z-1" de reden "niet aan de beurt"
    En staat zaak "Z-1" niet meer op de vernietigingslijst van "Tara"

  # R-036; B-022 art. 5.3; B-038 art. 4.2 [F]; ST5 [P]. GC-186. Via de API.
  Scenario: Met akkoord gaat de zaak weg en blijft er een verklaring
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    En "Tara" heeft akkoord gegeven op het vernietigen van zaak "Z-1"
    Als beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan bestaan de melding, de aanvraag, de beschikking en de persoon van zaak "Z-1" niet meer in gemeente "Vlietdorp"
    En is er één verklaring van vernietiging voor zaak "Z-1" in gemeente "Vlietdorp", met de categorie "8.1.1" en het akkoord van "Tara"
    En staat in de verklaring van zaak "Z-1" in gemeente "Vlietdorp" geen hulpvraag en geen naam van de cliënt
    En staat zaak "Z-1" niet meer op de vernietigingslijst van "Tara"

  # R-036, R-024; ST6 [P]; LES-0009. GC-188. Via de API.
  Scenario: De auditregels van een vernietigde zaak blijven
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    En "Tara" heeft akkoord gegeven op het vernietigen van zaak "Z-1"
    Als beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan staan de auditregels van vóór het vernietigen van zaak "Z-1" nog in de audittrail van gemeente "Vlietdorp"
    En staat in de audittrail van gemeente "Vlietdorp" dat beheer zaak "Z-1" heeft vernietigd, met doel "bewaartermijn bewaken"

  # R-036; P9 [P]; B-020 art. 5 lid 1 onder e [F]. GC-187. Via de API.
  Scenario: De persoon blijft zolang hij nog een zaak heeft
    Gegeven een afgeronde zaak "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging zestien jaar geleden
    En een afgeronde zaak "Z-2" van dezelfde persoon als "Z-1" bij "Fatima" in "Team Archief" met de laatste wijziging een jaar geleden
    En "Tara" heeft akkoord gegeven op het vernietigen van zaak "Z-1"
    Als beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan bestaat de persoon van zaak "Z-1" nog in gemeente "Vlietdorp"
    En bestaat zaak "Z-2" nog in gemeente "Vlietdorp"

  # R-036; ADR-0003; ADR-0012. GC-190. Via de API.
  Scenario: Vernietigen in de ene gemeente raakt de andere niet
    Gegeven consulent "Iris" werkt voor gemeente "Heuvelstad"
    En teamleider "Hanna" werkt voor gemeente "Heuvelstad"
    En "Team Heuvel" is een team van gemeente "Heuvelstad"
    En "Hanna" is teamleider van "Team Heuvel"
    En een afgeronde zaak "Z-1" bij "Iris" in "Team Heuvel" met de laatste wijziging zestien jaar geleden
    En "Hanna" heeft akkoord gegeven op het vernietigen van zaak "Z-1"
    Als beheer het vernietigen uitvoert voor gemeente "Vlietdorp"
    Dan bestaat zaak "Z-1" nog in gemeente "Heuvelstad"

# Niet opgenomen:
# - 29 februari (GC-175), de dag zelf tegenover de dag erna (GC-180) en de uitzondering die na de einddatum terugkomt
#   (GC-183): vaste datums, in de unittests van het domein.
# - Een contactmoment zonder melding (GC-178): er is geen scherm dat "geen categorie" bij een contactmoment toont.
# - Het herstel uit een back-up van vóór de vernietiging (GC-189): in scripts/cluster/oefen-herstel.sh (LES-0009) en
#   scripts/ci/test-herstel-schema.sh, geval 7.
# - Twee runs tegelijk (GC-191): een integratietest met twee echte transacties (LES-0015).
# - Het document dat uit de objectopslag verdwijnt, en het object dat blijft liggen als de objectopslag faalt
#   (ADR-0041, optie 4A): de integratietests en pnpm cluster:oefen-herstel.
# - Vernietigen op verzoek van de inwoner (B-001 art. 5.3.5): buiten stap 10.
