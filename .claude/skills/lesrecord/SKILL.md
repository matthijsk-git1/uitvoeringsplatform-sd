---
name: lesrecord
description: Leg een les vast nadat een fout is opgelost die een patroon, aanname of domeinmisverstand blootlegt. Gebruik dit na het oplossen van een falende test, een bug of een review-bevinding, niet voor tikfouten.
---

# Lesrecord schrijven

Gebruik deze skill nadat een fout is opgelost en de tests weer groen zijn.

## Wanneer wel

- De oorzaak was een verkeerde aanname, een domeinmisverstand, een ontbrekende test of
  een patroon dat vaker kan voorkomen.
- Een autorisatie-, tenant- of auditfout, altijd.

## Wanneer niet

- Tikfouten, imports, formattering en andere fouten zonder herhalingskans.

## Stappen

1. Kijk in `docs/lessen/` of er al een les met dezelfde oorzaak is. Zo ja: vul die aan
   met een verwijzing in plaats van een nieuwe te maken, en noteer dat het een herhaling is.
2. Kies het volgende vrije nummer: `docs/lessen/LES-NNNN-korte-titel.md`.
3. Vul het sjabloon uit `docs/lessen/0000-sjabloon.md` in. Categorie is een van:
   domeinmisverstand, aanname-zonder-bron, autorisatie, tenantgrens, audit,
   ontbrekende-test, afhankelijkheid, ketencontract, overig.
4. Kies de sterkst haalbare borging, in deze volgorde:
   test of invariant > pipeline-controle of hook > golden case of woordenlijst >
   regel in CLAUDE.md of `.claude/rules/` > alleen het lesrecord.
   Implementeer de borging in dezelfde pull request, tenzij het een golden case,
   specificatie of hook is: die zijn alleen-lezen, stel ze dan voor in het lesrecord.
5. Zet de status op `voorstel`. Alleen een mens zet hem op `goedgekeurd`.
6. Neem het lesrecord op in dezelfde pull request als de fix.
