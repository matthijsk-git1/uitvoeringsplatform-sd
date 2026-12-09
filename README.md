# Uitvoeringsplatform sociaal domein (PoC)

Proof of concept voor een multi-tenant uitvoeringsplatform voor het sociaal domein.
Eerste domein: Wmo. Eerste functie: een werkvoorraad met de wettelijke onderzoekstermijn,
bij twee fictieve gemeenten die volledig van elkaar gescheiden zijn.

## Herkomst en status

- Gebaseerd op openbare bronnen (wet- en regelgeving, jurisprudentie, iStandaarden, GEMMA,
  NL Design System en VNG-publicaties) en op kennis uit interne documentatie van Centric,
  vertaald naar eigen woorden. Elke bron staat in
  [`docs/bronnen/bronregister.md`](docs/bronnen/bronregister.md); interne bronnen hebben
  een eigen nummering (ADR-0013).
- Interne documenten, broncode, schermafbeeldingen en datamodellen van Centric staan niet in
  deze repository. Wat de wet eist, rust altijd op een openbare bron.
- Uitsluitend synthetische gegevens. Nooit echte persoonsgegevens of klantgegevens.
- Bedoeld om als initiatief aan Centric aan te bieden.
- Dit is een proof of concept, geen productiesysteem.

## Snel starten

Vereisten: Docker, Node.js (zie `.nvmrc`), pnpm, jq en openssl. De poorten 3000, 3001,
5173, 5432 en 8080 moeten vrij zijn.

```bash
pnpm lokaal
```

Dit ene commando doet het volgende:
- Het maakt `.env` aan met willekeurige wachtwoorden als die nog niet bestaat.
- Het installeert de dependencies, start PostgreSQL (een database per gemeente) en Keycloak,
  en draait de migraties.
- Het laadt synthetische demomeldingen en start de API, de BFF en de werkplek.

Daarna open je <http://localhost:5173> en kies je een gemeente. De testgebruikers en hun
wachtwoorden staan in de terminal; die wachtwoorden zijn bij elke start nieuw. De demomeldingen
heten `DEMO-VD-001` (Vlietdorp) en `DEMO-HS-001` (Heuvelstad) enzovoort, en de terminal toont per
gebruiker welke daarvan bij de start in de werkvoorraad horen. Ctrl-C stopt
API, BFF en werkplek. Alles weggooien: `pnpm infra:down`.

Dezelfde controles als de pipeline: `pnpm controle`. Met Docker ook `pnpm controle:omgeving`.

## Waar staat wat

| Map | Inhoud |
| --- | --- |
| `apps/` | `api` (NestJS), `bff` (inloggen en sessie voor de werkplek) en `werkplek` (React met NL Design System) |
| `packages/` | Gedeelde code, waaronder het design system |
| `tests/specificaties/` | Gherkin-scenario's. Alleen door mensen te wijzigen |
| `tests/dsl/`, `tests/drivers/` | Screenplay-taal (Serenity/JS) en de drivers: API, browser en database |
| `infra/` | Lokale omgeving, Kubernetes-manifests en GitOps |
| `docs/adr/` | Architectuurbesluiten |
| `docs/context/` | Kennis per bounded context: woordenlijst, regels, golden cases |
| `docs/lessen/` | Lesrecords: fouten, oplossing en borging |
| `docs/bronnen/` | Bronregister |
| `.claude/` | Instellingen, hooks, regels en skills voor Claude Code |

## Werken met Claude Code

Lees eerst [`CLAUDE.md`](CLAUDE.md). De eerste opdracht staat in
[`docs/eerste-opdracht.md`](docs/eerste-opdracht.md).

Specificaties, golden cases en de Claude Code-instellingen zelf zijn voor de agent
alleen-lezen. Een hook dwingt dat af. Wijzigen doe je zelf, in je eigen editor.

## Gerelateerde documenten

- Basisdocument (visie, architectuur, aanpak)
- PoC-plan (weekplan, Definition of Done)
