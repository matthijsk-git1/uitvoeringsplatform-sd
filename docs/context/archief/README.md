# Context: archief (bewaren en vernietigen)

Stand 2026-12-20. De regels R-034 tot en met R-036 staan in `regels.md`, als tekst; er is nog niets gebouwd, er is
nog geen goedgekeurde golden case en geen code. Dit is de eigen context voor bewaren en vernietigen (ST1 in
`docs/ontwerp/plan-stap-10.md`): het geldt voor de melding en voor de aanvraag, en later voor andere domeinen.

Het gaat om de tweede helft van stap 10 van de walking skeleton (`docs/ontwerp/flows-walking-skeleton.md`): bij elke
zaak en elk document de bewaartermijn en de grondslag, en het vernietigen dat daarbij hoort. De eerste helft, "wie
zag mijn gegevens", is R-024 in `docs/context/wmo-melding/regels.md`.

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-034 tot en met R-036: de bewaartermijn van een zaak, de vernietigingslijst met de controle, en vernietigen met de verklaring. De nummers lopen door na `wmo-aanvraag/regels.md` |
| `woordenlijst.md` | De begrippen van deze context, ook voor de code |

De bronnen staan in `docs/context/wmo-aanvraag/bronnen-briefing-e-stap-10.md` (2026-12-05, aangevuld op 2026-12-20)
en in `docs/bronnen/bronregister.md`. De besluiten staan in het plan ("Besluit van 2026-12-20", ST1 tot en met ST8).

## Hoe verder

1. Gedaan op 2026-12-20: het plan en de bronnen (stap A1).
2. Deze regels en de woordenlijst (stap A2).
3. De concept-cases in `wacht-op-plan/` (stap A3), sinds 2026-12-21 met hun nummer GC-172 tot en met GC-191. Alleen
   Matthijs keurt goed en verplaatst naar `golden-cases/`.
4. ADR-0040 en ADR-0041 als voorstel, en `docs/dreigingsmodel/vernietigen.md` (stap A4).
5. De concept-specificatie `bewaren-en-vernietigen.feature` (stap A5).
6. Bouwen pas na akkoord op ADR-0040 (fase B) en op ADR-0041 (fase C).
