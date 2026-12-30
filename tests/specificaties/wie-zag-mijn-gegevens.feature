# language: nl
# Goedgekeurd door Matthijs, 2026-12-07.
# Bron: B-019 (HvJ EU C-579/21) dictum 1 en 2 en B-020 (AVG) art. 15 lid 1 [F] voor datum en doel; de rol, de
#   samenvatting per dag en wat niet getoond wordt: eigen productregel [P], WZ1 tot en met WZ12 (akkoord Matthijs,
#   2026-12-07). Regel R-024 in docs/context/wmo-melding/regels.md; ADR-0036.
# De code: de domeinlaag apps/api/src/raadplegingen/domain/raadpleging.ts, de route GET /portaal/raadplegingen (#397) en
#   het scherm /raadplegingen in het portaal (#402). De DSL, de drivers en de stappen bouwt spoor 5.
# Golden cases: GC-070 tot en met GC-074 (opgesteld door Matthijs, 2026-12-07); elk scenario noemt de zijne.
# Voorstel voor de bouw: via de API en via het portaal in de browser. De datums zijn "vandaag": de API leest de echte
#   klok (ADR-0015); de vaste datums uit de concept-cases blijven in de unittests.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen de regels bij zijn eigen melding en van
#   vandaag, nooit "de enige" of "niets". Wat niet getoond wordt, toetst een stap als "geen regel ... bij deze melding".
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): de raadplegingen van de eigen gegevens bekijken; een regel
#   zien met datum, rol, wat, doel en aantal; een regel niet zien; "heeft de raadplegingen geraadpleegd" in de
#   audittrail. Bestaand en bruikbaar: melden, toewijzen, verstrekken, en de stappen over de audittrail.
# De drie scenario's over bijzondere bijstand: geschreven door Claude Code op 2026-12-29; de merge door Matthijs is de goedkeuring.
#   Bron: R-072 in docs/context/inkomen/regels.md (B-019, B-020 art. 15 lid 1 en B-073 art. 65 [F]); concept-case V-I36. Nog niet
#   nagelezen door een jurist. Wat er na het behandelen komt (besluiten en betalen), toetsen de unittests en de integratietest.
# De drie scenario's over jeugdhulp: geschreven door Claude Code op 2026-12-30; de merge door Matthijs is de goedkeuring.
#   Bron: R-037 en R-039 in docs/context/jeugd/regels.md (B-019, B-020 art. 15 lid 1 en 4, B-057 art. 1:245 en B-007 art. 2:1 [F]);
#   concept-case V-J26. Nog niet nagelezen door een jurist of de privacyfunctionaris. De mensen zijn die van
#   jeugdhulp-aanvragen.feature; de ouders kijken eerst een keer, zodat alleen telt wat er in het scenario bij komt. Een kind vanaf
#   twaalf, een gezagsbron die zwijgt en de vaste zin op het scherm toetsen de unittests, de componenttest en de integratietest.

Functionaliteit: Wie zag mijn gegevens
  Als inwoner wil ik zien wanneer en waarvoor de gemeente mijn gegevens bekeek of vastlegde, zodat ik kan nagaan of
  dat klopt met waarvoor de gemeente zegt ze te gebruiken.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En inwoner "Anita" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"

  # R-024; WZ1 B, WZ2 C, WZ3 B, WZ6 A, WZ9. GC-070. Voorstel: API en browser (portaal).
  Scenario: De inwoner ziet per dag wie zijn gegevens zag, in welke rol en waarvoor
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft de melding van "Kees" twee keer bekeken
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn melding van vandaag dat een consulent Wmo zijn gegevens vandaag 2 keer bekeek voor "het onderzoek naar uw situatie"
    En ziet hij bij zijn melding van vandaag dat ze automatisch zijn vastgelegd voor "uw melding aan een consulent toewijzen"
    En staat bij geen regel een naam of een tijdstip
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" de raadplegingen van zijn gegevens heeft geraadpleegd, met doel "eigen zaak volgen"

  # R-024; WZ5 A. GC-070, verwachting 3. Voorstel: API en browser.
  Scenario: Wat de inwoner zelf in het portaal deed, staat er niet bij
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En "Kees" heeft zijn zaken bekeken
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij geen regel bij zijn melding van vandaag voor "een melding namens u doen" of "uw eigen zaak volgen"

  # R-024; WZ4 A. GC-072. Voorstel: API en browser.
  Scenario: Een geweigerde poging staat er niet bij
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Daan" heeft geprobeerd de melding van "Kees" te bekijken
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn melding van vandaag geen regel van "Daan"
    En staat de geweigerde poging van "Daan" in de audittrail van gemeente "Vlietdorp"

  # R-024; WZ10 A; B-001 art. 5.3.3. GC-071. Voorstel: API en browser.
  Scenario: Bij een melding namens ziet de cliënt de raadplegingen, de melder niet
    Gegeven "Marieke" heeft zich gemeld namens "Kees" zonder in te stemmen met berichten via het portaal
    En de melding van "Marieke" is toegewezen aan "Fatima"
    En "Fatima" heeft de melding van "Marieke" bekeken
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij die melding dat een consulent Wmo zijn gegevens vandaag bekeek voor "het onderzoek naar uw situatie"
    En ziet hij bij die melding dat de persoon die namens hem meldde vandaag iets vastlegde voor "een melding namens u doen"
    Maar ziet "Marieke" geen regel bij de melding die zij namens "Kees" deed

  # R-024; WZ3 B, WZ8 A. GC-073. Voorstel: API en browser.
  Scenario: Een document en het verstrekte verslag staan er ook bij
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    En "Fatima" heeft een document toegevoegd aan de melding van "Kees"
    En "Fatima" heeft het verslag verstrekt
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn melding van vandaag dat een consulent Wmo zijn gegevens vandaag vastlegde voor "het onderzoek naar uw situatie"
    En staat er geen onderwerp van het document en geen tekst uit het verslag bij

  # R-024; alleen de eigen gemeente (security.md). [Q] Geen golden case; negatieve test uit security.md.
  # Voorstel: alleen via de API (ALLEEN_VIA_DE_API: in de browser logt Anita in bij haar eigen gemeente en kan zij de
  # melding van Kees niet kiezen).
  Scenario: Een inwoner van een andere gemeente ziet de raadplegingen van Kees niet
    Gegeven "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"
    Als "Anita" bekijkt wie haar gegevens zag
    Dan ziet zij geen regel bij de melding van "Kees"

  # R-072 van inkomen, R-024. V-I36. API en browser (werkplek en portaal).
  Scenario: De inwoner ziet ook wie zijn aanvraag voor bijzondere bijstand zag
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij bij zijn aanvraag bijzondere bijstand dat een consulent bijzondere bijstand vandaag iets vastlegde voor "een aanvraag voor bijzondere bijstand beoordelen"
    En ziet hij bij zijn aanvraag bijzondere bijstand dat een teamleider vandaag iets vastlegde voor "een aanvraag voor bijzondere bijstand aan een consulent toewijzen, zonder de inhoud"
    En staat bij geen regel een naam of een tijdstip
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" de raadplegingen van zijn aanvraag bijzondere bijstand heeft geraadpleegd, met doel "bijstand zaak volgen"

  # R-072 van inkomen, R-024; WZ5 A. V-I36, verwachting 5. API en browser.
  Scenario: Wat de inwoner zelf deed bij zijn aanvraag voor bijzondere bijstand, staat er niet bij
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    Als "Kees" bekijkt wie zijn gegevens zag
    Dan ziet hij geen regel bij zijn aanvraag bijzondere bijstand voor "bijzondere bijstand aanvragen" of "uw eigen aanvragen bijzondere bijstand volgen"

  # R-072 van inkomen, R-024; alleen de eigen gemeente (security.md). Alleen via de API, om dezelfde reden als hierboven.
  Scenario: Een inwoner van een andere gemeente ziet niets van de aanvraag bijzondere bijstand van Kees
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Anita" bekijkt wie haar gegevens zag
    Dan ziet zij geen regel bij de aanvraag bijzondere bijstand van "Kees"

  # R-037, R-039 en R-041 van jeugd, R-024. V-J26, verwachting 1 tot en met 6. API en browser (werkplek en portaal).
  Scenario: De ouder ziet ook wie de aanvraag jeugdhulp voor zijn kind zag
    Gegeven inwoner "Karolien" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft een Jeugdteam met teamleider "Joost" en de jeugdconsulenten "Jasmijn" en "Jelle"
    En "Karolien" heeft als enige het gezag over "Kyona"
    En "Karolien" heeft al eens bekeken wie haar gegevens zag
    En "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    Als "Karolien" bekijkt wie haar gegevens zag
    Dan ziet zij bij haar aanvraag jeugdhulp voor "Kyona" dat een consulent jeugdhulp vandaag iets vastlegde voor "een aanvraag voor jeugdhulp beoordelen"
    En staat bij geen regel een naam of een tijdstip
    En staat in de audittrail van gemeente "Vlietdorp" dat "Karolien" de raadplegingen van haar aanvraag jeugdhulp heeft geraadpleegd, met doel "jeugd zaak volgen"

  # R-039 van jeugd: het gezag telt nu, niet toen de ouder de aanvraag deed; B-057 art. 1:245 [F]. V-J26, verwachting 8. API en browser.
  Scenario: Een ouder die geen gezag meer heeft, ziet niet meer wie de aanvraag jeugdhulp zag
    Gegeven inwoner "Karolien" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft een Jeugdteam met teamleider "Joost" en de jeugdconsulenten "Jasmijn" en "Jelle"
    En "Karolien" heeft als enige het gezag over "Kyona"
    En "Jasmijn" beoordeelt de aanvraag van "Karolien" voor "Kyona"
    En "Karolien" ziet wie haar aanvraag jeugdhulp voor "Kyona" zag
    En het gezag over "Kyona" overgaat van "Karolien" naar "Karel"
    Als "Karolien" bekijkt wie haar gegevens zag
    Dan ziet zij niets over jeugdhulp voor "Kyona"

  # R-037 en R-039 van jeugd: alleen de aanvragen die de ouder zelf deed (besluit van Matthijs, 2026-12-30). V-J26, verwachting 7. Alleen
  # via de API; de reden staat in tests/scenarios.ts.
  Scenario: De andere ouder met gezag ziet niet wie de aanvraag jeugdhulp zag
    Gegeven inwoner "Edwina" woont in gemeente "Vlietdorp"
    En inwoner "Ewald" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft een Jeugdteam met teamleider "Joost" en de jeugdconsulenten "Jasmijn" en "Jelle"
    En "Edwina" en "Ewald" hebben samen het gezag over "Esmee"
    En "Jasmijn" beoordeelt de aanvraag van "Edwina" voor "Esmee"
    En "Edwina" ziet wie haar aanvraag jeugdhulp voor "Esmee" zag
    Als "Ewald" bekijkt wie zijn gegevens zag
    Dan ziet hij niets over jeugdhulp voor "Esmee"

  # Niet opgenomen:
  # - De back-up van de hele database (WZ7 B, GC-074): een back-up draait alleen in het cluster als beheerrol
  #   (cluster:back-up); geen stap in de specificaties kan hem starten. De vaste zin op het scherm toetst de
  #   componenttest; dat er geen regel komt, de unittest van raadpleging.ts en de integratietest.
  # - De teamleider die de teamwerkvoorraad bekijkt (GC-070, 16 november): zelfde gedrag als de consulent met een
  #   andere rol; in de unittest. Een scenario kan erbij als Matthijs dat wil.
  # - De taak, het bericht en de kennisgeving als bron van een regel: de joins per objecttype toetst de integratietest
  #   van de adapter (stap 2 van het plan).
  # - Leeftijd (onder de twaalf of zestien): [Q] voor de privacy officer (R-024).
