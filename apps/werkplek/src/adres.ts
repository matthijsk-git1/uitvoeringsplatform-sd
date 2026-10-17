// Wat de werkplek uit de URL leest: welke pagina en welke peildatum. Gewone links en volledige
// paginaladingen; geen router nodig voor twee pagina's.

const datumVorm = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Een peildatum uit de URL, alleen in de vorm JJJJ-MM-DD; anders geen. De API valideert hem
 * opnieuw. Bedoeld voor tests en demo's met een vaste datum [P].
 */
export function leesPeildatum(zoek: string): string | undefined {
  const waarde = new URLSearchParams(zoek).get('peildatum');
  return waarde && datumVorm.test(waarde) ? waarde : undefined;
}

export function metPeildatum(pad: string, peildatum: string | undefined): string {
  return peildatum ? `${pad}?peildatum=${encodeURIComponent(peildatum)}` : pad;
}

/** Het melding-ID als de URL /meldingen/:id is. */
export function meldingUitPad(pad: string): string | undefined {
  const deel = /^\/meldingen\/([^/]+)\/?$/.exec(pad)?.[1];
  return deel ? decodeURIComponent(deel) : undefined;
}
