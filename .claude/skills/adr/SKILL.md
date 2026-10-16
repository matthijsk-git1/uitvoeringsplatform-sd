---
name: adr
description: Schrijf een Architecture Decision Record voor een consequente ontwerpkeuze, zoals een nieuwe dependency, een keuze over tenancy, autorisatie, opslag, integratie of teststrategie. Gebruik dit voordat de keuze wordt geimplementeerd.
---

# ADR schrijven

## Wanneer

- Een nieuwe dependency (verplicht).
- Een keuze die later duur is om terug te draaien: datamodel, tenancy, autorisatie,
  opslag, integratiepatroon, framework, infrastructuur.
- Afwijken van een eerder ADR of van een regel in CLAUDE.md.

## Stappen

1. Lees `docs/adr/README.md` en de bestaande ADR's die het onderwerp raken.
2. Kies het volgende vrije nummer en maak `docs/adr/NNNN-korte-titel.md` op basis van
   `docs/adr/0000-sjabloon.md`.
3. Beschrijf minstens twee echte opties, met voor- en nadelen. Label uitspraken met
   [F], [P], [A] of [Q].
4. Benoem de gevolgen, ook de nadelige, en hoe omkeerbaar de keuze is.
5. Zet de status op `voorgesteld`. Implementeer niet voordat een mens hem op
   `besloten` heeft gezet.
6. Werk de tabel in `docs/adr/README.md` bij.
