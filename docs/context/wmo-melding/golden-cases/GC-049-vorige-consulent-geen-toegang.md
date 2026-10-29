# GC-049: Na herverdelen ziet de vorige consulent de melding niet meer

- Regel: T3; ADR-0015; ADR-0020; R-005
- Bron: toegang alleen via toewijzing, teamlidmaatschap geeft geen toegang: T3,
  ADR-0015, ADR-0020 [F]. Elke raadpleging schrijft een auditregel met doel; een
  weigering is altijd `404`, met een auditregel: R-005, ADR-0024 [F]. Doel van de use
  case, ook bij een weigering: K2 en Q2 in `besluiten-golden-cases-personen.md` [P]; handeling
  `raadplegen geweigerd`: K3 [P]. Doel `onderzoek`: R-005, met als grondslag B-001
  art. 5.1.1 voor art. 2.3.2 [F; lidnummer zie `twijfels-briefing-c.md`].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-044. In gemeente Vlietdorp ligt melding `M-1` van
  persoon `P-1` bij `T-V1`, met status `in behandeling`, en is toegewezen aan `C-20`.
  `C-15` was de vorige consulent, is nog lid van `T-V1` en heeft geen andere rol of
  toewijzing die toegang tot `M-1` geeft. `C-15` vraagt daarna de inhoud van `M-1`
  op (handeling `raadplegen`, doel `onderzoek`).
- Verwacht:
  - het antwoord is `404`;
  - het antwoord bevat geen gegevens van `M-1` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `melding`, object `M-1`, actor `C-15`, doel
    `onderzoek`.
- Toelichting:
  - Dit is de kern van T3: `C-15` zit nog in het team, maar dat geeft geen toegang.
    Toegang volgt de toewijzing, en die is weg.
  - [P] Toegang wordt bij elke opvraging opnieuw gecontroleerd tegen de toewijzing
    van dat moment, ook als `C-15` nog een open sessie heeft.
  - Het doel hoort bij de use case en wordt niet door `C-15` meegestuurd (K2). Een
    geweigerde poging krijgt het doel van de gevraagde use case (Q2), net als in
    GC-017. Dat doel in de audit betekent niet dat het is toegestaan.
  - "Komt bij" telt vanaf de opvraging; de regel van de herverdeling uit GC-044 staat
    er dan al.
  - Vervolgcase [P]: het `404`-antwoord voor `M-1` is gelijk aan dat voor een melding
    die niet bestaat, zodat het antwoord niet verraadt dat `M-1` bestaat.
- Opgesteld door / datum: Matthijs / 2026-10-29
