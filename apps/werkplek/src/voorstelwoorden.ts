import type { Voorstel, Voorstelgevolgen, Voorstelwens } from './bff/voorstellen';
import { CONTROLE } from './controlewoorden';
import { datum } from './opmaak';

// Een voorstel in woorden (R-079, ADR-0052): voor de beheerder die het doet, en voor de goedkeurder die het beoordeelt.

export const watWilHet = ({ soort, ingangsdag }: Voorstelwens): string =>
  soort === 'uitzetten' ? `Uitzetten vanaf ${datum(ingangsdag)}` : `Niet meer aanzetten op ${datum(ingangsdag)}`;

export const STATUSWOORD: Record<Voorstel['status'], string> = {
  open: 'Wacht op goedkeuring',
  goedgekeurd: 'Goedgekeurd',
  afgewezen: 'Afgewezen',
  ingetrokken: 'Ingetrokken',
  verlopen: 'Vervallen: de ingangsdag ging voorbij',
  achterhaald: 'Vervallen: de controle is intussen gewijzigd',
};

/** Een aantal van vandaag; op de ingangsdag kan het anders zijn. */
function watVervalt(vervalt: number): string {
  if (vervalt === 0) return 'Er wacht nu geen besluit op vaststellen dat met toets is aangeboden.';
  return vervalt === 1
    ? 'Er wacht nu hoogstens 1 besluit op vaststellen dat met toets is aangeboden. Is het op die dag niet vastgesteld, dan vervalt het aanbod en moet het opnieuw worden aangeboden.'
    : `Er wachten nu hoogstens ${vervalt} besluiten op vaststellen die met toets zijn aangeboden. Wat op die dag niet is vastgesteld, vervalt en moet opnieuw worden aangeboden.`;
}

/** Wat er gebeurt als het voorstel doorgaat, een zin per gevolg. */
export function gevolgzinnen(
  { controle, soort, ingangsdag }: Voorstelwens & Pick<Voorstel, 'controle'>,
  { vervalt, eenPersoon, weerAan }: Voorstelgevolgen,
): string[] {
  const { uit, bijUit } = CONTROLE[controle];
  return [
    `Vanaf ${datum(ingangsdag)} geldt: ${uit.charAt(0).toLowerCase()}${uit.slice(1)}`,
    controle === 'toets' && soort === 'uitzetten' ? watVervalt(vervalt) : '',
    bijUit,
    eenPersoon ? 'Let op: één persoon kan dan in zijn eentje een besluit van de Wmo voorbereiden en vaststellen.' : '',
    weerAan === null
      ? 'Er staat niet gepland dat de controle daarna weer aangaat.'
      : `Op ${datum(weerAan)} gaat de controle weer aan; dat staat al gepland.`,
  ].filter((zin) => zin !== '');
}
