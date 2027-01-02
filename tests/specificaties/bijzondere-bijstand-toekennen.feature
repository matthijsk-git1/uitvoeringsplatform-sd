# language: nl
# Geschreven door Claude Code op 2027-01-02, zodra de bedragen en de rekenregels van 2027 gelden; de merge door Matthijs is de goedkeuring.
# Bron: docs/context/inkomen/regels.md (R-063 tot en met R-071), met per regel de openbare bron; ADR-0047, ADR-0048, ADR-0049 en ADR-0050.
#   Concept-cases: V-I1, V-I11, V-I15, V-I18 en V-I34 in docs/context/inkomen/wacht-op-plan/. Een jurist heeft ze nog niet bevestigd.
# De mensen: Kees is een gefingeerd persoon uit de testset van RvIG (B-030). Imke, Ivo, Ines en Udo zijn testgebruikers. Het rekeningnummer is het voorbeeld
#   uit het register van IBAN's (B-104).
# De bedragen komen uit V-I1: een inkomen gelijk aan de norm en een eigen bijdrage van 196 euro. Kees kan daarvan niets zelf betalen, ook niet als een eerdere run al
#   een toekenning gaf. Het team, de ondertekening en het beleid van de gemeente zijn een testgegeven. De landelijke bedragen ook, als er voor vandaag geen zijn.
# Het financiële systeem is nagebootst (ADR-0049): er gaat geen geld ergens heen. De scenario's wachten op het betaalproces, dat ernaast draait.
# Via de browser (ADR-0006): alle drie.

Functionaliteit: Bijzondere bijstand berekenen, toekennen en betalen
  Het systeem rekent uit wat de inwoner zelf kan betalen. Drie medewerkers hebben elk een eigen stap: de een bereidt het besluit
  voor, een ander stelt het vast, en een derde geeft de betaling vrij.

  Achtergrond:
    Gegeven inwoner "Kees" woont in gemeente "Vlietdorp"
    En gemeente "Vlietdorp" neemt aanvragen voor bijzondere bijstand aan
    En gemeente "Vlietdorp" heeft vastgelegd hoe zij bijzondere bijstand berekent
    En gemeente "Vlietdorp" heeft een team van Inkomen met teamleider "Imke" en consulent "Ivo"
    En besluitvormer "Ines" werkt voor gemeente "Vlietdorp"
    En uitkeringsadministrateur "Udo" werkt voor gemeente "Vlietdorp"

  # R-063, R-065, R-067, R-068 en R-069; B-073 art. 35 lid 1 [F]; B-007 art. 3:41, 3:45, 3:46, 6:7 en 6:8 [F]. V-I1 en V-I11, punt 3.
  Scenario: Bijzondere bijstand toekennen, van de aanvraag tot de betaling
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    Als "Ivo" een eigen bijdrage van 196 euro overneemt en alle vragen van de beoordeling met ja beantwoordt
    En "Ivo" de bijzondere bijstand berekent
    Dan komt de berekening uit op 196 euro bijzondere bijstand
    Als "Ivo" die toekenning van bijzondere bijstand aanbiedt
    En "Ines" dat besluit over bijzondere bijstand vaststelt
    Dan leest "Kees" dat de gemeente 196 euro bijzondere bijstand toekent, met de motivering en de berekening
    En is de laatste dag voor bezwaar tegen dat besluit voor "Kees" zes weken na vandaag
    En vindt "Kees" dat besluit met dezelfde laatste dag bij de berichten
    Als "Udo" de betaling van die bijzondere bijstand vrijgeeft
    Dan ziet "Ivo" dat die bijzondere bijstand is betaald

  # R-070; B-073 art. 17 lid 1 en art. 58 lid 2 onder f 2° [F]; B-007 art. 4:86 en 4:87 [F]. V-I18 en V-I34.
  Scenario: Een lagere eigen bijdrage na de toekenning van bijzondere bijstand
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd met berichten via het portaal
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En "Ivo" en "Ines" hebben 196 euro bijzondere bijstand toegekend, en "Udo" heeft de betaling vrijgegeven
    En "Ivo" ziet dat die bijzondere bijstand is betaald
    Als "Kees" een nieuw besluit van de Raad stuurt
    Dan ziet "Ivo" dat er een nieuw stuk is om te beoordelen
    Als "Ivo" uit dat stuk een eigen bijdrage van 146 euro overneemt, en een teruggave van 50 euro vastlegt
    En "Ivo" aanbiedt om 50 euro bijzondere bijstand terug te vorderen
    En "Ines" dat besluit over bijzondere bijstand vaststelt
    Dan leest "Kees" dat de gemeente 50 euro bijzondere bijstand terugvordert, en waarom
    En leest "Kees" dat de gemeente 196 euro bijzondere bijstand toekent, met de motivering en de berekening

  # R-068 en R-071; B-007 art. 2:8 en 3:41 lid 1 [F]: zonder instemming per post. V-I15, punten 1 en 2.
  Scenario: Een dossier bijzondere bijstand sluiten kan pas als er is betaald
    Gegeven "Kees" heeft bijzondere bijstand aangevraagd zonder het besluit van de Raad
    En "Imke" geeft die aanvraag bijzondere bijstand aan "Ivo", die haar oppakt
    En "Ivo" en "Ines" hebben 196 euro bijzondere bijstand toegekend
    Als "Ivo" vastlegt dat de brief met dat besluit vandaag op de post ging
    Dan kan "Ivo" dat dossier bijzondere bijstand niet sluiten, omdat de betaling nog niet is uitgevoerd
    Als "Udo" de betaling van die bijzondere bijstand vrijgeeft
    Dan ziet "Ivo" dat die bijzondere bijstand is betaald
    Als "Ivo" dat dossier bijzondere bijstand sluit
    Dan staat die aanvraag bijzondere bijstand niet meer in de werkvoorraad van "Ivo"
