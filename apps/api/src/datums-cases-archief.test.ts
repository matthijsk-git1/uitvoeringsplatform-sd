import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kalenderdatum, weekdag } from './wmo-melding/domain/kalenderdatum.js';

// De cases van stap 10, GC-172 tot en met GC-191 (plan-stap-10.md stap A3), noemen datums met een weekdag, en datums
// die uit R-034 volgen: de vroegste dag van vernietigen is dezelfde dag en maand, vijftien jaar na de laatste
// wijziging. Deze test rekent ze na, onafhankelijk van de code; de dekkingstest kijkt alleen of de test van een case
// de datums noemt. De cases staan in wacht-op-plan/ tot Matthijs ze goedkeurt, daarna in golden-cases/.
const archief = new URL('../../../docs/context/archief/', import.meta.url);
const map = [new URL('golden-cases/', archief), new URL('wacht-op-plan/', archief)].find((m) => existsSync(m));
if (map === undefined) throw new Error('geen map met de cases van archief');
const bestanden = readdirSync(map).filter((naam) => /^GC-(17[2-9]|18\d|19[01])-.*\.md$/.test(naam));
const tekst = (nummer: string): string => {
  const naam = bestanden.find((b) => b.startsWith(`${nummer}-`));
  if (naam === undefined) throw new Error(`geen case ${nummer}`);
  return readFileSync(new URL(naam, map), 'utf8').replace(/\s+/g, ' ');
};

/** R-034 (voorstel): dezelfde dag en maand vijftien jaar later; 29 februari wordt 1 maart als die dag er niet is. */
function vroegsteDag(laatsteWijziging: string): string {
  const [jaar, maand, dag] = laatsteWijziging.split('-').map(Number) as [number, number, number];
  const later = new Date(Date.UTC(jaar + 15, maand - 1, dag));
  return later.toISOString().slice(0, 10);
}

describe('de datums in de cases van archief', () => {
  it('alle 20 cases zijn er', () => {
    expect(bestanden).toHaveLength(20);
  });

  it.each(bestanden)('%s: bij elke datum staat de goede weekdag', (naam) => {
    const fout = [
      ...readFileSync(new URL(naam, map), 'utf8')
        .replace(/\s+/g, ' ')
        .matchAll(/(\d{4}-\d{2}-\d{2}) \((maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/g),
    ]
      .filter((m) => weekdag(kalenderdatum(m[1] ?? '')) !== m[2])
      .map((m) => m[0]);
    expect(fout).toEqual([]);
  });

  it.each([
    ['GC-172', '2027-02-15', '2042-02-15'],
    ['GC-173', '2027-02-22', '2042-02-22'],
    ['GC-174', '2027-02-15', '2042-02-15'],
    ['GC-175', '2028-02-29', '2043-03-01'],
    ['GC-177', '2027-02-15', '2042-02-15'],
    ['GC-180', '2027-02-15', '2042-02-15'],
    ['GC-185', '2042-02-18', '2057-02-18'],
    ['GC-186', '2027-02-15', '2042-02-15'],
  ])('%s: laatste wijziging %s geeft de vroegste dag %s', (nummer, laatsteWijziging, verwacht) => {
    expect(vroegsteDag(laatsteWijziging)).toBe(verwacht);
    expect(tekst(nummer)).toContain(laatsteWijziging);
    expect(tekst(nummer)).toContain(verwacht);
  });
});
