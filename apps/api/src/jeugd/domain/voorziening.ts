// R-037 Wat een ouder kan aanvragen: één individuele voorziening (docs/context/jeugd/regels.md). [F] B-062:
// productcategorie 45 is "Jeugdhulp ambulant". De PoC kent alleen die (docs/ontwerp/plan-jeugd-als-tweede-domein.md);
// het product voor de aanbieder kiest de consulent later (R-043).

export const JEUGDVOORZIENINGEN = [{ id: 'jeugdhulp-ambulant', naam: 'ambulante jeugdhulp' }] as const;

export type JeugdvoorzieningId = (typeof JEUGDVOORZIENINGEN)[number]['id'];

export interface Jeugdvoorziening {
  readonly id: JeugdvoorzieningId;
  readonly naam: string;
}

/** De voorziening met dit ID, of undefined als ze niet op de lijst staat. */
export function jeugdvoorziening(id: string | undefined): Jeugdvoorziening | undefined {
  return JEUGDVOORZIENINGEN.find((v) => v.id === id);
}

/** Zoals ze op het scherm en in een brief staat. */
export const naamVanVoorziening = (id: string): string => JEUGDVOORZIENINGEN.find((v) => v.id === id)?.naam ?? id;
