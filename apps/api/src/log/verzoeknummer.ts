import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

// Het nummer van één verzoek (AUD-009; ADR-0003, aanvulling 2026-12-25). De BFF maakt het en stuurt het mee; een foutscherm toont het. Zo is
// een klik terug te vinden in de log van de BFF en van de API. Het nummer is willekeurig en zegt niets over de gebruiker of de zaak. De
// API gebruikt het alleen in de log: het geeft geen toegang en komt niet in de audit.
// De BFF en de API hebben elk dit bestand, want ze delen geen code (ADR-0018). `apps/bff/src/log/log.test.ts` bewaakt dat ze gelijk zijn.

/** De kop waarmee de BFF het nummer meestuurt. */
export const VERZOEKKOP = 'x-verzoeknummer';

// 32 tekens, zonder I, L, O en U: goed voor te lezen, en precies 5 bits per teken.
const TEKENS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const NUMMER = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/;

/** Twaalf willekeurige tekens in groepen van vier, zoals `7K2M-Q9XD-4TWH`. Nooit negen cijfers op een rij, zoals een BSN. */
export function nieuwVerzoeknummer(): string {
  const tekens = [...randomBytes(12)].map((byte) => TEKENS[byte % 32]).join('');
  return [tekens.slice(0, 4), tekens.slice(4, 8), tekens.slice(8)].join('-');
}

/** Het nummer uit de kop, of een nieuw nummer als er geen geldig nummer in staat: wat een ander stuurt, komt niet zomaar in de log. */
export const verzoeknummerUit = (kop: unknown): string =>
  typeof kop === 'string' && NUMMER.test(kop) ? kop : nieuwVerzoeknummer();

const huidig = new AsyncLocalStorage<string>();

/** Het nummer van het verzoek waar deze code nu voor loopt, of undefined, zoals bij het opstarten of in een ronde. */
export const huidigVerzoek = (): string | undefined => huidig.getStore();

/** Alles wat hierbinnen loopt, ook na een `await`, hoort bij dit verzoek. */
export const metVerzoeknummer = <T>(nummer: string, werk: () => T): T => huidig.run(nummer, werk);

/**
 * Voor een regel over iets dat langer leeft dan het verzoek, zoals een verbinding in de pool: die onthoudt anders het nummer van het verzoek
 * dat haar opende.
 */
export const buitenVerzoek = <T>(werk: () => T): T => huidig.exit(werk);
