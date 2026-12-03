import { BadRequestException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from '../../application/geheugen-verdeelopslag.testhulp.js';
import { MeldingHerverdelen } from '../../application/melding-herverdelen.js';
import type { MeldingInzien } from '../../application/melding-inzien.js';
import type { MeldingOppakken } from '../../application/melding-oppakken.js';
import type { TeamwerkvoorraadBekijken } from '../../application/teamwerkvoorraad-bekijken.js';
import { WerkOverdragen } from '../../application/werk-overdragen.js';
import { WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import { kalenderdatum } from '../../domain/kalenderdatum.js';
import { WerkvoorraadController } from './werkvoorraad.controller.js';

// ADR-0020, aanvulling 2026-11-13: een vormfout aan de grens (Zod) is 400 zonder auditregel; er wordt geen
// melding of team opgezocht. Een fout in de inhoud is 422 met een auditregel. De controller met de echte use
// cases van herverdelen en overdragen op een opslag in het geheugen. Synthetische ID's.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
const M1: Geheugenmelding = {
  id: 'M-1',
  meldingsdatum: '2026-11-02',
  team: 'T-V1',
  wijkcode: null,
  toegewezenAan: 'C-15',
  status: 'in behandeling',
};

function opzet(werkvoorraad = {} as WerkvoorraadBekijken) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = [{ ...M1 }];
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
  ];
  const nu = () => '2026-11-16T09:00:00.000Z';
  // Deze routes gebruiken de andere use cases niet.
  const controller = new WerkvoorraadController(
    werkvoorraad,
    {} as MeldingInzien,
    {} as MeldingOppakken,
    {} as TeamwerkvoorraadBekijken,
    new MeldingHerverdelen(opslag, nu),
    new WerkOverdragen(opslag, nu),
  );
  return { opslag, controller };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('werkvoorraad: zonder rol consulent 403 zonder auditregel (B1)', () => {
  it('een teamleider met een toegewezen melding: 403, niets gelezen, geen auditregel', async () => {
    const gelezen: string[] = [];
    const audit: unknown[] = [];
    const werkvoorraad = new WerkvoorraadBekijken(
      {
        toegewezenAan: async (_gemeente, consulent) => {
          gelezen.push(consulent);
          return [];
        },
        haal: async () => undefined,
        bijTeams: async () => [],
      },
      { schrijf: async (_gemeente, regel) => void audit.push(regel) },
      () => kalenderdatum('2026-11-16'),
    );
    const { controller } = opzet(werkvoorraad);

    expect(await fout(controller.bekijk(tl1, undefined))).toBeInstanceOf(ForbiddenException);
    expect(gelezen).toEqual([]);
    expect(audit).toEqual([]);
  });
});

describe('herverdelen: vormfout 400 zonder auditregel, inhoudsfout 422 met (ADR-0020, aanvulling 2026-11-13)', () => {
  it.each([
    ['een onbekend veld', 'M-1', { naar: 'C-20', reden: 'te hoge belasting', team: 'x' }],
    ['een te lang veld', 'M-1', { naar: 'C-20', reden: 'x'.repeat(65) }],
    ['geen object', 'M-1', 'tekst'],
    ['een ID van de verkeerde vorm', 'M-1;drop', { naar: 'C-20', reden: 'te hoge belasting' }],
  ])('%s: 400, geen auditregel, niets gewijzigd', async (_omschrijving, id, body) => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.herverdeel(tl1, id, body))).toBeInstanceOf(BadRequestException);

    expect(opslag.audit).toEqual([]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });

  it('zonder reden (inhoud): 422 met één auditregel herverdelen geweigerd', async () => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.herverdeel(tl1, 'M-1', { naar: 'C-20' }))).toBeInstanceOf(
      UnprocessableEntityException,
    );

    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objectId])).toEqual([['herverdelen geweigerd', 'M-1']]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });
});

describe('overdragen: vormfout 400 zonder auditregel, inhoudsfout 422 met (ADR-0020, aanvulling 2026-11-13)', () => {
  const geldig = { van: 'C-15', naar: 'C-20', reden: 'afwezig' };

  it.each([
    ['een onbekend veld', 'T-V1', { ...geldig, melding: 'M-1' }],
    ['een te lange toelichting', 'T-V1', { ...geldig, toelichting: 'x'.repeat(2001) }],
    ['een team-ID van de verkeerde vorm', 'T-V1;drop', geldig],
  ])('%s: 400, geen auditregel, niets gewijzigd', async (_omschrijving, team, body) => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.draagOver(tl1, team, body))).toBeInstanceOf(BadRequestException);

    expect(opslag.audit).toEqual([]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });

  it('een onbekende reden (inhoud): 422 met één auditregel overdragen geweigerd op het team', async () => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.draagOver(tl1, 'T-V1', { ...geldig, reden: 'vakantie' }))).toBeInstanceOf(
      UnprocessableEntityException,
    );

    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objectId])).toEqual([['overdragen geweigerd', 'T-V1']]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });
});
