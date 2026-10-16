import { type Kalenderdatum, kalenderdatum } from './wmo-melding/domain/kalenderdatum.js';

// De enige plek die de klok leest (ADR-0015). Domein- en applicatielaag krijgen de datum
// binnen als parameter.
const NEDERLANDSE_DATUM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function vandaagInNederland(nu: Date = new Date()): Kalenderdatum {
  return kalenderdatum(NEDERLANDSE_DATUM.format(nu));
}
