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

const dagOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Amsterdam',
});

/** De dag van een tijdstip (ISO), in Nederlandse tijd. */
export function dagVan(tijdstip: string): string {
  return dagOpmaak.format(new Date(tijdstip));
}

/** Welke pagina de URL noemt. Gewone links en volledige paginaladingen; geen router nodig. */
export type Pagina =
  { soort: 'mijn zaken' } | { soort: 'melden' } | { soort: 'zaak'; id: string } | { soort: 'verslag'; id: string };

export function paginaUitPad(pad: string): Pagina {
  if (/^\/melden\/?$/.test(pad)) return { soort: 'melden' };
  const verslag = /^\/meldingen\/([^/]+)\/verslag\/?$/.exec(pad)?.[1];
  if (verslag) return { soort: 'verslag', id: decodeURIComponent(verslag) };
  const id = /^\/meldingen\/([^/]+)\/?$/.exec(pad)?.[1];
  return id ? { soort: 'zaak', id: decodeURIComponent(id) } : { soort: 'mijn zaken' };
}
