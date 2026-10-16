# Contextpakket: Wmo-melding

Bounded context voor het ontvangen van een melding, het verdelen van het werk en het
bewaken van de wettelijke termijnen tot en met de aanvraag. Besluitvorming, beschikking
en levering vallen buiten deze context.

| Bestand | Inhoud | Wie wijzigt |
| --- | --- | --- |
| `woordenlijst.md` | Begrippen en hun betekenis, met bron | Agent mag voorstellen; mens keurt goed |
| `regels.md` | Regels met bron en geldigheid | Agent mag voorstellen; mens keurt goed |
| `golden-cases/` | Voorbeeldcasussen met de juiste uitkomst | Alleen een mens |

## Grenzen

- Wel: melding, ontvangstbevestiging, werkvoorraad, toewijzing, onderzoekstermijn.
- Niet (nog): onderzoek inhoudelijk, verslaglegging, aanvraag, besluit, beschikking,
  levering, ketenberichten.

## Verboden aannames

- Een melding is geen aanvraag. De termijnen verschillen.
- Een gemeente mag de wettelijke termijn niet verlengen in configuratie. Of en hoe een
  termijn met instemming van de inwoner kan worden opgeschort, is een open vraag [Q].
- Werkdagen of kalenderdagen: de wet spreekt van weken. Hoe feestdagen en de Algemene
  termijnenwet hierop werken, is een open vraag [Q]. Tot die is beantwoord: kalenderdagen,
  en dit expliciet tonen.
