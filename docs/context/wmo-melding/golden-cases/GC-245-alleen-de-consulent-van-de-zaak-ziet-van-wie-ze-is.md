# GC-245: Alleen de consulent van de zaak ziet van wie ze is

- Regel: R-052 (van wie de zaak is); R-005 en R-009
- Bron: het college onderzoekt samen met de cliënt (B-001 art. 2.3.2 lid 1) en stelt de identiteit van de cliënt vast (B-001
  art. 2.3.4 lid 1) [F]. Dat alleen de toegewezen consulent de naam ziet, en welke velden: productkeuze [P], ADR-0024, aanvulling
  2026-12-25.
- Peildatum: 2026-10-21
- Gegeven: [A] in gemeente Vlietdorp is melding `M-1` toegewezen aan consulent `C-15`. De cliënt is `P-1`: Kees de Hoop, geboren op
  1967-04-19, met `BSN-A` en een adres. Er is nog geen verslag en er zijn geen documenten. `C-20` is ook consulent in Vlietdorp.
  - `C-15` opent het verslag en de documenten bij `M-1`;
  - daarna probeert `C-20` hetzelfde.
- Verwacht:
  - `C-15` ziet bij allebei `Kees de Hoop` en `1967-04-19`, en geen BSN en geen adres;
  - in de audittrail komen twee regels bij: `raadplegen`, objecttype `melding`, object `M-1`, actor `C-15`, doel `onderzoek`;
  - `C-20` krijgt twee keer "niet gevonden", zonder naam; in de audittrail komen twee regels `raadplegen geweigerd` bij.
- Toelichting:
  - Vóór deze regel was er zonder verslag en zonder documenten geen auditregel, omdat er geen persoonsgegevens op het scherm
    stonden. Nu staat de naam er wel.
  - De teamleider, de toetser en de besluitvormer krijgen de naam niet: hun antwoorden hebben eigen vaste velden (GC-016 en de
    velden van R-029).
- Opgesteld door / datum: Claude Code / 2026-12-25
