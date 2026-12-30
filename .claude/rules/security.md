---
paths:
  - "apps/api/**"
  - "apps/bff/**"
  - "packages/**"
---

# Security en privacy

- Elke request heeft een geauthenticeerde gebruiker en een gemeente uit het token.
  Nooit een gemeente uit de URL, body of header vertrouwen.
- De databaseverbinding wordt per request gekozen op basis van de gemeente uit het token.
  Er bestaat geen code-pad naar een database van een andere gemeente.
- Autorisatie op rol en toewijzing en doel, nooit op rol alleen. Zonder toewijzing
  alleen waar een ADR dat besluit, zoals het contactmoment (ADR-0032), de toetser en besluitvormer
  (ADR-0037, optie 3A), de jeugdbesluitvormer (ADR-0042, J6) en het beheer (ADR-0035, aanvulling 2026-12-29).
  Bij twijfel: weigeren.
- Elke raadpleging en wijziging van persoonsgegevens schrijft een auditregel:
  wie, wat, wanneer, gemeente, doel. Append-only; geen update of delete op de audittabel.
- Logs bevatten geen BSN, namen of adressen. Gebruik interne ID's.
- Invoer altijd valideren met Zod aan de grens. Geen ongevalideerde data naar de database.
- Alleen geparametriseerde queries. Nooit strings samenvoegen tot SQL.
- Geheimen alleen via omgevingsvariabelen; nooit in code, tests of logs.
- Elke nieuwe route krijgt een negatieve test: zonder token, verkeerde rol,
  zonder toewijzing, andere gemeente. De unittests van de API falen zonder zo'n test, met de naam van de
  route (`.claude/rules/testen.md`, "Een route van de API").
