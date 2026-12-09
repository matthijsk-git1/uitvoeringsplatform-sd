# GC-076: Een teamleider die ook consulent is in het team, draagt het werk aan zichzelf over

- Regel: R-010 (herverdelen en overdragen), voorlopig; R-022
- Bron: overdragen aan jezelf mag, met een reden, zichtbaar in audit en geschiedenis: R-010,
  eigen productregel [P], besluit van de eigenaar (Matthijs, 2026-11-13; E1 en W1 in
  `docs/dreigingsmodel/verdelen.md`). Beide rollen in één team mag: R-022, T1 in
  `besluiten-teamleider.md` [P]. Overdragen: C-R06 (`besluiten-briefing-c.md`, punt 5) [P].
  Auditregel met doel: R-005, ADR-0024 [F]; namen van handelingen: `besluiten-briefing-c.md`,
  punt 11 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`. `TL-1` heeft in `T-V1` twee lidmaatschappen:
  `teamleider` en `consulent`. Melding `M-1` van persoon `P-1` ligt bij `T-V1`, met status
  `in behandeling`, en is toegewezen aan `C-15`. Er is geen taak voor `M-1`. `TL-1` draagt in
  één opdracht het werk van `C-15` in `T-V1` over aan `TL-1`, met reden `afwezig`.
- Verwacht:
  - `M-1` is toegewezen aan `TL-1`, en aan niemand anders;
  - in de geschiedenis van `M-1` staat een toewijzing met soort `overdragen`, consulent `TL-1`,
    actor `TL-1` en reden `afwezig`;
  - precies één taak met type `overdracht`, status `open` en eigenaar `TL-1`, gekoppeld aan
    `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `overdragen`,
    objecttype `melding`, object `M-1`, actor `TL-1`, doel `werk verdelen`.
- Toelichting:
  - Dezelfde persoon staat als actor en als consulent. Dat is bewust geaccepteerd (W1): het mag,
    met een reden, en het blijft te herleiden.
  - Gebouwd [F]: `WerkOverdragen` (`werk-overdragen.ts`) toetst alleen dat de nieuwe consulent
    consulent is in het team, niet dat het een ander is dan de teamleider. De eigenaar van de
    taak is afgeleid: de consulent aan wie de melding nu is toegewezen (ADR-0029).
  - Geen unit- of integratietest toetst dit pad nu, en geen testgebruiker heeft beide rollen in
    de realm (E1). De unittest staat in `werk-overdragen.voorbeeldcasussen.test.ts`, met het GC-nummer vooraan.
  - Scenario: "Een teamleider die ook consulent is in het team, draagt het werk aan zichzelf
    over" in `tests/specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
