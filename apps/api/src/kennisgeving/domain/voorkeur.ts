// R-021 De voorkeur van de inwoner voor een kennisgeving per e-mail (docs/context/wmo-melding/regels.md; ADR-0031). Eén adres
// en één keuze per persoon, voor alle domeinen (aanvulling 2026-12-22, optie 3A).

/** [P] Een e-mailadres: niet leeg, hoogstens 254 tekens (RFC 5321), één @ met tekst ervoor en erna, geen spaties. */
const ADRES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_ADRES = 254;

export interface Kennisgevingvoorkeur {
  /** Null als de inwoner geen adres opgaf. */
  readonly adres: string | null;
  readonly wilKennisgeving: boolean;
}

/**
 * Toetst een voorkeur: een kennisgeving willen kan alleen met een adres; afmelden mag zonder. De fout noemt
 * het adres zelf nooit.
 */
export function toetsVoorkeur(invoer: {
  readonly adres?: string | null | undefined;
  readonly wilKennisgeving?: boolean | undefined;
}):
  | { readonly geldig: true; readonly voorkeur: Kennisgevingvoorkeur }
  | { readonly geldig: false; readonly fout: string } {
  if (invoer.wilKennisgeving === undefined) return { geldig: false, fout: 'kies of u een kennisgeving wilt' };
  const adres = invoer.adres?.trim() ?? '';
  if (adres !== '' && (adres.length > MAX_ADRES || !ADRES.test(adres))) {
    return { geldig: false, fout: 'geen geldig e-mailadres' };
  }
  if (invoer.wilKennisgeving && adres === '') return { geldig: false, fout: 'een kennisgeving vraagt een e-mailadres' };
  return { geldig: true, voorkeur: { adres: adres === '' ? null : adres, wilKennisgeving: invoer.wilKennisgeving } };
}

/**
 * Zonder opgegeven voorkeur: geen adres, en de wettelijke standaard dat de inwoner een kennisgeving krijgt
 * (art. 2:10 lid 1), die zonder adres niet te versturen is.
 */
export const GEEN_VOORKEUR: Kennisgevingvoorkeur = { adres: null, wilKennisgeving: true };
