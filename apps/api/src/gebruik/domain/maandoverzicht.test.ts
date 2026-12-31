import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { FORMULIEREN, SCHERMEN } from './gebruik.js';
import { maandVan, perMaand, type Weekteller } from './maandoverzicht.js';

// R-087: van tellers per week naar aantallen per maand.
const teller = (week: string, soort: Weekteller['soort'], onderwerp: string, aantal: number, bij = ''): Weekteller => ({
  week: kalenderdatum(week),
  soort,
  onderwerp,
  bij,
  aantal,
});

describe('het gebruik per maand', () => {
  it('GC-304: wat er in december werd geopend, begonnen en opgeslagen, en waar het stopte', () => {
    const [december, november] = perMaand([
      teller('2026-11-23', 'begonnen', 'besluit', 9),
      teller('2026-11-30', 'geopend', '/meldingen/:id/besluit', 14),
      teller('2026-11-30', 'begonnen', 'besluit', 6),
      teller('2026-12-21', 'begonnen', 'besluit', 4),
      teller('2026-12-21', 'opgeslagen', 'besluit', 7),
      teller('2026-12-07', 'gestopt', 'besluit', 1, 'einddatum'),
      teller('2026-12-14', 'gestopt', 'besluit', 2, 'motivering'),
      teller('2026-12-14', 'tegengehouden', 'besluit', 3, 'motivering te lang'),
      teller('2026-12-14', 'tegengehouden', 'besluit', 1, 'niet compleet'),
    ]);

    expect(december?.maand).toBe('2026-12');
    expect(december?.formulieren.find((f) => f.formulier === 'besluit')).toEqual({
      rol: 'consulent',
      formulier: 'besluit',
      begonnen: 10,
      opgeslagen: 7,
      nietOpgeslagen: 3,
      stoptBij: 'motivering',
      tegengehoudenDoor: 'motivering te lang',
    });
    const geopend = (scherm: string) => december?.schermen.find((s) => s.scherm === scherm)?.geopend;
    expect([geopend('/meldingen/:id/besluit'), geopend('/meldingen/:id/documenten')]).toEqual([14, 0]);
    expect([november?.maand, november?.formulieren.find((f) => f.formulier === 'besluit')?.begonnen]).toEqual([
      '2026-11',
      9,
    ]);
  });

  it('elk scherm en elk formulier staat erin, ook met nul', () => {
    const [maand] = perMaand([teller('2026-12-07', 'geopend', '/', 1)]);
    expect(maand?.schermen.map((s) => s.scherm)).toEqual(Object.values(SCHERMEN).flat());
    expect(maand?.formulieren.map((f) => f.formulier)).toEqual(Object.keys(FORMULIEREN));
    expect(
      maand?.formulieren.every((f) => f.begonnen === 0 && f.stoptBij === null && f.tegengehoudenDoor === null),
    ).toBe(true);
  });

  it('een week telt bij de maand van haar donderdag', () => {
    expect(maandVan(kalenderdatum('2026-12-28'))).toBe('2026-12');
    expect(maandVan(kalenderdatum('2026-11-30'))).toBe('2026-12');
    expect(maandVan(kalenderdatum('2027-06-28'))).toBe('2027-07');
  });

  it('begonnen in de ene maand en opgeslagen in de andere geeft nooit minder dan nul', () => {
    const [maand] = perMaand([teller('2026-12-07', 'opgeslagen', 'verslag', 2)]);
    expect(maand?.formulieren.find((f) => f.formulier === 'verslag')?.nietOpgeslagen).toBe(0);
  });

  it('bij gelijke aantallen de eerste op alfabet; zonder tellers geen maanden', () => {
    const [maand] = perMaand([
      teller('2026-12-07', 'gestopt', 'verslag', 2, 'reden'),
      teller('2026-12-07', 'gestopt', 'verslag', 2, 'inhoud'),
    ]);
    expect(maand?.formulieren.find((f) => f.formulier === 'verslag')?.stoptBij).toBe('inhoud');
    expect(perMaand([])).toEqual([]);
  });
});
