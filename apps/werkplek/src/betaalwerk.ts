import type { Betaling, BetalingNaHerstel } from './bff/bijstandsbetaling';

// Wat er met een betaling van bijzondere bijstand moet gebeuren (R-069 van inkomen), afgeleid uit wat de API erover zegt. Alleen om te ordenen en te
// filteren: of iets mag, beslist de API.

export const BETAALWERK = [
  { waarde: 'vrijgeven', label: 'Vrijgeven' },
  { waarde: 'opnieuw aanbieden', label: 'Opnieuw laten aanbieden' },
  { waarde: 'afhandelen', label: 'Buiten het systeem betalen' },
  { waarde: 'ander', label: 'Een andere administrateur' },
  { waarde: 'consulent', label: 'Ander rekeningnummer, door de consulent' },
  { waarde: 'financieel systeem', label: 'Wachten op het financiële systeem' },
  { waarde: 'besluit weg', label: 'Uitzoeken: het besluit is er niet meer' },
] as const;
export type Betaalwerk = (typeof BETAALWERK)[number]['waarde'];

export function werkBij(betaling: Betaling): Betaalwerk {
  const { stand, uiterlijk, opnieuwVanaf, afTeHandelen, houdtTegen } = betaling;
  const zelf = (werk: Betaalwerk): Betaalwerk => (houdtTegen === null ? werk : 'ander');
  if (stand === 'vrijgegeven' || stand === 'aangenomen') return 'financieel systeem';
  if (stand === 'onbekend') return opnieuwVanaf === null ? 'financieel systeem' : zelf('opnieuw aanbieden');
  // Na een herstel kan het besluit weg zijn; dan is er niets om op te betalen (ADR-0049).
  if (uiterlijk === null) return 'besluit weg';
  if (stand === 'klaargezet') return zelf('vrijgeven');
  return afTeHandelen ? zelf('afhandelen') : 'consulent';
}

/** Per vier tekens, zoals op een bankpas. De spaties breken niet af. */
export const toonRekeningnummer = (rekeningnummer: string): string =>
  (rekeningnummer.match(/.{1,4}/g) ?? []).join('\u00A0');

const WEIGERTEKST = {
  rekeningnummer: 'geweigerd om het rekeningnummer',
  'kenmerk bekend': 'geweigerd: het financiële systeem kent dit kenmerk al',
  anders: 'geweigerd',
} as const;

export const standInWoorden = ({ stand, weigerreden }: Pick<Betaling, 'stand' | 'weigerreden'>): string =>
  stand === 'geweigerd' && weigerreden !== null ? WEIGERTEKST[weigerreden] : stand;

export const VERGELIJKTEKST: Readonly<Record<NonNullable<BetalingNaHerstel['vergelijking']>, string>> = {
  gelijk: 'zegt hetzelfde',
  'nieuwe stand': 'gaf een nieuwe stand',
  'niet bekend': 'kent haar niet',
  tegenspraak: 'spreekt dit tegen; zoek het uit',
};

/** Zoekt in de naam, het rekeningnummer en het kenmerk; hoofdletters en spaties tellen niet. */
export function pastBijBetaling({ naam, rekeningnummer, kenmerk }: Betaling, zoekterm: string): boolean {
  const kaal = (tekst: string) => tekst.replace(/\s/g, '').toLowerCase();
  return [naam, rekeningnummer, kenmerk].some((deel) => kaal(deel).includes(kaal(zoekterm)));
}

/** Een betaling die in deze lijst thuishoort; na het vastleggen kan ze klaar zijn. */
export const isOpen = ({ stand }: Betaling): boolean =>
  stand !== 'uitgevoerd' && stand !== 'buiten het systeem betaald';
