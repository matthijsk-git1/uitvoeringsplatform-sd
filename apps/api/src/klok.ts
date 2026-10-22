import { type Kalenderdatum, kalenderdatum } from './wmo-melding/domain/kalenderdatum.js';

// De enige plek die de klok leest (ADR-0015). Domein- en applicatielaag krijgen de datum
// binnen als parameter.
const NEDERLANDSE_DATUM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Het tijdstip van nu als ISO-tekst in UTC, bijvoorbeeld 2026-11-20T23:30:00.000Z (R-001, B4). */
export function nuAlsTijdstip(nu: Date = new Date()): string {
  return nu.toISOString();
}

export function vandaagInNederland(nu: Date = new Date()): Kalenderdatum {
  return kalenderdatum(NEDERLANDSE_DATUM.format(nu));
}
