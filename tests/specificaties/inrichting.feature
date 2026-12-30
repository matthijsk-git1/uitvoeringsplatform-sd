# language: nl
# Opgesteld door Claude Code, 2026-12-25; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Aangevuld door Claude Code, 2026-12-28: wijzigen wie een besluit ondertekent (R-074, ADR-0052).
# Aangevuld door Claude Code, 2026-12-28: beheren welke aanbieder welke hulp levert (R-075, ADR-0052, tweede aanvulling).
# Aangevuld door Claude Code, 2026-12-29: kiezen hoe een team nieuwe meldingen verdeelt (R-076, ADR-0052, aanvulling 2026-12-29).
# Aangevuld door Claude Code, 2026-12-29: kiezen vanaf hoeveel dagen een termijn op "let op" staat (R-077, ADR-0052, aanvulling 2026-12-29, deel 2).
# Aangevuld door Claude Code, 2026-12-29: een controle aanzetten (R-078, ADR-0052, aanvulling 2026-12-29, deel 3).
# Aangevuld door Claude Code, 2026-12-29: een wijk aan een team koppelen (R-082, ADR-0027, aanvulling 2026-12-29, vierde).
# Aangevuld door Claude Code, 2026-12-30: laten tellen of schermen en formulieren gebruikt worden (R-087, ADR-0054).
# Bron: docs/context/wmo-melding/regels.md (R-005, R-007, R-050, R-074 t/m R-078, R-082 en R-087); ADR-0035 en ADR-0051, aanvullingen 2026-12-25; ADR-0052; besluiten van
#   Matthijs, 2026-12-24 (AUD-014) en 2026-12-28. Eigen productregel [P], geen wettelijke regel.
#   De code: apps/api/src/beheer/ (domain/inrichting.ts, application/inrichting-bekijken.ts), de route GET /beheer/inrichting,
#   en het scherm apps/werkplek/src/BeheerInrichtingScherm.tsx (/beheer/inrichting). De ondertekening: domain/ondertekening-wijzigen.ts,
#   application/ondertekening-beheren.ts en BeheerOndertekeningScherm.tsx (/beheer/inrichting/ondertekening/wmo). Het aanbod:
#   domain/aanbod-wijzigen.ts, application/aanbod-beheren.ts en BeheerAanbodScherm.tsx (/beheer/inrichting/aanbod). De verdeelregel:
#   domain/verdeelregel-wijzigen.ts, application/verdeelregel-beheren.ts en BeheerVerdeelregelScherm.tsx (/beheer/inrichting/verdeelregel/<team>).
#   De signaalgrenzen: domain/signaalgrens-wijzigen.ts, application/signaalgrenzen-beheren.ts en BeheerSignaalgrenzenScherm.tsx
#   (/beheer/inrichting/signaalgrenzen). De controles: controle/domain/controle.ts, domain/controle-wijzigen.ts,
#   application/controles-beheren.ts en BeheerControlesScherm.tsx (/beheer/inrichting/controles). De wijken: domain/wijkteam-wijzigen.ts,
#   application/wijken-beheren.ts en BeheerWijkenScherm.tsx (/beheer/inrichting/wijken). Het gebruik van de schermen: gebruik/domain/, application/gebruik-beheren.ts en
#   BeheerGebruikScherm.tsx (/beheer/inrichting/gebruik).
# Een wijziging in deze scenario's gaat pas over een maand in, en wordt na afloop ingetrokken: een andere ondertekening van vandaag laat de
#   aangeboden besluiten van andere scenario's vervallen. Wat er op de ingangsdag gebeurt: GC-257 en ondertekening.test.ts.
# De scenario's kijken alleen naar de toets en de ondertekening van de Wmo. Die staan vast in de testgegevens (migratie 0029):
#   Vlietdorp toetst altijd en Heuvelstad nooit (R-029 in docs/context/wmo-aanvraag/regels.md). Elk onderdeel, met de datum van
#   de laatste wijziging: GC-244 en beheer.integratie.test.ts.

Functionaliteit: De inrichting van de gemeente bekijken en beheren
  Als beheerder van een gemeente wil ik zien hoe mijn gemeente is ingericht en zelf wijzigen wie een besluit ondertekent, welke
  aanbieder welke hulp levert, hoe een team nieuwe meldingen verdeelt, welk team een wijk heeft en wanneer een termijn op "let op" staat, een controle
  aanzetten en laten tellen of de schermen gebruikt worden, zodat het platform de afspraken van mijn gemeente volgt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En beheerder "Bram" werkt voor gemeente "Vlietdorp"
    En beheerder "Lotte" werkt voor gemeente "Heuvelstad"

  # R-050, R-005; GC-244. API en browser.
  Scenario: Een beheerder ziet hoe de gemeente is ingericht
    Als "Bram" de inrichting van de gemeente bekijkt
    Dan ziet "Bram" dat een collega "altijd" een besluit van de Wmo toetst
    En ziet "Bram" dat "teammanager Wmo" een besluit van de Wmo ondertekent
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de inrichting heeft geraadpleegd, met doel "inrichting beheren"

  # R-050, ADR-0003. API en browser.
  Scenario: Een beheerder ziet de inrichting van de eigen gemeente en niet die van een andere
    Als "Lotte" de inrichting van de gemeente bekijkt
    Dan ziet "Lotte" dat een collega "nooit" een besluit van de Wmo toetst

  # R-074, R-005; GC-258. API en browser.
  Scenario: Een beheerder legt vast wie over een maand een besluit ondertekent
    Als "Bram" vastlegt dat "afdelingshoofd Wmo" over 30 dagen een besluit van de Wmo ondertekent
    Dan ziet "Bram" dat "teammanager Wmo" nu nog een besluit van de Wmo ondertekent
    En ziet "Bram" dat "afdelingshoofd Wmo" dat over 30 dagen doet
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de ondertekening heeft vastgelegd, met doel "inrichting beheren"

  # R-074; GC-258. API en browser.
  Scenario: Een beheerder trekt een wijziging van de ondertekening in voordat ze ingaat
    Gegeven "Bram" heeft vastgelegd dat "afdelingshoofd Wmo" over 31 dagen een besluit van de Wmo ondertekent
    Als "Bram" de wijziging van over 31 dagen intrekt
    Dan ziet "Bram" dat over 31 dagen niemand anders een besluit van de Wmo ondertekent
    En ziet "Bram" dat "teammanager Wmo" nu nog een besluit van de Wmo ondertekent

  # R-074, R-005; GC-258: een besluit is ondertekend zoals het die dag gold. API en browser.
  Scenario: Een andere ondertekening gaat nooit in het verleden in
    Als "Bram" probeert vast te leggen dat "afdelingshoofd Wmo" vanaf gisteren een besluit van de Wmo ondertekent
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-075, R-005; GC-264. API en browser.
  Scenario: Een beheerder voegt een aanbieder toe
    Als "Bram" een nieuwe aanbieder toevoegt
    Dan ziet "Bram" die aanbieder in het aanbod van de gemeente
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" het aanbod heeft gewijzigd, met doel "inrichting beheren"

  # R-075; GC-264. API en browser.
  Scenario: Een beheerder geeft een voorziening over een maand een andere productcode
    Als "Bram" vastlegt dat "begeleiding" over 40 dagen productcode "VB09" krijgt
    Dan ziet "Bram" dat "begeleiding" nu nog productcode "VB01" heeft
    En ziet "Bram" dat "begeleiding" over 40 dagen productcode "VB09" krijgt

  # R-075; GC-264. API en browser.
  Scenario: Een beheerder trekt een wijziging van een product in voordat ze ingaat
    Gegeven "Bram" heeft vastgelegd dat "begeleiding" over 41 dagen productcode "VB09" krijgt
    Als "Bram" de wijziging van "begeleiding" van over 41 dagen intrekt
    Dan ziet "Bram" dat er over 41 dagen niets verandert aan "begeleiding"
    En ziet "Bram" dat "begeleiding" nu nog productcode "VB01" heeft

  # R-075, R-005; GC-264. API en browser.
  Scenario: Een ander product gaat nooit in het verleden in
    Als "Bram" probeert vast te leggen dat "begeleiding" vanaf gisteren productcode "VB09" krijgt
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-076, R-009; GC-269 en GC-270. Het team dat de meldingen uit het portaal krijgt, is van de hele gemeente: na het scenario geldt weer
  # wat er gold. API en browser.
  Scenario: Een nieuwe melding krijgt vanzelf een consulent zodra de beheerder het team laat verdelen
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En meldingen uit het portaal in gemeente "Vlietdorp" worden niet automatisch verdeeld
    En "Fatima" heeft in dat team de minste openstaande meldingen
    Als "Bram" vastlegt dat dat team vanaf vandaag op aantal zaken verdeelt
    En "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Fatima"

  # R-076, R-005; GC-270. API en browser.
  Scenario: Een beheerder legt vast dat een team over een maand op aantal zaken verdeelt
    Gegeven "Team Noord" is een team van gemeente "Vlietdorp"
    Als "Bram" vastlegt dat "Team Noord" over 30 dagen op aantal zaken verdeelt
    Dan ziet "Bram" dat "Team Noord" nu nog niet automatisch verdeelt
    En ziet "Bram" dat "Team Noord" over 30 dagen op aantal zaken verdeelt
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de verdeelregel heeft vastgelegd, met doel "inrichting beheren"

  # R-076; GC-270. API en browser.
  Scenario: Een beheerder trekt een nieuwe verdeelregel in voordat ze ingaat
    Gegeven "Team Noord" is een team van gemeente "Vlietdorp"
    En "Bram" heeft vastgelegd dat "Team Noord" over 30 dagen op aantal zaken verdeelt
    Als "Bram" de nieuwe verdeelregel van "Team Noord" van over 30 dagen intrekt
    Dan ziet "Bram" dat er over 30 dagen niets verandert aan het verdelen door "Team Noord"
    En ziet "Bram" dat "Team Noord" nu nog niet automatisch verdeelt

  # R-076, R-005; GC-270. API en browser.
  Scenario: Een andere verdeelregel gaat nooit in het verleden in
    Gegeven "Team Noord" is een team van gemeente "Vlietdorp"
    Als "Bram" probeert vast te leggen dat "Team Noord" vanaf gisteren op aantal zaken verdeelt
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-076; GC-096. API en browser.
  Scenario: Een teamleider ziet hoe het eigen team vandaag verdeelt
    Gegeven teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    Als "Bram" vastlegt dat "Team Noord" vanaf vandaag op aantal zaken verdeelt
    Dan ziet teamleider "Tara" dat "Team Noord" op aantal zaken verdeelt

  # R-082; GC-038 en GC-290. De wijk en haar tabel zijn testgegevens; na het scenario hoort ze bij geen team. API en browser.
  Scenario: Een melding komt bij het team dat de beheerder aan de wijk koppelt
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En de wijk waar "Kees" woont hoort bij geen team
    Als "Bram" de wijk waar "Kees" woont vanaf vandaag aan "Team Noord" koppelt
    En "Kees" zich meldt voor zichzelf
    Dan ligt de melding zonder consulent bij "Team Noord"
    En ziet "Tara" dat de melding door de wijk bij het team ligt
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" het team van de wijk heeft vastgelegd, met doel "inrichting beheren"

  # R-082, R-005; GC-289. API en browser.
  Scenario: Een wijk gaat nooit in het verleden naar een ander team
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En de wijk waar "Kees" woont hoort bij geen team
    Als "Bram" probeert de wijk waar "Kees" woont vanaf gisteren aan "Team Noord" te koppelen
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-087; GC-302 en GC-304. Het tellen geldt voor de hele gemeente: na het scenario staat er weer wat er stond. API en browser.
  Scenario: Een beheerder ziet dat een consulent een formulier niet opslaat
    Gegeven consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En in gemeente "Vlietdorp" zijn genoeg consulenten om te tellen
    En in gemeente "Vlietdorp" staat het tellen van het gebruik uit
    Als "Bram" het tellen van het gebruik aanzet
    En "Fatima" aan een contactmoment begint, het kanaal kiest en het niet vastlegt
    Dan ziet "Bram" dat het contactmoment 1 keer is begonnen, 1 keer niet is opgeslagen en stopte bij "kanaal"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" het tellen van het gebruik heeft gewijzigd, met doel "inrichting beheren"

  # R-087. Wat er geteld is, heeft na uitzetten geen doel meer. API en browser.
  Scenario: Zet een beheerder het tellen uit, dan zijn de aantallen weg
    Gegeven consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En in gemeente "Vlietdorp" zijn genoeg consulenten om te tellen
    En in gemeente "Vlietdorp" staat het tellen van het gebruik uit
    En "Bram" heeft het tellen van het gebruik aangezet
    En "Fatima" is aan een contactmoment begonnen, koos het kanaal en legde het niet vast
    Als "Bram" het tellen van het gebruik uitzet
    Dan ziet "Bram" geen aantallen meer

  # R-077, R-002; GC-272. De signaalgrens geldt voor de hele gemeente: na het scenario geldt weer wat er gold. API en browser.
  Scenario: Een melding staat eerder op "let op" zodra de beheerder dat kiest
    Gegeven consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En melding "M-1" van 22 dagen geleden is toegewezen aan "Fatima"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan heeft melding "M-1" de termijnstatus "ruim"
    Als "Bram" vastlegt dat het onderzoek vanaf vandaag bij 28 dagen op "let op" staat
    En "Fatima" haar werkvoorraad bekijkt
    Dan heeft melding "M-1" de termijnstatus "let op"

  # R-077, R-005; GC-273. API en browser.
  Scenario: Een beheerder legt vast dat het onderzoek over een maand eerder op "let op" staat
    Als "Bram" vastlegt dat het onderzoek over 30 dagen bij 21 dagen op "let op" staat
    Dan ziet "Bram" dat het onderzoek nu nog bij 14 dagen op "let op" staat
    En ziet "Bram" dat het onderzoek over 30 dagen bij 21 dagen op "let op" staat
    En staat in de audittrail van gemeente "Vlietdorp" dat "Bram" de signaalgrens heeft vastgelegd, met doel "inrichting beheren"

  # R-077; GC-273. API en browser.
  Scenario: Een beheerder trekt een nieuwe signaalgrens in voordat ze ingaat
    Gegeven "Bram" heeft vastgelegd dat het onderzoek over 30 dagen bij 21 dagen op "let op" staat
    Als "Bram" de nieuwe signaalgrens van over 30 dagen intrekt
    Dan ziet "Bram" dat er over 30 dagen niets verandert aan de signaalgrens van het onderzoek
    En ziet "Bram" dat het onderzoek nu nog bij 14 dagen op "let op" staat

  # R-077, R-005; GC-273. API en browser.
  Scenario: Een andere signaalgrens gaat nooit in het verleden in
    Als "Bram" probeert vast te leggen dat het onderzoek vanaf gisteren bij 21 dagen op "let op" staat
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-078, R-005; GC-276. Heuvelstad toetst nu niet. API en browser.
  Scenario: Een beheerder zet de toets over een maand aan
    Als "Lotte" vastlegt dat een collega over 30 dagen elk besluit van de Wmo toetst
    Dan ziet "Lotte" dat een collega nu nog geen besluit van de Wmo toetst
    En ziet "Lotte" dat een collega over 30 dagen elk besluit van de Wmo toetst
    En staat in de audittrail van gemeente "Heuvelstad" dat "Lotte" de controle heeft aangezet, met doel "inrichting beheren"

  # R-078, R-005; GC-276. API en browser.
  Scenario: Een controle gaat nooit in het verleden aan
    Als "Lotte" probeert vast te leggen dat een collega vanaf gisteren elk besluit van de Wmo toetst
    Dan wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"

  # R-078, R-007; GC-275. Vlietdorp staat melden voor een ander toe; na het scenario weer. Alleen via de API: het portaal biedt melden voor een ander
  # niet aan.
  Scenario: Een inwoner meldt niet meer voor een ander zodra de beheerder die controle aanzet
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    Als "Bram" vastlegt dat een inwoner vanaf vandaag alleen voor zichzelf mag melden
    En "Marieke" probeert zich te melden namens "Kees"
    Dan wordt dat geweigerd
    En staat in de audittrail van gemeente "Vlietdorp" dat "Marieke" probeerde te melden namens een ander, met doel "melden"
