import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { AlsnogInstemmen } from './alsnog-instemmen.js';
import { StandVeranderd } from './dossier.js';
import { EigenAanvraagInzien } from './eigen-aanvraag.js';
import { fout, klaarVoorVaststellen, opzet as opzetVaststellen, TARA, vlietdorp } from './vaststellen.testhulp.js';

// R-025 Later alsnog instemmen met berichten via het portaal (docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling
// "later alsnog instemmen"). Kees (P-1) deed de aanvraag A-1 op 2027-02-08; Marieke (P-2) meldde namens hem.
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const VERSIES = { versie: 1, verslagversie: 1 };
const GEWEIGERD = 'instemmen met het portaal geweigerd';

function opzet() {
  const o = opzetVaststellen();
  o.opslag.instemmingen.clear();
  o.klok.nu = '2027-02-10T09:00:00.000Z';
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    // In een andere gemeente bestaat niemand.
    persoonMetBsn: async (gemeente, bsn) => (gemeente === vlietdorp ? personen[bsn] : undefined),
    rollenBij: async (_g, melding, persoon) =>
      melding !== 'M-1' ? [] : persoon === 'P-1' ? ['cliënt'] : ['melder namens'],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  return {
    ...o,
    instemmen: new AlsnogInstemmen(portaal, o.opslag, () => o.klok.nu),
    inzien: new EigenAanvraagInzien(portaal, o.opslag, () => o.klok.nu),
  };
}

const keuze = async (o: ReturnType<typeof opzet>) => {
  const { instemmingPortaal, kanNogInstemmen } = await o.inzien.inzien(KEES, 'M-1');
  o.opslag.audit = [];
  return { instemmingPortaal, kanNogInstemmen };
};

describe('R-025 later alsnog instemmen met berichten via het portaal', () => {
  it('GC-201: tot het vaststellen kan de cliënt alsnog instemmen; het besluit komt dan in het portaal', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.klok.nu = '2027-02-10T09:00:00.000Z';
    expect(await keuze(o)).toEqual({ instemmingPortaal: false, kanNogInstemmen: true });

    // 5. Marieke meldde namens Kees, maar stemt niet namens hem in.
    expect(await fout(o.instemmen.stemIn(MARIEKE, 'M-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.regels()).toEqual([
      expect.objectContaining({ actor: 'P-2', handeling: GEWEIGERD, objecttype: 'melding', objectId: 'M-1' }),
    ]);
    expect(o.opslag.latereInstemmingen).toEqual([]);
    o.opslag.audit = [];

    // 1. Op 2027-02-10 stemt Kees in: één rij, één auditregel, geen bericht met terugwerkende kracht.
    await o.instemmen.stemIn(KEES, 'M-1');
    expect(o.opslag.latereInstemmingen).toEqual([
      { persoon: 'P-1', tijdstip: '2027-02-10T09:00:00.000Z', herkomst: 'later in het portaal' },
    ]);
    expect(o.regels()).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'instemmen met het portaal',
        objecttype: 'aanvraag',
        objectId: 'A-1',
        doel: 'aanvraag doen',
      },
    ]);
    expect(o.opslag.berichten).toEqual([]);
    expect(await keuze(o)).toEqual({ instemmingPortaal: true, kanNogInstemmen: false });

    // 2. Een tweede keer verandert er niets.
    const nogEens = await fout(o.instemmen.stemIn(KEES, 'M-1'));
    expect(nogEens).toBeInstanceOf(StandVeranderd);
    expect(nogEens).toMatchObject({ reden: 'al ingestemd' });
    expect(o.regels()).toEqual([
      expect.objectContaining({ handeling: 'instemmen met het portaal geweigerd', objectId: 'A-1' }),
    ]);
    expect(o.opslag.latereInstemmingen).toHaveLength(1);

    // 3. Het besluit van 2027-02-15 gaat via het portaal.
    o.klok.nu = '2027-02-15T10:00:00.000Z';
    expect(await o.vaststellen.stelVast(TARA, 'A-1', VERSIES)).toMatchObject({
      dagtekening: '2027-02-15',
      stand: 'bekendgemaakt',
    });
    expect(o.opslag.beschikkingen).toMatchObject([{ kanaal: 'portaal' }]);

    // 4. Zonder instemming vóór het vaststellen gaat het per post, en dan is het te laat.
    const zonder = opzet();
    await klaarVoorVaststellen(zonder);
    await zonder.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(await keuze(zonder)).toEqual({ instemmingPortaal: false, kanNogInstemmen: false });
    expect(await fout(zonder.instemmen.stemIn(KEES, 'M-1'))).toMatchObject({ reden: 'al vastgesteld' });
    expect(zonder.regels()).toEqual([expect.objectContaining({ handeling: GEWEIGERD, objectId: 'A-1' })]);
    expect(zonder.opslag.latereInstemmingen).toEqual([]);
    expect(zonder.opslag.beschikkingen).toMatchObject([{ kanaal: 'post' }]);
  });

  it('ligt het besluit klaar voor de post, dan is het te laat, ook als de cliënt intussen bij een andere zaak instemde', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    o.opslag.instemmingen.add('P-1');
    o.opslag.audit = [];
    // "Al ingestemd" zou zeggen dat dit besluit in het portaal komt.
    expect(await fout(o.instemmen.stemIn(KEES, 'M-1'))).toMatchObject({ reden: 'al vastgesteld' });
    expect(o.regels()).toEqual([expect.objectContaining({ handeling: GEWEIGERD, objectId: 'A-1' })]);
  });

  it('staat het besluit al in het portaal, dan is er al ingestemd', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.instemmen.stemIn(KEES, 'M-1');
    await o.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(o.opslag.beschikkingen).toMatchObject([{ kanaal: 'portaal' }]);
    expect(await fout(o.instemmen.stemIn(KEES, 'M-1'))).toMatchObject({ reden: 'al ingestemd' });
  });

  it('zonder aanvraag bestaat er niets om bij in te stemmen: dat kan bij het aanvragen', async () => {
    const o = opzet();
    o.opslag.aanvragen = [];
    expect(await keuze(o)).toEqual({ instemmingPortaal: false, kanNogInstemmen: false });
    expect(await fout(o.instemmen.stemIn(KEES, 'M-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.regels()).toMatchObject([{ handeling: GEWEIGERD, objecttype: 'melding', objectId: 'M-1' }]);
  });

  it.each([
    ['een consulent', { ...KEES, rollen: ['consulent'] }],
    ['dezelfde persoon in een andere gemeente', { ...KEES, gemeente: parseGemeente('heuvelstad', ['heuvelstad']) }],
  ])('%s: niet gevonden, met een auditregel', async (_wie, inwoner) => {
    const o = opzet();
    expect(await fout(o.instemmen.stemIn(inwoner, 'M-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.opslag.audit).toMatchObject([{ gemeente: inwoner.gemeente, regel: { handeling: GEWEIGERD } }]);
    expect(o.opslag.latereInstemmingen).toEqual([]);
  });

  it('een onbekende melding: niet gevonden, met een auditregel', async () => {
    const o = opzet();
    expect(await fout(o.instemmen.stemIn(KEES, 'M-9'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.regels()).toMatchObject([{ handeling: GEWEIGERD, objecttype: 'melding', objectId: 'M-9' }]);
  });

  it('tegelijk met het vaststellen: wie de lock het eerst heeft, bepaalt de weg (ADR-0033)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    const [vastgesteld, ingestemd] = await Promise.all([
      o.vaststellen.stelVast(TARA, 'A-1', VERSIES),
      fout(o.instemmen.stemIn(KEES, 'M-1')),
    ]);
    expect(vastgesteld).toMatchObject({ stand: 'vastgesteld, nog te versturen' });
    expect(ingestemd).toMatchObject({ reden: 'al vastgesteld' });
    expect(o.opslag.latereInstemmingen).toEqual([]);
  });

  it('de melding is even bezet: een eigen auditregel, en niets veranderd', async () => {
    const o = opzet();
    o.opslag.bezet.add('M-1');
    expect(await fout(o.instemmen.stemIn(KEES, 'M-1'))).toBeInstanceOf(MeldingBezet);
    expect(o.regels()).toMatchObject([{ handeling: 'instemmen met het portaal bezet', objectId: 'M-1' }]);
    expect(o.opslag.latereInstemmingen).toEqual([]);
  });
});
