# language: nl
# Goedgekeurd door Matthijs op 2026-12-22 (concept van Claude Code, 2026-12-22, stap J10).
# Bron: docs/context/jeugd/regels.md (R-037 tot en met R-049), met per regel de openbare bron; ADR-0042 tot en met
#   ADR-0044. Concept-cases: V-J1 tot en met V-J25 in docs/context/jeugd/wacht-op-plan/. Elk scenario noemt de zijne.
# De mensen: Karolien, Karel, Edwina en Ewald (ouders) en Kyona en Esmee (kinderen) zijn gefingeerde personen uit de
#   testset van RvIG (B-030). Jasmijn en Jelle zijn jeugdconsulent, Joost is teamleider van het Jeugdteam, Jamila is
#   jeugdbesluitvormer, Fatima is consulent voor de Wmo.
# Het gezag is een testgegeven: de nagebootste gezagsbron zegt per scenario wat het scenario noemt (ADR-0043). Er gaat
#   niets echt naar buiten: ook de keten is nagebootst (ADR-0044).
# Een aanvraag toewijzen aan Jasmijn is een testgegeven; toewijzen en herverdelen zelf toetst het laatste scenario.
# Via de browser (ADR-0006, aanvulling 2026-12-30): elke handeling met een scherm in minstens één scenario. Welke scenario's alleen via de API
#   lopen, met de reden, staat in tests/scenarios.ts.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen aanvraag.
# Gewijzigd ten opzichte van het concept van 2026-12-22 (stap J1):
# - De verzonnen namen zijn testinwoners geworden.
# - "Geen e-mail als het gezag is geëindigd" (V-J15) is eruit: de kennisgever draait naast de specificaties elke seconde
#   een ronde, dus het scenario kan niet zeker weten dat het gezag eindigt vóór de mail. De integratietest
#   jeugd-gezamenlijk-gezag doet zelf de ronde en toetst het wel.
# - Wat de e-mail over het besluit noemt, is een eigen scenario geworden: bij de run via de browser draait geen
#   kennisgever.
# - Dat het portaal naar de gemeente verwijst en dat de start van de hulp niet bekend is, staat alleen op het scherm; de
#   componenttests toetsen het. Bij het sluiten staat hier wel tot wanneer bezwaar kan.
# Aangevuld op 2026-12-24 met twee scenario's over de toewijzing (AUD-027 en AUD-028; GC-229 en GC-230).
# Aangevuld op 2026-12-30 met twee scenario's over waar het werk ligt (R-084; ADR-0053).
# Aangevuld op 2026-12-31 met vier scenario's over afwijzen, eerst laten reageren en uitstel (R-093 en R-094; ADR-0055). De bestaande scenario's zijn
#   niet veranderd.
# Aangevuld op 2027-01-01 met twee scenario's over een aanvulling vragen en niet behandelen (R-094; ADR-0055; GC-317). De bestaande scenario's zijn
#   niet veranderd.
# Aangevuld op 2027-01-01 met vier scenario's over doorsturen, sluiten en weer openen (R-095 en R-096; ADR-0055; GC-322 en GC-323). De bestaande
#   scenario's zijn niet veranderd.

Functionaliteit: Jeugdhulp aanvragen voor een kind
  Een ouder met gezag vraagt jeugdhulp aan voor een kind. De gemeente beoordeelt en besluit, en de aanbieder krijgt de
  opdracht. Wie geen gezag heeft, ziet niet dat er iets loopt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Karolien" woont in gemeente "Vlietdorp"
    En inwoner "Karel" woont in gemeente "Vlietdorp"
    En inwoner "Edwina" woont in gemeente "Vlietdorp"
    En inwoner "Ewald" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft een Jeugdteam met teamleider "Joost" en de jeugdconsulenten "Jasmijn" en "Jelle"
    En jeugdbesluitvormer "Jamila" werkt voor gemeente "Vlietdorp"
    En "Karolien" heeft als enige het gezag over "Kyona"
    En "Edwina" en "Ewald" hebben samen het gezag over "Esmee"

  # --- De ouder in het portaal (R-037 tot en met R-039) ---------------------------------

  # R-037, R-038, R-039; B-007 art. 4:13, B-057 art. 1:253i lid 3 [F]. V-J1.
  Scenario: Een ouder met gezag vraagt jeugdhulp aan
    Als "Karolien" jeugdhulp aanvraagt voor "Kyona"
    Dan krijgt "Karolien" een bevestiging met de dag van ontvangst en de uiterste beslisdatum
    En noemt de bevestiging de vertrouwenspersoon
    En staat de aanvraag jeugdhulp bij de zaken van "Karolien"

  # R-037, R-039; B-057 art. 1:245 en 1:377c, B-064 [F]. V-J5.
  Scenario: Een ouder zonder gezag ziet niets
    Gegeven "Karolien" heeft jeugdhulp aangevraagd voor "Kyona"
    Als "Karel" die aanvraag jeugdhulp probeert te openen
    Dan krijgt "Karel" hetzelfde antwoord als bij een aanvraag die niet bestaat
    En kan "Karel" geen jeugdhulp aanvragen voor "Kyona"
    En heeft "Karolien" geen bericht over die poging
    En staat in de audittrail van gemeente "Vlietdorp" dat "Karel" de aanvraag jeugdhulp niet mocht openen

  # R-039; B-067 [F]. V-J3.
  Scenario: Het gezag is niet te bepalen
    Gegeven "Karolien" wil jeugdhulp aanvragen voor "Kyona"
    Als niet meer te bepalen is wie het gezag heeft over "Kyona"
    Dan kan "Karolien" geen jeugdhulp aanvragen voor "Kyona"
    En is er geen aanvraag jeugdhulp voor "Kyona" bij gekomen

  # R-039; B-020 art. 32 [F]. V-J7.
  Scenario: Het gezag eindigt terwijl de ouder is ingelogd
    Gegeven "Karolien" heeft jeugdhulp aangevraagd voor "Kyona"
    En "Karolien" bekijkt haar aanvraag jeugdhulp
    Als het gezag over "Kyona" overgaat van "Karolien" naar "Karel"
    Dan kan "Karolien" de aanvraag jeugdhulp niet meer openen
    En staat de aanvraag jeugdhulp niet bij de zaken van "Karolien"

  # R-039, R-042; B-020 art. 32 [F]. V-J24.
  Scenario: Het gezag eindigt voordat de ouder een document ophaalt
    Gegeven "Karolien" heeft jeugdhulp aangevraagd voor "Kyona"
    En "Jasmijn" heeft bij die aanvraag jeugdhulp een document gedeeld
    En "Karolien" ziet dat document bij haar aanvraag jeugdhulp
    Als het gezag over "Kyona" overgaat van "Karolien" naar "Karel"
    Dan kan "Karolien" dat document niet ophalen

  # --- De andere ouder (R-040) ------------------------------------------------------------

  # R-040; B-057 art. 1:253i lid 1 [F]. V-J9.
  Scenario: Zonder uitkomst over de andere ouder komt er geen besluit
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Edwina" voor "Esmee"
    Als "Jamila" de toekenning van jeugdhulp probeert vast te stellen
    Dan wordt dat geweigerd omdat over de andere ouder nog niets is vastgelegd
    En heeft "Edwina" geen besluit bij de berichten

  # R-040; B-057 art. 1:253i lid 1 en 1:253a [F]. V-J10.
  Scenario: De andere ouder heeft bezwaar
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Edwina" voor "Esmee"
    En "Jasmijn" heeft vastgelegd dat "Ewald" bezwaar heeft
    Als "Jamila" de toekenning van jeugdhulp probeert vast te stellen
    Dan wordt dat geweigerd omdat de andere ouder bezwaar heeft
    En heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "andere ouder"
    En ziet "Edwina" bij haar aanvraag jeugdhulp niets over "Ewald" of een bezwaar

  # --- Het besluit (R-043) ----------------------------------------------------------------

  # R-043; B-007 art. 3:41 en 6:7 [F]. V-J14.
  Scenario: Een toekenning van jeugdhulp vaststellen en bekendmaken
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jamila" de toekenning van jeugdhulp vaststelt
    Dan heeft "Karolien" een bericht met het besluit voor "Kyona" en de laatste dag voor bezwaar
    En is het jeugddossier nog open

  # R-043 [P] (AUD-066). GC-232.
  Scenario: Een besluit over jeugdhulp terugsturen naar de consulent
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jamila" de toekenning van jeugdhulp terugstuurt met de reden "Leg uit waarom twee uur per week genoeg is"
    Dan heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "besluit teruggestuurd"
    En leest "Jasmijn" die reden bij het besluit over jeugdhulp
    En heeft "Karolien" geen besluit bij de berichten

  # R-043 [P] (AUD-071; ADR-0051, aanvulling 2026-12-25). De weigering bij het vaststellen, en opnieuw aanbieden bij een andere aanbieder: GC-249.
  Scenario: Een aanbieder van jeugdhulp stopt terwijl het besluit wacht
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als gemeente "Vlietdorp" vastlegt dat de jeugdhulpaanbieder stopt voordat de hulp ingaat
    Dan heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "besluit opnieuw aanbieden"
    En heeft "Karolien" geen besluit bij de berichten

  # R-043; B-007 art. 2:10 [F]; ADR-0031, aanvulling 2026-12-22 [P]. V-J14.
  Scenario: De e-mail over het besluit noemt het kind en Jeugd niet
    Gegeven "Karolien" krijgt een e-mail op een eigen adres als er een bericht klaarstaat
    En "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jamila" de toekenning van jeugdhulp vaststelt
    Dan krijgt "Karolien" een e-mail die naar het besluit verwijst
    En noemt geen e-mail aan "Karolien" het kind "Kyona", de aanvraag of jeugdhulp

  # R-043; B-007 art. 2:8, 3:41, 6:7 en 6:8 [F]; ADR-0031, aanvulling 2026-12-23 [P]. GC-198.
  Scenario: Een besluit over jeugdhulp dat nog op de post moet, is niet bekendgemaakt
    Gegeven "Karolien" wil over haar aanvraag jeugdhulp geen berichten in het portaal
    En "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jamila" de toekenning van jeugdhulp vaststelt
    Dan heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "besluit versturen"
    En staat bij het jeugddossier nog geen laatste dag voor bezwaar
    En heeft "Karolien" geen besluit bij de berichten
    En heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag

  # R-043, R-044; B-007 art. 3:41, 6:7 en 6:8 [F]; ADR-0031, aanvulling 2026-12-23 [P]. GC-198.
  Scenario: Een besluit over jeugdhulp per post bekendmaken
    Gegeven "Karolien" wil over haar aanvraag jeugdhulp geen berichten in het portaal
    En "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    En "Jamila" heeft die toekenning van jeugdhulp vastgesteld
    Als "Jasmijn" de brief met het besluit opent en vastlegt dat hij vandaag is verstuurd
    Dan ziet "Karolien" bij haar aanvraag jeugdhulp dat het besluit vandaag per post is verstuurd
    En heeft "Karolien" geen besluit bij de berichten
    En kan er tot zes weken na het versturen bezwaar tegen het besluit worden gemaakt
    En krijgt de jeugdhulpaanbieder één bericht met "Kyona" als cliënt en "Karolien" als gezagsdrager

  # R-037, R-043; B-007 art. 2:8 en 3:41 [F]; ADR-0031, aanvulling "later alsnog instemmen" [P]. GC-202.
  Scenario: Een ouder kiest alsnog voor het portaal voordat het besluit er is
    Gegeven "Karolien" wil over haar aanvraag jeugdhulp geen berichten in het portaal
    En "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Karolien" alsnog kiest voor berichten over haar aanvraag jeugdhulp in het portaal
    En "Jamila" de toekenning van jeugdhulp vaststelt
    Dan heeft "Karolien" een bericht met het besluit voor "Kyona" en de laatste dag voor bezwaar
    En heeft "Jasmijn" bij de aanvraag jeugdhulp geen taken
    En staat in de audittrail van gemeente "Vlietdorp" dat "Karolien" alsnog instemde met berichten over de aanvraag jeugdhulp

  # R-039, R-043, R-044; B-007 art. 3:41, 6:7 en 6:8, B-057 art. 1:253i [F]; ADR-0043, aanvulling 2026-12-23 [P]. GC-200.
  Scenario: Een kind wordt twaalf voordat het besluit over jeugdhulp er is
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    En "Kyona" is intussen twaalf geworden
    En "Jamila" heeft die toekenning van jeugdhulp vastgesteld
    Als "Jasmijn" de brief met het besluit opent en vastlegt dat hij vandaag is verstuurd
    Dan kan er tot zes weken na het versturen bezwaar tegen het besluit worden gemaakt
    En krijgt de jeugdhulpaanbieder één bericht met "Kyona" als cliënt en "Karolien" als gezagsdrager
    En heeft "Karolien" geen besluit bij de berichten
    En kan "Karolien" de aanvraag jeugdhulp niet meer openen

  # --- Afwijzen, eerst laten reageren en uitstel (R-093, R-094) ---------------------------

  # R-093, R-043; B-024 art. 2.3 lid 1 en 2.9, B-007 art. 3:45 en 3:46 [F]; ADR-0055 [P]. GC-310. Alleen via de API.
  Scenario: Een aanvraag jeugdhulp afwijzen: de ouder leest waarom en de aanbieder krijgt niets
    Gegeven "Jasmijn" heeft een afwijzing aangeboden op de aanvraag van "Karolien" voor "Kyona", omdat het gezin het zelf of met anderen kan oplossen
    Als "Jamila" de afwijzing van jeugdhulp vaststelt
    Dan leest "Karolien" dat de aanvraag jeugdhulp is afgewezen, met de grond, het artikel uit de verordening en de motivering
    En heeft "Karolien" een bericht met het besluit voor "Kyona" en de laatste dag voor bezwaar
    En heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag

  # R-094, R-093; B-007 art. 4:7 en 4:9 [F]; ADR-0055 [P]. GC-313. API en browser.
  Scenario: Wijken de gegevens af, dan mag de ouder eerst reageren
    Gegeven "Jasmijn" heeft een afwijzing voorbereid op de aanvraag van "Karolien" voor "Kyona", die steunt op gegevens die afwijken van wat de ouder gaf
    Als "Jasmijn" probeert de afwijzing van jeugdhulp aan te bieden
    Dan wordt dat geweigerd omdat de ouder eerst mag reageren
    Als "Jasmijn" de ouder vraagt om uiterlijk morgen te reageren
    Dan leest "Karolien" in een bericht over de aanvraag jeugdhulp wat er afwijkt en dat reageren kan tot en met morgen
    Als "Jasmijn" vastlegt wat de ouder vandaag per telefoon zei
    En "Jasmijn" de afwijzing van jeugdhulp aanbiedt
    Dan ziet "Jamila" bij het besluit over jeugdhulp wat de ouder zei
    Als "Jamila" de afwijzing van jeugdhulp vaststelt
    Dan leest "Karolien" dat de aanvraag jeugdhulp is afgewezen, met de grond, het artikel uit de verordening en de motivering
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp een "reactie" vastlegde

  # R-094, R-039; B-057 art. 1:253i [F]; ADR-0055 [P]. GC-314. Alleen via de API.
  Scenario: Een ouder die geen gezag meer heeft, krijgt geen vraag om te reageren
    Gegeven "Jasmijn" heeft een afwijzing voorbereid op de aanvraag van "Karolien" voor "Kyona", die steunt op gegevens die afwijken van wat de ouder gaf
    Als het gezag over "Kyona" overgaat van "Karolien" naar "Karel"
    En "Jasmijn" de ouder om een reactie probeert te vragen
    Dan wordt dat geweigerd omdat de ouder niet meer bevoegd is
    En heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "bevoegdheid veranderd"

  # R-094, R-038; B-007 art. 4:15 lid 2 onder a [F]; ADR-0055 [P]. GC-315. Alleen via de API.
  Scenario: Stemt de ouder in met uitstel, dan beslist de gemeente later over jeugdhulp
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" vastlegt dat de ouder vandaag per e-mail instemde met een week uitstel
    Dan leest "Karolien" bij haar aanvraag jeugdhulp een uiterste beslisdatum van een week later
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp een "uitstel" vastlegde

  # --- Om een aanvulling vragen en niet behandelen (R-094) --------------------------------

  # R-094, R-038; B-007 art. 4:5 en 4:15 lid 1 onder a [F]; ADR-0055 [P]. GC-317. Alleen via de API.
  Scenario: Ontbreekt er iets bij de aanvraag jeugdhulp, dan staat de termijn stil tot de ouder het geeft
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" de ouder vraagt om de aanvraag jeugdhulp binnen een week aan te vullen
    Dan leest "Karolien" bij haar aanvraag jeugdhulp nog geen uiterste beslisdatum
    Als "Jasmijn" vastlegt dat de aanvulling van de ouder vandaag per e-mail binnenkwam
    Dan leest "Karolien" bij haar aanvraag jeugdhulp weer de uiterste beslisdatum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp een "aanvulling" vastlegde

  # R-094, R-043; B-007 art. 4:5 en 3:45 [F]; ADR-0055 [P]. GC-317. API en browser. De laatste dag is als testgegeven voorbij.
  Scenario: Komt de aanvulling van de ouder niet, dan kan de gemeente de aanvraag jeugdhulp niet behandelen
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" de ouder vraagt om de aanvraag jeugdhulp binnen een week aan te vullen
    Dan leest "Karolien" in een bericht over de aanvraag jeugdhulp wat er ontbreekt en dat aanvullen een week kan
    En leest "Karolien" bij haar aanvraag jeugdhulp nog geen uiterste beslisdatum
    Als er niets binnenkomt en de tijd om aan te vullen voorbij is
    En "Jasmijn" voorbereidt om de aanvraag jeugdhulp niet te behandelen en dat aanbiedt
    Dan ziet "Jamila" bij het besluit over jeugdhulp wat er ontbreekt
    Als "Jamila" vaststelt dat de aanvraag jeugdhulp niet wordt behandeld
    Dan leest "Karolien" dat de aanvraag jeugdhulp niet wordt behandeld, met wat er ontbreekt en dat opnieuw aanvragen kan
    En heeft "Karolien" een bericht met het besluit voor "Kyona" en de laatste dag voor bezwaar
    En heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag

  # --- Intrekken (R-049) ------------------------------------------------------------------

  # R-049, R-043, R-046; B-007 art. 1:3 lid 3 en 2:8, B-057 art. 1:253i [F]; ADR-0045, aanvulling Jeugd [P]. GC-204.
  Scenario: Een ouder trekt de aanvraag jeugdhulp in voordat het besluit er is
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" vastlegt dat "Karolien" de aanvraag jeugdhulp vandaag per telefoon introk
    Dan heeft "Karolien" een bericht dat de aanvraag jeugdhulp voor "Kyona" vandaag is ingetrokken
    En ziet "Karolien" bij haar aanvraag jeugdhulp dat ze vandaag is ingetrokken
    En heeft "Karolien" geen besluit bij de berichten
    En is het jeugddossier gesloten zonder bewaartermijn
    En heeft "Jasmijn" bij de aanvraag jeugdhulp geen taken
    En heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" het intrekken van de aanvraag jeugdhulp vastlegde

  # R-049, R-040; B-057 art. 1:253i lid 1 [F]; ADR-0045, aanvulling Jeugd [P]. GC-204.
  Scenario: Een van twee ouders met gezag kan de aanvraag jeugdhulp niet alleen intrekken
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Edwina" voor "Esmee"
    Als "Jasmijn" probeert vast te leggen dat "Edwina" de aanvraag jeugdhulp introk
    Dan wordt dat geweigerd omdat de andere ouder ook het gezag heeft
    En is het jeugddossier nog open
    En heeft "Edwina" geen bericht dat de aanvraag jeugdhulp is ingetrokken

  # --- Doorsturen, sluiten en weer openen (R-095, R-096) -----------------------------------

  # R-095, R-047, R-039; B-007 art. 2:3 lid 1, B-024 art. 1.1 [F]; ADR-0055 [P]. GC-322. API en browser.
  Scenario: Woont het kind in een andere gemeente, dan stuurt de consulent de aanvraag jeugdhulp door
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    En "Jasmijn" heeft vastgelegd dat "Kyona" in een andere gemeente woont
    Als "Jasmijn" vastlegt dat zij de aanvraag jeugdhulp vandaag naar die gemeente doorstuurde
    Dan leest "Karolien" in een bericht naar welke gemeente de aanvraag jeugdhulp voor "Kyona" ging en waarom
    En ziet "Karolien" bij haar aanvraag jeugdhulp dat ze vandaag is doorgestuurd, zonder uiterste beslisdatum
    En is het jeugddossier gesloten zonder bewaartermijn
    En heeft "Jasmijn" bij de aanvraag jeugdhulp geen taken
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp "doorsturen" deed

  # R-095, R-047; B-024 art. 2.3 lid 1 [F]; ADR-0055 [P]. GC-322. Alleen via de API.
  Scenario: Zonder vastgelegde woonplaats in een andere gemeente kan de aanvraag jeugdhulp daar niet heen
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" de aanvraag jeugdhulp naar een andere gemeente probeert door te sturen
    Dan wordt dat geweigerd omdat het kind volgens de vastlegging niet in een andere gemeente woont
    En is het jeugddossier nog open

  # R-096, R-040, R-038; ADR-0055 [P]. GC-323. API en browser.
  Scenario: Een dubbele zaak over jeugdhulp sluiten, en weer openen als dat een vergissing was
    Gegeven "Karolien" heeft dezelfde jeugdhulp voor "Kyona" al eerder aangevraagd
    En "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" de zaak over jeugdhulp sluit omdat de eerdere aanvraag doorloopt
    Dan leest "Karolien" in een bericht dat de zaak over jeugdhulp vandaag is gesloten, met het nummer van de eerdere aanvraag
    En is het jeugddossier gesloten zonder bewaartermijn
    Als "Jasmijn" de zaak over jeugdhulp weer opent
    Dan is het jeugddossier nog open
    En leest "Karolien" bij haar aanvraag jeugdhulp weer de uiterste beslisdatum
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp "zaak sluiten" deed
    En staat in de audittrail van gemeente "Vlietdorp" dat "Jasmijn" bij de aanvraag jeugdhulp "zaak heropenen" deed

  # R-096, R-043; ADR-0055 [P]. GC-323. Alleen via de API.
  Scenario: Is het kind overleden, dan gaat er over jeugdhulp niets meer uit
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jasmijn" de zaak over jeugdhulp sluit omdat "Kyona" is overleden
    Dan ziet "Jamila" de toekenning van jeugdhulp niet meer bij de besluiten om vast te stellen
    En heeft "Karolien" geen besluit bij de berichten
    En heeft "Karolien" geen bericht dat de zaak over jeugdhulp is gesloten
    En heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag

  # --- De aanbieder (R-044, R-045) --------------------------------------------------------

  # R-044; B-061 OP001 en OP002 [F]. V-J16.
  Scenario: De aanbieder krijgt alleen wat nodig is
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Als "Jamila" de toekenning van jeugdhulp vaststelt
    Dan krijgt de jeugdhulpaanbieder één bericht met "Kyona" als cliënt en "Karolien" als gezagsdrager
    En staan de hulpvraag, de beoordeling en de motivering niet in dat bericht

  # R-045; B-061 OP286, IV028 en IV066 [F]. V-J18.
  Scenario: Een afgekeurde toewijzing van jeugdhulp herstellen
    Gegeven de jeugdhulpaanbieder heeft de toewijzing voor "Kyona" op de aanvraag van "Karolien" afgekeurd
    Als "Jasmijn" de toewijzing van jeugdhulp opnieuw verstuurt en de aanbieder haar goedkeurt
    Dan heeft de jeugdhulpaanbieder een tweede bericht met hetzelfde toewijzingsnummer
    En ziet "Jasmijn" dat de toewijzing van jeugdhulp is geaccepteerd
    En heeft "Jasmijn" bij de aanvraag jeugdhulp geen taken

  # R-044, R-046 [P]. GC-229.
  Scenario: Een toewijzing van jeugdhulp zelf afronden als de ouder geen gezag meer heeft
    Gegeven de toewijzing voor "Kyona" op de aanvraag van "Karolien" wacht omdat het gezag naar "Karel" ging
    Als "Jasmijn" de toewijzing van jeugdhulp zelf afrondt met de uitkomst "hulp op een andere manier toegewezen"
    Dan ziet "Jasmijn" dat het bericht is ingetrokken en hoe het met de hulp verder ging
    En is er geen bericht bij de jeugdhulpaanbieder aangekomen
    En heeft "Jasmijn" bij de aanvraag jeugdhulp geen taken

  # R-045, R-046 [P]. GC-230.
  Scenario: Een taak over de toewijzing van jeugdhulp sluit niet zonder uitkomst
    Gegeven de jeugdhulpaanbieder heeft de toewijzing voor "Kyona" op de aanvraag van "Karolien" afgekeurd
    Als "Jasmijn" die taak probeert af te sluiten zonder uitkomst
    Dan wordt dat geweigerd omdat de uitkomst ontbreekt
    En heeft "Jasmijn" bij de aanvraag jeugdhulp een taak "toewijzing: afgekeurd"

  # --- Het dossier (R-046) ----------------------------------------------------------------

  # R-046; B-052, 8.1.2 [F]. V-J20.
  Scenario: Het jeugddossier sluiten
    Gegeven de jeugdhulpaanbieder heeft de toewijzing voor "Kyona" op de aanvraag van "Karolien" geaccepteerd
    En er is geen e-mail over die aanvraag jeugdhulp meer te versturen
    Als "Jasmijn" het jeugddossier sluit
    Dan staat bij het jeugddossier dat het twintig jaar bewaard blijft
    En staat erbij tot wanneer er bezwaar tegen het besluit kan

  # R-046 [P]. V-J20.
  Scenario: Een jeugddossier met een open taak sluiten kan niet
    Gegeven de jeugdhulpaanbieder heeft de toewijzing voor "Kyona" op de aanvraag van "Karolien" afgekeurd
    Als "Jasmijn" het jeugddossier probeert te sluiten
    Dan wordt dat geweigerd en staat erbij dat er nog een taak open is
    En is het jeugddossier nog open

  # --- Wmo en Jeugd naast elkaar, en herverdelen (R-041) ----------------------------------

  # R-041; B-020 art. 5 lid 1 [F]; P7 van ADR-0042. V-J21.
  Scenario: De Wmo ziet niets van Jeugd
    Gegeven "Karolien" heeft een melding voor de Wmo bij "Fatima" en een aanvraag jeugdhulp voor "Kyona" bij "Jasmijn"
    Als "Fatima" de aanvraag jeugdhulp probeert te openen
    Dan krijgt "Fatima" hetzelfde antwoord als bij een aanvraag die niet bestaat
    En staat in het werk van "Fatima" de melding wel en de aanvraag jeugdhulp niet

  # R-041; B-020 art. 5 lid 1 [F]; P7 van ADR-0042. V-J21.
  Scenario: Jeugd ziet niets van de Wmo
    Gegeven "Karolien" heeft een melding voor de Wmo bij "Fatima" en een aanvraag jeugdhulp voor "Kyona" bij "Jasmijn"
    Als "Jasmijn" de melding voor de Wmo probeert te openen
    Dan krijgt "Jasmijn" hetzelfde antwoord als bij een melding die niet bestaat
    En staat in het werk van "Jasmijn" de aanvraag jeugdhulp wel en de melding niet

  # R-041, R-042 [P]. V-J11.
  Scenario: Een aanvraag jeugdhulp herverdelen terwijl iemand eraan werkt
    Gegeven "Jasmijn" beoordeelt de aanvraag van "Edwina" voor "Esmee"
    En "Jasmijn" heeft vastgelegd dat "Ewald" niet is bereikt
    Als teamleider "Joost" de aanvraag jeugdhulp van "Jasmijn" aan "Jelle" geeft
    Dan kan "Jasmijn" haar beoordeling niet meer opslaan
    En heeft "Jelle" bij de aanvraag jeugdhulp een taak "andere ouder"

  # --- Waar ligt het werk (R-084) ----------------------------------------------------------

  # R-084 [P]; ADR-0053. GC-296.
  Scenario: De teamleider van Jeugd ziet in welke stap een aanvraag jeugdhulp ligt
    Gegeven "Jasmijn" heeft een toekenning aangeboden op de aanvraag van "Karolien" voor "Kyona"
    Dan ziet teamleider "Joost" de aanvraag jeugdhulp in de stap "Vaststellen", zonder de naam van "Jasmijn"
    En ziet teamleider "Joost" de aanvraag jeugdhulp niet in de stap "Besluit voorbereiden"

  # R-084 [P]; ADR-0053.
  Scenario: Een jeugdconsulent ziet niet waar het werk van het Jeugdteam ligt
    Als "Karolien" jeugdhulp aanvraagt voor "Kyona"
    Dan krijgt "Jasmijn" niet te zien waar het werk van het Jeugdteam ligt

  # Niet opgenomen, met de reden:
  # - V-J2 (beslisdatum op een feestdag) en V-J8 (twaalf jaar bij het aanvragen): vaste datums; de API leest de echte klok
  #   (ADR-0015).
  # - V-J4 (bron ligt stil), V-J6 (blokkade), V-J12, V-J13, V-J15, V-J17, V-J19 en V-J25: in de unit- en integratietests.
  # - V-J22 (vernietigen): een integratietest van archief. V-J23 (andere gemeente): in de routetest, voor elke route.
