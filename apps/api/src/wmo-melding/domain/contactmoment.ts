// R-019 Contactmoment (docs/context/wmo-melding/regels.md; R-VB2 en de besluiten voor de bouw in
// besluiten-briefing-b.md). Wie alleen informeert naar een algemene voorziening, geeft geen aanleiding tot
// een onderzoek (B-008 par. 3.4) [F]; het product legt dat vast als contactmoment: geen melding, geen
// termijn, niet in de werkvoorraad [P]. De inhoud van de vraag beslist, niet het kanaal (vraag 4).
// Eigen productregels [P]: alleen vaste velden, geen vrije tekst; een anonieme vraag blijft anoniem; alleen
// een persoon die de gemeente al kent, kan eraan hangen.

export const KANALEN = ['telefoon', 'balie', 'e-mail'] as const;
/** De enige soort vraag die R-VB2 een contactmoment noemt; meer onderwerpen vragen een eigen besluit. */
export const CONTACTONDERWERPEN = ['algemene voorziening'] as const;

export type Kanaal = (typeof KANALEN)[number];
export type Contactonderwerp = (typeof CONTACTONDERWERPEN)[number];

export interface Contactmomentinvoer {
  readonly kanaal?: string | undefined;
  readonly onderwerp?: string | undefined;
}

export function toetsContactmoment(
  invoer: Contactmomentinvoer,
):
  | { readonly geldig: true; readonly kanaal: Kanaal; readonly onderwerp: Contactonderwerp }
  | { readonly geldig: false; readonly fout: string } {
  const kanaal = KANALEN.find((k) => k === invoer.kanaal);
  if (kanaal === undefined) return { geldig: false, fout: 'onbekend kanaal' };
  const onderwerp = CONTACTONDERWERPEN.find((o) => o === invoer.onderwerp);
  if (onderwerp === undefined) return { geldig: false, fout: 'onbekend onderwerp' };
  return { geldig: true, kanaal, onderwerp };
}
