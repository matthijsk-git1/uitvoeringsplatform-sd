# GC-042: Verdeelregel vindt geen consulent: niemand beschikbaar

- Regel: C-R02, C-R03 (geen kandidaat: optie A), C-R04; voorlopig
- Bron: C-R02, C-R03 en C-R04 zijn eigen productregel [P] (`besluiten-briefing-c.md`, punt 2
  en 3). Een melding ligt bij precies één team: T3 [F]. Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1`:
  - teamleider van `T-H1` is `TL-2`;
  - `T-H1` heeft twee leden, `C-15` en `C-20`; allebei zijn afwezig van 2026-11-16
    (maandag) tot en met 2026-11-20 (vrijdag);
  - melding `M-1` van persoon `P-1` ligt bij `T-H1`, met status `nieuw` en nog geen
    consulent.

  Op de peildatum, de eerste dag van de afwezigheid, voert het systeem verdeelregel
  `VR-H1`, versie 1, één keer uit voor `M-1`.
- Verwacht:
  - `M-1` heeft geen consulent;
  - `M-1` ligt nog bij `T-H1` en heeft nog status `nieuw`;
  - vastgelegd staat: verdeelregel `VR-H1`, versie 1, uitkomst geen consulent, reden
    `niemand beschikbaar`;
  - precies één signaal voor `TL-2`, gekoppeld aan `M-1`, met reden
    `niemand beschikbaar`; het signaal bevat van `M-1` alleen het ID, geen inhoud;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling
    `toewijzen zonder consulent`, objecttype `melding`, object `M-1`, actor de
    systeemactor, doel `werk verdelen`.
- Toelichting:
  - Waarom niemand: de regel op caseload kiest alleen uit teamleden die beschikbaar
    zijn (C-R02). Beide leden zijn afwezig, dus er is niemand om uit te kiezen. Hun
    caseload doet dan niet ter zake.
  - Wat er dan gebeurt, is hetzelfde als in GC-041 (C-R03, optie A). De melding blijft
    zonder consulent bij het team. De teamleider krijgt een signaal en verdeelt met de
    hand. `geen consulent` is een uitkomst, geen weigering, dus geen `404`.
  - De reden verschilt van GC-041. Daar is de regel niet compleet (`wijk onbekend`),
    hier is er niemand (`niemand beschikbaar`). Zo ziet de teamleider of de regel moet
    worden aangepast of dat er iemand moet worden gevonden.
  - Buiten deze case: wie afwezigheid vastlegt en hoe. Hier staat ze vast in de
    testdata (`twijfels-briefing-c.md`).
- Opgesteld door / datum: Matthijs / 2026-10-29
