import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { DubbelePersoonBeoordelen, RedenGeenDubbeleOngeldig, VERGELEKEN_VELDEN } from './dubbele-persoon-beoordelen.js';
import { GeheugenTaakopslag } from './geheugen-taakopslag.testhulp.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { TaakAlAfgehandeld } from './overdracht-afhandelen.js';

// De taak `mogelijke dubbele persoon` beoordelen (R-006, AUD-076; ADR-0029, aanvulling 2026-12-25). Synthetische ID's en gegevens.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const TIJDSTIP = '2026-11-20T10:00:00.000Z';
const SAM = { voornamen: 'Sam', postcode: '0000 ZZ', huisnummer: '7' };

function opzet(kandidaat = { ...SAM, postcode: '0000 YY', huisnummer: '12' }) {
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
    { id: 'T-1', melding: 'M-1', soort: 'mogelijke dubbele persoon', correctieverzoek: null, afgehandeld: null },
    { id: 'T-2', melding: 'M-1', soort: 'overdracht', correctieverzoek: null, afgehandeld: null },
  ];
  opslag.dubbelen.set('T-1', { persoon: SAM, kandidaat: { ...kandidaat, id: 'P-9' } });
  return { opslag, beoordelen: new DubbelePersoonBeoordelen(opslag, () => TIJDSTIP) };
}

const regel = (actor: string, handeling: string, objecttype: string, objectId: string) => ({
  gemeente: 'vlietdorp',
  regel: { actor, actortype: 'medewerker', handeling, objecttype, objectId, doel: 'onderzoek' },
});

const fout = (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => Promise.reject(new Error('Verwachtte een weigering')),
    (f: unknown) => f,
  );

describe('een mogelijke dubbele persoon beoordelen (R-006, AUD-076)', () => {
  it('GC-247: alleen wat gelijk is en wat niet, en met een reden is de taak dicht', async () => {
    const { opslag, beoordelen } = opzet();

    const vergeleken = await beoordelen.vergelijk(C15, 'M-1', 'T-1');

    expect(vergeleken).toEqual({ taak: 'T-1', voornamen: 'gelijk', postcode: 'verschilt', huisnummer: 'verschilt' });
    expect(Object.keys(vergeleken)).toEqual([...VERGELEKEN_VELDEN]);
    for (const gegeven of ['Sam', '0000 YY', '12', 'P-9']) expect(JSON.stringify(vergeleken)).not.toContain(gegeven);
    expect(opslag.audit).toEqual([
      regel('C-15', 'raadplegen', 'taak', 'T-1'),
      regel('C-15', 'raadplegen', 'persoon', 'P-9'),
    ]);

    opslag.audit = [];
    expect(await beoordelen.geenDubbele(C15, 'M-1', 'T-1', 'gegevens verschillen')).toEqual({
      taak: 'T-1',
      status: 'afgehandeld',
    });
    expect(opslag.taken[0]?.afgehandeld).toEqual({ door: 'C-15', tijdstip: TIJDSTIP });
    expect(opslag.redenen.get('T-1')).toBe('gegevens verschillen');
    // De reden toetst of er echt iets verschilt: ook dat is een raadpleging van de andere persoon.
    expect(opslag.audit).toEqual([
      regel('C-15', 'raadplegen', 'persoon', 'P-9'),
      regel('C-15', 'taak afhandelen', 'taak', 'T-1'),
    ]);
  });

  it('alles gelijk: alleen met een vastgestelde identiteit is het geen dubbele', async () => {
    const { opslag, beoordelen } = opzet(SAM);

    const geweigerd = await fout(beoordelen.geenDubbele(C15, 'M-1', 'T-1', 'gegevens verschillen'));
    expect(geweigerd).toBeInstanceOf(RedenGeenDubbeleOngeldig);
    expect((geweigerd as RedenGeenDubbeleOngeldig).reden).toBe('gegevens verschillen niet');
    // De weigering zegt dat alles overeenkomt: ook dan een raadpleging van de andere persoon.
    expect(opslag.audit).toEqual([
      regel('C-15', 'raadplegen', 'persoon', 'P-9'),
      regel('C-15', 'taak afhandelen geweigerd', 'taak', 'T-1'),
    ]);
    expect(opslag.taken[0]?.afgehandeld).toBeNull();

    opslag.audit = [];
    await beoordelen.geenDubbele(C15, 'M-1', 'T-1', 'identiteit vastgesteld');
    expect(opslag.redenen.get('T-1')).toBe('identiteit vastgesteld');
    expect(opslag.audit).toEqual([regel('C-15', 'taak afhandelen', 'taak', 'T-1')]);
  });

  it.each([
    [undefined, 'reden ontbreekt'],
    ['iemand anders', 'onbekende reden'],
  ] as const)('reden %s: %s, en de taak blijft open', async (reden, verwacht) => {
    const { opslag, beoordelen } = opzet();
    const geweigerd = await fout(beoordelen.geenDubbele(C15, 'M-1', 'T-1', reden));
    expect((geweigerd as RedenGeenDubbeleOngeldig).reden).toBe(verwacht);
    expect(opslag.taken[0]?.afgehandeld).toBeNull();
    expect(opslag.audit).toEqual([regel('C-15', 'taak afhandelen geweigerd', 'taak', 'T-1')]);
  });

  it.each([
    ['een collega zonder toewijzing', C20, 'M-1', 'T-1'],
    ['zonder rol consulent', { ...C15, rollen: ['teamleider'] }, 'M-1', 'T-1'],
    ['een melding die niet bestaat', C15, 'M-9', 'T-1'],
    ['een taak die niet bestaat', C15, 'M-1', 'T-9'],
    ['een taak van een andere soort', C15, 'M-1', 'T-2'],
  ])('%s: niet gevonden, met een auditregel op de melding en zonder raadpleging', async (_naam, wie, melding, taak) => {
    const { opslag, beoordelen } = opzet();

    expect(await fout(beoordelen.vergelijk(wie, melding, taak))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(beoordelen.geenDubbele(wie, melding, taak, 'identiteit vastgesteld'))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(opslag.audit).toEqual([
      regel(wie.id, 'raadplegen geweigerd', 'melding', melding),
      regel(wie.id, 'taak afhandelen geweigerd', 'melding', melding),
    ]);
    expect(opslag.taken.every((t) => t.afgehandeld === null)).toBe(true);
  });

  it('al afgehandeld: 409, ook voor vergelijken; van de andere persoon is dan niets meer te zien', async () => {
    const { opslag, beoordelen } = opzet();
    await beoordelen.geenDubbele(C15, 'M-1', 'T-1', 'identiteit vastgesteld');
    opslag.audit = [];

    expect(await fout(beoordelen.vergelijk(C15, 'M-1', 'T-1'))).toBeInstanceOf(TaakAlAfgehandeld);
    expect(await fout(beoordelen.geenDubbele(C15, 'M-1', 'T-1', 'gegevens verschillen'))).toBeInstanceOf(
      TaakAlAfgehandeld,
    );
    expect(opslag.audit).toEqual([
      regel('C-15', 'raadplegen geweigerd', 'taak', 'T-1'),
      regel('C-15', 'taak afhandelen geweigerd', 'taak', 'T-1'),
    ]);
    expect(opslag.redenen.get('T-1')).toBe('identiteit vastgesteld');
  });

  it('even bezet: MeldingBezet, met een auditregel op de melding (ADR-0033)', async () => {
    const { opslag, beoordelen } = opzet();
    opslag.bezet.add('M-1');

    expect(await fout(beoordelen.vergelijk(C15, 'M-1', 'T-1'))).toBeInstanceOf(MeldingBezet);
    expect(opslag.audit).toEqual([regel('C-15', 'raadplegen bezet', 'melding', 'M-1')]);
  });
});
