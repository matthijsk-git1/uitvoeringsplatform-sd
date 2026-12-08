# language: nl
# Goedgekeurd door Matthijs, 2026-12-08. Concept van Claude Code, 2026-12-05 (opdracht van Matthijs: concept-specificaties voor gebouwd gedrag zonder
#   specificatie). Wacht op het verplaatsen door Matthijs naar tests/specificaties/ (zie README.md in deze
#   map). Cucumber leest deze map niet.
# Bron: docs/context/wmo-melding/regels.md (R-014, R-017); besluit B5 in docs/ontwerp/plan-achterstand-in-sporen.md
#   (#257) en #273 (het lo-fi voorstel, akkoord van Matthijs op 2026-12-04); ADR-0028 (aanvulling 2026-12-04). Beide
#   zijn productkeuzes [P], geen wettelijke eis. De code: de use cases
#   apps/api/src/wmo-melding/application/versie-verschillen.ts, verslag-verstrekken.ts en correctie-afhandelen.ts, en
#   concept-veranderd.ts; de routes GET /meldingen/:id/verslag/versies/:versie/verschillen,
#   POST /meldingen/:id/verslag/verstrekken en POST /meldingen/:id/verslag/correcties/:correctie/verwerken. Getoetst in
#   correctie.integratie.test.ts ("de verschillen tussen versies", "het concept is intussen opgeslagen") en
#   verstrekken.integratie.test.ts.
# Geen kernhandeling uit ADR-0006. De werkplek toont de verschillen per versie vanaf 2 in een uitklapblok
#   (VerslagVerschillen.tsx) en meldt "concept veranderd" na delen of verwerken (VerslagScherm.tsx; componenttests en
#   het schermenboek).
# Voorstel voor de bouw: via de API en via de werkplek in de browser, met de DSL van verslag-en-correctie.feature.
#   [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden): alles behalve het eerste scenario. Versie 1 heeft in het
#   scherm geen uitklapblok; Daan krijgt het verslagscherm niet te zien en schrijft dan `raadplegen geweigerd` via het
#   verslag, niet via de verschillen (dezelfde reden als CORRECTIE_VAN_EEN_COLLEGA in tests/scenarios.ts); en "het
#   concept elders opgeslagen" vraagt een tweede scherm naast het eerste, dat de browserdriver niet heeft.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): de correctie "heeft verwerkt" als Gegeven; bekijken (en
#   proberen te bekijken) wat er veranderde in een versie; wat de consulent dan ziet; "het verslag heeft geraadpleegd"
#   in de audittrail; het verslag openen, het concept "daarna elders opnieuw opgeslagen", verstrekken en verwerken
#   "zoals zij het geopend had", "omdat het concept intussen is veranderd". Voor "staat de geweigerde poging in de
#   audittrail" nieuwe soorten poging, alle drie op het verslag en niet op de melding: `verschillen` (`raadplegen
#   geweigerd`, doel `onderzoek`, bij versie 1), `verstrekken` (`verstrekken geweigerd`, doel `onderzoek`) en
#   `corrigeren` bij een veranderd concept (`corrigeren geweigerd` staat dan op het verslag; de bestaande soort
#   `corrigeren` zoekt op de melding). Daan zonder toegang schrijft `raadplegen geweigerd` op de melding: dat is de
#   bestaande soort `inzien`.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Versies van het verslag
  Als consulent wil ik zien wat er veranderde in een nieuwe versie van het verslag, en wil ik niet per ongeluk
  verstrekken wat ik niet heb gezien, zodat de inwoner precies krijgt wat ik heb nagelezen.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"

  # --- Wat er veranderde --------------------------------------------------------------

  # R-017 [P] (#273): per onderwerp a tot en met g of het veranderde, bij een verandering het hele onderwerp van beide
  # versies; elke opvraging één auditregel `raadplegen` op het verslag, doel `onderzoek`. Verwant: GC-059 (versie 2
  # na een correctie, versie 1 blijft ongewijzigd); dat toetst de verschillen niet. [Q] Geen golden case voor de
  # verschillen. Voorstel: API en browser (werkplek, het uitklapblok bij versie 2).
  Scenario: De consulent ziet wat er veranderde in de nieuwe versie
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie verwerkt in een onderwerp
    Als "Fatima" bekijkt wat er veranderde in versie 2 van het verslag
    Dan ziet zij welk onderwerp veranderde, met wat er in versie 1 stond en wat er in versie 2 staat
    En ziet zij dat de andere zes onderwerpen gelijk bleven
    En staat in de audittrail van gemeente "Vlietdorp" dat "Fatima" het verslag heeft geraadpleegd, met doel "onderzoek" en tijdstip

  # R-017 [P] (#273): versie 1 heeft geen vorige versie; een weigering met een auditregel `raadplegen geweigerd` op het
  # verslag. [Q] Geen golden case. Voorstel: alleen via de API (het scherm heeft bij versie 1 geen uitklapblok).
  Scenario: Bij de eerste versie is er niets te vergelijken
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Fatima" probeert te bekijken wat er veranderde in versie 1 van het verslag
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-017 [P] (#273: alleen de consulent aan wie de melding is toegewezen), T3, ADR-0020; een weigering met een
  # auditregel `raadplegen geweigerd` op de melding. [Q] Geen golden case; zoals GC-049 voor de melding zelf.
  # Voorstel: alleen via de API (Daan krijgt het verslagscherm niet te zien; zie de kop).
  Scenario: Een andere consulent ziet niet wat er veranderde
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft de correctie verwerkt in een onderwerp
    Als "Daan" probeert te bekijken wat er veranderde in versie 2 van het verslag
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Het concept veranderde intussen ------------------------------------------------

  # R-014 [P] (besluit B5, #257): verstrekken noemt het concept zoals de consulent het zag; is het daarna opgeslagen,
  # dan een weigering met de reden "concept veranderd" en een auditregel `verstrekken geweigerd`; er is niets
  # verstrekt. [Q] Geen golden case. Voorstel: alleen via de API (zie de kop).
  Scenario: Verstrekken wat intussen elders is opgeslagen, kan niet
    Gegeven "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    En "Fatima" heeft het verslag geopend
    En "Fatima" heeft het concept daarna elders opnieuw opgeslagen
    Als "Fatima" probeert het verslag te verstrekken zoals zij het geopend had
    Dan wordt dat geweigerd, omdat het concept intussen is veranderd
    En kan "Kees" geen verslag lezen in het portaal
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-014 [P] (besluit B5): wie het verslag opnieuw opent, ziet het concept zoals het nu is en kan het verstrekken.
  # Zo werkt de werkplek na de weigering (VerslagScherm.tsx haalt het verslag opnieuw op). [Q] Geen golden case.
  # Voorstel: alleen via de API (zie de kop).
  Scenario: Na opnieuw openen verstrekt de consulent het verslag zoals het nu is
    Gegeven "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    En "Fatima" heeft het verslag geopend
    En "Fatima" heeft het concept daarna elders opnieuw opgeslagen
    En "Fatima" heeft tevergeefs geprobeerd het verslag te verstrekken zoals zij het geopend had
    Als "Fatima" het verslag opnieuw opent en verstrekt
    Dan leest "Kees" het verslag in het portaal, met de zeven onderwerpen en de dag van verstrekken

  # R-017 [P] (besluit B5): verwerken noemt het concept zoals de consulent het zag; is het daarna opgeslagen, dan een
  # weigering met de reden "concept veranderd" en een auditregel `corrigeren geweigerd` op het verslag; er is niets
  # verwerkt en het verzoek blijft open. [Q] Geen golden case. Voorstel: alleen via de API (zie de kop).
  Scenario: Een correctie verwerken terwijl het concept intussen elders is opgeslagen, kan niet
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Kees" heeft om een correctie gevraagd
    En "Fatima" heeft het verslag geopend
    En "Fatima" heeft het concept daarna elders opnieuw opgeslagen
    Als "Fatima" probeert de correctie te verwerken zoals zij het verslag geopend had
    Dan wordt dat geweigerd, omdat het concept intussen is veranderd
    En leest "Kees" nog steeds dezelfde versie van het verslag
    En heeft "Fatima" een open taak voor het correctieverzoek
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - De volgorde van de weigeringen (R-014: "al verstrekt gaat voor"; R-017: "al afgehandeld gaat voor"): gebouwd
  #   (verslag-verstrekken.ts, correctie-afhandelen.ts), maar klein gehouden; de bestaande scenario's "Een
  #   correctieverzoek wordt maar één keer afgehandeld" en de integratietests toetsen de 409 zonder reden.
  # - Het concept veranderd door een collega na herverdelen (genoemd in R-014): na herverdelen heeft de eerste
  #   consulent geen toegang meer, dus de weigering is dan 404, niet "concept veranderd"; het pad met de reden vraagt
  #   dat de nieuwe consulent een verouderd concept zag. Geen scenario zonder dat iemand het gedrag uitwerkt.
  # - De verschillen voor een consulent van een andere gemeente (404 met de weigering in Heuvelstad): getoetst in
  #   correctie.integratie.test.ts; geen nieuw gedrag ten opzichte van de andere meldingroutes.
  # - De inwoner ziet alleen de laatste versie (R-014, R-017): al in verslag-en-correctie.feature ("leest de nieuwe
  #   versie van het verslag").
