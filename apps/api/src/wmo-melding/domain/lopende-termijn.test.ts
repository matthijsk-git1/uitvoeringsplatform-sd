import { describe, expect, it } from 'vitest';
import { kalenderdatum } from './kalenderdatum.js';
import { bepaalLopendeTermijn } from './lopende-termijn.js';
import { sorteerWerkvoorraad } from './werkvoorraad-volgorde.js';

const d = kalenderdatum;

// Concept-cases V-E13, V-E14, V-E15 en V-E29 uit docs/context/wmo-aanvraag/wacht-op-plan/.
describe('R-027 de lopende termijn van een melding', () => {
  const M1 = { meldingsdatum: d('2027-01-11'), onderzoekUitgevoerdOp: d('2027-02-01'), aanvraagdatum: d('2027-02-08') };

  it('V-E14: met een aanvraag loopt de beslistermijn, ook als het onderzoek is uitgevoerd', () => {
    expect(bepaalLopendeTermijn(M1, d('2027-02-09'))).toEqual({
      regel: 'R-027',
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      status: 'ruim',
      resterendeDagen: 13,
      uitleg:
        'De gemeente beslist uiterlijk op 22 februari 2027: twee weken na de aanvraag van 8 februari 2027 (Wmo 2015, art. 2.3.5 lid 2).',
    });
  });

  it('V-E14: zonder aanvraag en zonder verslag loopt de onderzoekstermijn (R-002)', () => {
    const m2 = { meldingsdatum: d('2027-01-18'), onderzoekUitgevoerdOp: null, aanvraagdatum: null };

    expect(bepaalLopendeTermijn(m2, d('2027-02-09'))).toMatchObject({
      termijn: 'onderzoekstermijn',
      einddatum: '2027-03-01',
      status: 'ruim',
      resterendeDagen: 20,
    });
  });

  it('V-E14 en V-E29: zonder aanvraag en met een verstrekt verslag is het onderzoek uitgevoerd', () => {
    const m3 = { meldingsdatum: d('2027-01-11'), onderzoekUitgevoerdOp: d('2027-02-02'), aanvraagdatum: null };

    expect(bepaalLopendeTermijn(m3, d('2027-02-09'))).toMatchObject({
      termijn: 'onderzoekstermijn',
      status: 'onderzoek uitgevoerd',
      resterendeDagen: null,
    });
    expect(bepaalLopendeTermijn(m3, d('2027-03-08')).status).toBe('onderzoek uitgevoerd');
  });

  it('V-E15: vijf dagen voor het einde van de beslistermijn is het let op, niet ruim zoals bij R-002', () => {
    expect(bepaalLopendeTermijn(M1, d('2027-02-17'))).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      status: 'let op',
      resterendeDagen: 5,
    });
  });

  it('V-E4: een aanvraag na een te laat onderzoek: de beslistermijn loopt, de verstreken onderzoekstermijn niet meer', () => {
    const laat = { meldingsdatum: d('2027-01-11'), onderzoekUitgevoerdOp: null, aanvraagdatum: d('2027-02-23') };

    expect(bepaalLopendeTermijn(laat, d('2027-02-22'))).toMatchObject({
      termijn: 'onderzoekstermijn',
      status: 'vandaag',
    });
    expect(bepaalLopendeTermijn(laat, d('2027-02-23'))).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-03-09',
      status: 'ruim',
    });
    // Het verslag komt daarna alsnog: het einde van de beslistermijn blijft staan.
    expect(bepaalLopendeTermijn({ ...laat, onderzoekUitgevoerdOp: d('2027-03-02') }, d('2027-03-03')).einddatum).toBe(
      '2027-03-09',
    );
  });

  it('op een peildatum vóór de aanvraagdatum loopt nog de onderzoekstermijn (ADR-0015)', () => {
    expect(bepaalLopendeTermijn(M1, d('2027-02-05'))).toMatchObject({
      termijn: 'onderzoekstermijn',
      status: 'onderzoek uitgevoerd',
    });
  });

  it('V-E14: de sortering van R-003 op de einddatum van de lopende termijn zet de aanvraag bovenaan', () => {
    const peildatum = d('2027-02-09');
    const m2 = { meldingsdatum: d('2027-01-18'), onderzoekUitgevoerdOp: null, aanvraagdatum: null };
    const regels = [
      { id: 'M-2', ...m2 },
      { id: 'M-1', ...M1 },
    ].map((m) => ({
      id: m.id,
      meldingsdatum: m.meldingsdatum,
      einddatum: bepaalLopendeTermijn(m, peildatum).einddatum,
    }));

    expect(sorteerWerkvoorraad(regels).map((r) => r.id)).toEqual(['M-1', 'M-2']);
  });
});
