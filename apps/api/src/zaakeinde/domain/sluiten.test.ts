import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geenAanvraagVanaf, sluitredenenBij, type Sluitfeiten, type Sluitinvoer, toetsSluiting } from './sluiten.js';

// Waarom een zaak zonder besluit dicht kan (ADR-0055). Het verslag is verstrekt op 2027-02-01; dag 42 is 2027-03-15. Synthetisch.
const FEITEN: Sluitfeiten = {
  heeftAanvraag: false,
  ontvangenOp: kalenderdatum('2027-01-11'),
  laatsteVerslagOp: kalenderdatum('2027-02-01'),
  vandaag: kalenderdatum('2027-03-16'),
  andereZaakLooptDoor: false,
};
const toets = (invoer: Sluitinvoer, feiten: Partial<Sluitfeiten> = {}) =>
  toetsSluiting(invoer, { ...FEITEN, ...feiten });
const gesloten = (sluiting: object) => ({
  geldig: true,
  sluiting: { geslotenOp: '2027-03-16', latenWeten: null, andereZaak: null, ...sluiting },
});
const fout = (f: string) => ({ geldig: false, fout: f });

describe('de redenen om een zaak te sluiten', () => {
  it('met een aanvraag blijven er twee over: niet verder willen is dan intrekken', () => {
    expect(sluitredenenBij(false)).toEqual(['cliënt wil niet verder', 'geen aanvraag gedaan', 'dubbel', 'overleden']);
    expect(sluitredenenBij(true)).toEqual(['dubbel', 'overleden']);
    for (const reden of ['cliënt wil niet verder', 'geen aanvraag gedaan']) {
      expect(toets({ reden }, { heeftAanvraag: true })).toEqual(fout('er is een aanvraag'));
    }
  });

  it.each([undefined, '', 'overig'])('reden %o bestaat niet', (reden) => {
    expect(toets({ reden })).toEqual(fout('onbekende reden van sluiten'));
  });

  it('cliënt wil niet verder: met de dag en de manier, ook vóór het verslag', () => {
    const reden = 'cliënt wil niet verder';
    const goed = { reden, dag: '2027-01-11', weg: 'telefoon' };
    expect(toets(goed, { laatsteVerslagOp: null })).toEqual(
      gesloten({ reden, latenWeten: { dag: '2027-01-11', weg: 'telefoon' } }),
    );
    expect(toets({ ...goed, weg: 'portaal' })).toEqual(fout('onbekende manier van laten weten'));
    expect(toets({ ...goed, dag: 'vandaag' })).toEqual(fout('dag van laten weten is geen datum'));
    expect(toets({ ...goed, dag: '2027-03-17' })).toEqual(fout('dag van laten weten in de toekomst'));
    expect(toets({ ...goed, dag: '2027-01-10' })).toEqual(fout('dag van laten weten voor de melding'));
  });

  it('geen aanvraag gedaan: vanaf dag 43 na het laatste verslag', () => {
    const reden = 'geen aanvraag gedaan';
    expect(geenAanvraagVanaf(kalenderdatum('2027-02-01'))).toBe('2027-03-16');
    expect(toets({ reden }, { vandaag: kalenderdatum('2027-03-15') })).toEqual(fout('zes weken nog niet voorbij'));
    expect(toets({ reden })).toEqual(gesloten({ reden }));
    expect(toets({ reden }, { laatsteVerslagOp: null })).toEqual(fout('geen verstrekt verslag'));
  });

  it('dubbel: alleen met een zaak die doorloopt, en anders altijd hetzelfde antwoord', () => {
    const invoer = { reden: 'dubbel', andereZaak: ' 2027-000001 ' };
    for (const heeftAanvraag of [true, false]) {
      expect(toets(invoer, { heeftAanvraag, andereZaakLooptDoor: true })).toEqual(
        gesloten({ reden: 'dubbel', andereZaak: '2027-000001' }),
      );
    }
    expect(toets(invoer)).toEqual(fout('andere zaak niet gevonden'));
    expect(toets({ reden: 'dubbel' })).toEqual(fout('andere zaak niet gevonden'));
  });

  it('overleden: met en zonder aanvraag, zonder verdere gegevens', () => {
    for (const heeftAanvraag of [true, false]) {
      expect(toets({ reden: 'overleden', dag: '2027-03-01' }, { heeftAanvraag })).toEqual(
        gesloten({ reden: 'overleden' }),
      );
    }
  });
});
