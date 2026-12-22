# language: nl
# CONCEPT van Claude Code (2026-12-22) ter goedkeuring door Matthijs. Er is nog niets gebouwd.
# Regels: R-037 tot en met R-046 in docs/context/jeugd/regels.md. Cases: V-J1 tot en met V-J24 in
# docs/context/jeugd/wacht-op-plan/. Plan: docs/ontwerp/plan-jeugd-als-tweede-domein.md.
#
# Personen, allemaal verzonnen: Olga, Pim en Zeger (ouders), Kai (het kind, elf jaar of jonger), Jasmijn en Jelle
# (jeugdconsulenten), Joost (jeugdteamleider) en Jamila (jeugdbesluitvormer). Fatima is consulent voor de Wmo.
# [Q] Welke testpersonen met een test-BSN dit worden, kiest stap J3.
# Het gezag is een testgegeven: de nagebootste gezagsbron krijgt per scenario een antwoord.
#
# Voorstel voor de browser: scenario 1, 2, 4, 8 en 12. De andere alleen via de API.

Functionaliteit: Jeugdhulp aanvragen voor een kind
  Een ouder met gezag vraagt jeugdhulp aan voor een kind. De gemeente beoordeelt en besluit, en de aanbieder krijgt de
  opdracht. Wie geen gezag heeft, ziet niet dat er iets loopt.

  # 1. R-037, R-038, R-039. B-007 art. 4:13, B-057 art. 1:253i lid 3. V-J1.
  Scenario: Een ouder met gezag vraagt jeugdhulp aan
    Gegeven Olga heeft als enige het gezag over Kai
    Als Olga jeugdhulp aanvraagt voor Kai
    Dan krijgt Olga een bevestiging met de dag van ontvangst en de uiterste beslisdatum
    En noemt de bevestiging de vertrouwenspersoon
    En ziet Olga de aanvraag bij haar zaken

  # 2. R-037, R-039. B-057 art. 1:245 en 1:377c, B-064. V-J5.
  Scenario: Een ouder zonder gezag ziet niets
    Gegeven Olga heeft als enige het gezag over Kai
    En Olga heeft jeugdhulp aangevraagd voor Kai
    Als Zeger de aanvraag probeert te openen
    Dan krijgt Zeger hetzelfde antwoord als bij een zaak die niet bestaat
    En kan Zeger geen jeugdhulp aanvragen voor Kai
    En krijgt Olga geen bericht over de poging

  # 3. R-039. B-067. V-J3.
  Scenario: Het gezag is niet te bepalen
    Gegeven van Kai is niet te bepalen wie het gezag heeft
    Als Olga jeugdhulp wil aanvragen voor Kai
    Dan kan dat niet in het portaal en verwijst het portaal naar de gemeente
    En is er geen aanvraag

  # 4. R-039. B-020 art. 32. V-J7.
  Scenario: Het gezag eindigt terwijl de ouder is ingelogd
    Gegeven Olga heeft als enige het gezag over Kai
    En Olga bekijkt haar aanvraag voor Kai
    Als het gezag van Olga eindigt
    Dan kan Olga de aanvraag niet meer openen
    En staat de aanvraag niet meer bij haar zaken

  # 5. R-039, R-042. B-020 art. 32. V-J24.
  Scenario: Het gezag eindigt voordat de ouder een document ophaalt
    Gegeven Olga ziet een gedeeld document bij haar aanvraag voor Kai
    Als het gezag van Olga eindigt
    Dan kan Olga het document niet ophalen

  # 6. R-040. B-057 art. 1:253i lid 1. V-J9.
  Scenario: Zonder uitkomst over de andere ouder komt er geen besluit
    Gegeven Olga en Pim hebben samen het gezag over Kai
    En Jasmijn heeft een toekenning voor Kai aangeboden
    Als Jamila de toekenning wil vaststellen
    Dan kan dat niet omdat over de andere ouder nog niets is vastgelegd

  # 7. R-040. B-057 art. 1:253i lid 1 en 1:253a. V-J10.
  Scenario: De andere ouder heeft bezwaar
    Gegeven Olga en Pim hebben samen het gezag over Kai
    En Jasmijn heeft een toekenning voor Kai aangeboden
    Als Jasmijn vastlegt dat Pim bezwaar heeft
    Dan kan Jamila de toekenning niet vaststellen
    En heeft Jasmijn een taak over de andere ouder
    En ziet Olga alleen dat de aanvraag in behandeling is

  # 8. R-043. B-007 art. 3:41, 6:7 en 2:10. V-J14.
  Scenario: Een toekenning vaststellen en bekendmaken
    Gegeven Olga heeft als enige het gezag over Kai
    En Jasmijn heeft een toekenning voor Kai aangeboden
    Als Jamila de toekenning vaststelt
    Dan heeft Olga een bericht met de beschikking en de laatste dag voor bezwaar
    En noemt de e-mail aan Olga Kai en Jeugd niet
    En is het dossier nog open

  # 9. R-039, R-043. B-020 art. 32. V-J15.
  Scenario: Geen e-mail als het gezag is geëindigd
    Gegeven Jamila heeft een toekenning voor Kai bekendgemaakt aan Olga
    En de e-mail aan Olga is nog niet verstuurd
    Als het gezag van Olga eindigt
    Dan krijgt Olga geen e-mail
    En heeft Jasmijn een taak over de bevoegdheid

  # 10. R-044. B-061 OP001 en OP002. V-J16.
  Scenario: De aanbieder krijgt alleen wat nodig is
    Gegeven Olga heeft als enige het gezag over Kai
    Als Jamila een toekenning voor Kai vaststelt
    Dan krijgt de aanbieder één toewijzing met Kai als cliënt en Olga als gezagsdrager
    En staan de hulpvraag en de beoordeling niet in de toewijzing

  # 11. R-045. B-061 OP286, IV028 en IV066. V-J18.
  Scenario: Een afgekeurde toewijzing herstellen
    Gegeven de aanbieder heeft de toewijzing voor Kai afgekeurd
    Als Jasmijn de toewijzing opnieuw verstuurt
    Dan krijgt de aanbieder één nieuw bericht met hetzelfde toewijzingsnummer
    En is de toewijzing geaccepteerd zodra de aanbieder haar goedkeurt

  # 12. R-046. B-052, 8.1.2. V-J20.
  Scenario: Het dossier sluiten
    Gegeven de aanbieder heeft de toewijzing voor Kai geaccepteerd
    En er staat niets meer open
    Als Jasmijn het dossier sluit
    Dan staat bij het dossier dat het twintig jaar bewaard blijft
    En staat erbij dat de start van de hulp niet bekend is

  # 13. R-046. V-J20.
  Scenario: Een dossier met een open taak sluiten kan niet
    Gegeven bij de aanvraag voor Kai staat nog een taak open
    Als Jasmijn het dossier wil sluiten
    Dan kan dat niet en ziet Jasmijn wat er nog openstaat

  # 14. R-041. B-020 art. 5 lid 1, P7. V-J21.
  Scenario: De Wmo ziet niets van Jeugd
    Gegeven Olga heeft een Wmo-zaak bij Fatima en een aanvraag jeugdhulp bij Jasmijn
    Als Fatima de aanvraag jeugdhulp probeert te openen
    Dan krijgt Fatima hetzelfde antwoord als bij een zaak die niet bestaat
    En staat er in het werk van Fatima niets over Jeugd

  # 15. R-041. B-020 art. 5 lid 1, P7. V-J21.
  Scenario: Jeugd ziet niets van de Wmo
    Gegeven Olga heeft een Wmo-zaak bij Fatima en een aanvraag jeugdhulp bij Jasmijn
    Als Jasmijn de Wmo-zaak probeert te openen
    Dan krijgt Jasmijn hetzelfde antwoord als bij een zaak die niet bestaat

  # 16. R-041. V-J11.
  Scenario: Herverdelen terwijl iemand aan het werk is
    Gegeven Jasmijn werkt aan de beoordeling voor Kai
    Als Joost de aanvraag aan Jelle geeft
    Dan kan Jasmijn haar beoordeling niet meer opslaan
    En staan de open taken bij Jelle

  # Niet opgenomen, met de reden:
  # - V-J2 (beslisdatum op een feestdag) en V-J8 (twaalf jaar): vaste datums; de API leest de echte klok (ADR-0015).
  # - V-J4 (bron ligt stil), V-J6 (blokkade), V-J12, V-J13, V-J17 en V-J19: in de unit- en integratietests.
  # - V-J22 (vernietigen): een integratietest van archief. V-J23 (andere gemeente): in de routetest, voor elke route.
