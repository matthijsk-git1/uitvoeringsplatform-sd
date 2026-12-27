# language: nl
# Goedgekeurd door Matthijs, 2026-12-08.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-010, R-022); besluit van de eigenaar 2026-11-13 (T4 en W5 in
#   docs/dreigingsmodel/verdelen.md); T3, ADR-0015, ADR-0020. De code: de use case
#   apps/api/src/wmo-melding/application/melding-herverdelen.ts (naarHuidigeConsulent in domain/herverdelen.ts) en
#   melding-inzien.ts; de route POST /meldingen/:id/herverdelen in werkvoorraad.controller.ts.
# Wat herverdelen.feature nog niet dekt: herverdelen naar wie de melding al heeft, en wat de vorige consulent daarna
#   nog ziet. De achtergrond is die van herverdelen.feature.
# Voorstel voor de bouw: via de API en via de werkplek in de browser, met de DSL van herverdelen.feature. Alle drie
#   kunnen in de browser: de keuzelijst in HerverdeelFormulier.tsx biedt ook wie de melding nu heeft (met een opmerking,
#   teamnamen.ts) en het scherm toetst niets zelf (beslispunt D); de vorige consulent opent de zaak via het adres en
#   haar werkvoorraad, zoals in teamwerkvoorraad.feature.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): "heeft melding … herverdeeld naar … met reden …" als
#   Gegeven, en "heeft … geen open taak voor de overdracht van melding …" (ook voorgesteld in overdragen.feature).
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Herverdelen van een melding, aanvulling
  Als teamleider wil ik dat een herverdeling echt iets verandert en dat de vorige consulent daarna niet meer bij de
  melding kan, zodat toegang altijd de toewijzing volgt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"

  # --- Invoer -----------------------------------------------------------------------

  # R-010: herverdelen naar de consulent die de melding al heeft is een invoerfout, met een auditregel "herverdelen
  # geweigerd", en er verandert niets: geen toewijzing en geen taak. Eigen productregel [P], besluit van de eigenaar
  # (Matthijs, 2026-11-13; T4 en W5 in docs/dreigingsmodel/verdelen.md). [Q] Geen golden case; de unittest
  # "herverdelen naar de huidige consulent" in herverdelen.test.ts toetst het. Een melding zonder toewijzing valt er niet
  # onder: zie toewijzen-en-verdelen.feature.
  Scenario: Herverdelen naar de consulent die de melding al heeft, kan niet
    Gegeven melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    Als "Tara" probeert melding "M-1" te herverdelen naar "Fatima" met reden "te hoge belasting"
    Dan wordt dat geweigerd
    En is melding "M-1" nog steeds toegewezen aan "Fatima"
    En heeft "Fatima" geen open taak voor de overdracht van melding "M-1"
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- De vorige consulent ----------------------------------------------------------

  # T3, ADR-0015, ADR-0020 (toegang alleen via de toewijzing; lid zijn van het team geeft geen toegang), R-005, R-010;
  # GC-049: een weigering met een auditregel "raadplegen geweigerd", doel "onderzoek", actor Fatima. Fatima blijft
  # consulent in Team Noord.
  Scenario: Na herverdelen kan de vorige consulent de melding niet meer inzien
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En "Tara" heeft melding "M-1" herverdeeld naar "Daan" met reden "afwezig"
    Als "Fatima" probeert melding "M-1" te bekijken
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # T3, R-010; de werkvoorraad toont alleen de eigen toewijzingen (T3; het eerste scenario van werkvoorraad.feature).
  # [Q] Geen golden case: GC-049 toetst het inzien, niet de werkvoorraad.
  Scenario: Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige consulent
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En "Tara" heeft melding "M-1" herverdeeld naar "Daan" met reden "afwezig"
    Als "Fatima" haar werkvoorraad bekijkt
    Dan ziet zij melding "M-1" niet

  # --- De taak na meer dan één overdracht -------------------------------------------

  # R-010, GC-246 (AUD-067, akkoord van Matthijs op 2026-12-25): alleen de laatste overdracht is een open taak; de taak
  # noemt de consulent van wie de melding kwam.
  Scenario: Na twee keer herverdelen is er één open taak, met de vorige consulent
    Gegeven "Daan" is consulent in "Team Noord"
    En melding "M-1" bij "Team Noord" is toegewezen aan "Fatima"
    En "Tara" heeft melding "M-1" herverdeeld naar "Daan" met reden "afwezig"
    Als "Tara" melding "M-1" herverdeelt naar "Fatima" met reden "te hoge belasting"
    Dan heeft "Fatima" één open taak voor de overdracht van melding "M-1", met "Daan" als vorige consulent

# Niet opgenomen
# - Herverdelen van een afgeronde melding: een [Q] in R-010 (vervolgcases in GC-044).
# - Of een afwezige consulent toegang houdt tot een afgeronde melding: een [Q] in R-010 (GC-047, twijfels-briefing-c.md).
# - Wie de taak "overdracht" afhandelt, en wanneer: een [Q] in R-010.
# - Een teamleider die ook consulent is in het team, herverdeelt naar zichzelf (R-010, besluit 2026-11-13): wel gebouwd,
#   maar niet gevraagd voor deze aanvulling; overdragen.feature heeft het scenario voor overdragen. Voorstel: hetzelfde
#   voor herverdelen, als Matthijs dat wil.
