import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// Tot wanneer de gemeente een product nog toekent, voor de Wmo (R-028 in docs/context/wmo-aanvraag/regels.md) en voor Jeugd (R-043 in
// docs/context/jeugd/regels.md); de laatste dag hoort bij de inrichting (R-050 van wmo-melding; ADR-0051, aanvulling 2026-12-25; AUD-071).
// Eigen productregel [P]. Hulp die al loopt, loopt door: de laatste dag gaat alleen over nieuwe besluiten.
// En wie de hulp levert, met welk product: dat ligt vast bij het aanbieden, zodat de toewijzing gaat naar wie de besluitvormer zag (dezelfde regels;
// ADR-0052, aanvulling 2026-12-28).
// En welk product op een dag geldt: elke vastlegging heeft een ingangsdag, en die telt voor de dag waarop de hulp ingaat (R-075 van wmo-melding;
// GC-263; ADR-0052, tweede aanvulling 2026-12-28). De dag komt altijd binnen als parameter.

/** Wie de hulp levert en met welk product uit de lijst van de gemeente. */
export interface Aanbod {
  /** Het interne ID van de aanbieder. */
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
}

/** Null is: de gemeente heeft er geen ingesteld. */
export const isZelfdeAanbod = (a: Aanbod | null, b: Aanbod | null): boolean =>
  a === null || b === null ? a === b : a.aanbieder === b.aanbieder && a.categorie === b.categorie && a.code === b.code;

/**
 * Een aanbieding geldt voor de aanbieder en het product van toen. Null is een aanbieding van vóór migratie 0118. Daarvan is niet bekend wat er gold,
 * en dan verandert er niets aan. `nu` is het product dat geldt als de hulp ingaat, of null als de gemeente het introk.
 */
export const isOpHuidigAanbod = (aangebodenOp: Aanbod | null, nu: Aanbod | null): boolean =>
  aangebodenOp === null || isZelfdeAanbod(aangebodenOp, nu);

/** De vroegste laatste dag van het product en de aanbieder; null als geen van beide stopt. */
export function vroegsteLaatsteDag(
  product: Kalenderdatum | null,
  aanbieder: Kalenderdatum | null,
): Kalenderdatum | null {
  if (product === null || aanbieder === null) return product ?? aanbieder;
  return product < aanbieder ? product : aanbieder;
}

/** Gaat de hulp pas in als het product al is gestopt? Op de laatste dag zelf kan het nog; zonder ingangsdatum is het niet te zeggen. */
export const isGestopt = (laatsteDag: Kalenderdatum | null, ingangsdatum: Kalenderdatum | null): boolean =>
  laatsteDag !== null && ingangsdatum !== null && ingangsdatum > laatsteDag;

/** Kan een medewerker het product vandaag nog kiezen? */
export const isTeKiezen = (laatsteDag: Kalenderdatum | null, vandaag: Kalenderdatum): boolean =>
  laatsteDag === null || vandaag <= laatsteDag;

/** Eén vastlegging van een product: bij de Wmo van een voorziening, bij Jeugd van een aanbieder. Ze verandert nooit. */
export interface Productrij extends Aanbod {
  /** De volgorde van vastleggen: bij dezelfde ingangsdag telt de hoogste. */
  readonly volgnummer: number;
  /** Null geldt vanaf het begin. */
  readonly geldtVan: Kalenderdatum | null;
  readonly laatsteDag: Kalenderdatum | null;
  /** Deze rij haalt weg wat er op die dag zou ingaan. */
  readonly ingetrokken: boolean;
}

/** Wat er van `van` tot en met `totEnMet` geldt; null is zonder begin of zonder einde. */
export interface Productperiode extends Aanbod {
  readonly van: Kalenderdatum | null;
  readonly totEnMet: Kalenderdatum | null;
  /** De laatste dag waarop hulp met dit product nog kan ingaan, zonder die van de aanbieder. */
  readonly laatsteDag: Kalenderdatum | null;
}

/** De perioden van één product, de vroegste eerst. Per ingangsdag telt de laatste vastlegging, zonder wat is ingetrokken. */
export function periodenUit(rijen: readonly Productrij[]): Productperiode[] {
  const laatste = new Map<string, Productrij>();
  for (const rij of [...rijen].sort((a, b) => a.volgnummer - b.volgnummer)) laatste.set(rij.geldtVan ?? '', rij);
  const geldend = [...laatste.entries()]
    .filter(([, rij]) => !rij.ingetrokken)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, rij]) => rij);
  return geldend.map(({ aanbieder, categorie, code, geldtVan, laatsteDag }, i) => {
    const volgende = geldend[i + 1]?.geldtVan ?? null;
    return {
      aanbieder,
      categorie,
      code,
      van: geldtVan,
      totEnMet: volgende === null ? null : plusDagen(volgende, -1),
      laatsteDag,
    };
  });
}

/** Wat er geldt voor hulp die op deze dag ingaat; undefined als er dan nog niets geldt. */
export const geldendOp = (perioden: readonly Productperiode[], dag: Kalenderdatum): Productperiode | undefined =>
  perioden.findLast((p) => p.van === null || p.van <= dag);

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandNa = (perioden: readonly Productperiode[], dag: Kalenderdatum): Productperiode[] =>
  perioden.filter((p) => p.van !== null && p.van > dag);

/** Het product voor hulp die op deze dag ingaat. */
export interface ProductVoorHulp {
  readonly product: Productperiode;
  /** Niet null: op deze dag geldt er nog niets, en dit product is het eerste dat ingaat. */
  readonly eersteDag: Kalenderdatum | null;
}

/** Undefined als er niets geldt en er niets meer ingaat. */
export function voorHulpOp(perioden: readonly Productperiode[], dag: Kalenderdatum): ProductVoorHulp | undefined {
  const nu = geldendOp(perioden, dag);
  if (nu !== undefined) return { product: nu, eersteDag: null };
  const eerste = perioden[0];
  return eerste && { product: eerste, eersteDag: eerste.van };
}

/** Gaat de hulp in vóór de eerste dag van het product? */
export const isNogNietIngegaan = (eersteDag: Kalenderdatum | null, ingangsdatum: Kalenderdatum | null): boolean =>
  eersteDag !== null && ingangsdatum !== null && ingangsdatum < eersteDag;

/** Wat iemand vandaag kan kiezen: het product van nu, en is dat gestopt, dan wat er daarna ingaat. Stopte alles, dan het gestopte product. */
export function teKiezenOp(perioden: readonly Productperiode[], vandaag: Kalenderdatum): ProductVoorHulp | undefined {
  const nu = voorHulpOp(perioden, vandaag);
  if (nu === undefined || nu.eersteDag !== null || isTeKiezen(nu.product.laatsteDag, vandaag)) return nu;
  const straks = geplandNa(perioden, vandaag)[0];
  return straks === undefined ? nu : { product: straks, eersteDag: straks.van };
}
