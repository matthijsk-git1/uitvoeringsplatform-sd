// R-037 Wat een ouder kan aanvragen: één individuele voorziening (docs/context/jeugd/regels.md). [F] B-062:
// productcategorie 45 is "Jeugdhulp ambulant". De PoC kent alleen die (docs/ontwerp/plan-jeugd-als-tweede-domein.md);
// het product voor de aanbieder kiest de consulent later (R-043).

export const JEUGDVOORZIENINGEN = [{ id: 'jeugdhulp-ambulant', naam: 'ambulante jeugdhulp' }] as const;

/** R-110: een aanbieder kan om iets vragen wat de gemeente niet kent. Dat wordt wel een zaak, maar een ouder kan het niet aanvragen. */
const OVERIGE_JEUGDHULP = { id: 'jeugdhulp-overig', naam: 'andere jeugdhulp' } as const;
const ALLE = [...JEUGDVOORZIENINGEN, OVERIGE_JEUGDHULP] as const;

export type JeugdvoorzieningId = (typeof ALLE)[number]['id'];

export interface Jeugdvoorziening {
  readonly id: JeugdvoorzieningId;
  readonly naam: string;
}

/** De voorziening met dit ID die een ouder kan aanvragen, of undefined als ze niet op de lijst staat. */
export function jeugdvoorziening(id: string | undefined): Jeugdvoorziening | undefined {
  return JEUGDVOORZIENINGEN.find((v) => v.id === id);
}

/** De voorziening van een bestaande zaak, ook na een verwijzing. */
export const voorzieningVanZaak = (id: string): Jeugdvoorziening | undefined => ALLE.find((v) => v.id === id);

const AMBULANT = '45';

/** Bij welke voorziening een gevraagde productcategorie hoort; zonder product de enige die de gemeente kent [P]. */
export const voorzieningBij = (categorie: string | null): JeugdvoorzieningId =>
  categorie === null || categorie === AMBULANT ? 'jeugdhulp-ambulant' : OVERIGE_JEUGDHULP.id;

/** Zoals ze op het scherm en in een brief staat. */
export const naamVanVoorziening = (id: string): string => voorzieningVanZaak(id)?.naam ?? id;
