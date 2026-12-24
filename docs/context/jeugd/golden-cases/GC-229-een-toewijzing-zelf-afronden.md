# GC-229: Een toewijzing van jeugdhulp zelf afronden

- Regel: R-044, R-046
- Bron: dat een bericht de gezagsdrager noemt, staat in B-061 OP001 en OP002 [F]. Dat de consulent een wachtend bericht kan intrekken, is een
  eigen productregel [P] (AUD-027, akkoord 2026-12-24).
- Peildatum: 2027-03-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Het besluit is bekendgemaakt en het bericht aan de aanbieder staat klaar. Vlak voor het versturen blijkt dat
  de ouder in het bericht geen gezag meer heeft. De consulent heeft de taak `toewijzing: gezagsdrager veranderd`.
- Verwacht:
  1. De consulent rondt de toewijzing zelf af, met de uitkomst `hulp op een andere manier toegewezen` en een toelichting. De toewijzing krijgt de
     stand `ingetrokken` en de taak is weg.
  2. Krijgt de ouder daarna het gezag terug, dan gaat het bericht toch niet weg. Het systeem vraagt de gezagsbron er niets meer over.
  3. Het dossier kan dicht. De uitkomst en de toelichting blijven daarna te lezen.
  4. In de audittrail staat alleen `toewijzing zelf afronden`, zonder de toelichting.
  5. Is het bericht intussen aangenomen, dan wordt het afronden geweigerd (`bericht al verzonden`).
- Toelichting: het systeem kan niet zien of de hulp anders is geregeld. Daarom zegt de consulent hoe het is gegaan, en kan hij het niet
  terugdraaien.
- Opgesteld door / datum: Claude Code / 2026-12-24
