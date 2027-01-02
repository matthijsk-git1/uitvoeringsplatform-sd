import { isGestopt, isNogNietIngegaan } from '../../berichtenverkeer/domain/aanbod.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Besluitinhoud, LEGE_BESLUITINHOUD } from './besluit.js';
import type { GevraagdProduct } from './verzoek.js';

// R-113 en R-114 Van wat de aanbieder vroeg naar het besluit (docs/context/jeugd/regels.md; ADR-0058). Eigen productregel [P]: het concept begint met wat er is
// gevraagd, de consulent mag dat aanpassen, en dan noemt het besluit het verschil.

/** Wat er van het verzoek bij de zaak staat. */
export interface Verwijzing extends GevraagdProduct {
  /** Het ID van de aanbieder in de inrichting van de gemeente. */
  readonly aanbieder: string;
  readonly naamAanbieder: string;
  /** Kent de aanbieder de gezagsdrager al? Null als hij er niets over zei. */
  readonly gezagsdragerBekend: boolean | null;
}

/** Het concept zolang de consulent niets opsloeg: precies wat er is gevraagd. Wat de aanbieder niet noemde, vult de consulent in. */
export const conceptUitVerzoek = ({ aanbieder, ingangsdatum, einddatum, omvang }: Verwijzing): Besluitinhoud => ({
  ...LEGE_BESLUITINHOUD,
  aanbieder,
  ingangsdatum,
  einddatum,
  omvang: omvang ?? LEGE_BESLUITINHOUD.omvang,
});

export const PRODUCTSTANDEN = [
  'levert het gevraagde product',
  'levert een ander product',
  'levert deze hulp niet',
  'nog niet ingegaan',
  'gestopt',
] as const;
/** Wat de inrichting van de gemeente over het gevraagde product zegt op de gevraagde ingangsdatum. Een feit, geen oordeel. */
export type Productstand = (typeof PRODUCTSTANDEN)[number];

export function productstandVan(
  gevraagd: Pick<GevraagdProduct, 'categorie' | 'code' | 'ingangsdatum'>,
  ingericht:
    | {
        readonly categorie: string;
        readonly code: string;
        readonly eersteDag: Kalenderdatum | null;
        readonly laatsteDag: Kalenderdatum | null;
      }
    | undefined,
): Productstand {
  if (ingericht === undefined) return 'levert deze hulp niet';
  if (isGestopt(ingericht.laatsteDag, gevraagd.ingangsdatum)) return 'gestopt';
  if (isNogNietIngegaan(ingericht.eersteDag, gevraagd.ingangsdatum)) return 'nog niet ingegaan';
  return isAnderProduct(gevraagd, ingericht) ? 'levert een ander product' : 'levert het gevraagde product';
}

/** Een aanbieder kan ook alleen een categorie noemen, of niets: dan is er geen verschil. */
const isAnderProduct = (
  gevraagd: Pick<GevraagdProduct, 'categorie' | 'code'>,
  toegekend: { readonly categorie: string; readonly code: string },
): boolean =>
  (gevraagd.categorie !== null && gevraagd.categorie !== toegekend.categorie) ||
  (gevraagd.code !== null && gevraagd.code !== toegekend.code);

/**
 * In één zin wat de aanbieder vroeg, als het besluit daarvan afwijkt; anders null. Wat hij niet noemde, is geen verschil.
 */
export function afwijkingVan(
  gevraagd: GevraagdProduct,
  toegekend: Pick<Besluitinhoud, 'ingangsdatum' | 'einddatum' | 'omvang'>,
  product: { readonly categorie: string; readonly code: string } | null,
): string | null {
  const delen: string[] = [];
  if (product !== null && isAnderProduct(gevraagd, product)) delen.push('een ander product');
  const { omvang } = gevraagd;
  if (
    omvang !== null &&
    (omvang.volume !== toegekend.omvang.volume ||
      omvang.eenheid !== toegekend.omvang.eenheid ||
      omvang.frequentie !== toegekend.omvang.frequentie)
  ) {
    delen.push(`${omvang.volume} ${omvang.eenheid} ${omvang.frequentie}`);
  }
  const anderEinde = gevraagd.einddatum !== null && gevraagd.einddatum !== toegekend.einddatum;
  if (gevraagd.ingangsdatum !== toegekend.ingangsdatum || anderEinde) {
    const tot = gevraagd.einddatum === null ? '' : ` tot en met ${formatteerLang(gevraagd.einddatum)}`;
    delen.push(`hulp vanaf ${formatteerLang(gevraagd.ingangsdatum)}${tot}`);
  }
  if (delen.length === 0) return null;
  const laatste = delen.pop();
  return `De aanbieder vroeg om ${delen.length > 0 ? `${delen.join(', ')} en ` : ''}${laatste}.`;
}
