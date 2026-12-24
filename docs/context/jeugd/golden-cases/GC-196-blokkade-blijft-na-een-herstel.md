# GC-196: Een blokkade blijft gelden na een herstel uit een oudere back-up

- Regel: R-039
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-23 (ADR-0043, aanvulling "een blokkade na een herstel");
  B-020 art. 32 [F] als achtergrond.
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp. Karolien vroeg jeugdhulp aan voor Kyona (`JA-1`), Edwina (`JA-2`) en Ewald (`JA-3`) voor
  Esmee. Jeugdconsulent Joost blokkeerde Ewald, met de reden `onduidelijk wie het gezag heeft`. Dan maakt de gemeente een back-up.
  Daarna blokkeert Joost Karolien, met de reden `uitspraak nog niet in de bron`, en heft hij de blokkade van Ewald op. De
  gezagsbron loopt achter: die noemt Karolien nog steeds als enige met gezag over Kyona. De beheerder zet de back-up terug.
- Verwacht:
  1. Karolien ziet in het portaal `niets`, en bij het vaststellen van een besluit op haar aanvraag is de uitkomst `niet bevoegd`.
  2. Ewald ziet zijn aanvraag `JA-3`: de opheffing van na de back-up telt ook.
  3. Edwina, bij wie niets veranderde, ziet `JA-2` en is `bevoegd`.
- Toelichting:
  - De back-up kent de blokkade van Karolien niet, en die van Ewald nog wel. De laatste vastlegging van vlak vóór het herstel telt.
  - De test is een geval in `scripts/ci/test-herstel-toegang.sh`, met een echte back-up en een echt herstel. Dat script toetst ook
    een tweede herstel, de audittrail en een blokkade die niet terug kan.
- Opgesteld door / datum: Claude Code / 2026-12-23
