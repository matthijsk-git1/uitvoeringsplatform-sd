import { describe, expect, it } from 'vitest';
import { AANVULTEKST_VELDEN } from '../../afwijzen/domain/aanvulling.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  aanvullingOmTeTonen,
  geldendeAanvulling,
  JEUGDAANVULLING_VELDEN,
  JEUGDAANVULVRAAG_VELDEN,
  type Jeugdaanvulling,
  magOmAanvullingVragen,
  redenGeenAanvulbrief,
  stelJeugdaanvulvraagOp,
} from './aanvulvraag.js';

// R-094 (docs/context/jeugd/regels.md). Synthetische inhoud.
const dag = kalenderdatum;
const aanvulling = (anders: Partial<Jeugdaanvulling['verzoek']> = {}, geopendOp: string | null = null) =>
  ({
    verzoek: {
      stukken: ['Verslag van school MERKWOORD'],
      gevraagdOp: dag('2027-02-15'),
      uiterlijk: dag('2027-03-08'),
      kanaal: 'post',
      volgnummer: 1,
      tijdstip: '2027-02-15T10:00:00.000Z',
      ...anders,
    },
    ontvangen: [],
    geopendOp: geopendOp === null ? null : dag(geopendOp),
  }) satisfies Jeugdaanvulling;

describe('welke vraag om aanvulling geldt', () => {
  it('een bericht in het portaal geldt meteen', () => {
    const portaal = aanvulling({ kanaal: 'portaal' });
    expect(geldendeAanvulling(portaal)).toEqual(portaal);
    expect(geldendeAanvulling(null)).toBeUndefined();
  });

  it('een brief geldt vanaf de dag dat de consulent haar voor het eerst opende', () => {
    expect(geldendeAanvulling(aanvulling())).toBeUndefined();
    expect(geldendeAanvulling(aanvulling({}, '2027-02-17'))?.verzoek).toMatchObject({
      gevraagdOp: '2027-02-17',
      uiterlijk: '2027-03-08',
    });
  });
});

describe('vragen kan één keer', () => {
  it.each([
    [null, '2027-02-15', true],
    [aanvulling({ kanaal: 'portaal' }), '2027-04-01', false],
    [aanvulling({}, '2027-02-17'), '2027-04-01', false],
    // De brief kan nog open: dan is er geen nieuwe vraag nodig.
    [aanvulling(), '2027-03-07', false],
    // Op de laatste dag heeft de ouder geen tijd meer: hij kreeg de vraag nooit, dus een nieuwe kan.
    [aanvulling(), '2027-03-08', true],
  ])('%j op %s: %s', (laatste, vandaag, mag) => {
    expect(magOmAanvullingVragen(laatste, dag(vandaag))).toBe(mag);
  });
});

it.each([
  [null, '2027-02-15', 'geen aanvulling gevraagd'],
  [aanvulling({ kanaal: 'portaal' }), '2027-02-15', 'staat in het portaal'],
  [aanvulling(), '2027-03-07', null],
  [aanvulling(), '2027-03-08', 'termijn om aan te vullen voorbij'],
])('de brief van %j op %s: %s', (laatste, vandaag, reden) => {
  expect(redenGeenAanvulbrief(laatste, dag(vandaag))).toBe(reden);
});

it('de vraag noemt de aanvraag, de hulp en het kind, met vaste velden', () => {
  const vraag = stelJeugdaanvulvraagOp(aanvulling().verzoek, {
    aanvraagdatum: dag('2027-02-08'),
    voorziening: 'Ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
  });
  expect(vraag).toMatchObject({ dagtekening: '2027-02-15', kind: 'Kai Synthetisch', uiterlijk: '2027-03-08' });
  expect(Object.keys(vraag).sort()).toEqual([...JEUGDAANVULVRAAG_VELDEN].sort());
  expect(JEUGDAANVULVRAAG_VELDEN).toEqual(expect.arrayContaining([...AANVULTEKST_VELDEN]));
});

describe('wat de consulent en de jeugdbesluitvormer zien', () => {
  it('bij een brief die nog niet openging, de dag van vragen, en dat ze nog niet weg is', () => {
    const getoond = aanvullingOmTeTonen(aanvulling(), dag('2027-02-16'));
    expect(getoond).toMatchObject({ gevraagdOp: '2027-02-15', verstuurd: false, stand: 'wacht', opnieuw: false });
    expect(Object.keys(getoond ?? {}).sort()).toEqual([...JEUGDAANVULLING_VELDEN.aanvulling].sort());
    expect(Object.keys(getoond?.stukken[0] ?? {}).sort()).toEqual([...JEUGDAANVULLING_VELDEN.stuk].sort());
    expect(aanvullingOmTeTonen(aanvulling(), dag('2027-03-09'))).toMatchObject({
      opnieuw: true,
      nietBehandelenTotEnMet: null,
    });
    expect(aanvullingOmTeTonen(null, dag('2027-03-09'))).toBeNull();
  });

  it('na de laatste dag tot wanneer niet behandelen kan', () => {
    expect(aanvullingOmTeTonen(aanvulling({}, '2027-02-17'), dag('2027-03-09'))).toMatchObject({
      gevraagdOp: '2027-02-17',
      verstuurd: true,
      stand: 'termijn verstreken',
      nietBehandelenTotEnMet: '2027-04-05',
    });
  });
});
