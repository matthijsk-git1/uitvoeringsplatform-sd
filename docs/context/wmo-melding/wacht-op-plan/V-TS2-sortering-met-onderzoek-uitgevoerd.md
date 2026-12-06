# V-TS2: Meldingen met een uitgevoerd onderzoek onderaan de werkvoorraad (concept, voorstel voor de sortering)

- Regel: R-003 (sortering werkvoorraad), R-002, R-013
- Bron: eigen productregel [P] (R-003); besluit 9 (Matthijs, 2026-12-05): de sortering legt het spoor voor met een
  concept-case. Dit is dat voorstel.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: gemeente Vlietdorp. Aan `C-15` zijn drie meldingen toegewezen, alle met status `in behandeling`:
  - `M-1`: einde onderzoekstermijn 2026-11-09; verslag verstrekt op 2026-11-09 (zoals GC-063);
  - `M-2`: einde onderzoekstermijn 2026-11-20; nog niet verstrekt;
  - `M-3`: einde onderzoekstermijn 2026-12-28; nog niet verstrekt.
- Verwacht:
  1. De volgorde in de werkvoorraad is `M-2`, `M-3`, `M-1`. [P]
  2. Eerst de meldingen waarvan het onderzoek nog loopt, volgens R-003 (einde termijn, meldingsdatum, ID); dan die
     zonder te bepalen einde (zoals nu, ADR-0015); dan die met een uitgevoerd onderzoek, onderling ook volgens R-003.
     [P]
  3. Dezelfde volgorde in de teamwerkvoorraad. [P]
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - Waarom onderaan [P]: de werkvoorraad sorteert op wat het eerst aandacht vraagt (de termijn). Bij een uitgevoerd
    onderzoek loopt die termijn niet meer; met R-003 alleen zou `M-1` bovenaan blijven staan, als oudste einde.
  - Andere opties: (a) gewoon R-003, dus `M-1` bovenaan; (b) de meldingen met een uitgevoerd onderzoek niet tonen. (b)
    past niet bij besluit 9 ("de melding blijft staan").
  - Getoetst in `werkvoorraad.test.ts` en `teamwerkvoorraad.test.ts`. Wijkt Matthijs af, dan is het één functie
    (`sorteer` in `werkvoorraad-regel.ts`).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 8, 2026-12-06)
