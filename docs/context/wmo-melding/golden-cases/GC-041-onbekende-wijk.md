# GC-041: Verdeelregel vindt geen consulent: onbekende wijk

- Regel: C-R01, C-R03 (geen kandidaat: optie A), C-R04; voorlopig
- Bron: C-R01, C-R03 en C-R04 zijn eigen productregel [P]. Een melding ligt bij precies
  één team: T3 [F]. Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding
  `M-1` van persoon `P-1` ligt bij `T-V1`, met status `nieuw`, wijkcode `W-OOST` en
  nog geen consulent. Verdeelregel `VR-V1`, versie 1, kent alleen `W-NOORD` → `C-15`
  en `W-ZUID` → `C-20`. `C-15` en `C-20` zijn lid van `T-V1` en beschikbaar. Op de
  peildatum voert het systeem `VR-V1` één keer uit voor `M-1`.
- Verwacht:
  - `M-1` heeft geen consulent;
  - `M-1` ligt nog bij `T-V1` en heeft nog status `nieuw`;
  - vastgelegd staat: verdeelregel `VR-V1`, versie 1, uitkomst geen consulent, reden
    `wijk onbekend`;
  - precies één signaal voor `TL-1`, gekoppeld aan `M-1`, met reden `wijk onbekend`;
    het signaal bevat van `M-1` alleen het ID, geen inhoud;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `toewijzen zonder consulent`, objecttype `melding`, object `M-1`, actor de
    systeemactor, doel `werk verdelen`.
- Toelichting:
  - Gekozen optie bij open vraag 2: optie A [P]. De melding blijft bij het team en
    wacht; de teamleider krijgt een signaal en verdeelt met de hand. Er is geen
    terugvalconsulent en geen willekeurige keuze.
  - Waarom optie A: een melding zonder consulent is voor niemand inzichtelijk (alleen
    toewijzing geeft toegang, T3). Het signaal zorgt dat iemand het merkt. De
    termijn loopt intussen gewoon door (R-001), dus wachten mag niet onopgemerkt
    blijven.
  - `geen consulent` is een geldige uitkomst van de regel, geen weigering. Er volgt
    dus geen `404`.
  - [P] Het signaal valt onder dezelfde handeling en krijgt geen eigen auditregel.
    Zodra `TL-1` het signaal opent, is dat een eigen raadpleging (buiten deze case).
  - Ook als de wijk wel bekend is maar de bijbehorende consulent afwezig is of geen
    teamlid is, vindt de regel niemand. Vervolgcase.
- Opgesteld door / datum: Matthijs / 2026-10-29
