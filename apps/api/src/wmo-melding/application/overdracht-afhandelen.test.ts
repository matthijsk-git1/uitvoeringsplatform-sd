import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GeheugenTaakopslag } from './geheugen-taakopslag.testhulp.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { AFGEHANDELD_VELDEN, OverdrachtAfhandelen, TaakAlAfgehandeld } from './overdracht-afhandelen.js';

// De taak `overdracht` afhandelen (R-010, besluit 6; ADR-0029, aanvulling 2026-12-05). Synthetische ID's.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const TIJDSTIP = '2026-11-20T10:00:00.000Z';

function opzet() {
  const opslag = new GeheugenTaakopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.taken = [
    { id: 'T-1', melding: 'M-1', soort: 'overdracht', correctieverzoek: null, afgehandeld: null },
    { id: 'T-2', melding: 'M-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', afgehandeld: null },
    { id: 'T-3', melding: 'M-1', soort: 'mogelijke dubbele persoon', correctieverzoek: null, afgehandeld: null },
  ];
  return { opslag, afhandelen: new OverdrachtAfhandelen(opslag, () => TIJDSTIP) };
}

const regel = (actor: string, handeling: string, objecttype: string, objectId: string) => ({
  gemeente: 'vlietdorp',
  regel: { actor, actortype: 'medewerker', handeling, objecttype, objectId, doel: 'onderzoek' },
});

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('een taak overdracht afhandelen (besluit 6)', () => {
  it('de consulent van de melding: afgehandeld door haar, nu; één auditregel op de taak', async () => {
    const { opslag, afhandelen } = opzet();

    const uitkomst = await afhandelen.handelAf(C15, 'M-1', 'T-1');

    expect(uitkomst).toEqual({ taak: 'T-1', status: 'afgehandeld' });
    expect(Object.keys(uitkomst)).toEqual([...AFGEHANDELD_VELDEN]);
    expect(opslag.taken.find((t) => t.id === 'T-1')?.afgehandeld).toEqual({ door: 'C-15', tijdstip: TIJDSTIP });
    expect(opslag.audit).toEqual([regel('C-15', 'taak afhandelen', 'taak', 'T-1')]);
  });

  it('een tweede keer: 409 met een auditregel op de taak; de eerste afhandeling blijft', async () => {
    const { opslag, afhandelen } = opzet();
    await afhandelen.handelAf(C15, 'M-1', 'T-1');

    expect(await fout(afhandelen.handelAf(C15, 'M-1', 'T-1'))).toBeInstanceOf(TaakAlAfgehandeld);
    expect(opslag.audit.at(-1)).toEqual(regel('C-15', 'taak afhandelen geweigerd', 'taak', 'T-1'));
    expect(opslag.taken.find((t) => t.id === 'T-1')?.afgehandeld).toEqual({ door: 'C-15', tijdstip: TIJDSTIP });
  });

  it.each([
    ['een collega zonder toewijzing', C20, 'M-1', 'T-1'],
    ['zonder rol consulent', { ...C15, rollen: ['teamleider'] }, 'M-1', 'T-1'],
    ['een melding die niet bestaat', C15, 'M-9', 'T-1'],
    ['een taak die niet bestaat', C15, 'M-1', 'T-9'],
    ['een taak correctieverzoek: die handelt het verslag af (R-017)', C15, 'M-1', 'T-2'],
    ['een taak mogelijke dubbele persoon: nog niet (V7)', C15, 'M-1', 'T-3'],
  ])('%s: niet gevonden, een auditregel op de melding, niets afgehandeld', async (_naam, wie, melding, taak) => {
    const { opslag, afhandelen } = opzet();

    expect(await fout(afhandelen.handelAf(wie, melding, taak))).toBeInstanceOf(MeldingNietGevonden);
    expect(opslag.audit).toEqual([regel(wie.id, 'taak afhandelen geweigerd', 'melding', melding)]);
    expect(opslag.taken.every((t) => t.afgehandeld === null)).toBe(true);
  });

  it('een taak van een andere melding, met de melding van jezelf in het adres: niet gevonden', async () => {
    const { opslag, afhandelen } = opzet();
    opslag.meldingen.push({
      id: 'M-2',
      zaaknummer: '2027-000002',
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'C-20',
      status: 'in behandeling',
      team: 'T-V1',
    });
    opslag.taken.push({ id: 'T-4', melding: 'M-2', soort: 'overdracht', correctieverzoek: null, afgehandeld: null });

    expect(await fout(afhandelen.handelAf(C15, 'M-1', 'T-4'))).toBeInstanceOf(MeldingNietGevonden);
    expect(opslag.taken.find((t) => t.id === 'T-4')?.afgehandeld).toBeNull();
  });

  it('een nieuwere overdracht liet de taak vervallen: 409, en ze blijft onafgehandeld (AUD-067)', async () => {
    const { opslag, afhandelen } = opzet();
    opslag.taken.push({ id: 'T-9', melding: 'M-1', soort: 'overdracht', correctieverzoek: null, afgehandeld: null });

    expect(await fout(afhandelen.handelAf(C15, 'M-1', 'T-1'))).toBeInstanceOf(TaakAlAfgehandeld);
    expect(opslag.audit).toEqual([regel('C-15', 'taak afhandelen geweigerd', 'taak', 'T-1')]);
    await afhandelen.handelAf(C15, 'M-1', 'T-9');
    expect(opslag.taken.filter((t) => t.afgehandeld !== null).map((t) => t.id)).toEqual(['T-9']);
  });

  it('even bezet: MeldingBezet en een auditregel "taak afhandelen bezet" op de melding (ADR-0033)', async () => {
    const { opslag, afhandelen } = opzet();
    opslag.bezet.add('M-1');

    expect(await fout(afhandelen.handelAf(C15, 'M-1', 'T-1'))).toBeInstanceOf(MeldingBezet);
    expect(opslag.audit).toEqual([regel('C-15', 'taak afhandelen bezet', 'melding', 'M-1')]);
  });

  it('twee keer tegelijk: één afgehandeld, de ander 409 (de lock, LES-0015)', async () => {
    const { opslag, afhandelen } = opzet();

    const uitkomsten = await Promise.allSettled([
      afhandelen.handelAf(C15, 'M-1', 'T-1'),
      afhandelen.handelAf(C15, 'M-1', 'T-1'),
    ]);

    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    const geweigerd = uitkomsten.find((u): u is PromiseRejectedResult => u.status === 'rejected');
    expect(geweigerd?.reason).toBeInstanceOf(TaakAlAfgehandeld);
    expect(opslag.audit.map((a) => a.regel.handeling).sort()).toEqual(['taak afhandelen', 'taak afhandelen geweigerd']);
  });
});
