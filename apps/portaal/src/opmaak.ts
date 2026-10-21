// Kalenderdatums (JJJJ-MM-DD) zonder tijdzone tonen: in UTC opmaken, anders verschuift een
// datum in een andere tijdzone een dag.
const datumOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function datum(kalenderdatum: string): string {
  return datumOpmaak.format(new Date(`${kalenderdatum}T00:00:00Z`));
}

/** Welke pagina de URL noemt. Gewone links en volledige paginaladingen; geen router nodig. */
export type Pagina = { soort: 'mijn zaken' } | { soort: 'melden' } | { soort: 'zaak'; id: string };

export function paginaUitPad(pad: string): Pagina {
  if (/^\/melden\/?$/.test(pad)) return { soort: 'melden' };
  const id = /^\/meldingen\/([^/]+)\/?$/.exec(pad)?.[1];
  return id ? { soort: 'zaak', id: decodeURIComponent(id) } : { soort: 'mijn zaken' };
}
