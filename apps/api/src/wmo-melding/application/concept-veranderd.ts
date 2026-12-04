// Het concept van het verslag als voorwaarde bij verstrekken en verwerken (R-014, R-017; besluit B5 in
// docs/ontwerp/plan-achterstand-in-sporen.md, #257; ADR-0028, aanvulling 2026-12-04). Productkeuze, geen wettelijke
// eis [P]: de consulent stuurt het `bijgewerkt` van het concept dat hij zag. Is het concept daarna opgeslagen, in
// een ander tabblad of door een collega na herverdelen, dan weigert de API met 409 en de reden `concept veranderd`,
// en verandert er niets (dreigingsmodel verslag T2 en T4).

/** Het concept is opgeslagen na het tijdstip dat de consulent zag; er is niets verstrekt of verwerkt. */
export class ConceptVeranderd extends Error {
  readonly reden = 'concept veranderd';

  constructor() {
    super('Het concept is intussen opgeslagen');
    this.name = 'ConceptVeranderd';
  }
}

/**
 * Of het concept nog is zoals de consulent het zag: hetzelfde tijdstip (als moment, niet als tekst). Null betekent
 * dat de consulent nog geen concept zag; dan klopt het alleen als er ook nu geen is.
 */
export function zelfdeBijgewerkt(gezien: string | null, huidig: string | undefined): boolean {
  if (gezien === null || huidig === undefined) return gezien === null && huidig === undefined;
  const moment = Date.parse(gezien);
  return !Number.isNaN(moment) && moment === Date.parse(huidig);
}
