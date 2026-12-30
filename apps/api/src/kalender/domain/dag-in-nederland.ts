import { type Kalenderdatum, kalenderdatum } from './kalenderdatum.js';

// De kalenderdatum in Nederlandse tijd van een tijdstip (R-001, besluit B4; R-025; R-037 in docs/context/jeugd/regels.md):
// zo wordt een ontvangst een dag, in elk domein. Het tijdstip van ontvangst vastleggen: B-007 art. 2:25. Dat de Nederlandse tijd telt: eigen
// productregel [P].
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

const NEDERLANDSE_TIJD = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Amsterdam',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** De tijd in Nederland op een ISO-tijdstip met tijdzone, als UU:MM:SS. */
export function tijdInNederland(tijdstip: string): string {
  // Toetst de vorm en de tijdzone.
  dagInNederland(tijdstip);
  return NEDERLANDSE_TIJD.format(new Date(tijdstip));
}
