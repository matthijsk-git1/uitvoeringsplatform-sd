# GC-239: Na een herstel ligt een zaak bij het team dat haar vlak ervoor had

- Regel: R-010; R-022; R-041 van jeugd
- Bron: eigen productregel [P]. Matthijs besloot op 2026-12-23 dat niemand na een herstel meer kan dan vlak ervoor (ADR-0035, aanvulling
  "toegang na een herstel"). Met AUD-017 hoort daar het team van de zaak bij (ADR-0035, aanvulling 2026-12-25).
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp met een Wmo-team en een Jeugdteam, allebei onder leiding van Tom. De gemeente maakt een back-up. Daarna maakt
  de beheerder twee teams, `proef-oost` (Wmo) en `proef-jeugd-oost` (Jeugd), met Olga als teamleider en Ilse als consulent. Tom draagt melding
  `M-3` over aan `proef-oost` en aanvraag `JA-4` aan `proef-jeugd-oost`, waar Olga haar aan Ilse geeft. De beheerder zet de back-up terug.
- Verwacht:
  1. `M-3` ligt bij `proef-oost` en `JA-4` bij `proef-jeugd-oost`.
  2. Tom ziet `M-3` niet in de teamlijst van de Wmo en `JA-4` niet in die van Jeugd. Zijn andere zaken staan er wel.
  3. `JA-4` staat op naam van `ilse`.
- Toelichting:
  - De twee teams bestonden nog niet in de back-up. Ze komen terug zonder leden, en staan op de lijst voor de beheerder.
  - Weet de database niet meer naar welk team een zaak ging, dan komt ze bij een team zonder leden met de naam "Na herstel: team nagaan". Zo kan
    ook het oude team er niet bij, en wijst de beheerder een teamleider aan. Heeft dat team bij een volgend herstel al een teamleider, dan komen de
    zaken bij een nieuw team, "Na herstel: team nagaan (Wmo 2)".
  - De test is een geval in `scripts/ci/test-herstel-toegang.sh`, met een echte back-up en een echt herstel.
- Opgesteld door / datum: Claude Code / 2026-12-25
