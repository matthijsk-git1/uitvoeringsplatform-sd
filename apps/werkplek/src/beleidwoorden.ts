import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import type { Beleidsgevolgen, Beleidswens, GeldendBeleid } from './bff/voorstellen';
import { datum } from './opmaak';
import { procent } from './opmaak-bijstand';

// Het beleid voor bijzondere bijstand in woorden (R-080, ADR-0052): voor de beheerder die nieuw beleid voorstelt, en voor de goedkeurder die het beoordeelt.

export const BELEIDSTITEL = 'Beleid bijzondere bijstand';
export const GEEN_BELEID = 'Geen beleid';

export const periodeInWoorden = ({ ingangsdag, laatsteDag }: Pick<Beleidswens, 'ingangsdag' | 'laatsteDag'>): string =>
  `vanaf ${datum(ingangsdag)} tot en met ${datum(laatsteDag)}`;

const maanden = (aantal: number): string => (aantal === 1 ? '1 maand' : `${aantal} maanden`);

type Waarden = Omit<GeldendBeleid, 'bronnen'>;

/** Wat er in het beleid staat, in de volgorde van het formulier. */
export const BELEIDSREGELS: readonly { wat: string; waarde: (b: Waarden) => string }[] = [
  { wat: 'Vrijgesteld inkomen', waarde: (b) => `${procent(b.vrijgesteldPercentage)} van de norm` },
  { wat: 'Draagkracht', waarde: (b) => `${procent(b.draagkrachtpercentage)} van het inkomen daarboven` },
  { wat: 'Draagkrachtperiode', waarde: (b) => maanden(b.draagkrachtperiode) },
  { wat: 'Drempelbedrag', waarde: drempelInWoorden },
  { wat: 'Aanvraagtermijn', waarde: (b) => (b.aanvraagtermijn === null ? 'Geen' : maanden(b.aanvraagtermijn)) },
];

function drempelInWoorden({ drempelbedragToepassen, eigenDrempelbedrag }: Waarden): string {
  if (!drempelbedragToepassen) return 'Niet toepassen';
  return eigenDrempelbedrag === null ? 'Het landelijke bedrag' : `${toonBedrag(eigenDrempelbedrag)}, eigen bedrag`;
}

/** Wat er gebeurt als het voorstel doorgaat, een zin per gevolg. */
export function beleidszinnen({ ingangsdag, laatsteDag }: Beleidswens, { nu, daarna }: Beleidsgevolgen): string[] {
  return [
    `Dit geldt voor aanvragen die ${periodeInWoorden({ ingangsdag, laatsteDag })} zijn gedaan. Eerdere aanvragen houden het beleid van hun eigen maand.`,
    nu === null
      ? 'Zonder dit voorstel is er op de ingangsdag geen beleid, en dan kan niemand een berekening maken.'
      : '',
    daarna.beleid === null
      ? `Let op: vanaf ${datum(daarna.vanaf)} is er geen beleid. Zonder nieuw beleid kan niemand dan een berekening maken.`
      : `Vanaf ${datum(daarna.vanaf)} geldt weer wat er nu al voor die maand staat.`,
  ].filter((zin) => zin !== '');
}
