import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { regelversie } from '../../wmo-melding/domain/verdeelregel.testhulp.js';
import { magKeuzeIntrekken, magKiezen, verdeelgevolgen } from './verdeelregel-wijzigen.js';

// R-076 Wat de beheerder aan een verdeelregel mag wijzigen, en wat dat doet. Synthetisch.
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');
const APRIL = kalenderdatum('2027-04-01');
const versies = [regelversie(1, 'wijk', null), regelversie(2, 'caseload', '2027-03-01')];

describe('een keuze vastleggen (R-076)', () => {
  it.each([
    ['vandaag van op wijk naar niet automatisch', 'geen', '2027-02-15', null],
    ['een andere keuze op een dag waar al iets gepland staat', 'geen', '2027-03-01', null],
    ['wat er op die dag al zou gelden', 'caseload', '2027-04-01', 'niets veranderd'],
    ['gisteren', 'geen', '2027-02-14', 'dag in het verleden'],
  ] as const)('%s', (_wat, keuze, dag, fout) => {
    expect(magKiezen(versies, 2, keuze, kalenderdatum(dag), VANDAAG)).toBe(fout);
  });

  it('een team zonder regel verdeelt al niet automatisch', () => {
    expect(magKiezen([], 0, 'geen', VANDAAG, VANDAAG)).toBe('niets veranderd');
    expect(magKiezen([], 0, 'caseload', VANDAAG, VANDAAG)).toBeNull();
  });

  it('wie een oudere stand zag, overschrijft niets, ook niet als de invoer verder fout is', () => {
    for (const gezien of [0, 1, 3]) {
      expect(magKiezen(versies, gezien, 'geen', kalenderdatum('2027-02-14'), VANDAAG)).toBe('intussen gewijzigd');
      expect(magKeuzeIntrekken(versies, gezien, MAART, VANDAAG)).toBe('intussen gewijzigd');
    }
  });
});

describe('een geplande keuze intrekken (R-076)', () => {
  it('kan tot de ingangsdag, en alleen wat er gepland staat', () => {
    expect(magKeuzeIntrekken(versies, 2, MAART, VANDAAG)).toBeNull();
    expect(magKeuzeIntrekken(versies, 2, MAART, MAART)).toBe('geen geplande wijziging');
    expect(magKeuzeIntrekken(versies, 2, APRIL, VANDAAG)).toBe('geen geplande wijziging');
    const ingetrokken = [...versies, regelversie(3, 'geen', '2027-03-01', true)];
    expect(magKeuzeIntrekken(ingetrokken, 3, MAART, VANDAAG)).toBe('geen geplande wijziging');
  });
});

describe('de gevolgen vooraf (R-076)', () => {
  const bezetting = { doenMee: 2, afwezig: 1, nooitIngelogd: 1 };
  const onverdeeld = { teVerdelen: 3, voorTeamleider: 1 };

  it('op aantal zaken: de bezetting, en wat er een consulent krijgt', () => {
    expect(verdeelgevolgen('caseload', bezetting, onverdeeld)).toEqual({
      consulenten: bezetting,
      meldingen: { krijgenConsulent: 3, blijvenLiggen: 1 },
    });
  });

  it('doet er niemand mee, dan blijft alles liggen', () => {
    const niemand = { doenMee: 0, afwezig: 2, nooitIngelogd: 0 };
    expect(verdeelgevolgen('caseload', niemand, onverdeeld)).toEqual({
      consulenten: niemand,
      meldingen: { krijgenConsulent: 0, blijvenLiggen: 4 },
    });
  });

  it('niet automatisch: alles blijft liggen, en de bezetting doet er niet toe', () => {
    expect(verdeelgevolgen('geen', bezetting, onverdeeld)).toEqual({
      consulenten: null,
      meldingen: { krijgenConsulent: 0, blijvenLiggen: 4 },
    });
  });
});
