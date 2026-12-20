import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kalenderdatum, weekdag } from './wmo-melding/domain/kalenderdatum.js';

// De concept-cases voor stap 10 (docs/context/archief/wacht-op-plan/, plan-stap-10.md stap A3) noemen datums die
// uit R-034 volgen: de vroegste dag van vernietigen is dezelfde dag en maand, vijftien jaar na de laatste
// wijziging. Die regel is nog niet gebouwd. Deze test rekent de datums na, zodat er geen verkeerde datum in een
// concept staat dat Matthijs goedkeurt. Bij de bouw van R-034 (fase B) nemen de tests met het GC-nummer het over
// en kan dit bestand weg.
const map = new URL('../../../docs/context/archief/wacht-op-plan/', import.meta.url);
const bestanden = readdirSync(map).filter((naam) => /^V-[BV]\d+-.*\.md$/.test(naam));
const tekst = (nummer: string): string => {
  const naam = bestanden.find((b) => b.startsWith(`${nummer}-`));
  if (naam === undefined) throw new Error(`geen concept ${nummer}`);
  return readFileSync(new URL(naam, map), 'utf8').replace(/\s+/g, ' ');
};

/** R-034 (voorstel): dezelfde dag en maand vijftien jaar later; 29 februari wordt 1 maart als die dag er niet is. */
function vroegsteDag(laatsteWijziging: string): string {
  const [jaar, maand, dag] = laatsteWijziging.split('-').map(Number) as [number, number, number];
  const later = new Date(Date.UTC(jaar + 15, maand - 1, dag));
  return later.toISOString().slice(0, 10);
}

describe('de datums in de concept-cases van archief', () => {
  it('alle 20 concepten zijn er', () => {
    expect(bestanden.filter((b) => b.startsWith('V-B'))).toHaveLength(8);
    expect(bestanden.filter((b) => b.startsWith('V-V'))).toHaveLength(12);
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
    ['V-B1', '2027-02-15', '2042-02-15'],
    ['V-B2', '2027-02-22', '2042-02-22'],
    ['V-B3', '2027-02-15', '2042-02-15'],
    ['V-B4', '2028-02-29', '2043-03-01'],
    ['V-B6', '2027-02-15', '2042-02-15'],
    ['V-V1', '2027-02-15', '2042-02-15'],
    ['V-V6', '2042-02-18', '2057-02-18'],
    ['V-V7', '2027-02-15', '2042-02-15'],
  ])('%s: laatste wijziging %s geeft de vroegste dag %s', (nummer, laatsteWijziging, verwacht) => {
    expect(vroegsteDag(laatsteWijziging)).toBe(verwacht);
    expect(tekst(nummer)).toContain(laatsteWijziging);
    expect(tekst(nummer)).toContain(verwacht);
  });
});
