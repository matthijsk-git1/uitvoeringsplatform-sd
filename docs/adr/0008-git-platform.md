# ADR-0008: Git-platform en CI: GitHub, verhuisbaar ingericht

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs
- Herzien: 2026-10-16, context aangepast aan ADR-0013 (bronnen)

## Context

GitHub heeft het grootste ecosysteem en de sterkste integratie met Claude Code, plus secret scanning, dependency-updates en kortlevende tokens via OIDC. GitHub valt onder Amerikaanse jurisdictie, wat schuurt met het soevereiniteitsverhaal. Voor een PoC met alleen synthetische data, openbare bronnen en kennis uit interne documentatie in eigen woorden is dat acceptabel; interne documenten zelf komen niet in de repository (ADR-0013). [P]

## Besluit

GitHub, eigen account, private repository. Afspraken om verhuisbaar te blijven:
- Pipelinelogica in scripts in de repository (scripts/ci/); GitHub Actions roept die alleen aan.
- Geen kennis die alleen in issues of discussies staat; besluiten in ADR's.
- Periodiek spiegelen naar een EU-gehoste Git-remote.
- Met Centric opnieuw bekijken.

## Gevolgen

- Positief: snel starten, goede tooling.
- Negatief: afhankelijkheid van een Amerikaanse dienst zolang de PoC daar staat.
- Omkeerbaarheid: hoog, dankzij scripts in de repo en de spiegel.
- [Q] De spiegel naar een EU-gehoste remote is nog niet ingericht. Uitgesteld tot na week 4
  van het PoC-plan (besluit Matthijs, 2026-10-17). Daarvoor nodig: een keuze voor de host,
  een account en een secret in GitHub. Tot die tijd rust de omkeerbaarheid alleen op de
  scripts in de repo.
