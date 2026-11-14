// R-021 Berichten en de kennisgeving (docs/context/wmo-melding/regels.md; R-VB1; ADR-0031).
// - Een bericht in het portaal geldt als verzonden zodra het toegankelijk wordt (B-007 art. 2:19 onder b);
//   alleen als de inwoner instemde met berichten via het portaal (art. 2:8) [F]. Het bestuursorgaan moet
//   kunnen bewijzen wanneer (art. 2:25) [F]: daarom een momentopname met het tijdstip.
// - Binnen 48 uur een elektronische kennisgeving, tenzij de inwoner liet weten die niet te willen
//   (art. 2:10 lid 1) [F]. Per e-mail, op het adres dat de inwoner opgaf: eigen productregel [P] R-VB1.

export const BERICHTSOORTEN = ['ontvangstbevestiging', 'voorkeur opnieuw instellen'] as const;
export type Berichtsoort = (typeof BERICHTSOORTEN)[number];

/**
 * R-021, KG9: na een herstel uit een back-up krijgt elke inwoner van wie de voorkeur na de back-up veranderde dit
 * bericht, met een vaste tekst als momentopname (B-007 art. 2:25). Eigen productregel [P]: ADR-0031, aanvulling
 * 2026-11-14 (besluit van de eigenaar 2026-11-13). Bewust zonder wettelijke claim: alleen wat er gebeurde en
 * wat de inwoner kan doen. Het bericht hoort bij geen melding.
 */
export const VOORKEUR_OPNIEUW_INSTELLEN = {
  tekst:
    'We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. ' +
    'Stel die opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". ' +
    'Tot u dat doet, sturen we u geen e-mail als er een nieuw bericht voor u klaarstaat.',
} as const;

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
