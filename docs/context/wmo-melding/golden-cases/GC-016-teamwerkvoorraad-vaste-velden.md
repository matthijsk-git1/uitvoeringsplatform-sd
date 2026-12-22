# GC-016: Teamwerkvoorraad toont alleen de vaste velden

- Regel: R-005
- Bron: eigen productregel [P]; ADR-0024 P5 en P6; projectbesluit T4 en `teamwerkvoorraad.feature` (de vaste velden, één auditregel per getoonde melding); projectbesluit T5 (teamleiderschap van het team); R-001 voor de einddatum. B-020 art. 5 lid 1 onder c (minimale gegevens) is het beginsel, geen bron voor de exacte velden.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten; de testklok staat op 2026-10-21. In gemeente Vlietdorp bestaat melding M-1 in domein `wmo`, status `nieuw`, meldingsdatum 2026-10-19. M-1 heeft één betrokkenheid: persoon P-1 (Kees de Hoop, `BSN-A`) met rol `cliënt`, en een synthetische hulpvraag. M-1 hoort bij team TEAM-1 en is toegewezen aan consulent Fatima (MEDEWERKER-1). Ruben (MEDEWERKER-2) heeft tokenrol `teamleider` en is teamleider van TEAM-1. Ruben vraagt de werkvoorraad van TEAM-1 op (handeling `raadplegen`, doel `termijnen bewaken`).
- Verwacht:
  - De server staat de aanvraag toe.
  - Het resultaat bevat precies één rij, voor M-1, met uitsluitend de tien vaste velden: `id` M-1, `meldingsdatum` 2026-10-19, `status` `nieuw`, `termijn` `onderzoekstermijn`, `einddatum` 2026-11-30, `termijnstatus`, `resterendeDagen` 40, `uitleg`, `team` TEAM-1 en `toegewezenAan` MEDEWERKER-1.
  - De hele response bevat geen naam, `BSN-A`, geboortedatum, adres of hulpvraag van P-1 en geen verslag, ook niet in geneste of verborgen velden.
  - In de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`, objecttype `melding`, object M-1, actor MEDEWERKER-2, doel `termijnen bewaken`. De regel bevat geen BSN.
- Toelichting: Velden en audit volgen projectbesluit T4 en de bestaande specificatie: één regel `raadplegen` per getoonde melding. De einddatum volgt via R-001 uit de meldingsdatum: 2026-11-30 is zes weken na 2026-10-19 (B-001 art. 2.3.2 lid 1), en op 2026-10-21 zijn dat nog 40 dagen. De velden `termijnstatus` en `uitleg` moeten aanwezig zijn; hun waarden volgen R-001 en worden in deze case niet getoetst. Q1 (besloten 2026-10-21): de teamleider mag `termijnen bewaken`. Ruben moet teamleider van TEAM-1 zijn; gewoon lidmaatschap is niet genoeg (projectbesluit T5). Sinds R-027 (besluit 8 van briefing E, 2026-12-09) is er een tiende veld `termijn`: de naam van de termijn die `einddatum` en `termijnstatus` beschrijven; zonder aanvraag is dat `onderzoekstermijn`.
- Opgesteld door / datum: Matthijs / 2026-10-21 (tien vaste velden: Matthijs, 2026-12-20)
