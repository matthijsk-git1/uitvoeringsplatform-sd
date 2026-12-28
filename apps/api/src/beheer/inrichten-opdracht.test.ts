import { describe, expect, it } from 'vitest';
import type { Inrichtverslag } from './application/inrichten.js';
import { leesOpdracht, verslagregels } from './inrichten-opdracht.js';

// R-050: de opdracht en het verslag van het commando `inrichten` (AUD-050).

describe('de opdracht', () => {
  it('een gemeente en een bestand; alleen met --voer-uit verandert er iets', () => {
    expect(leesOpdracht(['polderveen', 'p.json'])).toEqual({
      gemeente: 'polderveen',
      bestand: 'p.json',
      voerUit: false,
      ookVanDeGemeente: false,
    });
    expect(leesOpdracht(['polderveen', 'p.json', '--voer-uit'])).toMatchObject({ voerUit: true });
    expect(leesOpdracht(['--ook-wat-de-gemeente-beheert', 'polderveen', 'p.json', '--voer-uit'])).toMatchObject({
      voerUit: true,
      ookVanDeGemeente: true,
    });
  });

  it.each([
    [[]],
    [['polderveen']],
    [['polderveen', 'p.json', 'q.json']],
    [['polderveen', 'p.json', '--voeruit']],
    [['polderveen', 'p.json', '--voer-uit', '--voer-uit']],
  ])('%j is geen opdracht', (argumenten) => {
    expect(leesOpdracht(argumenten)).toBeUndefined();
  });
});

describe('het verslag', () => {
  const VERSLAG: Inrichtverslag = {
    uitgevoerd: false,
    wijzigingen: [
      {
        soort: 'toevoegen',
        tabel: 'bewaarcategorie',
        object: '8.1.1',
        waarden: { nummer: '8.1.1', bewaartermijn_jaren: 15 },
        was: {},
        sleutel: {},
      },
      {
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        object: 'gemeente_instelling',
        waarden: { toets: 'nooit', melden_namens_ander: true, jeugdteam: null },
        was: { toets: 'altijd', melden_namens_ander: false, jeugdteam: 'jeugd' },
        sleutel: {},
      },
    ],
    ongewijzigd: 3,
    blijft: [{ tabel: 'aanbieder', object: 'aanbieder-oud' }],
    vanDeGemeente: [
      {
        tabel: 'ondertekening',
        object: 'wmo',
        nu: { functie: 'manager Wmo' },
        bestand: { functie: 'teammanager Wmo' },
      },
    ],
    fouten: [],
  };

  it('een proef zegt wat er zou veranderen', () => {
    expect(verslagregels(VERSLAG)).toEqual([
      'proef: er verandert niets; met --voer-uit wel',
      'zou toevoegen bewaarcategorie 8.1.1: nummer "8.1.1", bewaartermijn_jaren 15',
      'zou wijzigen gemeente_instelling gemeente_instelling: toets van "altijd" naar "nooit", melden_namens_ander van nee naar ja, jeugdteam van "jeugd" naar leeg',
      'staat niet in het bestand en blijft staan: aanbieder aanbieder-oud',
      'beheert de gemeente zelf en blijft staan: ondertekening wmo: functie "manager Wmo", in het bestand "teammanager Wmo"',
      'klaar: zou toevoegen 1, zou wijzigen 1, ongewijzigd 3, niet in het bestand 1, van de gemeente zelf 1',
    ]);
  });

  it('na --voer-uit wat er veranderd is', () => {
    const regels = verslagregels({ ...VERSLAG, uitgevoerd: true });
    expect(regels[0]).toBe('toegevoegd bewaarcategorie 8.1.1: nummer "8.1.1", bewaartermijn_jaren 15');
    expect(regels.at(-1)).toBe(
      'klaar: toegevoegd 1, gewijzigd 1, ongewijzigd 3, niet in het bestand 1, van de gemeente zelf 1',
    );
  });

  it('bij een fout alleen de fouten', () => {
    expect(
      verslagregels({ ...VERSLAG, fouten: ['team x is van jeugd; het domein van een team verandert nooit'] }),
    ).toEqual([
      'fout: team x is van jeugd; het domein van een team verandert nooit',
      'er is niets veranderd: dit kan niet met wat er al staat',
    ]);
  });
});
