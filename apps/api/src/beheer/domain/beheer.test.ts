import { describe, expect, it } from 'vitest';
import { WEERGAVENAAM_MAX } from '../../database/migraties/0020-medewerker.js';
import { type Lid, MEDEWERKER_ID, magLidmaatschapEindigen, magLidWorden, NAAM_MAX, toetsNaam } from './beheer.js';

// R-023 (ADR-0035). Synthetische ID's.
const leden: Lid[] = [
  { medewerker: 'm-tara', rol: 'teamleider' },
  { medewerker: 'm-fatima', rol: 'consulent' },
  { medewerker: 'm-tara', rol: 'consulent' },
];

describe('R-023 namen', () => {
  it.each([
    ['een gewone naam', 'Team Noord', 'Team Noord'],
    ['spaties eromheen gaan eraf', '  Team Zuid ', 'Team Zuid'],
    ['precies 200 tekens', 'x'.repeat(200), 'x'.repeat(200)],
  ])('%s', (_omschrijving, invoer, naam) => {
    expect(toetsNaam(invoer)).toEqual({ geldig: true, naam });
  });

  it.each([
    ['leeg', ''],
    ['alleen spaties', '   '],
    ['201 tekens', 'x'.repeat(201)],
  ])('weigert %s', (_omschrijving, invoer) => {
    expect(toetsNaam(invoer)).toEqual({ geldig: false, fout: 'naam ongeldig' });
  });

  it('de grens is die van de tabel medewerker (migratie 0020)', () => {
    expect(NAAM_MAX).toBe(WEERGAVENAAM_MAX);
  });
});

describe('BH4: de vorm van het ID van een account', () => {
  it.each(['0f8fad5b-d9cb-469f-a165-70867728950e', '00000000-0000-0000-0000-000000000000'])('%s past', (id) => {
    expect(MEDEWERKER_ID.test(id)).toBe(true);
  });

  it.each([
    '',
    'fatima',
    '0F8FAD5B-D9CB-469F-A165-70867728950E',
    '0f8fad5b-d9cb-469f-a165-70867728950',
    ' 0f8fad5b-d9cb-469f-a165-70867728950e',
  ])('%j past niet', (id) => {
    expect(MEDEWERKER_ID.test(id)).toBe(false);
  });
});

describe('R-023 lid worden', () => {
  it('een nieuwe rol in het team mag, ook voor wie al een andere rol heeft (R-022)', () => {
    expect(magLidWorden({ medewerker: 'm-fatima', rol: 'teamleider' }, leden, 'wmo')).toBeNull();
    expect(magLidWorden({ medewerker: 'm-daan', rol: 'consulent' }, leden, 'wmo')).toBeNull();
  });

  it('hetzelfde lidmaatschap nog eens: al lid', () => {
    expect(magLidWorden({ medewerker: 'm-fatima', rol: 'consulent' }, leden, 'wmo')).toBe('al lid');
  });
});

describe('R-023, BH8: een lidmaatschap beëindigen', () => {
  it('een consulent zonder open meldingen in het team: mag', () => {
    expect(magLidmaatschapEindigen({ medewerker: 'm-fatima', rol: 'consulent' }, leden, 0)).toBeNull();
  });

  it('een consulent met meldingen die niet zijn afgerond: nog werk in dit team', () => {
    expect(magLidmaatschapEindigen({ medewerker: 'm-fatima', rol: 'consulent' }, leden, 2)).toBe(
      'nog werk in dit team',
    );
  });

  it('de laatste teamleider: weigeren, ook als die ook consulent is', () => {
    expect(magLidmaatschapEindigen({ medewerker: 'm-tara', rol: 'teamleider' }, leden, 0)).toBe('laatste teamleider');
  });

  it('een teamleider naast een andere teamleider: mag; open meldingen tellen niet voor de rol teamleider', () => {
    const metTwee: Lid[] = [...leden, { medewerker: 'm-hanna', rol: 'teamleider' }];
    expect(magLidmaatschapEindigen({ medewerker: 'm-tara', rol: 'teamleider' }, metTwee, 3)).toBeNull();
  });

  it('een lidmaatschap dat er niet is: geen lid', () => {
    expect(magLidmaatschapEindigen({ medewerker: 'm-daan', rol: 'consulent' }, leden, 0)).toBe('geen lid');
    expect(magLidmaatschapEindigen({ medewerker: 'm-fatima', rol: 'teamleider' }, leden, 0)).toBe('geen lid');
  });
});
