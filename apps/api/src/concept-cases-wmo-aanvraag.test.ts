import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eersteWerkdagVanaf, geenWerkdagVolgensAtw } from './wmo-melding/domain/feestdagen.js';
import { kalenderdatum, type Kalenderdatum, plusDagen, weekdag } from './wmo-melding/domain/kalenderdatum.js';
import { meldingsdatumUit } from './wmo-melding/domain/meldingsdatum.js';

// De concept-cases voor stap 8 en 9 (docs/context/wmo-aanvraag/wacht-op-plan/, plan-stap-8-en-9.md stap A3)
// noemen datums die uit R-026 (de beslistermijn) en R-032 (de retourtermijn) volgen. Die regels zijn nog niet
// gebouwd. Deze test rekent de datums na met wat er al is: de feestdagentabel en de verschuiving van R-001
// (B-006, Atw art. 1). Zo staat er geen verkeerde datum in een concept dat Matthijs goedkeurt. Bij de bouw van
// R-026 (stap B2) en R-032 (stap C5) nemen de tests met het GC-nummer het over en kan dit bestand weg.
const map = new URL('../../../docs/context/wmo-aanvraag/wacht-op-plan/', import.meta.url);
const bestanden = readdirSync(map).filter((naam) => /^V-[EK]\d+-.*\.md$/.test(naam));
const tekst = (nummer: string): string => {
  const naam = bestanden.find((b) => b.startsWith(`${nummer}-`));
  if (naam === undefined) throw new Error(`geen concept ${nummer}`);
  return readFileSync(new URL(naam, map), 'utf8').replace(/\s+/g, ' ');
};

/** R-026: de aanvraagdatum is dag 0, het einde dag 14, verschoven volgens Atw art. 1. */
const eindeBeslistermijn = (aanvraagdatum: string): Kalenderdatum =>
  eersteWerkdagVanaf(plusDagen(kalenderdatum(aanvraagdatum), 14));

/** R-032: maandag tot en met vrijdag, zonder de feestdagen uit de tabel. */
function werkdagNa(datum: Kalenderdatum): Kalenderdatum {
  let dag = plusDagen(datum, 1);
  while (geenWerkdagVolgensAtw(dag) !== null) dag = plusDagen(dag, 1);
  return dag;
}
/** R-032: tot en met de derde werkdag na de dag van verzenden, en de werkdag daarna voor de taak. */
function retourtermijn(verzonden: string): { totEnMet: Kalenderdatum; taakOp: Kalenderdatum } {
  const totEnMet = werkdagNa(werkdagNa(werkdagNa(kalenderdatum(verzonden))));
  return { totEnMet, taakOp: werkdagNa(totEnMet) };
}

describe('de datums in de concept-cases van wmo-aanvraag', () => {
  it('alle 42 concepten zijn er', () => {
    expect(bestanden.filter((b) => b.startsWith('V-E'))).toHaveLength(29);
    expect(bestanden.filter((b) => b.startsWith('V-K'))).toHaveLength(13);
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
    ['V-E1', '2027-02-08', '2027-02-22'],
    ['V-E2', '2027-02-13', '2027-03-01'],
    ['V-E4', '2027-02-23', '2027-03-09'],
    ['V-E5', '2027-02-08', '2027-02-22'],
    ['V-E9', '2027-02-08', '2027-02-22'],
    ['V-E10', '2027-02-14', '2027-03-01'],
    ['V-E11', '2026-12-11', '2026-12-28'],
    ['V-E11', '2026-12-18', '2027-01-04'],
    ['V-E12', '2027-03-12', '2027-03-30'],
    ['V-E12', '2027-04-21', '2027-05-10'],
    ['V-E29', '2027-03-08', '2027-03-22'],
  ])('%s: een aanvraag op %s eindigt op %s (R-026)', (nummer, aanvraagdatum, einde) => {
    expect(eindeBeslistermijn(aanvraagdatum)).toBe(einde);
    expect(tekst(nummer)).toContain(aanvraagdatum);
    expect(tekst(nummer)).toContain(einde);
  });

  it('V-E2: 00:20 Nederlandse tijd op zaterdag is in UTC nog vrijdag, en de dag in Nederland telt', () => {
    expect(meldingsdatumUit('2027-02-12T23:20:00Z')).toBe('2027-02-13');
    expect(eindeBeslistermijn('2027-02-12')).toBe('2027-02-26');
    expect(tekst('V-E2')).toContain('2027-02-26');
  });

  it.each([
    ['2027-02-16', 6, '`ruim`'],
    ['2027-02-17', 5, '`let op`'],
    ['2027-02-21', 1, '`let op`'],
    ['2027-02-22', 0, '`vandaag`'],
    ['2027-02-23', -1, '`verstreken`'],
  ])('V-E13: op %s resteren %i dagen: %s (R-027)', (peildatum, dagen, status) => {
    const einde = eindeBeslistermijn('2027-02-08');
    expect(plusDagen(kalenderdatum(peildatum), dagen)).toBe(einde);
    const verwacht = dagen > 5 ? '`ruim`' : dagen >= 1 ? '`let op`' : dagen === 0 ? '`vandaag`' : '`verstreken`';
    expect(verwacht).toBe(status);
    expect(tekst('V-E13')).toMatch(new RegExp(`${peildatum} \\(\\w+\\): ${status} \\(${dagen} dag(en)? resterend\\)`));
  });

  it('V-E14: de resterende dagen op 2027-02-09', () => {
    expect(plusDagen(kalenderdatum('2027-02-09'), 13)).toBe(eindeBeslistermijn('2027-02-08'));
    expect(eersteWerkdagVanaf(plusDagen(kalenderdatum('2027-01-18'), 42))).toBe('2027-03-01');
    expect(plusDagen(kalenderdatum('2027-02-09'), 20)).toBe('2027-03-01');
  });

  it('de basis van de cases: de onderzoekstermijn van een melding op 2027-01-11', () => {
    expect(eersteWerkdagVanaf(plusDagen(kalenderdatum('2027-01-11'), 42))).toBe('2027-02-22');
  });

  it('V-E23: zes weken na de dag na bekendmaking op 2027-02-15, met de Atw [A]', () => {
    expect(plusDagen(kalenderdatum('2027-02-15'), 42)).toBe('2027-03-29');
    expect(eersteWerkdagVanaf(kalenderdatum('2027-03-29'))).toBe('2027-03-30');
    expect(tekst('V-E23')).toContain('2027-03-30 (dinsdag)');
  });

  it.each([
    ['V-K5', '2027-02-22', '2027-02-25', '2027-02-26'],
    ['V-K5', '2027-02-25', '2027-03-02', '2027-03-03'],
    ['V-K5', '2027-03-25', '2027-04-01', '2027-04-02'],
    ['V-K6', '2027-02-15', '2027-02-18', '2027-02-19'],
  ])('%s: verzonden op %s, retourtermijn tot en met %s, taak op %s (R-032)', (nummer, verzonden, totEnMet, taakOp) => {
    expect(retourtermijn(verzonden)).toEqual({ totEnMet, taakOp });
    expect(tekst(nummer)).toContain(totEnMet);
    expect(tekst(nummer)).toContain(taakOp);
  });
});
