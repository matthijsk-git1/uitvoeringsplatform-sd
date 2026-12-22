# Contextpakket: Wmo-melding

Bounded context voor het ontvangen van een melding, het verdelen van het werk, het onderzoek
met het verslag, en het bewaken van de wettelijke termijnen tot de aanvraag. De aanvraag,
besluitvorming, beschikking en levering vallen buiten deze context (`besluiten-briefing-d.md`,
punt 15).

| Bestand | Inhoud | Wie wijzigt |
| --- | --- | --- |
| `woordenlijst.md` | Begrippen en hun betekenis, met bron | Agent mag voorstellen; mens keurt goed |
| `regels.md` | Regels met bron en geldigheid | Agent mag voorstellen; mens keurt goed |
| `golden-cases/` | Voorbeeldcasussen met de juiste uitkomst | Agent en mens; de merge is de goedkeuring (`golden-cases/README.md`) |
| `wacht-op-plan/` | Golden cases die nog op een bouwstap, plan of ADR wachten; ze gaan naar `golden-cases/` zodra die begint | Agent en mens |

## Grenzen

- Wel: melding, ontvangstbevestiging, werkvoorraad, toewijzing, onderzoekstermijn,
  onderzoek en verslag (de zeven onderwerpen, verstrekken, reageren en correctie),
  documenten bij het onderzoek.
- Niet (nog): aanvraag, besluit, beschikking, levering, ketenberichten.

## Verboden aannames

- Een melding is geen aanvraag. De termijnen verschillen.
- Een gemeente mag de wettelijke termijn niet verlengen in configuratie. Of en hoe een
  termijn met instemming van de inwoner kan worden opgeschort, is een open vraag [Q] (R-001,
  B3).
- Een gemeentelijke termijn komt naast de wettelijke termijn, nooit in plaats daarvan (I-001).
- Een procesfase, zoals een hersteltermijn, zet de wettelijke onderzoekstermijn niet stil. De
  Wmo regelt geen opschorting (B-001; I-002, I-003).
- De termijn telt in kalenderdagen; alleen het einde schuift door de Algemene termijnenwet als
  het op een zaterdag, zondag of feestdag valt (R-001, B1 en B2). Toon de verschuiving
  expliciet.
- De registratiedatum is niet de meldingsdatum (R-001, B4).
