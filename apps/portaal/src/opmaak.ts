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

const maandOpmaak = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** De maand van een kalenderdatum: "januari 2027". */
export const maand = (kalenderdatum: string): string => maandOpmaak.format(new Date(`${kalenderdatum}T00:00:00Z`));

/** Een datum die de API niet kon bepalen (null) is "onbekend" (ADR-0015, aanvulling 2026-12-22). */
export const datumOfOnbekend = (kalenderdatum: string | null): string =>
  kalenderdatum === null ? 'onbekend' : datum(kalenderdatum);

/** Zolang de gemeente op een aanvulling van de aanvraag wacht, is er nog geen uiterste dag (R-094 van jeugd, R-061 van inkomen). */
export const beslissingUiterlijk = (
  beslissing: { einddatum: string | null; staatStil: boolean },
  op: string,
): string =>
  beslissing.staatStil ? `nog niet bekend, de gemeente wacht op ${op}` : datumOfOnbekend(beslissing.einddatum);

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

const tijdOpmaak = new Intl.DateTimeFormat('nl-NL', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Amsterdam',
});

/** De dag en de tijd van een tijdstip (ISO), in Nederlandse tijd: "8 februari 2027 om 10:15 uur". */
export function dagEnTijdVan(tijdstip: string): string {
  return `${dagVan(tijdstip)} om ${tijdOpmaak.format(new Date(tijdstip))} uur`;
}

/** Welke pagina de URL noemt. Gewone links en volledige paginaladingen; geen router nodig. */
export type Pagina =
  | { soort: 'mijn zaken' }
  | { soort: 'melden' }
  | { soort: 'zaak'; id: string }
  | { soort: 'verslag'; id: string }
  | { soort: 'aanvragen'; id: string }
  | { soort: 'correctie'; id: string; correctie: string }
  | { soort: 'berichten' }
  | { soort: 'raadplegingen' }
  | { soort: 'jeugdhulp aanvragen' }
  | { soort: 'jeugdaanvraag'; id: string }
  | { soort: 'bijstand aanvragen' }
  | { soort: 'bijstandsaanvraag'; id: string }
  | { soort: 'bericht'; id: string }
  | { soort: 'niet gevonden' };

/** Een onbekend adres, of een ID met een codering die niet klopt (zoals `%E0`), is `niet gevonden` (AUD-094). */
export function paginaUitPad(pad: string): Pagina {
  try {
    return paginaBij(pad);
  } catch (fout) {
    if (fout instanceof URIError) return { soort: 'niet gevonden' };
    throw fout;
  }
}

function paginaBij(pad: string): Pagina {
  if (pad === '/' || pad === '') return { soort: 'mijn zaken' };
  if (/^\/melden\/?$/.test(pad)) return { soort: 'melden' };
  if (/^\/berichten\/?$/.test(pad)) return { soort: 'berichten' };
  if (/^\/raadplegingen\/?$/.test(pad)) return { soort: 'raadplegingen' };
  if (/^\/jeugd\/aanvragen\/?$/.test(pad)) return { soort: 'jeugdhulp aanvragen' };
  const jeugdaanvraag = /^\/jeugd\/aanvragen\/([^/]+)\/?$/.exec(pad)?.[1];
  if (jeugdaanvraag) return { soort: 'jeugdaanvraag', id: decodeURIComponent(jeugdaanvraag) };
  if (/^\/bijstand\/aanvragen\/?$/.test(pad)) return { soort: 'bijstand aanvragen' };
  const bijstandsaanvraag = /^\/bijstand\/aanvragen\/([^/]+)\/?$/.exec(pad)?.[1];
  if (bijstandsaanvraag) return { soort: 'bijstandsaanvraag', id: decodeURIComponent(bijstandsaanvraag) };
  const bericht = /^\/berichten\/([^/]+)\/?$/.exec(pad)?.[1];
  if (bericht) return { soort: 'bericht', id: decodeURIComponent(bericht) };
  const correctie = /^\/meldingen\/([^/]+)\/correcties\/([^/]+)\/?$/.exec(pad);
  if (correctie?.[1] && correctie[2]) {
    return { soort: 'correctie', id: decodeURIComponent(correctie[1]), correctie: decodeURIComponent(correctie[2]) };
  }
  const verslag = /^\/meldingen\/([^/]+)\/verslag\/?$/.exec(pad)?.[1];
  if (verslag) return { soort: 'verslag', id: decodeURIComponent(verslag) };
  const aanvragen = /^\/meldingen\/([^/]+)\/aanvragen\/?$/.exec(pad)?.[1];
  if (aanvragen) return { soort: 'aanvragen', id: decodeURIComponent(aanvragen) };
  const id = /^\/meldingen\/([^/]+)\/?$/.exec(pad)?.[1];
  return id ? { soort: 'zaak', id: decodeURIComponent(id) } : { soort: 'niet gevonden' };
}
