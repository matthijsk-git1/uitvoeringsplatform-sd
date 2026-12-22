import { type Kalenderdatum, kalenderdatum } from './kalenderdatum.js';

// De kalenderdatum in Nederlandse tijd van een tijdstip (R-001, besluit B4; R-025; R-037 in docs/context/jeugd/regels.md):
// zo wordt een ontvangst een dag, in elk domein.
const NEDERLANDSE_DATUM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `tijdstip` is ISO met tijdzone, bijvoorbeeld 2026-11-06T23:45:00+01:00. */
export function dagInNederland(tijdstip: string): Kalenderdatum {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?/.test(tijdstip)) {
    throw new Error(`Ongeldig tijdstip: ${JSON.stringify(tijdstip)}`);
  }
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(tijdstip)) {
    throw new Error(`Tijdstip zonder tijdzone: ${JSON.stringify(tijdstip)}; de dag hangt af van de tijdzone`);
  }
  const moment = new Date(tijdstip);
  if (Number.isNaN(moment.getTime())) {
    throw new Error(`Ongeldig tijdstip: ${JSON.stringify(tijdstip)}`);
  }
  return kalenderdatum(NEDERLANDSE_DATUM.format(moment));
}
