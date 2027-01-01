# GC-320: Een dubbele zaak sluiten, en een vergissing herstellen

- Regel: R-092
- Bron: [P] ADR-0055; B-001 art. 2.3.5 lid 1 [F].
- Peildatum: 2027-02-16 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp. Kees (`P-1`) heeft twee zaken met een open aanvraag voor hetzelfde: `M-1` en `M-2`. De beslistermijn van `M-2`
  eindigt op 2027-02-22 (maandag). `M-3` is van iemand anders, `M-4` van Kees is al afgerond. Fatima (`C-15`) behandelt ze.
- Verwacht:
  1. Fatima sluit `M-2` als `dubbel`, met het nummer van `M-1`. Kees krijgt een bericht met dat nummer.
  2. Met het nummer van `M-3`, `M-4`, `M-2` zelf of een nummer dat niet bestaat, krijgt ze steeds hetzelfde antwoord: `andere zaak niet gevonden`.
  3. `M-2` was toch niet dubbel. Fatima heropent de zaak op 2027-02-16. De beslistermijn is nog steeds 2027-02-22.
  4. Het sluiten en het heropenen staan allebei in de zaak, met wie en wanneer.
  5. Met `cliënt wil niet verder` of `geen aanvraag gedaan` kan ze `M-2` niet sluiten, want er is een aanvraag (`er is een aanvraag`).
- Toelichting:
  - Alle personen en nummers zijn verzonnen. Concept-case V-Z9 tot stap 5 van ADR-0055.
- Opgesteld door / datum: Claude Code / 2026-12-31
