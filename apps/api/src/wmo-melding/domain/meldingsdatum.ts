import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-001, besluit B4: de meldingsdatum is de kalenderdatum in Nederlandse tijd waarop de melding
// de gemeente bereikt, ongeacht het kanaal; niet de datum van registratie.
// Bronnen: B-001 (Wmo 2015 art. 2.3.2 lid 1), B-007 (Awb art. 2:20).

/** `ontvangenOp` is een ISO-tijdstip met tijdzone, bijvoorbeeld 2026-11-06T23:45:00+01:00. */
export function meldingsdatumUit(ontvangenOp: string): Kalenderdatum {
  return dagInNederland(ontvangenOp);
}
