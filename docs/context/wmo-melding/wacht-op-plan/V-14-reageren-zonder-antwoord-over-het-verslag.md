# V-14: Reageren zonder te zeggen of het verslag klopt, wordt geweigerd

- Regel: R-015 (reageren op het verslag), voorlopig; R-005
- Bron: het antwoord over het verslag (`klopt` of `klopt niet`) is verplicht, met een auditregel
  `reageren geweigerd` bij een weigering: R-015, `besluiten-briefing-d.md` punt 4 en 8 [P]. Een
  invoerfout is `422`: `besluiten-briefing-d.md`, punt 10 [P].
  Doel `reageren op eigen zaak`, grondslag B-001 art. 2.3.2 lid 1 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`. Er is nog geen reactie op `V-1`. `P-1` reageert in het portaal
  met alleen: oplossing `eens`, zonder antwoord over het verslag.
- Verwacht:
  - het antwoord is `422` ("antwoord over het verslag ontbreekt");
  - bij `V-1` versie 1 staat geen reactie;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `reageren geweigerd`, objecttype `verslag`, object `V-1`, actor `P-1`, doel
    `reageren op eigen zaak`.
- Toelichting:
  - Ook een antwoord dat niet in de lijst staat, is `422` (R-015). Bij deze `422` staat de fout
    alleen in de zin, niet als apart veld `reden`; dat veld hebben alleen verstrekken,
    verwerken, herverdelen, overdragen en een document toevoegen (ADR-0028, aanvullingen).
  - Gebouwd [F]: `toetsReactie` (`domain/reactie.ts`) en `VerslagReageren`
    (`verslag-reageren.ts`). Getoetst in `domain/reactie.test.ts` ("het verslag-antwoord is
    verplicht; onbekende waarden zijn ongeldig"), en een onbekend antwoord ook in
    `application/reageren.test.ts` en `verstrekken.integratie.test.ts`. De auditregel bij een
    ontbrekend antwoord toetst geen test.
  - Scenario: "Reageren zonder te zeggen of het verslag klopt, kan niet" in
    `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
