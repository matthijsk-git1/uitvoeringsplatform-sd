import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { AfgerondBekijken } from '../../application/afgerond-bekijken.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from '../../application/geheugen-verdeelopslag.testhulp.js';
import { MeldingAanAnderTeam } from '../../application/melding-aan-ander-team.js';
import { InvoerMetReden, MeldingHerverdelen, OngeldigeInvoer } from '../../application/melding-herverdelen.js';
import type { Bewaringlezer } from '../../application/bewaring.js';
import type { MeldingInzien } from '../../application/melding-inzien.js';
import type { MeldingOppakken } from '../../application/melding-oppakken.js';
import type { TeamwerkvoorraadBekijken } from '../../application/teamwerkvoorraad-bekijken.js';
import { ZaakGesloten } from '../../application/verslag-verstrekken.js';
import { WerkOverdragen } from '../../application/werk-overdragen.js';
import { WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { alsHttpFout, WerkvoorraadController } from './werkvoorraad.controller.js';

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

function opzet(werkvoorraad = {} as WerkvoorraadBekijken, afgerond = {} as AfgerondBekijken) {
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
    new MeldingAanAnderTeam(opslag, nu),
    new WerkOverdragen(opslag, nu),
    {} as Bewaringlezer,
    afgerond,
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
        signaalgrenzen: async () => [],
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

  it('de afgeronde zaken: 403, niets gelezen, geen auditregel; een ongeldige peildatum geeft 400', async () => {
    const gelezen: string[] = [];
    const audit: unknown[] = [];
    const afgerond = new AfgerondBekijken(
      {
        afgerondeVan: async (_gemeente, consulent) => {
          gelezen.push(consulent);
          return [];
        },
      },
      { schrijf: async (_gemeente, regel) => void audit.push(regel) },
      () => kalenderdatum('2026-11-16'),
    );
    const { controller } = opzet(undefined, afgerond);

    expect(await fout(controller.bekijkAfgerond(tl1, undefined))).toBeInstanceOf(ForbiddenException);
    expect(await fout(controller.bekijkAfgerond({ ...tl1, rollen: ['consulent'] }, 'morgen'))).toBeInstanceOf(
      BadRequestException,
    );
    expect(gelezen).toEqual([]);
    expect(audit).toEqual([]);
  });
});

describe('herverdelen: vormfout 400 zonder auditregel, inhoudsfout 422 met (ADR-0020, aanvulling 2026-11-13)', () => {
  it.each([
    ['een onbekend veld', 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting', team: 'x' }],
    ['een te lang veld', 'M-1', { van: 'C-15', naar: 'C-20', reden: 'x'.repeat(65) }],
    // Besluit 11: `van` is verplicht, zoals `bijgewerkt` bij het verslag (B5).
    ['zonder van', 'M-1', { naar: 'C-20', reden: 'te hoge belasting' }],
    ['van is geen tekst of null', 'M-1', { van: 15, naar: 'C-20', reden: 'te hoge belasting' }],
    ['geen object', 'M-1', 'tekst'],
    ['een ID van de verkeerde vorm', 'M-1;drop', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' }],
  ])('%s: 400, geen auditregel, niets gewijzigd', async (_omschrijving, id, body) => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.herverdeel(tl1, id, body))).toBeInstanceOf(BadRequestException);

    expect(opslag.audit).toEqual([]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });

  it('zonder reden (inhoud): 422 met één auditregel herverdelen geweigerd', async () => {
    const { opslag, controller } = opzet();

    expect(await fout(controller.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20' }))).toBeInstanceOf(
      UnprocessableEntityException,
    );

    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objectId])).toEqual([['herverdelen geweigerd', 'M-1']]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });
  it('besluit 11: de melding ligt niet meer bij van: 409 met de reden toewijzing veranderd en één auditregel', async () => {
    const { opslag, controller } = opzet();

    const weigering = await fout(
      controller.herverdeel(tl1, 'M-1', { van: 'C-21', naar: 'C-20', reden: 'te hoge belasting' }),
    );

    expect(weigering).toBeInstanceOf(ConflictException);
    expect((weigering as ConflictException).getResponse()).toMatchObject({
      statusCode: 409,
      message: 'De melding is intussen aan een ander toegewezen',
      reden: 'toewijzing veranderd',
    });
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objectId])).toEqual([['herverdelen geweigerd', 'M-1']]);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
  });
});

it('verstrekken bij een gesloten zaak (R-092 van wmo-aanvraag): 409 met de reden zaak gesloten', () => {
  const weigering = alsHttpFout(new ZaakGesloten());
  expect(weigering).toBeInstanceOf(ConflictException);
  expect((weigering as ConflictException).getResponse()).toMatchObject({ statusCode: 409, reden: 'zaak gesloten' });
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

// ADR-0028, aanvulling 2026-12-04 (#255): een 422 van herverdelen, overdragen en een document toevoegen noemt naast
// de zin in `message` de fout als vaste waarde in `reden`. `message` blijft zoals hij was.
function antwoord(uitzondering: unknown): unknown {
  if (!(uitzondering instanceof UnprocessableEntityException)) throw new Error('Geen 422');
  return uitzondering.getResponse();
}

const vierTweeTwee = (reden: string) => ({
  message: `Ongeldige invoer: ${reden}`,
  error: 'Unprocessable Entity',
  statusCode: 422,
  reden,
});

describe('herverdelen en overdragen: een 422 met de fout als reden (ADR-0028, aanvulling 2026-12-04)', () => {
  it.each([
    ['zonder reden', { van: 'C-15', naar: 'C-20' }, 'reden ontbreekt'],
    ['een onbekende reden', { van: 'C-15', naar: 'C-20', reden: 'vakantie' }, 'onbekende reden'],
    ['anders zonder toelichting', { van: 'C-15', naar: 'C-20', reden: 'anders' }, 'toelichting ontbreekt'],
    [
      'een te lange toelichting',
      { van: 'C-15', naar: 'C-20', reden: 'afwezig', toelichting: 'x'.repeat(501) },
      'toelichting te lang',
    ],
    ['zonder consulent', { van: 'C-15', reden: 'afwezig' }, 'consulent ontbreekt'],
    [
      'naar de huidige consulent',
      { van: 'C-15', naar: 'C-15', reden: 'afwezig' },
      'nieuwe consulent is dezelfde als de huidige',
    ],
  ])('herverdelen %s: reden %s', async (_omschrijving, body, reden) => {
    const { controller } = opzet();

    expect(antwoord(await fout(controller.herverdeel(tl1, 'M-1', body)))).toEqual(vierTweeTwee(reden));
  });

  it.each([
    ['zonder reden', { van: 'C-15', naar: 'C-20' }, 'reden ontbreekt'],
    ['zonder van', { naar: 'C-20', reden: 'afwezig' }, 'vorige consulent ontbreekt'],
    ['zonder naar', { van: 'C-15', reden: 'afwezig' }, 'consulent ontbreekt'],
    [
      'van gelijk aan naar',
      { van: 'C-15', naar: 'C-15', reden: 'afwezig' },
      'nieuwe consulent is dezelfde als de vorige',
    ],
  ])('overdragen %s: reden %s', async (_omschrijving, body, reden) => {
    const { controller } = opzet();

    expect(antwoord(await fout(controller.draagOver(tl1, 'T-V1', body)))).toEqual(vierTweeTwee(reden));
  });

  it('een weigering van toegang blijft een kale 404, zonder reden', async () => {
    const { controller } = opzet();

    const weigering = await fout(controller.herverdeel({ ...tl1, id: 'TL-9' }, 'M-1', { van: 'C-15' }));
    expect(weigering).toBeInstanceOf(NotFoundException);
    expect((weigering as NotFoundException).getResponse()).not.toHaveProperty('reden');
  });
});

describe('alsHttpFout: alleen een InvoerMetReden krijgt een reden', () => {
  it('een document dat geen PDF, JPEG of PNG is: reden naast de zin', () => {
    expect(antwoord(alsHttpFout(new InvoerMetReden('alleen PDF, JPEG of PNG')))).toEqual(
      vierTweeTwee('alleen PDF, JPEG of PNG'),
    );
  });

  it('een andere invoerfout (zoals bij een contactmoment) houdt alleen de zin', () => {
    expect(antwoord(alsHttpFout(new OngeldigeInvoer('de persoon bij het contactmoment heeft geen BSN')))).toEqual(
      new UnprocessableEntityException(
        'Ongeldige invoer: de persoon bij het contactmoment heeft geen BSN',
      ).getResponse(),
    );
  });
});
