# Uitvoeringsplatform sociaal domein (PoC)

Proof of concept voor een multi-tenant uitvoeringsplatform voor het sociaal domein.
Eerste domein: Wmo. Eerste functie: een werkvoorraad met de wettelijke onderzoekstermijn,
bij twee fictieve gemeenten die volledig van elkaar gescheiden zijn.

## Herkomst en status

- Gebouwd in eigen tijd, met eigen middelen en eigen accounts.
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

Vereisten: Docker, Node.js (zie `.nvmrc`) en pnpm.

```bash
cp .env.example .env          # pas de wachtwoorden aan
pnpm install
pnpm infra:up                 # PostgreSQL (twee gemeenten) en Keycloak
pnpm controle                 # dezelfde controles als de pipeline
```

Stoppen en alles weggooien: `pnpm infra:down`.

## Waar staat wat

| Map | Inhoud |
| --- | --- |
| `apps/` | `api` (NestJS, health-check op `/health`) en `werkplek` (React met NL Design System) |
| `packages/` | Gedeelde code, waaronder het design system |
| `tests/specificaties/` | Gherkin-scenario's. Alleen door mensen te wijzigen |
| `tests/dsl/`, `tests/drivers/` | Screenplay-taal (Serenity/JS) en de drivers: nu API en database, later de browser |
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
