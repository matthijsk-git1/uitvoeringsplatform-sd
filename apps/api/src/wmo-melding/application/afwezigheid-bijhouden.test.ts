import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { AFWEZIGHEID_VELDEN, AfwezigheidBijhouden } from './afwezigheid-bijhouden.js';
import { GeheugenAfwezigheid } from './geheugen-afwezigheidopslag.testhulp.js';
import { GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { InvoerMetReden } from './melding-herverdelen.js';
import { MeldingVerdelen } from './melding-verdelen.js';
import { TeamNietGevonden } from './werk-overdragen.js';

// R-009 Afwezigheid bijhouden (AUD-069; ADR-0027, aanvulling 2026-12-25). Alles synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const TARA = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };

let verdeel: GeheugenVerdeelopslag;
let opslag: GeheugenAfwezigheid;
let vandaag: string;
let afwezigheid: AfwezigheidBijhouden;
let verdelen: MeldingVerdelen;

beforeEach(() => {
  verdeel = new GeheugenVerdeelopslag();
  verdeel.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'TL-2', rol: 'teamleider' },
    { team: 'T-V2', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'C-30', rol: 'consulent' },
  ];
  verdeel.regels = [{ id: 'VR-V1', versie: 1, team: 'T-V1', soort: 'caseload' }];
  opslag = new GeheugenAfwezigheid(verdeel);
  vandaag = '2026-11-16';
  afwezigheid = new AfwezigheidBijhouden(opslag, () => kalenderdatum(vandaag));
  verdelen = new MeldingVerdelen(verdeel, () => `${vandaag}T09:00:00.000Z`);
});

const handelingen = (vanaf = 0) =>
  verdeel.audit.slice(vanaf).map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const nieuweMelding = (id: string) =>
  verdeel.meldingen.push({
    id,
    meldingsdatum: vandaag,
    team: 'T-V1',
    wijkcode: null,
    toegewezenAan: null,
    status: 'nieuw',
  });
const legVast = (anders: object = {}, wie = TARA, team = 'T-V1') =>
  afwezigheid.legVast(wie, team, { medewerker: 'C-15', van: '2026-11-16', ...anders });
const perioden = async (wie = TARA, team = 'T-V1') => (await afwezigheid.bekijk(wie, team)).afwezigheden;

describe('afwezigheid en het verdelen (golden case GC-240)', () => {
  it('GC-240: zonder einddatum krijgt C-15 niets, tot Tara een einde vastlegt; daarna vanzelf weer wel', async () => {
    expect(await legVast()).toEqual({ id: 'AF-1', medewerker: 'C-15', van: '2026-11-16', totEnMet: null });

    nieuweMelding('M-1');
    await verdelen.verdeel(vlietdorp, 'M-1');
    vandaag = '2026-11-30';
    nieuweMelding('M-2');
    await verdelen.verdeel(vlietdorp, 'M-2');
    // C-15 heeft de laagste caseload, maar krijgt niets.
    const van = (id: string) => verdeel.meldingen.find((m) => m.id === id)?.toegewezenAan;
    expect([van('M-1'), van('M-2')]).toEqual(['C-20', 'C-20']);

    await afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', '2026-11-30');
    nieuweMelding('M-3');
    await verdelen.verdeel(vlietdorp, 'M-3');
    expect(van('M-3')).toBe('C-20');

    vandaag = '2026-12-01';
    nieuweMelding('M-4');
    await verdelen.verdeel(vlietdorp, 'M-4');
    expect(van('M-4')).toBe('C-15');

    expect(handelingen().filter((r) => r[0] === 'TL-1')).toEqual([
      ['TL-1', 'afwezigheid vastleggen', 'medewerker', 'C-15', 'werk verdelen'],
      ['TL-1', 'afwezigheid wijzigen', 'medewerker', 'C-15', 'werk verdelen'],
    ]);
  });

  it('wat C-15 al had, blijft bij C-15', async () => {
    nieuweMelding('M-1');
    Object.assign(verdeel.meldingen[0] ?? {}, { toegewezenAan: 'C-15' });

    await legVast();

    expect(verdeel.meldingen[0]?.toegewezenAan).toBe('C-15');
    expect(verdeel.toewijzingen).toEqual([]);
    expect(verdeel.taken).toEqual([]);
  });
});

describe('wie afwezig is of dat wordt', () => {
  it('alleen de vaste velden, van de consulenten van dit team, op begindatum; een auditregel op het team', async () => {
    verdeel.teamleden.push({ team: 'T-V2', medewerker: 'TL-1', rol: 'teamleider' });
    await legVast({ medewerker: 'C-20', van: '2026-12-07', totEnMet: '2026-12-11' });
    await legVast({ totEnMet: '2026-11-20' });
    await afwezigheid.legVast(TARA, 'T-V2', { medewerker: 'C-30', van: '2026-11-16' });
    const vanaf = verdeel.audit.length;

    const antwoord = await afwezigheid.bekijk(TARA, 'T-V1');

    expect(antwoord).toEqual({
      team: 'T-V1',
      afwezigheden: [
        { id: 'AF-2', medewerker: 'C-15', van: '2026-11-16', totEnMet: '2026-11-20' },
        { id: 'AF-1', medewerker: 'C-20', van: '2026-12-07', totEnMet: '2026-12-11' },
      ],
    });
    expect(Object.keys(antwoord)).toEqual(AFWEZIGHEID_VELDEN.antwoord);
    expect(Object.keys(antwoord.afwezigheden[0] ?? {}).sort()).toEqual([...AFWEZIGHEID_VELDEN.afwezigheid].sort());
    expect(handelingen(vanaf)).toEqual([['TL-1', 'afwezigheid raadplegen', 'team', 'T-V1', 'werk verdelen']]);
  });

  it('de periode hoort bij de medewerker: de teamleider van een ander team met dezelfde consulent ziet en wijzigt haar ook', async () => {
    await legVast();
    const andere = { ...TARA, id: 'TL-2' };

    expect((await perioden(andere, 'T-V2')).map((p) => p.medewerker)).toEqual(['C-15']);
    await afwezigheid.zetEinddatum(andere, 'T-V2', 'AF-1', '2026-11-20');
    expect((await perioden())[0]?.totEnMet).toBe('2026-11-20');
  });

  it('wat voorbij is, staat er niet meer in en is niet meer te wijzigen', async () => {
    await legVast({ totEnMet: '2026-11-20' });
    vandaag = '2026-11-21';

    expect(await perioden()).toEqual([]);
    await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', null)).rejects.toBeInstanceOf(TeamNietGevonden);
    await expect(afwezigheid.verwijder(TARA, 'T-V1', 'AF-1')).rejects.toBeInstanceOf(TeamNietGevonden);
    expect(opslag.perioden).toHaveLength(1);
  });

  it('een einde op gisteren: C-15 is er vandaag weer', async () => {
    await legVast({ van: '2026-11-09' });

    await afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', '2026-11-15');

    expect(await perioden()).toEqual([]);
  });

  it('verwijderen haalt de periode weg, met een auditregel op de medewerker', async () => {
    await legVast();
    await afwezigheid.verwijder(TARA, 'T-V1', 'AF-1');

    expect(opslag.perioden).toEqual([]);
    expect(handelingen().at(-1)).toEqual(['TL-1', 'afwezigheid verwijderen', 'medewerker', 'C-15', 'werk verdelen']);
  });
});

describe('weigeringen (golden case GC-241)', () => {
  const fout = (poging: Promise<unknown>) =>
    poging.then(
      () => undefined,
      (f: unknown) => f,
    );

  it('GC-241: twee perioden vallen niet samen, en een consulent buiten het team bestaat hier niet', async () => {
    await legVast({ totEnMet: '2026-11-20' });

    const samen = await fout(legVast({ van: '2026-11-20', totEnMet: '2026-11-27' }));
    expect(String(statusVoorWeigering(samen))).toBe('422');
    expect((samen as InvoerMetReden).reden).toBe('valt samen met een andere afwezigheid');

    const buiten = await fout(legVast({ medewerker: 'C-30' }));
    expect(String(statusVoorWeigering(buiten))).toBe('404');

    expect(opslag.perioden).toHaveLength(1);
    expect(handelingen(1)).toEqual([
      ['TL-1', 'afwezigheid vastleggen geweigerd', 'team', 'T-V1', 'werk verdelen'],
      ['TL-1', 'afwezigheid vastleggen geweigerd', 'team', 'T-V1', 'werk verdelen'],
    ]);

    // De dag na de vorige periode mag wel.
    expect(await legVast({ van: '2026-11-21' })).toMatchObject({ van: '2026-11-21', totEnMet: null });
  });

  it.each([
    ['geen consulent gekozen', { medewerker: ' ' }, 'medewerker ontbreekt'],
    ['geen begindatum', { van: undefined }, 'begindatum klopt niet'],
    ['een einde voor het begin', { totEnMet: '2026-11-15' }, 'einddatum voor begindatum'],
  ])('%s: 422 met de reden, en er staat niets', async (_naam, anders, reden) => {
    await expect(legVast(anders)).rejects.toEqual(new InvoerMetReden(reden as InvoerMetReden['reden']));
    expect(opslag.perioden).toEqual([]);
    expect(handelingen().map((r) => r[1])).toEqual(['afwezigheid vastleggen geweigerd']);
  });

  it('een nieuwe einddatum voor het begin of over een andere periode heen: 422, en er verandert niets', async () => {
    await legVast({ totEnMet: '2026-11-20' });
    await legVast({ van: '2026-12-01' });

    await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', '2026-11-15')).rejects.toMatchObject({
      reden: 'einddatum voor begindatum',
    });
    await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', null)).rejects.toMatchObject({
      reden: 'valt samen met een andere afwezigheid',
    });
    expect((await perioden())[0]?.totEnMet).toBe('2026-11-20');
  });

  const pogingen = (wie: typeof TARA, team: string) =>
    [
      ['raadplegen', () => afwezigheid.bekijk(wie, team)],
      ['vastleggen', () => afwezigheid.legVast(wie, team, { medewerker: 'C-15', van: '2026-12-01' })],
      ['wijzigen', () => afwezigheid.zetEinddatum(wie, team, 'AF-1', '2026-11-20')],
      ['verwijderen', () => afwezigheid.verwijder(wie, team, 'AF-1')],
    ] as const;

  it.each([
    ['teamleider van een ander team', { ...TARA, id: 'TL-2' }],
    ['consulent in het team', { ...TARA, id: 'C-15', rollen: ['consulent'] }],
    ['teamleider in het token, consulent in het team', { ...TARA, id: 'C-20' }],
    ['jeugdteamleider met het ID van de teamleider', { ...TARA, rollen: ['jeugdteamleider'] }],
    ['beheerder met het ID van de teamleider', { ...TARA, rollen: ['beheerder'] }],
  ])('%s: elke poging is 404 met één auditregel op het team, en er verandert niets', async (_naam, wie) => {
    await legVast();
    for (const [woord, poging] of pogingen(wie, 'T-V1')) {
      const vanaf = verdeel.audit.length;
      await expect(poging()).rejects.toEqual(new TeamNietGevonden());
      expect(handelingen(vanaf)).toEqual([[wie.id, `afwezigheid ${woord} geweigerd`, 'team', 'T-V1', 'werk verdelen']]);
    }
    expect(opslag.perioden).toEqual([{ id: 'AF-1', medewerker: 'C-15', van: '2026-11-16', totEnMet: null }]);
  });

  it('een periode van iemand die niet in dit team zit, bestaat voor deze teamleider niet', async () => {
    const andere = { ...TARA, id: 'TL-2' };
    await afwezigheid.legVast(andere, 'T-V2', { medewerker: 'C-30', van: '2026-11-16' });

    for (const id of ['AF-1', 'AF-9']) {
      await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', id, '2026-11-20')).rejects.toEqual(new TeamNietGevonden());
      await expect(afwezigheid.verwijder(TARA, 'T-V1', id)).rejects.toEqual(new TeamNietGevonden());
    }
  });

  it('is de medewerker bezet, dan een auditregel en verder niets; een periode die intussen weg is, is niet gevonden', async () => {
    await legVast();
    opslag.bezet = true;
    await expect(legVast({ van: '2027-01-04' })).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen().at(-1)).toEqual(['TL-1', 'afwezigheid vastleggen bezet', 'team', 'T-V1', 'werk verdelen']);

    opslag.bezet = false;
    opslag.bijVergrendelen = () => (opslag.perioden = []);
    await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', '2026-11-20')).rejects.toBeInstanceOf(TeamNietGevonden);
  });

  it('wie net geen teamleider meer is, legt niets meer vast: de lock op het team gaat vóór de toets', async () => {
    await legVast();
    opslag.bijVergrendelenTeam = () => (verdeel.teamleden = verdeel.teamleden.filter((l) => l.medewerker !== 'TL-1'));
    const vanaf = verdeel.audit.length;

    await expect(legVast({ medewerker: 'C-20' })).rejects.toBeInstanceOf(TeamNietGevonden);
    await expect(afwezigheid.zetEinddatum(TARA, 'T-V1', 'AF-1', '2026-11-20')).rejects.toBeInstanceOf(TeamNietGevonden);
    await expect(afwezigheid.verwijder(TARA, 'T-V1', 'AF-1')).rejects.toBeInstanceOf(TeamNietGevonden);

    expect(opslag.perioden).toEqual([{ id: 'AF-1', medewerker: 'C-15', van: '2026-11-16', totEnMet: null }]);
    expect(handelingen(vanaf).map((r) => r[1])).toEqual([
      'afwezigheid vastleggen geweigerd',
      'afwezigheid wijzigen geweigerd',
      'afwezigheid verwijderen geweigerd',
    ]);
  });

  it('is het team bezet, dan een auditregel en verder niets; bekijken wacht nergens op', async () => {
    verdeel.bezet.add('T-V1');

    await expect(legVast()).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen()).toEqual([['TL-1', 'afwezigheid vastleggen bezet', 'team', 'T-V1', 'werk verdelen']]);
    expect(await perioden()).toEqual([]);
  });
});
