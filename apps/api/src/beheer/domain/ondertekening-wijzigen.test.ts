import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Ondertekeningsrij } from '../../ondertekening/domain/ondertekening.js';
import { magIngaan, magIntrekken, ONDERTEKENING_MAX, toetsOndertekening } from './ondertekening-wijzigen.js';

// R-074: wat de beheerder mag vastleggen (ADR-0052). Synthetisch.

const VANDAAG = kalenderdatum('2027-02-15');
const NU = { functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2026' };
const LATER = { functie: 'afdelingsmanager Zorg', mandaatbesluit: 'Mandaatbesluit 2027' };
const rij = (volgnummer: number, geldtVan: string, wie: typeof NU): Ondertekeningsrij => ({
  volgnummer,
  geldtVan: kalenderdatum(geldtVan),
  ...wie,
  ingetrokken: false,
});
const RIJEN = [rij(1, '2027-01-04', NU), rij(2, '2027-03-01', LATER)];

describe('de functie en het mandaatbesluit', () => {
  it('allebei verplicht, zonder spaties eromheen', () => {
    expect(toetsOndertekening({ functie: ' teammanager Wmo ', mandaatbesluit: 'Mandaatbesluit 2026\n' })).toEqual({
      geldig: true,
      ondertekening: NU,
    });
  });

  it.each([
    ['een lege functie', { ...NU, functie: '  ' }, 'functie ongeldig'],
    ['een te lange functie', { ...NU, functie: 'x'.repeat(ONDERTEKENING_MAX + 1) }, 'functie ongeldig'],
    ['een leeg mandaatbesluit', { ...NU, mandaatbesluit: '' }, 'mandaatbesluit ongeldig'],
    [
      'een te lang mandaatbesluit',
      { ...NU, mandaatbesluit: 'x'.repeat(ONDERTEKENING_MAX + 1) },
      'mandaatbesluit ongeldig',
    ],
  ])('%s: %o wordt %s', (_omschrijving, invoer, fout) => {
    expect(toetsOndertekening(invoer)).toEqual({ geldig: false, fout });
  });

  it('precies de langste lengte kan', () => {
    const langst = 'x'.repeat(ONDERTEKENING_MAX);
    expect(toetsOndertekening({ functie: langst, mandaatbesluit: langst }).geldig).toBe(true);
  });
});

describe('de ingangsdag', () => {
  it.each([
    ['gisteren', '2027-02-14', LATER, 'dag in het verleden'],
    ['vandaag', '2027-02-15', LATER, null],
    ['hetzelfde als nu, vandaag', '2027-02-15', NU, 'niets veranderd'],
    ['hetzelfde als wat er al gepland staat', '2027-03-01', LATER, 'niets veranderd'],
    ['na een geplande wijziging terug naar nu', '2027-04-01', NU, null],
    ['in plaats van wat er gepland staat', '2027-03-01', NU, null],
  ])('%s', (_omschrijving, dag, nieuw, fout) => {
    expect(magIngaan(RIJEN, nieuw, kalenderdatum(dag), VANDAAG)).toBe(fout);
  });

  it('intrekken kan alleen wat nog moet ingaan', () => {
    expect(magIntrekken(RIJEN, kalenderdatum('2027-03-01'), VANDAAG)).toBeNull();
    expect(magIntrekken(RIJEN, kalenderdatum('2027-03-02'), VANDAAG)).toBe('geen geplande wijziging');
    // Op de ingangsdag zelf is het te laat: er kan al een besluit mee zijn vastgesteld.
    expect(magIntrekken(RIJEN, kalenderdatum('2027-03-01'), kalenderdatum('2027-03-01'))).toBe(
      'geen geplande wijziging',
    );
  });
});
