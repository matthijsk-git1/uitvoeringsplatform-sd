# V-HV1: Herverdelen terwijl de melding intussen bij een ander ligt (concept)

- Regel: R-010 (herverdelen), R-022 (teamleiderschap)
- Bron: eigen productregel [P]: besluit 11 (Matthijs, 2026-12-05: het verzoek noemt de consulent zoals het scherm hem
  toonde; wijkt die af, dan 409 met een auditregel, zoals bij het verslag, B5); en (Matthijs, 2026-12-06) het veld is
  verplicht, zoals `bijgewerkt` bij B5. ADR-0027, aanvulling 2026-12-06; dreigingsmodel `verdelen.md`, T6 en W7.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: zoals GC-044. Gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding `M-1` ligt bij `T-V1`,
  status `in behandeling`, toegewezen aan `C-15`. `C-20` en `C-21` zijn consulent in `T-V1`. `TL-1` opent de
  teamwerkvoorraad en ziet `M-1` bij `C-15`. Daarna wijst een tweede teamleider van `T-V1` `M-1` toe aan `C-21`. Dan
  herverdeelt `TL-1` `M-1` naar `C-20` met reden `te hoge belasting`, met in het verzoek dat `M-1` bij `C-15` lag.
- Verwacht:
  1. Het herverdelen door `TL-1` wordt geweigerd omdat de toewijzing intussen veranderde. [P] besluit 11
  2. `M-1` blijft toegewezen aan `C-21`; er komt geen herverdeling, geen geschiedenis en geen taak bij. [P]
  3. In de audittrail van Vlietdorp komt precies één regel bij: handeling `herverdelen geweigerd`, objecttype
     `melding`, object `M-1`, actor `TL-1`, doel `werk verdelen`. [P] zoals GC-045
  4. `TL-1` ziet dat de melding intussen bij een andere consulent ligt, en de teamwerkvoorraad opnieuw, met `M-1` bij
     `C-21`. [P]
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - Een melding zonder consulent: het verzoek noemt "geen consulent". Is ze intussen aan iemand toegewezen, dan ook
    geweigerd (toewijzen op een verouderde lijst). [P]
  - Volgorde: is `TL-1` geen teamleider van het team, of bestaat `M-1` niet, dan blijft het "niet gevonden" (404),
    zonder te zeggen bij wie de melding ligt (GC-046). Pas daarna de toets op de toewijzing, en daarna de invoer
    (reden, consulent, GC-045). [P]
  - Herverdelen naar `C-21`, die de melding intussen al heeft, wordt ook geweigerd, en om dezelfde reden: het verzoek
    noemt `C-15`. [P]
  - Twee teamleiders van één team komen in de PoC nog niet voor ([A] in T6); de toets werkt ook als dezelfde
    teamleider twee tabbladen open heeft.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 8, 2026-12-06)
