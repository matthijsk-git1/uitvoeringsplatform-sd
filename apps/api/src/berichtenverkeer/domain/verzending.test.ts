import { describe, expect, it } from 'vitest';
import {
  aanDeBeurt,
  opnieuwAlsTransportfoutVoor,
  retourPastBij,
  standVan,
  volgendVolgnummer,
  type Verzendpoging,
} from './verzending.js';

// R-033 en R-032 (docs/context/wmo-aanvraag/regels.md); concept-cases GC-165 en GC-167.

const fout = (tijdstip: string): Verzendpoging => ({ uitkomst: 'transportfout', tijdstip });
const aangenomen = (tijdstip: string): Verzendpoging => ({ uitkomst: 'aangenomen', tijdstip });

describe('R-033 de stand van een bericht in de wachtrij', () => {
  it('zonder poging: te versturen', () => {
    expect(standVan([], undefined)).toBe('te versturen');
  });

  it('na alleen transportfouten: nog steeds te versturen (GC-167)', () => {
    expect(standVan([fout('2027-02-15T10:00:00.000Z'), fout('2027-02-15T10:05:00.000Z')], undefined)).toBe(
      'te versturen',
    );
  });

  it('aangenomen zonder retourbericht: wacht op retour', () => {
    expect(standVan([fout('2027-02-15T10:00:00.000Z'), aangenomen('2027-02-15T10:05:00.000Z')], undefined)).toBe(
      'wacht op retour',
    );
  });

  it('met een retourbericht: de uitkomst daarvan (GC-165, GC-164)', () => {
    const pogingen = [aangenomen('2027-02-15T10:00:00.000Z')];
    expect(standVan(pogingen, { uitkomst: 'goedgekeurd' })).toBe('goedgekeurd');
    expect(standVan(pogingen, { uitkomst: 'afgekeurd' })).toBe('afgekeurd');
  });
});

describe('R-033 opnieuw aanbieden na een transportfout', () => {
  it('een bericht zonder poging is meteen aan de beurt', () => {
    expect(aanDeBeurt([], '2027-02-15T10:00:00.000Z')).toBe(true);
  });

  it('na een transportfout pas na de wachttijd van vijf minuten', () => {
    const pogingen = [fout('2027-02-15T10:00:00.000Z')];
    expect(aanDeBeurt(pogingen, '2027-02-15T10:04:59.999Z')).toBe(false);
    expect(aanDeBeurt(pogingen, '2027-02-15T10:05:00.000Z')).toBe(true);
  });

  it('de wachttijd telt vanaf de laatste transportfout', () => {
    const pogingen = [fout('2027-02-15T10:00:00.000Z'), fout('2027-02-15T10:05:00.000Z')];
    expect(aanDeBeurt(pogingen, '2027-02-15T10:06:00.000Z')).toBe(false);
    expect(aanDeBeurt(pogingen, '2027-02-15T10:10:00.000Z')).toBe(true);
  });

  it('een aangenomen bericht gaat nooit nog eens (GC-167: één verstrekking)', () => {
    expect(aanDeBeurt([aangenomen('2027-02-15T10:00:00.000Z')], '2027-03-15T10:00:00.000Z')).toBe(false);
  });

  it('de wachttijd is in te stellen', () => {
    expect(aanDeBeurt([fout('2027-02-15T10:00:00.000Z')], '2027-02-15T10:00:01.000Z', 1)).toBe(true);
  });

  it('de grens voor de wachtrij ligt de wachttijd vóór nu', () => {
    expect(opnieuwAlsTransportfoutVoor('2027-02-15T10:05:00.000Z')).toBe('2027-02-15T10:00:00.000Z');
    expect(opnieuwAlsTransportfoutVoor('2027-02-15T10:05:00.000Z', 60)).toBe('2027-02-15T10:04:00.000Z');
  });

  it('het volgnummer van een poging telt door', () => {
    expect(volgendVolgnummer([])).toBe(1);
    expect(volgendVolgnummer([fout('2027-02-15T10:00:00.000Z')])).toBe(2);
  });
});

describe('R-033 een poging waarvan de uitkomst niet is vastgelegd (AUD-044)', () => {
  const onbekend = (tijdstip: string): Verzendpoging => ({ uitkomst: 'onbekend', tijdstip });

  it('telt niet als aangenomen: het bericht is nog te versturen, en pas na de wachttijd opnieuw', () => {
    const pogingen = [onbekend('2027-02-15T10:00:00.000Z')];
    expect(standVan(pogingen, undefined)).toBe('te versturen');
    expect(aanDeBeurt(pogingen, '2027-02-15T10:04:59.999Z')).toBe(false);
    expect(aanDeBeurt(pogingen, '2027-02-15T10:05:00.000Z')).toBe(true);
  });
});

describe('R-032 een retourbericht hoort bij één bericht (IV028; KB-S2)', () => {
  const bericht = { identificatie: '41', dagtekening: '2027-02-15' };

  it('met dezelfde identificatie en dagtekening hoort het erbij', () => {
    expect(retourPastBij(bericht, { identificatie: '41', dagtekening: '2027-02-15' })).toBe(true);
  });

  it('met een andere identificatie of dagtekening niet', () => {
    expect(retourPastBij(bericht, { identificatie: '42', dagtekening: '2027-02-15' })).toBe(false);
    expect(retourPastBij(bericht, { identificatie: '41', dagtekening: '2027-02-16' })).toBe(false);
  });
});
