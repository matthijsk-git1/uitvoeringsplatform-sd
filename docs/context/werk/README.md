# Context: werk (hulp bij werk aanvragen, één smalle route)

Stand 2027-01-02: **ontwerp, niets gebouwd.** Matthijs koos op 2027-01-02 deze route als eerste flow voor het domein Werk. De grenzen en keuzes (WB1 tot en met WB7) staan in
[`docs/ontwerp/plan-hulp-bij-werk.md`](../../ontwerp/plan-hulp-bij-werk.md) en wachten op zijn akkoord. Een jurist, een privacyfunctionaris en een consulent werk hebben niets nagelezen.

De route: een inwoner met algemene bijstand vraagt in het portaal hulp bij werk, in de eerste versie een cursus of opleiding. De gemeente onderzoekt wat nodig is en neemt een besluit. Daarna maken inwoner en
consulent een plan van aanpak, evalueren ze dat op een afgesproken dag en stellen ze het zo nodig bij. Is het doel bereikt of stopt de hulp, dan sluit het dossier. Alles onder het recht vanaf
2027-01-01, met synthetische gegevens.

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-130 tot en met R-138, als voorstel |
| `woordenlijst.md` | De begrippen, met een naam voor in de code |
| `wacht-op-plan/` | De concept-cases V-W1 tot en met V-W16; geen golden cases |
| `open-vragen.md` | De vragen voor deskundigen, met een voorstel en hoe zeker dat is |

De bronnen staan in `docs/bronnen/bronregister.md`: B-150 tot en met B-154, en artikelen uit B-007, B-052, B-058, B-073 en B-074.

## Wat er niet in zit

- De start door de gemeente zelf, en het herzien van beschikkingen van vóór 2027 (B-073 art. 78ff lid 4). Dat is de flow hierna [P].
- Mensen zonder algemene bijstand, en mensen jonger dan 27 (R-132).
- Werkgevers: proefplaats, jobcoach, loonkostensubsidie en beschut werk.
- Een lagere bijstand als iemand zich niet aan een verplichting houdt, en ontheffingen.
- Betalen aan de opleider, koppelingen met UWV of een Werkcentrum, en een automatisch advies over iemands kansen op werk.

Komt zoiets toch voor, dan gaat de aanvraag naar een mens (R-132).

## Hoe verder

1. Matthijs kiest over WB1 tot en met WB7.
2. De keuzes die het datamodel of de autorisatie raken, komen in eigen ADR's, met een eigen akkoord.
3. Deskundigen lezen `regels.md` en `open-vragen.md` na. Open vragen houden de bouw niet op, wel gebruik met echte gegevens.
4. Bouwen begint pas na een apart besluit van Matthijs. Bij de eerste bouwstap komt `werk/regels.md` in `apps/api/src/regel-ids.test.ts`.
