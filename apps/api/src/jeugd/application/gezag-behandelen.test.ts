import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet } from './eigen-aanvraag.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';

// R-039 en R-040 Wat de consulent over het gezag vastlegt (docs/context/jeugd/regels.md), met de concept-cases V-J6, V-J9,
// V-J10 en V-J11 voor zover J5 ze raakt; het vaststellen zelf komt in J6. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const wie = (id: string, rol: string): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen: [rol] });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JOOST = wie('u-joost', 'jeugdteamleider');
const FATIMA = wie('u-fatima', 'consulent');
const PAAR = 'p-ouder p-kind';
const GEEN_BEZWAAR = { uitkomst: 'geen bezwaar gebleken', dag: '2027-03-10', manier: 'telefoon' };
const BEZWAAR = { uitkomst: 'bezwaar', dag: '2027-03-12', manier: 'telefoon' };

let opslag: GeheugenJeugdwerk;
let gezag: GezagBehandelen;
let zaken: JeugdzakenBehandelen;
let nu: string;

const toewijzing = (nummer: number, consulent: string) => ({
  aanvraag: 'JA-1',
  nummer,
  consulent,
  reden: nummer === 1 ? null : ('afwezig' as const),
  toelichting: null,
  actor: 'u-joost',
  tijdstip: '2027-02-22T10:00:00.000Z',
});

beforeEach(() => {
  nu = '2027-03-12T10:00:00.000Z';
  opslag = new GeheugenJeugdwerk();
  gezag = new GezagBehandelen(opslag, () => nu);
  zaken = new JeugdzakenBehandelen(opslag, () => nu);
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') }];
  opslag.toewijzingen = [toewijzing(1, 'u-jasmijn')];
  opslag.oppakkingen = [{ aanvraag: 'JA-1', nummer: 1 }];
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.gezag = {
    [PAAR]: { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: '2027-02-08T09:15:00.000Z' },
  };
});

const zaak = () => zaken.inzien(JASMIJN, 'JA-1');
const handelingen = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objectId, r.doel]);

describe('de uitkomst over de andere ouder (R-040)', () => {
  it('V-J9: zonder uitkomst staat er waarom er niet kan worden vastgesteld; er is nog geen taak', async () => {
    expect(await zaak()).toMatchObject({
      gezag: { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: '2027-02-08T09:15:00.000Z' },
      andereOuder: { nodig: true, houdtTegen: 'andere ouder niet vastgelegd', uitkomsten: [] },
      taken: [],
    });
  });

  it('V-J9: "niet bereikt" laat het besluit niet door en geeft de taak andere ouder, ook in de werkvoorraad', async () => {
    await gezag.legAndereOuderVast(JASMIJN, 'JA-1', { uitkomst: 'niet bereikt', dag: '2027-03-11', manier: 'brief' });

    expect(await zaak()).toMatchObject({
      andereOuder: { houdtTegen: 'andere ouder niet bereikt' },
      taken: ['andere ouder'],
    });
    expect((await zaken.werkvoorraad(JASMIJN))[0]?.taken).toEqual(['andere ouder']);
  });

  it('V-J10: eerst geen bezwaar, daarna toch bezwaar: de laatste telt en beide blijven zichtbaar', async () => {
    nu = '2027-03-10T10:00:00.000Z';
    await gezag.legAndereOuderVast(JASMIJN, 'JA-1', GEEN_BEZWAAR);
    expect((await zaak()).andereOuder.houdtTegen).toBeNull();

    nu = '2027-03-12T10:00:00.000Z';
    expect(await gezag.legAndereOuderVast(JASMIJN, 'JA-1', BEZWAAR)).toEqual({ id: 'JA-1', uitkomst: 'bezwaar' });

    const { andereOuder, taken } = await zaak();
    expect(andereOuder).toEqual({
      nodig: true,
      houdtTegen: 'bezwaar van de andere ouder',
      uitkomsten: [
        { ...BEZWAAR, vastgelegdOp: '2027-03-12T10:00:00.000Z' },
        { ...GEEN_BEZWAAR, vastgelegdOp: '2027-03-10T10:00:00.000Z' },
      ],
    });
    expect(taken).toEqual(['andere ouder']);
  });

  it('heeft nu één ouder het gezag, dan is er geen uitkomst nodig en geen taak', async () => {
    await gezag.legAndereOuderVast(JASMIJN, 'JA-1', BEZWAAR);
    opslag.gezag[PAAR] = { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: false, op: '2027-03-11T09:00:00.000Z' };

    expect(await zaak()).toMatchObject({ andereOuder: { nodig: false, houdtTegen: null }, taken: [] });
  });

  it('een invoerfout: niets vastgelegd, de reden en één auditregel zonder de invoer', async () => {
    const poging = gezag.legAndereOuderVast(JASMIJN, 'JA-1', { ...BEZWAAR, dag: '2027-03-13' });

    await expect(poging).rejects.toEqual(new JeugdinvoerGeweigerd('dag in de toekomst'));
    expect(opslag.uitkomsten).toEqual([]);
    expect(handelingen()).toEqual([['u-jasmijn', 'andere ouder vastleggen geweigerd', 'JA-1', 'jeugdhulp beoordelen']]);
  });
});

describe('de blokkade (R-039)', () => {
  it('V-J6: vastleggen, zien en opheffen; beide vastleggingen blijven, elk met een auditregel', async () => {
    await gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
    expect((await zaak()).blokkade).toEqual({ reden: 'uitspraak nog niet in de bron', sinds: nu });

    await gezag.hefBlokkadeOp(JASMIJN, 'JA-1');
    expect((await zaak()).blokkade).toBeNull();

    expect(opslag.blokkades.map((b) => [b.ouder, b.jeugdige, b.nummer, b.reden])).toEqual([
      ['p-ouder', 'p-kind', 1, 'uitspraak nog niet in de bron'],
      ['p-ouder', 'p-kind', 2, null],
    ]);
    expect(handelingen().filter(([, handeling]) => handeling !== 'raadplegen')).toEqual([
      ['u-jasmijn', 'blokkeren', 'JA-1', 'jeugdhulp beoordelen'],
      ['u-jasmijn', 'blokkade opheffen', 'JA-1', 'jeugdhulp beoordelen'],
    ]);
  });

  it('twee keer hetzelfde kan niet, en een reden buiten de lijst ook niet', async () => {
    await expect(gezag.hefBlokkadeOp(JASMIJN, 'JA-1')).rejects.toEqual(new JeugdstandPastNiet('geen blokkade'));
    await expect(gezag.blokkeer(JASMIJN, 'JA-1', { reden: '' })).rejects.toEqual(
      new JeugdinvoerGeweigerd('reden ontbreekt'),
    );
    await expect(gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'vermoeden MERKWOORD' })).rejects.toEqual(
      new JeugdinvoerGeweigerd('onbekende reden'),
    );
    await gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'onduidelijk wie het gezag heeft' });
    await expect(gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' })).rejects.toEqual(
      new JeugdstandPastNiet('al geblokkeerd'),
    );
    expect(opslag.blokkades).toHaveLength(1);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
  });
});

describe('wie dit mag (R-041)', () => {
  const elkeHandeling = (m: Jeugdmedewerker) => [
    () => gezag.legAndereOuderVast(m, 'JA-1', GEEN_BEZWAAR),
    () => gezag.blokkeer(m, 'JA-1', { reden: 'uitspraak nog niet in de bron' }),
    () => gezag.hefBlokkadeOp(m, 'JA-1'),
  ];

  it.each([JELLE, JOOST, FATIMA])('$id krijgt "niet gevonden", met een auditregel per poging', async (m) => {
    for (const handeling of elkeHandeling(m)) await expect(handeling()).rejects.toThrow(JeugdaanvraagNietGevonden);

    expect([opslag.uitkomsten, opslag.blokkades]).toEqual([[], []]);
    expect(handelingen().map(([, handeling]) => handeling)).toEqual([
      'andere ouder vastleggen geweigerd',
      'blokkeren geweigerd',
      'blokkade opheffen geweigerd',
    ]);
  });

  it('V-J11: na het herverdelen kan Jasmijn niets meer vastleggen; Jelle pas nadat hij oppakt, en hij krijgt de taak', async () => {
    await gezag.legAndereOuderVast(JASMIJN, 'JA-1', BEZWAAR);
    opslag.toewijzingen.push(toewijzing(2, 'u-jelle'));

    await expect(gezag.legAndereOuderVast(JASMIJN, 'JA-1', GEEN_BEZWAAR)).rejects.toThrow(JeugdaanvraagNietGevonden);
    await expect(gezag.legAndereOuderVast(JELLE, 'JA-1', GEEN_BEZWAAR)).rejects.toEqual(
      new JeugdstandPastNiet('nog niet opgepakt'),
    );
    expect(await zaken.werkvoorraad(JELLE)).toMatchObject([{ stand: 'toegewezen', taken: ['andere ouder'] }]);

    await zaken.pakOp(JELLE, 'JA-1');
    await gezag.legAndereOuderVast(JELLE, 'JA-1', GEEN_BEZWAAR);
    expect(opslag.uitkomsten.map((u) => [u.nummer, u.uitkomst, u.actor])).toEqual([
      [1, 'bezwaar', 'u-jasmijn'],
      [2, 'geen bezwaar gebleken', 'u-jelle'],
    ]);
  });

  it('de aanvraag is bezet: niets vastgelegd, met een auditregel', async () => {
    opslag.bezet = true;
    await expect(gezag.legAndereOuderVast(JASMIJN, 'JA-1', BEZWAAR)).rejects.toThrow(MeldingBezet);
    expect(handelingen().map(([, handeling]) => handeling)).toEqual(['andere ouder vastleggen bezet']);
  });
});
