import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsSluiting } from '../../zaakeinde/domain/sluiten.js';
import {
  bevestigJeugddoorsturing,
  bevestigJeugdsluiting,
  JEUGDDOORSTUURBEVESTIGING_VELDEN,
  JEUGDSLUITBEVESTIGING_VELDEN,
  JEUGDSLUITREDENEN,
  kanaalBijEinde,
  redenNietDoorsturen,
} from './zaakeinde.js';

// R-095 en R-096 Een aanvraag jeugdhulp doorsturen of sluiten zonder besluit (docs/context/jeugd/regels.md; ADR-0055). Synthetisch.
const OVER = { aanvraagdatum: kalenderdatum('2027-02-08'), voorziening: 'jeugdhulp ambulant', kind: 'Kai' };
const DOORSTURING = {
  soort: 'andere gemeente',
  naar: 'Heuvelstad',
  doorgestuurdOp: kalenderdatum('2027-02-10'),
  reden: 'Kai woont nu in Heuvelstad.',
} as const;

describe('R-095 doorsturen', () => {
  it('naar een andere gemeente kan alleen als de woonplaats daar is vastgelegd; naar een instantie altijd', () => {
    expect(redenNietDoorsturen('andere gemeente', undefined)).toBe('woonplaats niet in een andere gemeente');
    expect(redenNietDoorsturen('andere gemeente', 'in deze gemeente')).toBe('woonplaats niet in een andere gemeente');
    expect(redenNietDoorsturen('andere gemeente', 'in een andere gemeente')).toBeNull();
    expect(redenNietDoorsturen('andere instantie', undefined)).toBeNull();
  });

  it('de bevestiging noemt voor wie, naar wie, wanneer en waarom, en zegt niets over bezwaar', () => {
    const bevestiging = bevestigJeugddoorsturing(DOORSTURING, OVER, kalenderdatum('2027-02-11'));
    expect(Object.keys(bevestiging).sort()).toEqual([...JEUGDDOORSTUURBEVESTIGING_VELDEN].sort());
    expect(bevestiging).toMatchObject({ ...OVER, ...DOORSTURING, dagtekening: '2027-02-11' });
    expect(bevestiging.gevolg).toContain('alleen uw aanvraag');
    expect(bevestiging.gevolg).toContain('geen besluit');
    expect(JSON.stringify(bevestiging)).not.toMatch(/bezwaar/i);
  });
});

describe('R-096 sluiten zonder besluit', () => {
  const feiten = {
    heeftAanvraag: true,
    ontvangenOp: OVER.aanvraagdatum,
    laatsteVerslagOp: null,
    vandaag: kalenderdatum('2027-02-17'),
    andereZaakLooptDoor: true,
  };

  it('er zijn twee redenen', () => {
    expect(JEUGDSLUITREDENEN).toEqual(['dubbel', 'overleden']);
    expect(toetsSluiting({ reden: 'overleden' }, feiten)).toMatchObject({ geldig: true });
    expect(toetsSluiting({ reden: 'geen aanvraag gedaan' }, feiten)).toEqual({
      geldig: false,
      fout: 'er is een aanvraag',
    });
  });

  it('R-040: het nummer van de andere zaak staat er alleen in als de ouder die zelf aanvroeg', () => {
    const dag = kalenderdatum('2027-02-17');
    const zelf = bevestigJeugdsluiting({ geslotenOp: dag, andereZaak: '2027-000002' }, OVER);
    const ander = bevestigJeugdsluiting({ geslotenOp: dag, andereZaak: null }, OVER);
    for (const bevestiging of [zelf, ander]) {
      expect(Object.keys(bevestiging).sort()).toEqual([...JEUGDSLUITBEVESTIGING_VELDEN].sort());
      expect(bevestiging).toMatchObject({ ...OVER, geslotenOp: dag, dagtekening: dag });
      expect(bevestiging.gevolg).toContain('geen besluit');
      expect(bevestiging.daarna).toContain('weer openen');
      expect(JSON.stringify(bevestiging)).not.toMatch(/bezwaar|andere ouder/i);
    }
    expect(zelf.reden).toContain('2027-000002');
    expect(ander.reden).not.toMatch(/\d{4}-\d{6}/);
  });
});

describe('hoe de ouder het hoort', () => {
  it.each([
    ['bevoegd', true, 10, 'portaal'],
    ['bevoegd', false, 10, 'post'],
    ['bevoegd', true, 12, 'post'],
    ['niet bevoegd', true, 10, null],
  ] as const)('%s, instemming %s, leeftijd %s: %s', (uitkomst, instemming, leeftijd, kanaal) => {
    expect(kanaalBijEinde(uitkomst, { instemming, leeftijd })).toBe(kanaal);
  });
});
