# V-I36: De inwoner ziet wie zijn aanvraag voor bijzondere bijstand zag

- Regel: R-072; R-024 van wmo-melding
- Bron: B-019 dictum 1 en 2 [F] en B-020 art. 15 lid 1 [F]: de datums en de doelen van elke raadpleging, niet wie het was. B-073 art. 65 [F]: wat Inkomen weet, blijft bij Inkomen. De rol, de samenvatting per dag en wat
  niet getoond wordt: eigen productregel [P], zoals bij de Wmo (ADR-0036).
- Peildatum: 2027-03-10 (woensdag)
- Gegeven: [A] Nora meldde zich op 2027-01-11 voor de Wmo en vroeg op 2027-02-08 bijzondere bijstand aan. Tessa is inkomensteamleider, Ivo inkomensconsulent, Ines inkomensbesluitvormer en Udo uitkeringsadministrateur.
  - 2027-02-09: Tessa geeft de aanvraag aan Ivo.
  - 2027-02-10: Ivo opent de aanvraag twee keer, maakt een proefberekening en legt een berekening vast. Een andere consulent probeert de aanvraag te openen en wordt geweigerd.
  - 2027-02-24: Ines bekijkt het voorstel en stelt het besluit vast.
  - 2027-02-25: Udo bekijkt de betaling en geeft haar vrij. Het betaalproces biedt haar aan. Het financiële systeem weigert haar.
  - 2027-03-10: Nora opent "Wie zag mijn gegevens".
- Verwacht:
  1. Eén lijst, met de regels van de Wmo en van bijzondere bijstand door elkaar, de nieuwste dag eerst.
  2. Bij de regels van bijzondere bijstand staat de aanvraag van 2027-02-08, en geen melding. De rollen zijn teamleider, consulent bijzondere bijstand, wie het besluit neemt, wie de betaling regelt, en automatisch.
  3. Op 2027-02-10 staat bij de consulent drie keer bekeken en één keer vastgelegd: een proefberekening legt niets vast. De geweigerde poging staat er niet.
  4. Dat het financiële systeem de betaling weigerde, staat er als vastgelegd, automatisch. Dat is geen geweigerde toegang.
  5. Er staat geen naam, nummer, bedrag, rekeningnummer of tijdstip. Wat Nora zelf deed, staat er niet.
  6. In de audittrail komen twee regels bij: één voor de Wmo, en één voor Inkomen met het doel `bijstand zaak volgen`. De Wmo en Jeugd zien die tweede niet, en ook geen van de andere regels van Inkomen.
  7. Vroeg Nora geen bijstand aan, dan komt er geen auditregel van Inkomen.
  8. Kan het deel van Inkomen niet worden gelezen, dan krijgt Nora een foutmelding en geen lijst waarin stil iets ontbreekt.
- Toelichting:
  - Dat het beheer alle berekeningen narekent, staat niet per inwoner in de audit. Het scherm zegt dat in een vaste zin, zoals bij de reservekopieën. Geeft een berekening iets anders, dan staat dat wel in de lijst.
  - Is het dossier vernietigd, dan verdwijnen de regels uit de lijst, zoals bij de Wmo.
  - Of het financiële systeem een ontvanger is die de lijst moet noemen (B-020 art. 15 lid 1 onder c), is een open vraag (P8).
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-29 (nog niet beoordeeld)
