// Bedragen in centen, zoals de API ze kent (R-060 en R-067 van inkomen); wie typt en leest, ziet euro's. Voor het portaal en de werkplek.

/** Het hoogste bedrag dat de API aanneemt (`HOOGSTE_BEDRAG`). */
const HOOGSTE_BEDRAG = 2_147_483_647;

/** Wat iemand intypte, in centen: "1448", "1448,05", "1.448,05", "1448.05" of "€ 1.448,05". Null als het geen bedrag is. */
export function leesBedrag(tekst: string): number | null {
  const kaal = tekst.replace(/^\s*€/, '').replace(/\s/g, '');
  const delen = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(kaal) ?? /^(\d+)\.(\d{1,2})$/.exec(kaal);
  if (delen === null) return null;
  const [, euros = '', centen = ''] = delen;
  const bedrag = Number(euros.replaceAll('.', '')) * 100 + Number(centen.padEnd(2, '0'));
  return bedrag <= HOOGSTE_BEDRAG ? bedrag : null;
}

const opmaak = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });

/** "€ 1.448,05"; de spatie na het euroteken breekt niet af. */
export const toonBedrag = (centen: number): string => opmaak.format(centen / 100);
