# GC-052: Consulent bereidt het gesprek voor

- Regel: D-R01 (voorbereiden: alleen de eigen melding; `besluiten-briefing-d.md` punt 14), voorlopig; R-005
- Bron: toegang alleen via toewijzing: T3 [F]. Elke raadpleging schrijft een auditregel
  met doel: R-005, ADR-0024 [F]. Doel `onderzoek`, grondslag B-001 art. 5.1.1 voor art.
  2.3.2 (R-005; art. 5.1.1 gelezen volgens het bronregister). Wat de consulent te zien
  krijgt: eigen productregel [P]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`. Melding `M-1` van persoon `P-1` (Kees
  de Hoop) heeft meldingsdatum 2026-09-28 (maandag), status `in behandeling`, en is
  toegewezen aan `C-15` (Fatima). Bij `M-1` hoort hulpvraag `HV-1`. Van `P-1` bestaat
  ook melding `M-2`, status `afgerond`, toegewezen aan `C-20`. Op 2026-10-19 (maandag)
  vraagt `C-15` de inhoud van `M-1` op (handeling `raadplegen`, doel `onderzoek`).
- Verwacht:
  - het antwoord bevat `M-1` met hulpvraag `HV-1`;
  - het antwoord bevat niets van `M-2`: geen ID, geen status, geen inhoud;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Gekozen optie bij "ziet alleen wat de taak vraagt" [P]: de voorbereiding toont de
    melding die aan de consulent is toegewezen, en niets daarbuiten. Eerdere meldingen
    van dezelfde inwoner komen niet automatisch mee.
  - In de praktijk lezen consulenten vooraf de hulpvraag en eerdere dossiers (I-009).
    Dat is een praktijkpunt, geen grondslag. Wil je dat ondersteunen, dan is dat een
    aparte, bewuste raadpleging met een eigen noodzaaktoets (zie GC-053 en
    `besluiten-briefing-d.md`, punt 14).
  - Eén auditregel per opvraging, niet per veld of per scherm.
  - Datum: 2026-10-19 is dag 21 na de melding.
- Opgesteld door / datum: Matthijs / 2026-10-22
