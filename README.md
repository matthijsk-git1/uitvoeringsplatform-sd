# Uitvoeringsplatform sociaal domein (PoC)

Proof of concept voor een multi-tenant uitvoeringsplatform voor het sociaal domein.
Twee domeinen: Wmo, van melding tot besluit en levering, en Jeugd als smalle route van
aanvraag tot levering. Twee fictieve gemeenten die volledig van elkaar gescheiden zijn, met
een werkplek voor medewerkers en een portaal voor inwoners.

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
3002, 5173 en 5174 moeten vrij zijn, en voor de infra 1025, 5432, 8025, 8080 en 8333.

```bash
pnpm lokaal
```

Dit ene commando doet het volgende:
- Het maakt `.env` aan met willekeurige wachtwoorden als die nog niet bestaat.
- Het installeert de dependencies, start PostgreSQL (een database per gemeente), Keycloak,
  de objectopslag en Mailpit, en draait de migraties.
- Het laadt synthetische demomeldingen en start de API, de werkplek en het portaal met elk een
  eigen BFF, en de kennisgever (mail), de ketenverzender (berichten aan aanbieders) en het betaalproces
  van bijzondere bijstand. De mail komt in Mailpit, en de keten en het financiële systeem zijn nagebootst:
  er gaat niets naar buiten.

Daarna open je <http://localhost:5173> (werkplek) of <http://localhost:5174> (portaal) en kies je
een gemeente. De mail staat op <http://localhost:8025>. Een rondgang langs alle schermen staat in
[`docs/demo/werkplek-en-portaal.md`](docs/demo/werkplek-en-portaal.md). De testgebruikers en hun
wachtwoorden staan in de terminal; die wachtwoorden zijn bij elke start nieuw. De demomeldingen
heten `DEMO-VD-001` (Vlietdorp) en `DEMO-HS-001` (Heuvelstad) enzovoort, en de terminal toont per
gebruiker welke daarvan bij de start in de werkvoorraad horen. Ctrl-C stopt
alles behalve de infra. Alles weggooien: `pnpm infra:down`.

Dezelfde controles als de pipeline: `pnpm controle`. Met Docker ook `pnpm controle:omgeving`.

## Waar staat wat

| Map | Inhoud |
| --- | --- |
| `apps/` | `api` (NestJS), `bff` (inloggen en sessie, voor de werkplek en voor het portaal), `werkplek` en `portaal` (React met NL Design System) |
| `packages/` | Gedeelde code, waaronder het design system |
| `tests/specificaties/` | Gherkin-scenario's. Een gewijzigd scenario staat met de reden bovenaan de pull request (ADR-0006) |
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

Claude Code schrijft en wijzigt ook specificaties en golden cases; jouw merge is de goedkeuring. Wijzigt of
vervalt er een die al bestond, dan staat dat met de reden bovenaan de pull request (ADR-0006, aanvulling
2026-12-22). De Claude Code-instellingen en de hooks zijn voor de agent alleen-lezen: die wijzig je zelf.

## Gerelateerde documenten

- Basisdocument (visie, architectuur, aanpak)
- PoC-plan (weekplan, Definition of Done)
