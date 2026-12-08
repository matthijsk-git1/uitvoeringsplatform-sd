# language: nl
# Goedgekeurd door Matthijs, 2026-12-08. Concept van Claude Code, 2026-12-05. Wacht op het verplaatsen door Matthijs naar tests/specificaties/ (zie
#   README.md in deze map). Cucumber leest deze map niet.
# Bron: docs/context/wmo-melding/regels.md (R-005, R-008, R-021; R-VB1 in besluiten-briefing-b.md); B-007 art. 2:8,
#   2:10 lid 1, 2:19 onder b en 2:25; ADR-0031; docs/dreigingsmodel/kennisgeving.md. De code: de use cases
#   apps/api/src/wmo-melding/application/berichten.ts en kennisgever.ts, het bericht in melding-indienen.ts, de regels in
#   domain/bericht.ts en domain/kennisgeving.ts; de routes GET /portaal/berichten, GET /portaal/berichten/:id en GET en
#   PUT /portaal/kennisgeving in portaal.controller.ts; de kennisgever in apps/api/src/kennisgever/main.ts. Het gedrag
#   staat al in kennisgeving.integratie.test.ts, berichten.test.ts en kennisgever.test.ts.
# Wat melden-in-het-portaal.feature al dekt, staat hier niet nog eens: met instemming staat de ontvangstbevestiging bij
#   de berichten, zonder instemming niet (R-021, GC-051 verwachting 1).
# Testgebruikers (LES-0011): Kees heeft ingestemd met berichten via het portaal; dat kan niet terug. Marieke stemt
#   nooit in; geen scenario hier laat haar instemmen. Elk scenario over de kennisgeving zet zelf een eigen adres op
#   example.nl, uniek per scenario (zoals kennisgeving.integratie.test.ts met example.org): zo is de mail in Mailpit van
#   dit scenario, ook als de kennisgever oudere berichten van Kees naar dat adres stuurt. Het eigen bericht herkent het
#   scenario aan de auditregel van de kennisgever op dat bericht. Na het scenario over afmelden blijft Kees afgemeld tot
#   een volgende keuze; elk scenario dat een mail verwacht, zet daarom eerst zelf zijn adres.
# [Q] Voor de bouw: de kennisgever draait nu niet tijdens de specificaties in pnpm controle:omgeving (alleen een
#   startcontrole erna, scripts/ci/test-omgeving.sh), en de drivers kennen Mailpit niet. In het cluster en in pnpm
#   lokaal draait hij wel (elke 10 seconden in lokaal, standaard elke 60). De twee scenario's over de kennisgeving zelf
#   vragen dus een kennisgever tijdens de run (of een ronde vanuit de driver) en MAILPIT_URL voor de driver, en een
#   stap die wacht tot de auditregel van de kennisgever er is, met een grens die past binnen de time-out van de stap
#   (LES-0016).
# Voorstel voor de bouw: via de API en via het portaal in de browser. Het portaal heeft de berichten en de keuze voor de
#   e-mail op /berichten en een bericht op /berichten/:id. Een bericht van een ander openen kan in de browser via het
#   adres, zoals "Een inwoner van een andere gemeente ziet een melding niet". De mail zelf leest de driver in beide runs
#   via de HTTP-API van Mailpit.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): de ontvangstbevestiging bij de berichten openen en wat erin
#   staat, het bericht van een ander proberen te openen, de keuze voor de e-mail (een eigen adres, afmelden, zonder
#   adres), wat de inwoner daarna ziet, de mail in Mailpit, en de auditregels van de kennisgever en van het instellen.
#   "staat de geweigerde poging in de audittrail" (werkvoorraad.stappen.ts) heeft een nieuwe soort poging nodig, voor
#   een bericht en voor de keuze.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Berichten en de kennisgeving per e-mail
  Als inwoner wil ik de berichten van de gemeente in het portaal lezen, en een e-mail krijgen als er een nieuw bericht
  klaarstaat, of juist niet, zodat ik niets mis en zelf kies hoe ik dat hoor.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En "Kees" heeft zich gemeld en ingestemd met berichten via het portaal

  # --- De berichten -----------------------------------------------------------------

  # R-021 (een momentopname, toegankelijk op het moment van ontvangst, zonder de hulpvraag; een auditregel "raadplegen"
  # op het bericht met doel "eigen zaak volgen"), R-008, R-005; B-007 art. 2:19 onder b en 2:25. GC-051 verwachting 1
  # (de bevestiging als bericht); [Q] geen golden case voor wat er in het geopende bericht staat.
  Scenario: De inwoner opent de ontvangstbevestiging bij de berichten
    Als "Kees" de ontvangstbevestiging bij zijn berichten opent
    Dan noemt het bericht dezelfde uiterste datum van het onderzoek als de ontvangstbevestiging na het melden
    En staat de hulpvraag niet in het bericht
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" het bericht heeft geraadpleegd, met doel "eigen zaak volgen" en tijdstip

  # R-021 (alleen de eigen berichten; een bericht van een ander: een weigering met een auditregel "raadplegen
  # geweigerd"), R-005. [Q] Geen golden case. Marieke hoeft hiervoor niet in te stemmen.
  Scenario: Een inwoner kan het bericht van een ander niet openen
    Als "Marieke" probeert de ontvangstbevestiging van "Kees" te openen
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- De keuze voor de e-mail ------------------------------------------------------

  # R-021 (de inwoner geeft een adres op; elke keuze is een rij, de laatste telt; het adres komt nooit in de audit),
  # R-005; B-007 art. 2:10 lid 1; ADR-0031. De auditregel heet "kennisgeving instellen", doel "eigen zaak volgen".
  # [Q] Geen golden case voor het instellen; GC-051 gaat uit van een opgegeven adres.
  Scenario: De inwoner geeft een e-mailadres op voor de kennisgeving
    Als "Kees" een e-mail wil als er een bericht klaarstaat, op een eigen adres
    Dan ziet "Kees" dat hij op dat adres een e-mail krijgt als er een bericht klaarstaat
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" de kennisgeving heeft ingesteld, met doel "eigen zaak volgen" en tijdstip
    En staat dat adres niet in de audittrail van gemeente "Vlietdorp"

  # R-021: een kennisgeving willen zonder geldig adres is een weigering ("een kennisgeving vraagt een e-mailadres",
  # domain/bericht.ts), met een auditregel "kennisgeving instellen geweigerd"; de vorige keuze blijft de laatste.
  # [Q] Geen golden case.
  Scenario: Een e-mail willen zonder adres kan niet
    Gegeven "Kees" krijgt een e-mail op een eigen adres als er een bericht klaarstaat
    Als "Kees" probeert een e-mail te vragen als er een bericht klaarstaat, zonder adres
    Dan wordt dat geweigerd
    En ziet "Kees" dat hij nog steeds op zijn eigen adres een e-mail krijgt als er een bericht klaarstaat
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- De kennisgeving --------------------------------------------------------------

  # R-021, R-VB1; B-007 art. 2:10 lid 1; ADR-0031; GC-051 verwachting 2. De mail noemt alleen de gemeente en de link naar
  # de berichten, niets over de zaak. De kennisgever is de systeemactor "kennisgever", doel "kennisgeving sturen", met
  # een auditregel "kennisgeving sturen" op het bericht. De 48 uur toetst dit scenario niet: zie onder.
  Scenario: Staat er een nieuw bericht klaar, dan krijgt de inwoner een e-mail op het opgegeven adres
    Gegeven "Kees" krijgt een e-mail op een eigen adres als er een bericht klaarstaat
    Als "Kees" zich meldt voor zichzelf en instemt met berichten via het portaal
    Dan staat in de audittrail van gemeente "Vlietdorp" dat het systeem een kennisgeving van de ontvangstbevestiging heeft gestuurd, met doel "kennisgeving sturen"
    En krijgt "Kees" op dat adres een e-mail dat er een bericht klaarstaat bij gemeente "Vlietdorp"
    En staat in die e-mail niets over de melding

  # R-021 (de kennisgever beslist op de laatste voorkeur: afgemeld geeft "niet verstuurd", met een auditregel
  # "kennisgeving niet sturen" op het bericht, en daarna niets meer); B-007 art. 2:10 lid 1 ("tenzij"). Het bericht
  # staat er wel. [Q] Geen golden case; de integratietest "Kees is afgemeld" toetst het. Voor de bouw: "geen e-mail"
  # pas toetsen als de auditregel van de kennisgever er is.
  Scenario: Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail
    Gegeven "Kees" heeft zich afgemeld voor de e-mail, met een eigen adres
    Als "Kees" zich meldt voor zichzelf en instemt met berichten via het portaal
    Dan staat de ontvangstbevestiging bij de berichten van "Kees"
    En staat in de audittrail van gemeente "Vlietdorp" dat het systeem de kennisgeving van de ontvangstbevestiging niet heeft gestuurd, met doel "kennisgeving sturen"
    En krijgt "Kees" op dat adres geen e-mail

# Niet opgenomen
# - De 48 uur zelf (GC-051 verwachting 2, de grens door het weekend): een scenario kan de klok van de kennisgever niet
#   zetten (ADR-0015); de unittests van domain/kennisgeving.ts en de integratietest met een gekozen tijdstip toetsen het.
# - Een mailserver die weigert ("mislukt", opnieuw na 5 minuten, ook na de 48 uur): vraagt een kapotte mailserver en
#   tijd; de integratietest toetst het.
# - Geen keuze en geen adres (de wettelijke standaard: wel een kennisgeving, niet te versturen, reden "geen adres"):
#   Kees heeft in een gedeelde omgeving al een keuze gemaakt, en een keuze kan niet terug naar "geen keuze" (LES-0011).
# - Na een herstel uit een back-up de voorkeur opnieuw instellen (KG9): beheer, getoetst in kennisgeving.integratie.test.ts
#   en pnpm cluster:oefen-herstel. Of dat past bij art. 2:10 lid 1 is een [Q] in R-021.
# - Een bericht bij melden namens een ander of bij registreren als melding, en post zonder instemming: een [Q] in R-021.
# - De berichtenbox van MijnOverheid en de wijziging van art. 2:10 per 2027-01-01: een [Q] in R-021.
# - Het adres laten bevestigen voor de eerste kennisgeving (KG6): een [Q] in R-021.
# - Wie in de werkplek ziet dat een kennisgeving na 48 uur nog niet verstuurd is: een [Q] in R-021; nu alleen de log.
# - Een inwoner die nog geen persoon is in de gemeente, kan geen keuze maken (404): alle testinwoners hebben al gemeld.
