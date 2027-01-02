# Context: jeugd (jeugdhulp aanvragen, besluiten en inzetten)

Stand 2027-01-02. De regels R-037 tot en met R-047, R-049, R-084, R-093 tot en met R-096 en R-110 tot en met R-124 staan in `regels.md`, als concept. De laatste reeks gaat over de verwijzing door een arts, spoed en het pgb; daarvan zijn R-110 tot en met R-114 gebouwd voor een toekenning. De golden cases zijn GC-196, GC-198, GC-200, GC-202, GC-204 en GC-206; de latere staan in `golden-cases/`. De module `apps/api/src/jeugd/` bestaat sinds J3: een ouder met gezag vraagt aan en ziet de aanvraag; een ouder zonder
gezag krijgt niets. Sinds J4 verdeelt een jeugdteamleider de aanvragen en pakt een jeugdconsulent ze op; wie alleen voor de Wmo
werkt, ziet er niets van. Sinds J5 legt de jeugdconsulent bij gezamenlijk gezag de uitkomst over de andere ouder vast, blokkeert zo
nodig de aanvrager, beoordeelt en deelt documenten. Sinds J6 legt hij de woonplaats vast en biedt hij een besluit aan, stelt de
jeugdbesluitvormer het vast, en leest de ouder het in het portaal. Sinds 2027-01-02 komt er ook een verzoek van een aanbieder
binnen, na een verwijzing door een arts (R-110 tot en met R-114, ADR-0058). Dit is de eigen context voor Jeugd, het tweede domein (JB2 in
`docs/ontwerp/plan-jeugd-als-tweede-domein.md`). Ze deelt geen regels met `wmo-melding` en `wmo-aanvraag`.

De route: een ouder met gezag vraagt in het portaal één jeugdhulpvoorziening aan voor een kind onder de twaalf. Wordt
het kind tijdens de behandeling twaalf, dan gaat het portaal voor die aanvraag dicht en gaat het besluit per post. De gemeente
beoordeelt, kent toe, wijst toe aan een nagebootste aanbieder en sluit het dossier. Of ze wijst de aanvraag af (R-093, ADR-0055); dan is er geen
toewijzing, en mag de ouder zo nodig eerst reageren (R-094). Ontbreekt er iets, dan vraagt ze de ouder om een aanvulling; blijft die uit, dan kan de gemeente
besluiten de aanvraag niet te behandelen (R-094).
Wil de ouder niet verder, dan legt de consulent dat vast en gaat het dossier dicht zonder besluit. Hoort de aanvraag bij
een ander, dan kan de consulent vastleggen dat ze is doorgestuurd (R-095). Is ze dubbel of is het kind overleden, dan sluit hij de zaak zonder besluit; dat is terug te
draaien (R-096). Wat er niet in zit, staat in het plan onder "Grenzen".

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-037 tot en met R-047, R-049, R-084, R-093 tot en met R-096, en R-110 tot en met R-124 (gebouwd tot en met R-114). De nummers lopen door na `docs/context/archief/regels.md` |
| `woordenlijst.md` | De begrippen van deze context, ook voor de code |
| `golden-cases/` | GC-196: een blokkade na een herstel. GC-198: een besluit per post. GC-200: een besluit na de twaalfde verjaardag. GC-202: een ouder stemt later alsnog in met het portaal. GC-204: een ouder trekt de aanvraag in. GC-206: dezelfde aanvraag nog een keer verstuurd. GC-296 en GC-297: in welke stap een aanvraag ligt, en hoelang. GC-300: hoelang elke stap duurde. GC-310 tot en met GC-315: afwijzen, eerst laten reageren en uitstel. GC-317: om een aanvulling vragen en niet behandelen. GC-322 en GC-323: doorsturen, sluiten zonder besluit en heropenen. GC-350, GC-351 en GC-352: een verzoek van een aanbieder, een verzoek dat dubbel is of niet klopt, en toekennen met een brief aan beide ouders. Het formaat staat in `docs/context/wmo-melding/golden-cases/README.md` |
| `wacht-op-plan/` | De concept-cases V-J1 tot en met V-J26 en V-J36 tot en met V-J43; geen golden cases |

De bronnen staan in `docs/bronnen/bronregister.md` (B-024, B-057 tot en met B-072 en B-130 tot en met B-138).

## Hoe verder

1. Gedaan: het plan, met akkoord van Matthijs op JB1 tot en met JB7 (2026-12-22).
2. Deze regels, de woordenlijst en de concept-cases (stap J1).
3. ADR-0042, ADR-0043 en ADR-0044 zijn besloten (2026-12-22). Het
   dreigingsmodel staat in `docs/dreigingsmodel/jeugd.md` (stap J1).
4. De specificatie `tests/specificaties/jeugdhulp-aanvragen.feature`: concept in stap J1, goedgekeurd door Matthijs in J10 (2026-12-22).
5. Bouwen: J2 tot en met J10 zijn gebouwd. Het bewijs over beide domeinen staat in
   [`docs/reviews/2026-12-22-bewijsrapport-jeugd.md`](../../reviews/2026-12-22-bewijsrapport-jeugd.md).
6. Verwijzing, spoed en pgb: ontworpen op 2027-01-02 in ADR-0058, ADR-0059 en ADR-0060, met R-110 tot en met R-124. De bouw gaat in vier stappen, elk een pull request:
   verwijzing ontvangen en toekennen; afwijzen, onderzoeken en buiten het platform afhandelen; spoed met het besluit erna; het pgb. De eerste stap is gebouwd.

Sinds J2 bewaakt `apps/api/src/regel-ids.test.ts` de nummers in `regels.md`. Sinds 2026-12-23 telt
`golden-cases/` mee in `voorbeeldcasussen-dekking.test.ts`.
