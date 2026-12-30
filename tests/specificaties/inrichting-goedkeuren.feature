# language: nl
# Opgesteld door Claude Code, 2026-12-29; de merge is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: docs/context/wmo-melding/regels.md (R-080, R-079, R-078, R-005); ADR-0052, aanvulling 2026-12-29, deel 4 en 5; akkoord van Matthijs, 2026-12-29.
#   Eigen productregel [P], geen wettelijke regel.
#   De code: apps/api/src/beheer/ (domain/voorstel.ts, application/controles-beheren.ts, application/beleid-beheren.ts en application/voorstellen-goedkeuren.ts), en de
#   schermen BeheerControlesScherm.tsx (/beheer/inrichting/controles), BeheerBeleidScherm.tsx (/beheer/inrichting/beleid) en GoedkeurenScherm.tsx
#   (/beheer/goedkeuren).
# Een voorstel gaat hier pas over een maand in. Na afloop is het afgehandeld, en gaat wat gepland staat niet door: anders toetst er in Vlietdorp over
#   een maand niemand meer. Wat er op de ingangsdag gebeurt: GC-279 en migratie-0123.integratie.test.ts.

# Goedgekeurd beleid blijft staan, want een bedrag gaat nooit weg (ADR-0048). Het geldt hier voor één maand die nog komt. Een berekening met nieuw beleid:
#   GC-281 en migratie-0124.integratie.test.ts, want rekenen kan pas vanaf 1 januari 2027.

Functionaliteit: Een tweede persoon keurt goed dat een controle uitgaat en dat het beleid wijzigt
  Als gemeente willen wij dat een beheerder een controle niet alleen kan uitzetten, zodat niemand in zijn eentje het toezicht op
  besluiten en meldingen weghaalt.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En beheerder "Bram" werkt voor gemeente "Vlietdorp"
    En goedkeurder "Gijs" werkt voor gemeente "Vlietdorp"
    En beheerder en goedkeurder "Greet" werkt voor gemeente "Heuvelstad"

  # R-079, R-005; GC-279. API en browser.
  Scenario: Een goedkeurder keurt goed dat de toets over een maand uitgaat
    Gegeven "Bram" heeft voorgesteld om over 30 dagen te stoppen met de toets bij de Wmo
    Dan ziet "Gijs" het voorstel van "Bram", met de reden
    Als "Gijs" het voorstel goedkeurt
    Dan ziet "Bram" dat een collega nu nog elk besluit van de Wmo toetst
    En ziet "Bram" dat een collega over 30 dagen geen besluit van de Wmo meer toetst
    En staat in de audittrail van gemeente "Vlietdorp" dat "Gijs" het voorstel heeft goedgekeurd, met doel "inrichting goedkeuren"

  # R-079; GC-279. API en browser.
  Scenario: Zolang niemand het voorstel goedkeurt, blijft de toets aan
    Als "Bram" voorstelt om over 30 dagen te stoppen met de toets bij de Wmo
    Dan ziet "Bram" dat het voorstel wacht op goedkeuring
    En ziet "Bram" dat er over 30 dagen niets verandert aan de toets bij de Wmo

  # R-079. API en browser.
  Scenario: Een goedkeurder wijst een voorstel af, en de beheerder leest waarom
    Gegeven "Bram" heeft voorgesteld om over 30 dagen te stoppen met de toets bij de Wmo
    Als "Gijs" het voorstel afwijst omdat "Eerst overleggen met de besluitvormers."
    Dan ziet "Bram" dat het voorstel is afgewezen, omdat "Eerst overleggen met de besluitvormers."
    En ziet "Bram" dat er over 30 dagen niets verandert aan de toets bij de Wmo

  # R-079; GC-280. API en browser.
  Scenario: Een beheerder trekt een voorstel in voordat iemand het beoordeelt
    Gegeven "Bram" heeft voorgesteld om over 30 dagen te stoppen met de toets bij de Wmo
    Als "Bram" het voorstel intrekt
    Dan ziet "Gijs" dat er geen voorstel over de toets bij de Wmo wacht

  # R-079, R-005; GC-279. Alleen via de API: het scherm toont bij een eigen voorstel geen knoppen.
  Scenario: Wie een voorstel doet, keurt het niet zelf goed
    Gegeven "Greet" heeft voorgesteld dat een inwoner over 30 dagen ook voor een ander mag melden
    Als "Greet" probeert het eigen voorstel goed te keuren
    Dan wordt dat geweigerd, omdat een ander het voorstel beoordeelt
    En staat de geweigerde poging in de audittrail van gemeente "Heuvelstad"

  # R-080, R-005; GC-282. API en browser.
  Scenario: Een goedkeurder keurt nieuw beleid voor bijzondere bijstand goed
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En "Bram" heeft voorgesteld om de draagkracht voor bijzondere bijstand over 3 maanden op 25% te zetten
    Dan ziet "Gijs" het voorstel van "Bram", met de reden
    Als "Gijs" het voorstel goedkeurt
    Dan ziet "Bram" dat de draagkracht over 3 maanden 25% is
    En staat in de audittrail van gemeente "Vlietdorp" dat "Gijs" het voorstel heeft goedgekeurd, met doel "inrichting goedkeuren"

  # R-080; GC-282. API en browser.
  Scenario: Nieuw beleid dat niemand goedkeurt, gaat niet in
    Gegeven gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En "Bram" heeft voorgesteld om de draagkracht voor bijzondere bijstand over 4 maanden op 45% te zetten
    Dan ziet "Bram" dat de draagkracht over 4 maanden geen 45% wordt
    Als "Bram" het voorstel intrekt
    Dan ziet "Gijs" dat er geen voorstel over bijzondere bijstand wacht
