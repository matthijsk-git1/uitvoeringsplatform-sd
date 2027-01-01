# Context: Wmo-aanvraag, besluit en beschikking

Stand 2026-12-10. De regels R-025 tot en met R-033 staan in `regels.md`, als tekst; er is nog niets gebouwd, er is
nog geen goedgekeurde golden case en geen code. De context `wmo-melding` sluit aanvraag, besluit, beschikking en
ketenberichten uit; dit is daarvoor de eigen context (besluit 7 in `docs/ontwerp/plan-vervolg-in-sporen.md`, PL7 in
`docs/ontwerp/plan-stap-8-en-9.md`).

Het gaat om stap 8 en 9 van de walking skeleton (`docs/ontwerp/flows-walking-skeleton.md`): de aanvraag, de
beslistermijn, het besluit met de conceptbeschikking, en het toewijzingsbericht naar de aanbieder.

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-025 tot en met R-033: de aanvraag, de beslistermijn, voorbereiden, toetsen, vaststellen en bekendmaken, de toewijzing, het retourbericht en opnieuw versturen. De nummers lopen door na `wmo-melding/regels.md` |
| `woordenlijst.md` | De begrippen van deze context, ook voor de code |
| `bronnen-briefing-e.md` | De openbare bronnen voor stap 8, gelezen op 2026-12-05, in eigen woorden |
| `twijfels-briefing-e.md` | Elf vragen voor Matthijs over stap 8, per vraag wat de bron zegt, de opties en een voorstel |
| `bronnen-briefing-e-ketenbericht.md` | De openbare bronnen voor stap 9 (iWmo 3.2, WMO301 en WMO302) |
| `twijfels-briefing-e-ketenbericht.md` | Negen vragen voor Matthijs over stap 9, in dezelfde vorm |
| `besluiten-briefing-e.md` | De besluiten van Matthijs over beide twijfelbestanden (2026-12-09) |
| `bronnen-briefing-e-stap-10.md` | De openbare bronnen voor stap 10 (audit, wie zag mijn gegevens, bewaren en vernietigen) en de feestdagen van 2028, met per bron wat het betekent en wat Matthijs moet beslissen; aangevuld op 2026-12-20 met de selectielijst van 2020 en de metadata van de Archiefregeling, voor `docs/ontwerp/plan-stap-10.md` |

## Hoe verder

1. Gedaan op 2026-12-09: de besluiten staan in `besluiten-briefing-e.md`.
2. De nieuwe bronnen van het ketenbericht staan sinds 2026-12-05 in `docs/bronnen/bronregister.md`
   als B-040 tot en met B-047, opnieuw gelezen. De bronnen voor stap 8 hadden al een nummer.
3. Gedaan op 2026-12-10: het plan staat in `docs/ontwerp/plan-stap-8-en-9.md` (besloten).
4. Fase A van dat plan, stap A1 (2026-12-10): Wmo, Awb en Atw opnieuw gelezen, de verplichte delen van de WMO301 en de
   voorwaarden van iStandaarden; de uitkomst staat onderaan beide bronnenbestanden. Daarna de regels (A2), de
   concept-cases (A3), de ADR's (A4) en de concept-specificaties (A5).
5. Stap A2 (2026-12-10): `regels.md` en `woordenlijst.md`. `apps/api/src/regel-ids.test.ts` leest beide contexten en
   weigert een dubbel nummer; `voorbeeldcasussen-dekking.test.ts` leest ook `golden-cases/` van deze context zodra
   die map bestaat. De golden cases kwamen daar toen pas als Matthijs de concepten uit `wacht-op-plan/` goedkeurde.
6. Stap A3 (2026-12-10): 42 concept-cases in `wacht-op-plan/`, eerst met een voorlopig nummer (`V-E1` tot en met
   `V-E29`, `V-K1` tot en met `V-K13`), met een README die zegt wat er nog open is.
7. 2026-12-20: de cases hebben hun GC-nummer (GC-129 tot en met GC-157 en GC-158 tot en met GC-170) en elke case
   heeft een test met het nummer vooraan. De test die de datums in de concepten narekende, is weg: de tests met het
   GC-nummer doen dat nu. Matthijs keurde ze die dag goed; sindsdien staan ze in `golden-cases/`.
8. 2026-12-31: R-088 tot en met R-092 (een zaak anders laten eindigen, ADR-0055), met tien nieuwe concept-cases `V-Z1` tot en met `V-Z10` in
   `wacht-op-plan/`. Ze zijn nu alle vijf gebouwd; de cases zijn GC-305 tot en met GC-309, GC-316 en GC-318 tot en met GC-321.

Wat alleen een interne bron, de privacy officer of het klantpanel kan beantwoorden, staat in beide
twijfelbestanden apart onder "Interne bronnen en praktijk".
