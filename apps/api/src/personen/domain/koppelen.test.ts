import { describe, expect, it } from 'vitest';
import { type BestaandePersoon, beslisKoppeling, MeerPersonenMetHetzelfdeBsn, parseBsn } from './koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Synthetische personen. [Q] V11: de officiële test-BSN's staan nog niet in het bronregister
// (rvig.nl was op 2026-10-21 niet bereikbaar). Tot dan plaatshouders die de elfproef niet halen en
// dus geen uitgegeven BSN kunnen zijn [A].
const bsnA = parseBsn(TESTBSN_A);
const bsnB = parseBsn(TESTBSN_B);
const samMetBsnA: BestaandePersoon = { id: 'P-1', bsn: bsnA, achternaam: 'Jansen', geboortedatum: '1985-02-14' };

const zonderBsn = (achternaam: string, geboortedatum: string) =>
  ({
    soort: 'zonder bsn',
    gegevens: { achternaam, voornamen: 'Sam', geboortedatum, postcode: '0000 YY', huisnummer: '19' },
  }) as const;

describe('R-006 koppelen van een persoon (ADR-0024 P4; besluiten Q5, Q6, K5)', () => {
  it('gelijk BSN: de bestaande persoon', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnA }, [samMetBsnA])).toEqual({
      regel: 'R-006',
      uitkomst: 'bestaande persoon',
      persoon: 'P-1',
      grond: 'gelijk BSN',
    });
  });

  it('onbekend BSN: een nieuwe persoon', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnB }, [samMetBsnA])).toEqual({
      regel: 'R-006',
      uitkomst: 'nieuwe persoon',
      grond: 'geen bestaande persoon met dit BSN',
    });
  });

  it('ander BSN met gelijke naam en geboortedatum: toch een nieuwe persoon, geen dubbel (Q6)', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnB }, [samMetBsnA]).uitkomst).toBe('nieuwe persoon');
  });

  it('zonder BSN, gelijke achternaam en geboortedatum: nieuwe persoon met een mogelijke dubbel, ook bij een ander adres (Q5)', () => {
    expect(beslisKoppeling(zonderBsn('Jansen', '1985-02-14'), [samMetBsnA])).toEqual({
      regel: 'R-006',
      uitkomst: 'nieuwe persoon zonder BSN',
      grond: 'zonder BSN',
      mogelijkeDubbels: ['P-1'],
    });
  });

  it('zonder BSN, andere geboortedatum of achternaam: geen mogelijke dubbel', () => {
    expect(beslisKoppeling(zonderBsn('Jansen', '1985-02-15'), [samMetBsnA])).toMatchObject({ mogelijkeDubbels: [] });
    expect(beslisKoppeling(zonderBsn('Janssen', '1985-02-14'), [samMetBsnA])).toMatchObject({ mogelijkeDubbels: [] });
  });

  it('zonder BSN koppelt nooit zelf aan een bestaande persoon', () => {
    expect(beslisKoppeling(zonderBsn('Jansen', '1985-02-14'), [samMetBsnA]).uitkomst).not.toBe('bestaande persoon');
  });

  it('twee bestaande personen met hetzelfde BSN: niet kiezen (RG3)', () => {
    expect(() => beslisKoppeling({ soort: 'bsn', bsn: bsnA }, [samMetBsnA, { ...samMetBsnA, id: 'P-9' }])).toThrow(
      MeerPersonenMetHetzelfdeBsn,
    );
  });

  it('een BSN is negen cijfers, en een fout noemt het nummer niet', () => {
    expect(() => parseBsn('12345678')).toThrow('verwacht negen cijfers');
    expect(() => parseBsn('12345678')).not.toThrow('12345678');
    expect(() => parseBsn('12345678a')).toThrow();
  });
});
