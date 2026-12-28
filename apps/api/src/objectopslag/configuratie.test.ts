import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import {
  bucketVan,
  inkomensbucketVan,
  leesInkomensopslagConfiguratie,
  leesObjectopslagBeheer,
  leesObjectopslagConfiguratie,
  leesObjectopslagRegister,
  registerbucketVan,
} from './configuratie.js';

const namen = ['vlietdorp', 'nieuw_dorp'];
const gemeenten = namen.map((n) => parseGemeente(n, namen));
const omgeving = {
  OBJECTOPSLAG_URL: 'https://objectopslag:8443',
  OBJECTOPSLAG_APP_VLIETDORP_PASSWORD: 'abc123',
  OBJECTOPSLAG_APP_NIEUW_DORP_PASSWORD: 'def456',
  OBJECTOPSLAG_BEHEER_PASSWORD: 'ghi789',
};

describe('configuratie van de objectopslag (ADR-0030)', () => {
  it('per gemeente een eigen bucket en sleutel; een underscore wordt een streepje in de bucket', () => {
    expect(leesObjectopslagConfiguratie(omgeving, gemeenten)).toEqual({
      url: 'https://objectopslag:8443',
      gemeenten: [
        { gemeente: gemeenten[0], bucket: 'gemeente-vlietdorp', sleutel: 'app_vlietdorp', geheim: 'abc123' },
        { gemeente: gemeenten[1], bucket: 'gemeente-nieuw-dorp', sleutel: 'app_nieuw_dorp', geheim: 'def456' },
      ],
    });
    expect(bucketVan(parseGemeente('nieuw_dorp', namen))).toBe('gemeente-nieuw-dorp');
  });

  it('een ontbrekend of ongeldig geheim: de fout noemt de variabele, niet de waarde', () => {
    const zonder = { ...omgeving, OBJECTOPSLAG_APP_NIEUW_DORP_PASSWORD: 'geheim"}' };
    expect(() => leesObjectopslagConfiguratie(zonder, gemeenten)).toThrow(
      'Ongeldige of ontbrekende configuratie: OBJECTOPSLAG_APP_NIEUW_DORP_PASSWORD',
    );
    expect(() => leesObjectopslagConfiguratie(zonder, gemeenten)).not.toThrow('geheim');
  });

  it('Inkomen heeft een eigen bucket en een eigen sleutel (ADR-0050, optie 3A)', () => {
    const inkomen = {
      ...omgeving,
      OBJECTOPSLAG_INKOMEN_VLIETDORP_PASSWORD: 'mno345',
      OBJECTOPSLAG_INKOMEN_NIEUW_DORP_PASSWORD: 'pqr678',
    };
    expect(leesInkomensopslagConfiguratie(inkomen, gemeenten).gemeenten).toEqual([
      { gemeente: gemeenten[0], bucket: 'gemeente-vlietdorp-inkomen', sleutel: 'inkomen_vlietdorp', geheim: 'mno345' },
      {
        gemeente: gemeenten[1],
        bucket: 'gemeente-nieuw-dorp-inkomen',
        sleutel: 'inkomen_nieuw_dorp',
        geheim: 'pqr678',
      },
    ]);
    // De gewone sleutel telt hier niet.
    expect(() => leesInkomensopslagConfiguratie(omgeving, gemeenten)).toThrow(
      'OBJECTOPSLAG_INKOMEN_VLIETDORP_PASSWORD, OBJECTOPSLAG_INKOMEN_NIEUW_DORP_PASSWORD',
    );
  });

  it('weigert een gemeente waarvan de gewone bucket die van Inkomen van een ander zou zijn', () => {
    const twee = ['vlietdorp', 'vlietdorp_inkomen'];
    const samen = twee.map((n) => parseGemeente(n, twee));
    const inkomen = {
      ...omgeving,
      OBJECTOPSLAG_INKOMEN_VLIETDORP_PASSWORD: 'a',
      OBJECTOPSLAG_INKOMEN_VLIETDORP_INKOMEN_PASSWORD: 'b',
    };
    expect(bucketVan(samen[1]!)).toBe(inkomensbucketVan(samen[0]!));
    expect(() => leesInkomensopslagConfiguratie(inkomen, samen)).toThrow(/van vlietdorp is ook die van een andere/);
  });

  it('alleen http of https als adres', () => {
    expect(() => leesObjectopslagConfiguratie({ ...omgeving, OBJECTOPSLAG_URL: 'ftp://x' }, gemeenten)).toThrow(
      'OBJECTOPSLAG_URL',
    );
  });

  it('de sleutel beheer staat apart, voor de migratie', () => {
    expect(leesObjectopslagBeheer(omgeving)).toEqual({
      url: 'https://objectopslag:8443',
      sleutel: 'beheer',
      geheim: 'ghi789',
    });
    expect(() => leesObjectopslagBeheer({ OBJECTOPSLAG_URL: 'http://x' })).toThrow('OBJECTOPSLAG_BEHEER_PASSWORD');
  });

  it('de sleutel van het vernietigingsregister staat apart, voor het herstel, met een eigen bucket (AUD-038)', () => {
    expect(leesObjectopslagRegister({ ...omgeving, OBJECTOPSLAG_REGISTER_PASSWORD: 'jkl012' })).toEqual({
      url: 'https://objectopslag:8443',
      sleutel: 'register',
      geheim: 'jkl012',
    });
    expect(() => leesObjectopslagRegister(omgeving)).toThrow('OBJECTOPSLAG_REGISTER_PASSWORD');
    expect(registerbucketVan(parseGemeente('nieuw_dorp', namen))).toBe('register-nieuw-dorp');
  });
});
