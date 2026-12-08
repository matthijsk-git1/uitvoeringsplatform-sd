# language: nl
# Goedgekeurd door Matthijs, 2026-12-08. Concept van Claude Code, 2026-12-05 (opdracht van Matthijs: concept-specificaties voor gebouwd gedrag zonder
#   specificatie). Wacht op het verplaatsen door Matthijs naar tests/specificaties/ (zie README.md in deze
#   map). Cucumber leest deze map niet.
# Bron: docs/context/wmo-melding/regels.md (R-014, R-015, R-016); ADR-0028, ADR-0029. De code: de use cases
#   apps/api/src/wmo-melding/application/verslag-reageren.ts, eigen-verslag-inzien.ts en eigen-zaak-inzien.ts,
#   aanvragenMogelijk en toetsReactie in domain/reactie.ts; de routes POST /portaal/meldingen/:id/verslag/reactie,
#   GET /portaal/meldingen/:id/verslag en GET /portaal/meldingen/:id. Getoetst in verstrekken.integratie.test.ts
#   ("reageren op het verslag") en de unittests van reactie.ts.
# Geen kernhandeling uit ADR-0006. Het portaal heeft het formulier "Uw reactie" op het verslag (VerslagScherm.tsx) en
#   "Aanvraag" en "Verslag" in mijn zaak (ZaakScherm.tsx).
# Voorstel voor de bouw: via de API en via het portaal in de browser, met de DSL van verslag-en-correctie.feature.
#   [P] Alleen via de API (ALLEEN_VIA_DE_API, met reden): "Een andere inwoner kan niet reageren op het verslag",
#   "Zonder verstrekt verslag kan de inwoner niet reageren" en "Reageren zonder te zeggen of het verslag klopt, kan
#   niet". Het portaal biedt die pogingen niet aan: een ander krijgt het verslag niet te zien, zonder verstrekte
#   versie is er geen verslag om op te reageren, en het formulier stuurt niets zonder antwoord over het verslag.
# Kees heeft ingestemd met berichten via het portaal (de Achtergrond, zoals in verslag-en-correctie.feature); dat kan
#   niet terug (LES-0011). Marieke stemt nooit in en komt hier alleen voor als een andere inwoner.
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): reageren op het verslag (met drie antwoorden, of alleen
#   "klopt" of "klopt niet"), en het proberen; de reactie bij het verslag in het portaal en bij de consulent; "nog
#   geen reactie" bij de nieuwe versie; de reactie in de audittrail; mijn zaak met of zonder verwijzing naar het
#   verslag en met of zonder aanvraag. Voor "staat de geweigerde poging in de audittrail" een nieuwe soort poging
#   (`reageren`: handeling `reageren geweigerd`, doel `reageren op eigen zaak`, op het verslag; bij een verslag zonder
#   verstrekte versie ook op het verslag, want het concept bestaat al).
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Reageren op het verslag
  Als inwoner wil ik zeggen of het verslag klopt, of ik het eens ben met de oplossing en of ik een aanvraag wil doen,
  en in mijn zaak zien of ik een aanvraag kan doen, zodat de gemeente weet wat ik vind en ik weet wat ik nu kan.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Marieke" woont in gemeente "Vlietdorp"
    En "Kees" heeft zich gemeld en ingestemd met berichten via het portaal
    En de melding van "Kees" is toegewezen aan "Fatima"

  # --- Reageren -----------------------------------------------------------------------

  # R-015; GC-057: alleen "klopt"; over de oplossing en de aanvraag "niet opgegeven", en dat is geen "nee". Eén
  # auditregel `reageren` op het verslag. Dat er geen aanvraag ontstaat, toetst dit scenario niet: er bestaat nog geen
  # aanvraag in het platform (briefing E). Voorstel: API en browser (portaal).
  Scenario: De inwoner zegt alleen dat het verslag klopt
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Kees" op het verslag reageert dat het klopt
    Dan ziet "Kees" bij het verslag zijn reactie: het verslag "klopt", de oplossing "niet opgegeven" en de aanvraag "niet opgegeven"
    En staat in de audittrail van gemeente "Vlietdorp" dat "Kees" op het verslag heeft gereageerd, met doel "reageren op eigen zaak" en tijdstip

  # R-015, R-016; GC-062: niet eens met de oplossing en toch aanvragen; instemming is geen voorwaarde.
  # Voorstel: API en browser (portaal).
  Scenario: Niet eens met de oplossing, en toch een aanvraag kunnen doen
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Kees" op het verslag reageert: het verslag "klopt", de oplossing "niet eens" en de aanvraag "wil aanvragen"
    Dan ziet "Kees" bij het verslag zijn reactie: het verslag "klopt", de oplossing "niet eens" en de aanvraag "wil aanvragen"
    En ziet "Kees" bij zijn zaak dat hij nu een aanvraag kan doen

  # R-015 (een tweede reactie is een nieuwe rij; de laatste telt; de consulent ziet de laatste reactie per versie;
  # ADR-0029). [Q] Geen golden case. Voorstel: API en browser (portaal en werkplek; het verslagscherm van de werkplek
  # toont de reactie bij de versie).
  Scenario: De laatste reactie telt, voor de inwoner en voor de consulent
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Kees" heeft op het verslag gereageerd dat het niet klopt
    Als "Kees" op het verslag reageert dat het klopt
    Dan ziet "Kees" bij het verslag zijn reactie: het verslag "klopt", de oplossing "niet opgegeven" en de aanvraag "niet opgegeven"
    En ziet "Fatima" bij het verslag de reactie van "Kees": het verslag "klopt"

  # R-015, R-017: een reactie hoort bij één versie; een nieuwe versie heeft nog geen reactie. GC-057 en GC-059 (beide
  # in de toelichting, [P]). Voorstel: API en browser (portaal).
  Scenario: Een reactie op de vorige versie geldt niet voor de nieuwe versie
    Gegeven "Fatima" heeft het verslag verstrekt
    En "Kees" heeft op het verslag gereageerd dat het niet klopt
    En "Kees" heeft om een correctie gevraagd
    Als "Fatima" de correctie verwerkt in een onderwerp
    Dan leest "Kees" de nieuwe versie van het verslag
    En staat bij de nieuwe versie nog geen reactie van "Kees"

  # --- Mijn zaak ----------------------------------------------------------------------

  # R-014 ("mijn zaak" verwijst naar het verslag zodra er een verstrekte versie is; een concept is nooit zichtbaar),
  # R-016 (aanvragen pas na het onderzoek, B-001 art. 2.3.2 lid 9). De melding is van vandaag, dus de termijn is niet
  # voorbij. [Q] Geen golden case: GC-062 toetst alleen dat aanvragen na het verstrekken kan; GC-065 noemt de
  # verwijzing in de toelichting. Voorstel: API en browser (portaal).
  Scenario: Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk
    Gegeven "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    Als "Kees" zijn zaak bekijkt
    Dan verwijst zijn zaak nog niet naar een verslag
    En ziet "Kees" bij zijn zaak dat hij nog geen aanvraag kan doen

  # R-014, R-016, R-013 (uitgevoerd = de eerste verstrekking); GC-062 (aanvragen beschikbaar na het verstrekken),
  # GC-065 (de verwijzing, in de toelichting). Zonder reactie: R-016 noemt een reactie niet als voorwaarde.
  # Voorstel: API en browser (portaal).
  Scenario: Na het verstrekken verwijst mijn zaak naar het verslag en is aanvragen mogelijk
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Kees" zijn zaak bekijkt
    Dan verwijst zijn zaak naar het verslag
    En ziet "Kees" bij zijn zaak dat hij nu een aanvraag kan doen

  # --- Weigeren -----------------------------------------------------------------------

  # R-015 (alleen de cliënt; anders een weigering met een auditregel `reageren geweigerd`). [Q] Geen golden case.
  # Er komt geen reactie bij: getoetst in verstrekken.integratie.test.ts (anita). Voorstel: alleen via de API (het
  # portaal toont Marieke het verslag van Kees niet, dus ook geen formulier).
  Scenario: Een andere inwoner kan niet reageren op het verslag
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Marieke" probeert op het verslag bij de melding van "Kees" te reageren
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-015 (geen verstrekte versie: een weigering met een auditregel), R-014 (een concept is nooit zichtbaar).
  # [Q] Geen golden case. Voorstel: alleen via de API (zonder verstrekte versie toont het portaal geen verslag).
  Scenario: Zonder verstrekt verslag kan de inwoner niet reageren
    Gegeven "Fatima" heeft alle zeven onderwerpen van het verslag ingevuld
    Als "Kees" probeert op het verslag te reageren
    Dan wordt dat geweigerd
    En kan "Kees" geen verslag lezen in het portaal
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # R-015 (het antwoord over het verslag is verplicht; een invoerfout is een weigering met een auditregel).
  # [Q] Geen golden case. Voorstel: alleen via de API (het formulier stuurt niets zonder antwoord over het verslag en
  # zegt "Geef aan of het verslag klopt").
  Scenario: Reageren zonder te zeggen of het verslag klopt, kan niet
    Gegeven "Fatima" heeft het verslag verstrekt
    Als "Kees" probeert op het verslag te reageren zonder te zeggen of het klopt
    Dan wordt dat geweigerd
    En staat de geweigerde poging in de audittrail van gemeente "Vlietdorp"

  # --- Niet opgenomen -----------------------------------------------------------------
  # - R-016, aanvragen omdat de onderzoekstermijn voorbij is zonder verstrekt verslag: gebouwd (aanvragenMogelijk,
  #   reden `onderzoekstermijn voorbij`), maar "mijn zaak" rekent met de echte klok en een melding uit het portaal heeft
  #   de meldingsdatum van vandaag (ADR-0015; keuze B in README.md). Een scenario vraagt een melding van zes weken
  #   geleden met de inwoner als cliënt, als testgegeven; de unittests van reactie.ts toetsen het. [Q] Voor Matthijs:
  #   zo'n testgegeven, of laten bij de unittest?
  # - De reden bij "aanvragen mogelijk" (`onderzoek uitgevoerd`): de API geeft hem, maar het portaal toont hem niet
  #   (ZaakScherm.tsx noemt alleen art. 2.3.2 lid 9). Daarom noemen de stappen de reden niet; zie de terugmelding.
  # - Een consulent of een inwoner van een andere gemeente die reageert: getoetst in verstrekken.integratie.test.ts
  #   (403, en 404 met de weigering in Heuvelstad); geen nieuw gedrag ten opzichte van de andere portaalroutes.
  # - Instemming intrekken of later geven, en de kennisgeving per e-mail: [Q] in R-014.
