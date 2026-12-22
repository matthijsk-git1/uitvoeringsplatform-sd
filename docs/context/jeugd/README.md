# Context: jeugd (jeugdhulp aanvragen, besluiten en inzetten)

Stand 2026-12-22. De regels R-037 tot en met R-046 staan in `regels.md`, als concept; er is nog niets gebouwd, er is
nog geen goedgekeurde golden case en geen code. Dit is de eigen context voor Jeugd, het tweede domein (JB2 in
`docs/ontwerp/plan-jeugd-als-tweede-domein.md`). Ze deelt geen regels met `wmo-melding` en `wmo-aanvraag`.

De route: een ouder met gezag vraagt in het portaal één jeugdhulpvoorziening aan voor een kind onder de twaalf. De
gemeente beoordeelt, kent toe, wijst toe aan een nagebootste aanbieder en sluit het dossier. Wat er niet in zit,
staat in het plan onder "Grenzen".

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-037 tot en met R-046. De nummers lopen door na `docs/context/archief/regels.md` |
| `woordenlijst.md` | De begrippen van deze context, ook voor de code |
| `wacht-op-plan/` | De concept-cases V-J1 tot en met V-J24; geen golden cases |

De bronnen staan in `docs/bronnen/bronregister.md` (B-024 en B-057 tot en met B-070).

## Hoe verder

1. Gedaan: het plan, met akkoord van Matthijs op JB1 tot en met JB7 (2026-12-22).
2. Deze regels, de woordenlijst en de concept-cases (stap J1).
3. ADR-0042 en ADR-0043 zijn besloten (2026-12-22). ADR-0044 is een voorstel en vraagt een eigen akkoord. Het
   dreigingsmodel staat in `docs/dreigingsmodel/jeugd.md` (stap J1).
4. De concept-specificatie `jeugdhulp-aanvragen.feature` (stap J1).
5. Bouwen: J2 tot en met J6 kunnen, J7 en J8 na ADR-0044.

In J2 komen `jeugd/regels.md` en de map met golden cases ook in de tests die nummers en dekking bewaken
(`apps/api/src/regel-ids.test.ts` en `voorbeeldcasussen-dekking.test.ts`). Tot dan bewaakt geen test deze map.
