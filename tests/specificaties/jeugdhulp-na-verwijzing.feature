# language: nl
# Geschreven door Claude Code op 2027-01-02; de merge door Matthijs is de goedkeuring (ADR-0006, aanvulling 2026-12-22).
# Bron: docs/context/jeugd/regels.md (R-110 tot en met R-114), met per regel de openbare bron; ADR-0058 en ADR-0043, aanvulling 2027-01-02.
#   Golden cases: GC-350, GC-351 en GC-352. Elk scenario noemt de zijne.
# De mensen: Edwina en Ewald (ouders) en Esmee (kind, woont bij Edwina) zijn gefingeerde personen uit de testset van RvIG (B-030). Jasmijn en Jelle
#   zijn jeugdconsulent, Joost is teamleider van het Jeugdteam, Jamila is jeugdbesluitvormer.
# De aanbieder is nagebootst: wat hij stuurt, staat klaar als bericht volgens iJw 3.2. De ketenverzender haalt het op en de API maakt er een zaak van,
#   zoals in het echt. Er gaat niets naar buiten.
# Een zaak toewijzen aan Jasmijn is een testgegeven, zoals in jeugdhulp-aanvragen.feature.
# De testgebruikers zijn gedeeld (LES-0011): elk scenario toetst alleen bij zijn eigen zaak of verzoek.
# Nog niet hier, want de volgende bouwstap: een verzoek afwijzen, in onderzoek zetten en een zaak buiten het platform afhandelen (R-112, R-115, R-116).

Functionaliteit: Jeugdhulp na een verwijzing door een arts
  Een arts verwijst een kind naar een aanbieder, en de aanbieder vraagt de gemeente om een toewijzing. De gemeente toetst de verwijzing en niet of de hulp
  nodig is. Elke ouder met gezag krijgt een brief met het besluit.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Edwina" woont in gemeente "Vlietdorp"
    En inwoner "Ewald" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" heeft een Jeugdteam met teamleider "Joost" en de jeugdconsulenten "Jasmijn" en "Jelle"
    En jeugdbesluitvormer "Jamila" werkt voor gemeente "Vlietdorp"
    En "Edwina" en "Ewald" hebben samen het gezag over "Esmee"

  # R-110, R-111, R-112; B-024 art. 2.6 lid 1 onder e, B-061 OP274 en OP307 [F]; ADR-0058 [P]. GC-350.
  Scenario: Een verzoek van een aanbieder wordt een zaak bij het Jeugdteam
    Als een aanbieder in gemeente "Vlietdorp" na een verwijzing door de huisarts hulp vraagt voor "Esmee"
    Dan ziet "Joost" een zaak na een verwijzing, met een antwoord aan de aanbieder binnen vijf werkdagen
    En kan "Edwina" die zaak na een verwijzing niet openen in het portaal
    En kan "Ewald" die zaak na een verwijzing niet openen in het portaal

  # R-110; B-061 OP090 [F]; ADR-0058 [P]. GC-351.
  Scenario: Kent de BRP het kind niet, dan komt er geen zaak en ziet de teamleider het verzoek
    Als een aanbieder in gemeente "Vlietdorp" na een verwijzing door de huisarts hulp vraagt voor een kind dat de BRP niet kent
    Dan ziet "Joost" dat verzoek zonder zaak, omdat de BRP het kind niet kent

  # R-113, R-114; B-007 art. 3:41, 3:45 en 6:8, B-061 IV094 en TR379, B-130 [F]; ADR-0058 [P]. GC-352.
  Scenario: Na een verwijzing krijgt elke ouder met gezag een eigen brief met het besluit
    Gegeven een aanbieder in gemeente "Vlietdorp" vroeg na een verwijzing door de huisarts hulp voor "Esmee"
    En "Jasmijn" heeft de verwijzing getoetst, het gezag opgevraagd en een toekenning aangeboden
    En "Jamila" heeft die toekenning van jeugdhulp vastgesteld
    Als "Jasmijn" de brief aan "Edwina" opent
    Dan kan "Jasmijn" nog niet vastleggen dat de brieven zijn verstuurd
    Als "Jasmijn" ook de brief aan "Ewald" opent en vastlegt dat beide brieven vandaag zijn verstuurd
    Dan noemt de brief aan "Edwina" niet "Ewald" en de brief aan "Ewald" niet "Edwina"
    En kan er tot zes weken na het versturen bezwaar tegen het besluit worden gemaakt
    En krijgt de jeugdhulpaanbieder één bericht met "Esmee" als cliënt en "Edwina" als gezagsdrager
    En noemt dat bericht de referentie uit het verzoek

  # R-113; B-061 OP296 [F]; ADR-0058 [P]. GC-352.
  Scenario: Past het verzoek niet binnen het contract, dan kan de hulp niet worden toegekend
    Gegeven een aanbieder in gemeente "Vlietdorp" vroeg na een verwijzing door de huisarts hulp voor "Esmee"
    En "Jasmijn" heeft vastgelegd dat het verzoek niet binnen het contract past
    Als "Jasmijn" toch een toekenning probeert aan te bieden
    Dan wordt dat geweigerd omdat het verzoek niet binnen het contract past
