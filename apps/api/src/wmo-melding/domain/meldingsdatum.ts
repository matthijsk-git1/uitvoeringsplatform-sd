import { type Kalenderdatum, kalenderdatum } from './kalenderdatum.js';

// R-001, besluit B4: de meldingsdatum is de kalenderdatum in Nederlandse tijd waarop de melding
// de gemeente bereikt, ongeacht het kanaal; niet de datum van registratie.
// Bronnen: B-001 (Wmo 2015 art. 2.3.2 lid 1), B-007 (Awb art. 2:20).
const NEDERLANDSE_DATUM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `ontvangenOp` is een ISO-tijdstip met tijdzone, bijvoorbeeld 2026-11-06T23:45:00+01:00. */
export function meldingsdatumUit(ontvangenOp: string): Kalenderdatum {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?/.test(ontvangenOp)) {
    throw new Error(`Ongeldig tijdstip: ${JSON.stringify(ontvangenOp)}`);
  }
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(ontvangenOp)) {
    throw new Error(
      `Tijdstip zonder tijdzone: ${JSON.stringify(ontvangenOp)}; de meldingsdatum hangt af van de tijdzone`,
    );
  }
  const moment = new Date(ontvangenOp);
  if (Number.isNaN(moment.getTime())) {
    throw new Error(`Ongeldig tijdstip: ${JSON.stringify(ontvangenOp)}`);
  }
  return kalenderdatum(NEDERLANDSE_DATUM.format(moment));
}
