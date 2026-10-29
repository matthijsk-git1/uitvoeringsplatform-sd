# GC-058: Een correctieverzoek wordt een taak voor de consulent

- Regel: D-R05 (correctie), voorlopig; R-005
- Bron: een verslag dat niet klopt wordt niet altijd aangepast; maak corrigeren
  eenvoudiger: B-025, p. 14 en 28 [F]. Recht om correctie te vragen: B-001 art. 5.3.2
  [F; art. 5.3.2–5.3.5 gelezen volgens het bronregister]. Taak voor de consulent: flows
  stap 5, eigen productregel [P]. Auditregel met doel: R-005, ADR-0024 [F]. Auditvorm:
  K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`. In onderwerp `a` staat dat `P-1` alleen woont. Er is
  geen correctieverzoek en geen taak voor `M-1`. Op 2026-10-28 (woensdag) vraagt `P-1`
  in het inwonerportaal een correctie: "Ik woon niet alleen, ik woon samen."
- Verwacht:
  - er is precies één correctieverzoek `CV-1`, status `open`, bij `V-1` versie 1, met de
    tekst van `P-1`;
  - er is precies één taak met type `correctieverzoek`, status `open`, eigenaar `C-15`,
    gekoppeld aan `M-1` en `CV-1`;
  - `V-1` versie 1 is inhoudelijk ongewijzigd en heeft nog status `verstrekt`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `correctie vragen`, objecttype `verslag`, object `V-1`, actor `P-1`, doel
    `eigen zaak volgen`.
- Toelichting:
  - [P] De taak gaat naar de consulent aan wie `M-1` is toegewezen. Herverdeelt of draagt
    de teamleider de melding over (GC-044, GC-047), dan gaat de open taak mee naar de
    nieuwe consulent (`besluiten-briefing-d.md`, punt 16).
  - [P] Verzoek en taak horen bij één handeling. Daarom één auditregel, ook voor de taak
    (zoals GC-044).
  - [P] Het systeem wijzigt het verslag niet zelf. Wat de inwoner zegt, is een verzoek;
    de consulent beoordeelt het (GC-059, GC-060).
  - Geen termijn voor afhandeling: die staat niet in de wet die ik las, en ik verzin er
    geen. Zie `twijfels-briefing-d.md`.
- Opgesteld door / datum: Matthijs / 2026-10-23
