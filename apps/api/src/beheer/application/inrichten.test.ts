import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { type Inrichtingsbestand, rijenUit, type Stand, type Wijziging } from '../domain/inrichtingsbestand.js';
import { Inrichten, type Inrichtopslag } from './inrichten.js';
import { leesInrichtingsbestand } from '../adapters/bestand/inrichtingsbestand-lezen.js';

// R-050: het inrichten zelf (AUD-050). De database erbij staat in `scripts/ci/test-inrichten.sh`.

const NU = () => '2027-02-15T10:00:00.000Z';
const polderveen = parseGemeente('polderveen', ['polderveen', 'vlietdorp']);
const vlietdorp = parseGemeente('vlietdorp', ['polderveen', 'vlietdorp']);
const gelezen = leesInrichtingsbestand(
  readFileSync(new URL('../../../../../infra/inrichting/polderveen.json', import.meta.url), 'utf8'),
  'polderveen',
);
if ('fouten' in gelezen) throw new Error('het voorbeeld klopt niet');
const BESTAND: Inrichtingsbestand = gelezen.bestand;

class Geheugen implements Inrichtopslag {
  readonly gevraagd: { gemeente: string; alleenLezen: boolean }[] = [];
  readonly geschreven: Wijziging[] = [];
  constructor(private readonly nu: Stand) {}
  transactie: Inrichtopslag['transactie'] = (gemeente, alleenLezen, werk) => {
    this.gevraagd.push({ gemeente, alleenLezen });
    return werk({
      stand: () => Promise.resolve(this.nu),
      schrijf: (wijzigingen) => {
        this.geschreven.push(...wijzigingen);
        return Promise.resolve();
      },
    });
  };
}
const zonderAanbieder = (): Stand => ({
  rijen: { ...rijenUit(BESTAND), aanbieder: [] },
  producten: [],
  verdeelregels: [],
  wijkteams: [],
  signaalgrenzen: [],
  controles: [],
  parameters: [],
  ondertekeningen: [],
});

describe('een gemeente inrichten (R-050, AUD-050)', () => {
  it('een proef schrijft niets, en vraagt een transactie die alleen leest', async () => {
    const opslag = new Geheugen(zonderAanbieder());
    const verslag = await new Inrichten(opslag, NU).ronde(polderveen, BESTAND, false);
    expect(verslag.uitgevoerd).toBe(false);
    expect(verslag.wijzigingen).not.toEqual([]);
    expect(opslag.geschreven).toEqual([]);
    expect(opslag.gevraagd).toEqual([{ gemeente: 'polderveen', alleenLezen: true }]);
  });

  it('met voerUit precies de wijzigingen uit het verslag', async () => {
    const opslag = new Geheugen(zonderAanbieder());
    const verslag = await new Inrichten(opslag, NU).ronde(polderveen, BESTAND, true);
    expect(verslag.uitgevoerd).toBe(true);
    expect(opslag.geschreven).toEqual(verslag.wijzigingen);
    expect(opslag.gevraagd).toEqual([{ gemeente: 'polderveen', alleenLezen: false }]);
  });

  it('kan één onderdeel niet, dan gebeurt er niets', async () => {
    const stand = zonderAanbieder();
    const team = stand.rijen.team.map((rij) => (rij['id'] === 'standaard' ? { ...rij, domein: 'jeugd' } : rij));
    const opslag = new Geheugen({ ...stand, rijen: { ...stand.rijen, team } });
    const verslag = await new Inrichten(opslag, NU).ronde(polderveen, BESTAND, true);
    expect(verslag).toMatchObject({
      uitgevoerd: false,
      fouten: [expect.stringContaining('team standaard is van jeugd')],
    });
    expect(opslag.geschreven).toEqual([]);
  });

  it('het bestand van een andere gemeente gaat nooit naar de database', () => {
    const opslag = new Geheugen(zonderAanbieder());
    expect(() => new Inrichten(opslag, NU).ronde(vlietdorp, BESTAND, true)).toThrow('andere gemeente');
    expect(opslag.gevraagd).toEqual([]);
  });
});
