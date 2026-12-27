# GC-242: Het werk van een jeugdconsulent gaat in één keer naar een ander in het team

- Regel: R-041; R-010 van wmo-melding
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-069), naar het voorbeeld van C-R06
  bij de Wmo.
- Peildatum: 2027-02-22 (maandag)
- Gegeven: [A] gemeente Vlietdorp, Jeugdteam `jeugd` met Joost (`u-joost`) als teamleider en Jasmijn (`u-jasmijn`) en Jelle (`u-jelle`) als
  consulent. Jasmijn heeft `JA-1`, die ze al oppakte, `JA-2`, en `JA-4`, waarvan het dossier gesloten is. Jelle heeft `JA-5`. Joost draagt het
  werk van Jasmijn over aan Jelle, met de reden `afwezig`.
- Verwacht:
  1. `JA-1` en `JA-2` gaan over naar `u-jelle`, elk met een eigen toewijzing met de reden `afwezig` en Joost als actor.
  2. Elke overgedragen aanvraag geeft één auditregel `overdragen`.
  3. Bij Jelle staan `JA-1`, `JA-2` en `JA-5`, alle drie met de stand `toegewezen`: hij pakt `JA-1` zelf op, ook al had Jasmijn dat al gedaan.
  4. Jasmijn kan `JA-1` niet meer openen.
  5. `JA-4` blijft bij Jasmijn, met de stand `gesloten`.
- Toelichting:
  - [P] Anders dan bij de Wmo komt er geen taak voor de overdracht: bij Jeugd is oppakken een eigen handeling (R-041).
  - De beslistermijn loopt door (R-038).
- Opgesteld door / datum: Claude Code / 2026-12-25
