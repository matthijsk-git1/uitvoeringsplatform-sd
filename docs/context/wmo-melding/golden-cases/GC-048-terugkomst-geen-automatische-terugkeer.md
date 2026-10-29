# GC-048: Terugkomst van de afwezige consulent zet niets terug

- Regel: C-R06 (overdragen bij afwezigheid), voorlopig
- Bron: C-R06 is eigen productregel [P]. Er is geen wettelijke regel over terugkeer
  na afwezigheid.
- Peildatum: 2026-11-23 (maandag)
- Gegeven: [A] de eindtoestand van GC-047. In gemeente Vlietdorp, team `T-V1`, zijn
  `M-1` (status `nieuw`) en `M-2` (status `in behandeling`) toegewezen aan `C-20`.
  Er zijn twee taken met type `overdracht`, status `open` en eigenaar `C-20`, voor
  `M-1` en `M-2`. De afwezigheid van `C-15` liep tot en met 2026-11-20 (vrijdag);
  op de peildatum is `C-15` weer beschikbaar. Tussen 2026-11-16 en de peildatum heeft
  niemand een handeling op `M-1` of `M-2` uitgevoerd.
- Verwacht:
  - `M-1` en `M-2` zijn nog toegewezen aan `C-20`, en aan niemand anders;
  - beide taken hebben nog eigenaar `C-20` en status `open`;
  - er zijn geen nieuwe taken voor `M-1` of `M-2`;
  - in de audittrail van Vlietdorp is sinds GC-047 geen regel met handeling
    `toewijzen`, `herverdelen` of `overdragen` voor `M-1` of `M-2` bijgekomen.
- Toelichting:
  - Gekozen optie bij open vraag 4a [P]: terugzetten is een nieuwe, bewuste keuze van
    de teamleider, met reden en auditregel (zoals GC-044). Nooit automatisch.
  - Waarom: `C-20` heeft intussen misschien al met de inwoner gesproken. Automatisch
    terugzetten wisselt dan zonder overleg van consulent, en verandert ongemerkt wie
    toegang heeft. Een bewuste keuze is beter uit te leggen aan de inwoner en in de
    audittrail.
  - Rekenwerk: van vrijdag 2026-11-20 naar maandag 2026-11-23 zijn drie
    kalenderdagen; de afwezigheid is op 2026-11-21 (zaterdag) voorbij.
  - In de test laat je de klok doorlopen tot de peildatum; er wordt niets aangeroepen.
- Opgesteld door / datum: Matthijs / 2026-10-29
