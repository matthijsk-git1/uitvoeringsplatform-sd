# language: nl
# goedgekeurd. Opgesteld en goedgekeurd door Matthijs op 2026-10-17 bij besluiten-teamleider.md.
# Wordt pas specificatie na goedkeuring door een mens.
# Bron: productkeuze, geen wettelijke bron (besluiten-teamleider.md, T1 t/m T7).
#   Termijn, signaal en volgorde: docs/context/wmo-melding/regels.md (R-001 t/m R-003).
# Elk scenario noemt in een commentaarregel het besluit waarop het rust.

Functionaliteit: Teamwerkvoorraad Wmo-meldingen
  Als teamleider wil ik zien welke meldingen bij mijn team liggen, toegewezen of niet,
  en hoeveel tijd er nog is tot het einde van de onderzoekstermijn, zodat geen melding
  blijft liggen en het team geen wettelijke termijn mist.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En teamleider "Hanna" werkt voor gemeente "Heuvelstad"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Team Zuid" is een team van gemeente "Vlietdorp"
    En "Team West" is een team van gemeente "Heuvelstad"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"
    En "Daan" is consulent in "Team Noord"
    En "Iris" is consulent in "Team West"

  # --- Wat een teamleider ziet ---------------------------------------------------

  # T3, T4
  Scenario: Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-3" bij "Team Noord" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-1"
    En ziet zij melding "M-3"

  # T1, T4
  Scenario: Een teamleider ziet geen meldingen van een ander team
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-5" bij "Team Zuid" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-1"
    En ziet zij melding "M-5" niet

  # T1, T5: teamleiderschap geldt per team, niet per gemeente
  Scenario: Lid zijn van een ander team maakt een teamleider niet de teamleider van dat team
    Gegeven "Tara" is consulent in "Team Zuid"
    En melding "M-5" bij "Team Zuid" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-5" niet

  # T4
  Scenario: De teamwerkvoorraad staat op volgorde van de onderzoekstermijn
    Gegeven de peildatum is 2026-11-16
    En melding "M-1" van 2026-11-02 bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-3" van 2026-10-12 bij "Team Noord" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan staat melding "M-3" boven melding "M-1"

  # T4
  Scenario: Ook in de teamwerkvoorraad krijgt een melding dicht bij het einde van de termijn een signaal
    Gegeven de peildatum is 2026-11-16
    En melding "M-3" van 2026-10-12 bij "Team Noord" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan heeft melding "M-3" de termijnstatus "let op"
    En ziet zij waarom: de wettelijke onderzoekstermijn van zes weken

  # T4
  Scenario: Elke melding die een teamleider te zien krijgt, staat in de audittrail met doel en tijdstip
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-3" bij "Team Noord" is aan niemand toegewezen
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan staat in de audittrail dat "Tara" melding "M-1" heeft geraadpleegd, met doel en tijdstip
    En staat in de audittrail dat "Tara" melding "M-3" heeft geraadpleegd, met doel en tijdstip

  # T6
  Scenario: Een teamleider zonder team heeft een lege teamwerkvoorraad en er wordt niets geraadpleegd
    Gegeven melding "M-4" bij "Team West" is toegewezen aan "Iris"
    Als "Hanna" de teamwerkvoorraad bekijkt
    Dan is haar teamwerkvoorraad leeg
    En staat er geen raadpleging in de audittrail van gemeente "Heuvelstad"

  # --- Andere gemeente -----------------------------------------------------------

  # T1, T6
  Scenario: Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente
    Gegeven "Hanna" is teamleider van "Team West"
    En melding "M-4" bij "Team West" is toegewezen aan "Iris"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Hanna" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-4"
    En ziet zij melding "M-1" niet

  # T1, T6
  Scenario: Een teamleider van een andere gemeente kan een melding niet bekijken
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Hanna" probeert melding "M-1" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"
    En staat er niets over in de audittrail van gemeente "Vlietdorp"

  # --- Wat een teamleider niet kan -----------------------------------------------

  # T4
  Scenario: Een teamleider kan een melding van het eigen team niet inzien
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # T4
  Scenario: Een teamleider kan een melding niet oppakken
    Gegeven melding "M-3" bij "Team Noord" is aan niemand toegewezen
    Als "Tara" probeert melding "M-3" op te pakken
    Dan wordt dat geweigerd
    En is de status van melding "M-3" niet veranderd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Teamleider die ook consulent is -------------------------------------------

  # T4, T5
  Scenario: Een teamleider die ook consulent is, kan een melding van het team niet inzien zonder toewijzing
    Gegeven "Tara" werkt ook als consulent voor gemeente "Vlietdorp"
    En melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    Als "Tara" probeert melding "M-2" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # T5
  Scenario: Een teamleider die ook consulent is, ziet in haar eigen werkvoorraad alleen haar eigen toewijzingen
    Gegeven "Tara" werkt ook als consulent voor gemeente "Vlietdorp"
    En "Tara" is consulent in "Team Zuid"
    En melding "M-6" bij "Team Zuid" is toegewezen aan "Tara"
    En melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    Als "Tara" haar werkvoorraad bekijkt
    Dan ziet zij melding "M-6"
    En ziet zij melding "M-2" niet

  # --- Consulent: teams veranderen niets aan de toegang --------------------------

  # T3
  Scenario: Een consulent ziet ook met teams niet de meldingen van een teamgenoot
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan ziet zij melding "M-1"
    En ziet zij melding "M-2" niet

  # T3
  Scenario: Een consulent ziet geen melding van het eigen team die aan niemand is toegewezen
    Gegeven melding "M-3" bij "Team Noord" is aan niemand toegewezen
    Als "Fatima" haar werkvoorraad bekijkt
    Dan ziet zij melding "M-3" niet

  # T3
  Scenario: Een consulent kan een melding van een teamgenoot niet inzien
    Gegeven melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    Als "Fatima" probeert melding "M-2" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # ===============================================================================
  # Alleen als een toewijzing blijft staan wanneer de consulent het team verlaat.
  # T3 zegt dat een toegewezen consulent lid moet zijn van het team van de melding,
  # maar niet wanneer dat wordt gecontroleerd. Deze scenario's gaan ervan uit: alleen
  # op het moment van toewijzen. Niet goedkeuren zonder dat besluit.
  # ===============================================================================

  # T3
  @alleen-als-toewijzing-blijft-na-vertrek
  Scenario: Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten
    Gegeven melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    En "Daan" heeft "Team Noord" verlaten
    Als "Tara" de teamwerkvoorraad bekijkt
    Dan ziet zij melding "M-2"

  # T3
  @alleen-als-toewijzing-blijft-na-vertrek
  Scenario: Een consulent die het team heeft verlaten, houdt de melding die aan hem is toegewezen
    Gegeven melding "M-2" bij "Team Noord" is toegewezen aan "Daan"
    En "Daan" heeft "Team Noord" verlaten
    Als "Daan" zijn werkvoorraad bekijkt
    Dan ziet hij melding "M-2"
