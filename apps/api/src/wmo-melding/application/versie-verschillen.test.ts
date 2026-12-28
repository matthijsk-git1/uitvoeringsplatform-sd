import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { VersieVerschillenController } from '../adapters/http/versie-verschillen.controller.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { VersieVerschillenInzien } from './versie-verschillen.js';

// De verschillen tussen twee versies van het verslag (R-017 [P]; #273, B10). Gemeente Vlietdorp; ID's synthetisch
// [A]. M-1 is van P-1, toegewezen aan C-15, met verslag V-1: versie 1 en versie 2 (onderwerp a en d veranderd).
// M-2 is toegewezen aan C-15 en heeft alleen versie 1. M-3 heeft nog geen verslag.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const TEAMLEIDER = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider'] };

const zeven = (a: string, d: Partial<Onderwerp> = {}): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek',
    ...(letter === 'd' ? d : {}),
  }));

function opzet() {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
    {
      id: 'M-2',
      zaaknummer: '2027-000002',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
    {
      id: 'M-3',
      zaaknummer: '2027-000003',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.zetConcept('M-1', 'V-1', zeven('Synthetisch: woont samen.'));
  opslag.zetConcept('M-2', 'V-2', zeven('Synthetisch: woont alleen.'));
  opslag.versies.set('V-1', [
    {
      versie: 1,
      verstrektOp: '2026-10-26T09:00:00.000Z',
      verstrektAan: 'P-1',
      onderwerpen: zeven('Synthetisch: woont alleen.'),
    },
    {
      versie: 2,
      verstrektOp: '2026-10-30T10:00:00.000Z',
      verstrektAan: 'P-1',
      onderwerpen: zeven('Synthetisch: woont samen.', { inhoud: null, nietVanToepassingReden: 'Synthetisch: geen.' }),
    },
  ]);
  opslag.versies.set('V-2', [
    {
      versie: 1,
      verstrektOp: '2026-10-26T09:00:00.000Z',
      verstrektAan: 'P-1',
      onderwerpen: zeven('Synthetisch: woont alleen.'),
    },
  ]);
  return { opslag, verschillen: new VersieVerschillenInzien(opslag) };
}

const regels = (opslag: GeheugenVerslagopslag) =>
  opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.doel]);

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('de verschillen tussen versie 2 en versie 1 (#273)', () => {
  it('per onderwerp a tot en met g: gewijzigd met wat er stond en wat er kwam, ongewijzigd alleen de letter', async () => {
    const { verschillen } = opzet();

    const antwoord = await verschillen.inzien(C15, 'M-1', 2);

    expect(antwoord.verslag).toBe('V-1');
    expect([antwoord.versie, antwoord.vorigeVersie]).toEqual([2, 1]);
    expect(antwoord.onderwerpen.map((o) => [o.letter, o.stand])).toEqual([
      ['a', 'gewijzigd'],
      ['b', 'ongewijzigd'],
      ['c', 'ongewijzigd'],
      ['d', 'gewijzigd'],
      ['e', 'ongewijzigd'],
      ['f', 'ongewijzigd'],
      ['g', 'ongewijzigd'],
    ]);
    expect(antwoord.onderwerpen[0]).toEqual({
      letter: 'a',
      stand: 'gewijzigd',
      vorige: { inhoud: 'Synthetisch: woont alleen.', nietVanToepassingReden: null, herkomst: 'gesprek' },
      nieuwe: { inhoud: 'Synthetisch: woont samen.', nietVanToepassingReden: null, herkomst: 'gesprek' },
    });
    expect(antwoord.onderwerpen[1]).toEqual({ letter: 'b', stand: 'ongewijzigd' });
    expect(JSON.stringify(antwoord.onderwerpen[1])).not.toContain('Synthetisch');
  });

  it('elke keer openen is één auditregel raadplegen op het verslag, met doel onderzoek', async () => {
    const { opslag, verschillen } = opzet();

    await verschillen.inzien(C15, 'M-1', 2);
    await verschillen.inzien(C15, 'M-1', 2);

    expect(regels(opslag)).toEqual([
      ['C-15', 'raadplegen', 'verslag', 'V-1', 'onderzoek'],
      ['C-15', 'raadplegen', 'verslag', 'V-1', 'onderzoek'],
    ]);
  });
});

describe('weigeren: 404 met een auditregel raadplegen geweigerd', () => {
  it.each([
    ['een consulent zonder toewijzing', C20, 'M-1', 2, ['C-20', 'raadplegen geweigerd', 'melding', 'M-1', 'onderzoek']],
    ['alleen teamleider', TEAMLEIDER, 'M-1', 2, ['T-1', 'raadplegen geweigerd', 'melding', 'M-1', 'onderzoek']],
    ['een onbekende melding', C15, 'M-9', 2, ['C-15', 'raadplegen geweigerd', 'melding', 'M-9', 'onderzoek']],
    ['nog geen verslag', C15, 'M-3', 2, ['C-15', 'raadplegen geweigerd', 'melding', 'M-3', 'onderzoek']],
    ['versie 1 heeft geen vorige', C15, 'M-1', 1, ['C-15', 'raadplegen geweigerd', 'verslag', 'V-1', 'onderzoek']],
    ['een versie die er niet is', C15, 'M-1', 3, ['C-15', 'raadplegen geweigerd', 'verslag', 'V-1', 'onderzoek']],
    ['een verslag met één versie', C15, 'M-2', 2, ['C-15', 'raadplegen geweigerd', 'verslag', 'V-2', 'onderzoek']],
  ])('%s', async (_wat, wie, melding, versie, regel) => {
    const { opslag, verschillen } = opzet();

    expect(await fout(verschillen.inzien(wie, melding, versie))).toBeInstanceOf(MeldingNietGevonden);
    expect(regels(opslag)).toEqual([regel]);
  });
});

describe('de route (ADR-0020)', () => {
  it('een kale 404 zonder gegevens; een versienummer dat geen getal is: 400 zonder auditregel', async () => {
    const { opslag, verschillen } = opzet();
    const route = new VersieVerschillenController(verschillen);

    const geweigerd = await fout(route.inzien(C20, 'M-1', '2'));
    const geenGetal = await Promise.all(
      ['twee', '-1', '0', '2.5', '12345'].map((v) => fout(route.inzien(C15, 'M-1', v))),
    );

    expect(geweigerd).toBeInstanceOf(NotFoundException);
    expect((geweigerd as NotFoundException).getResponse()).toEqual({ message: 'Not Found', statusCode: 404 });
    for (const f of geenGetal) expect(f).toBeInstanceOf(BadRequestException);
    expect(regels(opslag)).toEqual([['C-20', 'raadplegen geweigerd', 'melding', 'M-1', 'onderzoek']]);
    expect((await route.inzien(C15, 'M-1', '2')).versie).toBe(2);
  });
});
