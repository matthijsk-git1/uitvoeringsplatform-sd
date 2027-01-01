import type { Page } from 'playwright';
import { kalenderdatum } from './datum.ts';

/** Wat de inwoner of de ouder in het geopende bericht met de vraag om een aanvulling leest (R-090 van wmo-aanvraag, R-094 van jeugd). */
export async function leesAanvulvraag(
  pagina: Page,
): Promise<{ readonly stukken: readonly string[]; readonly uiterlijk: string }> {
  const kaart = (naam: string) => pagina.getByRole('region', { name: naam });
  const stukken = await kaart('Wat ontbreekt er nog?').getByRole('listitem').allInnerTexts();
  const hoe = await kaart('Hoe geeft u het door?').innerText();
  const uiterlijk = /tot en met (\d{1,2} \p{L}+ \d{4})/u.exec(hoe)?.[1];
  if (uiterlijk === undefined) throw new Error('De vraag om een aanvulling noemt geen laatste dag');
  return { stukken: stukken.map((s) => s.trim()), uiterlijk: kalenderdatum(uiterlijk) };
}
