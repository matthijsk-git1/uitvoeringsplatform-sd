// Het patroon van elke werkvoorraad (AUD-063): zoeken op zaaknummer, filters met aantallen, en bladeren. Alles werkt over
// de lijst die de API al gaf: geen nieuw verzoek, dus ook geen nieuwe raadpleging. Hier wordt geen termijn uitgerekend.

export const PAGINAGROOTTE = 15;

/** Het getypte nummer zonder streepje en spaties: 2026-000550, 2026000550 en 2026 000550 geven dezelfde treffer. */
export const zoeksleutel = (nummer: string): string => nummer.replace(/[-\s]/g, '');

/** Een deel van het zaaknummer is genoeg, en de nullen in het midden mogen weg: 2026-550 vindt 2026-000550. */
export function pastBijZoekterm(zaaknummer: string, zoekterm: string): boolean {
  const [jaar = '', volgnummer = ''] = zaaknummer.split('-');
  return [volgnummer, volgnummer.replace(/^0+/, '')].some((n) => (jaar + n).includes(zoekterm));
}

/** Telt de regels per waarde, voor het aantal bij een filterkeuze. */
export function telPer<R>(regels: readonly R[], waardeVan: (regel: R) => string): (waarde: string) => number {
  const aantallen = new Map<string, number>();
  for (const regel of regels) {
    const waarde = waardeVan(regel);
    aantallen.set(waarde, (aantallen.get(waarde) ?? 0) + 1);
  }
  return (waarde) => aantallen.get(waarde) ?? 0;
}

export interface Pagina<R> {
  regels: readonly R[];
  /** De pagina die in beeld is, vanaf nul; nooit voorbij de laatste. */
  nummer: number;
  totaal: number;
}

/** De regels van deze pagina. Is de lijst intussen korter, dan de laatste pagina die er is. */
export function paginaVan<R>(regels: readonly R[], gevraagd: number): Pagina<R> {
  const laatste = Math.max(0, Math.ceil(regels.length / PAGINAGROOTTE) - 1);
  const nummer = Math.min(Math.max(0, gevraagd), laatste);
  return {
    regels: regels.slice(nummer * PAGINAGROOTTE, (nummer + 1) * PAGINAGROOTTE),
    nummer,
    totaal: regels.length,
  };
}

/** Op welke pagina deze regel staat; undefined als hij er niet in staat. */
export function paginaMet<R extends { readonly id: string }>(regels: readonly R[], id: string): number | undefined {
  const index = regels.findIndex((r) => r.id === id);
  return index < 0 ? undefined : Math.floor(index / PAGINAGROOTTE);
}
