import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Parameternaam, Parameterrij } from './parameters.js';

// De landelijke bedragen komen uit B-076. Het beleid van Vlietdorp en Heuvelstad is verzonnen (de tabel bij R-065).

export function rij(naam: Parameternaam, waarde: number, over: Partial<Parameterrij> = {}): Parameterrij {
  return {
    id: `rij-${naam}`,
    naam,
    waarde,
    vervalt: false,
    geldtVan: kalenderdatum('2027-01-01'),
    geldtTotEnMet: kalenderdatum('2027-06-30'),
    bron: 'B-076',
    geregistreerdOp: new Date('2026-12-20T09:00:00Z'),
    ...over,
  };
}

const LANDELIJK = [
  rij('norm alleenstaande', 144_805),
  rij('vermogensgrens alleenstaande', 826_500),
  rij('norm gehuwden', 206_863),
  rij('vermogensgrens gehuwden', 1_653_000),
  rij('drempelbedrag', 18_100),
];

export const VLIETDORP: readonly Parameterrij[] = [
  ...LANDELIJK,
  rij('vrijgesteld percentage', 12_000),
  rij('draagkrachtpercentage', 5_000),
  rij('draagkrachtperiode', 12),
  rij('drempelbedrag toepassen', 0),
];

export const HEUVELSTAD: readonly Parameterrij[] = [
  ...LANDELIJK,
  rij('vrijgesteld percentage', 10_000),
  rij('draagkrachtpercentage', 3_500),
  rij('draagkrachtperiode', 12),
  rij('drempelbedrag toepassen', 1),
];
