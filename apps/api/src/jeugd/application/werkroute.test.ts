import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import {
  JEUGDTEAM_VELDEN,
  JeugdtoewijzingVeranderd,
  JeugdwerkVerdelen,
  ToewijzenGeweigerd,
} from './jeugdwerk-verdelen.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import { GeenJeugdrol, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JEUGDWERK_VELDEN, JEUGDZAAK_VELDEN, JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';

// R-041 Behandelen en verdelen (docs/context/jeugd/regels.md), met de concept-cases V-J11, V-J21 en V-J23 uit
// docs/context/jeugd/wacht-op-plan/ voor zover J4 ze raakt; de beoordeling uit V-J11 komt in J6. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JOOST = wie('u-joost', 'jeugdteamleider');
const FATIMA = wie('u-fatima', 'consulent');
const TARA = wie('u-tara', 'teamleider', 'toetser', 'besluitvormer');
const BRAM = wie('u-bram', 'beheerder');
const JORIEN: Jeugdmedewerker = { id: 'u-jorien', gemeente: HEUVELSTAD, rollen: ['jeugdconsulent'] };
const NU = '2027-02-22T10:00:00.000Z';

let opslag: GeheugenJeugdwerk;
let zaken: JeugdzakenBehandelen;
let werk: JeugdwerkVerdelen;

beforeEach(() => {
  opslag = new GeheugenJeugdwerk();
  zaken = new JeugdzakenBehandelen(opslag, () => NU);
  werk = new JeugdwerkVerdelen(opslag, () => NU);
  opslag.teams = [
    {
      gemeente: 'vlietdorp',
      id: 'jeugd',
      naam: 'Team Jeugd',
      leiders: ['u-joost'],
      consulenten: ['u-jelle', 'u-jasmijn'],
    },
    { gemeente: 'vlietdorp', id: 'jeugd-oost', naam: 'Jeugd Oost', leiders: ['u-ander'], consulenten: ['u-jip'] },
  ];
  opslag.namen = { 'u-jasmijn': 'Jasmijn Synthetisch', 'u-jelle': 'Jelle Synthetisch' };
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2019-02-23' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') },
    {
      gemeente: 'vlietdorp',
      aanvraag: jeugdaanvraag('JA-2', { datumVanOntvangst: kalenderdatum('2027-02-01') }),
    },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-3', { team: 'jeugd-oost' }) },
  ];
});

const auditVanaf = (vanaf = 0) =>
  opslag.audit.slice(vanaf).map(({ gemeente, regel: r }) => [gemeente, r.actor, r.handeling, r.objectId, r.doel]);
const geefAan = (naar: string, van: string | null = null, extra: object = {}, id = 'JA-1') =>
  werk.wijsToe(JOOST, id, { van, naar, ...extra });

describe('de route: toewijzen, zien, oppakken', () => {
  it('de teamleider wijst toe, de consulent ziet de zaak en pakt haar bewust op', async () => {
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    expect(await geefAan('u-jasmijn')).toEqual({ id: 'JA-1', consulent: 'u-jasmijn' });

    const regel = {
      id: 'JA-1',
      zaaknummer: '2027-000001',
      weg: 'portaal',
      datumVanOntvangst: '2027-02-08',
      voorziening: 'ambulante jeugdhulp',
      beslissing: {
        einddatum: '2027-04-05',
        uitleg: expect.stringContaining('Algemene wet bestuursrecht'),
        staatStil: false,
      },
      termijn: { status: 'ruim', resterendeDagen: 42 },
      besluit: 'geen concept',
      wachtOp: 'consulent',
      taken: [],
    };
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([{ ...regel, stand: 'toegewezen' }]);
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toEqual({
      ...regel,
      stand: 'toegewezen',
      hulpvraag: 'Synthetische hulpvraag MERKWOORD',
      verwijzing: null,
      // Kai wordt pas morgen acht.
      kind: { naam: 'Kai Synthetisch', leeftijd: 7, wordtTwaalfOp: null },
      aanvrager: { naam: 'Olga Synthetisch' },
      instemmingPortaal: false,
      // Over dit gezin is de bron hier nooit bevraagd; dat staat er dan ook (gezag-behandelen.test.ts toetst de rest).
      gezag: null,
      andereOuder: { nodig: false, houdtTegen: null, uitkomsten: [] },
      blokkade: null,
      woonplaats: { houdtTegen: 'woonplaats niet vastgelegd', vastgelegd: null },
      toewijzing: null,
      intrekking: null,
      dossier: { geslotenOp: null, openstaand: ['besluit niet bekendgemaakt'], bezwaarTot: null, bewaring: null },
    });
    // Openen is geen oppakken.
    expect(opslag.oppakkingen).toEqual([]);

    expect(await zaken.pakOp(JASMIJN, 'JA-1')).toEqual({ id: 'JA-1', stand: 'in behandeling' });
    expect((await zaken.werkvoorraad(JASMIJN))[0]?.stand).toBe('in behandeling');
    const beoordelen = 'jeugdhulp beoordelen';
    expect(auditVanaf()).toEqual([
      ['vlietdorp', 'u-joost', 'toewijzen', 'JA-1', 'jeugd werk verdelen'],
      ['vlietdorp', 'u-jasmijn', 'raadplegen', 'JA-1', beoordelen],
      ['vlietdorp', 'u-jasmijn', 'raadplegen', 'JA-1', beoordelen],
      ['vlietdorp', 'u-jasmijn', 'oppakken', 'JA-1', beoordelen],
      ['vlietdorp', 'u-jasmijn', 'raadplegen', 'JA-1', beoordelen],
    ]);
  });

  it('nog een keer oppakken verandert niets en geeft geen auditregel', async () => {
    await geefAan('u-jasmijn');
    await zaken.pakOp(JASMIJN, 'JA-1');
    const na = opslag.audit.length;
    expect(await zaken.pakOp(JASMIJN, 'JA-1')).toEqual({ id: 'JA-1', stand: 'in behandeling' });
    expect(opslag.oppakkingen).toHaveLength(1);
    expect(opslag.audit).toHaveLength(na);
  });

  it('de velden liggen vast, en nergens staat een BSN', async () => {
    await geefAan('u-jasmijn');
    const [regel] = await zaken.werkvoorraad(JASMIJN);
    expect(Object.keys(regel ?? {})).toEqual(JEUGDWERK_VELDEN);
    const zaak = await zaken.inzien(JASMIJN, 'JA-1');
    expect(Object.keys(zaak).sort()).toEqual([...JEUGDZAAK_VELDEN].sort());
    expect(Object.keys(zaak.kind)).toEqual(['naam', 'leeftijd', 'wordtTwaalfOp']);
    expect(Object.keys(zaak.aanvrager ?? {})).toEqual(['naam']);
  });
});

describe('wat het besluit straks tegenhoudt, staat er al bij het toewijzen (AUD-002, AUD-004)', () => {
  it.each([
    // De dag verraadt de geboortedatum: ze staat er alleen als ze de behandeling kan raken.
    ['2016-02-23', 10, null],
    ['2016-02-22', 11, '2028-02-22'],
    ['2015-02-23', 11, '2027-02-23'],
    ['2015-02-22', 12, null],
    [null, null, null],
  ])('geboren op %s: %s jaar, en wordt twaalf op %s', async (geboortedatum, leeftijd, wordtTwaalfOp) => {
    opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum };
    await geefAan('u-jasmijn');
    expect((await zaken.inzien(JASMIJN, 'JA-1')).kind).toEqual({ naam: 'Kai Synthetisch', leeftijd, wordtTwaalfOp });
  });

  it('of de ouder instemde met berichten via het portaal', async () => {
    opslag.aanvragen = [
      { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1', { instemmingPortaalOp: '2027-02-08T09:15:00.000Z' }) },
    ];
    await geefAan('u-jasmijn');
    expect((await zaken.inzien(JASMIJN, 'JA-1')).instemmingPortaal).toBe(true);
  });
});

describe('wat de teamleider ziet', () => {
  it('alleen het eigen team, op beslisdatum, met de consulenten op naam en zonder de inhoud', async () => {
    await geefAan('u-jasmijn');
    const vanaf = opslag.audit.length;
    const teams = await werk.teams(JOOST);

    expect(teams.map((t) => [t.id, t.aanvragen.map((a) => [a.id, a.stand, a.consulent])])).toEqual([
      [
        'jeugd',
        [
          ['JA-2', 'nog niet toegewezen', null],
          ['JA-1', 'toegewezen', 'u-jasmijn'],
        ],
      ],
    ]);
    expect(teams[0]?.consulenten.map((c) => c.naam)).toEqual(['Jasmijn Synthetisch', 'Jelle Synthetisch']);
    expect(teams[0]?.aanvragen.map((a) => a.wachtOp)).toEqual(['teamleider', 'consulent']);
    // De termijnstatus (R-038): JA-2 is een week eerder ontvangen, en schuift door Tweede Paasdag een dag op.
    expect(teams[0]?.aanvragen.map((a) => a.termijn)).toEqual([
      { status: 'ruim', resterendeDagen: 36 },
      { status: 'ruim', resterendeDagen: 42 },
    ]);
    for (const team of teams) {
      expect(Object.keys(team)).toEqual(JEUGDTEAM_VELDEN.team);
      for (const ander of team.andereTeams) expect(Object.keys(ander)).toEqual(['id', 'naam']);
      for (const a of team.aanvragen) expect(Object.keys(a)).toEqual(JEUGDTEAM_VELDEN.aanvraag);
    }
    const alles = JSON.stringify(teams);
    for (const inhoud of ['MERKWOORD', 'Kai', 'Olga', 'ambulante']) expect(alles).not.toContain(inhoud);
    expect(auditVanaf(vanaf).map((r) => r.slice(2))).toEqual(
      ['jeugd', 'JA-2', 'JA-1'].map((id) => ['raadplegen', id, 'jeugd werk verdelen']),
    );
  });

  it('boven het team staan de aanvragen waarbij de e-mail na 48 uur nog niet weg is, ook een zonder regel in de lijst (R-037, AUD-045)', async () => {
    const bericht = (id: string, aanvraag: string, toegankelijkOp: string): Jeugdbericht => ({
      id,
      aanvraag,
      persoon: 'p-ouder',
      soort: 'aanvraag ingetrokken',
      inhoud: {
        ingetrokkenOp: kalenderdatum('2027-02-19'),
        weg: 'telefoon',
        dagtekening: kalenderdatum('2027-02-19'),
        aanvraagdatum: kalenderdatum('2027-02-08'),
        voorziening: 'ambulante jeugdhulp',
        kind: 'Kai Synthetisch',
        gevolg: 'x',
        daarna: 'x',
      },
      toegankelijkOp,
    });
    opslag.berichten = [
      bericht('b-1', 'JA-1', '2027-02-20T09:59:59.000Z'),
      bericht('b-2', 'JA-2', '2027-02-20T10:00:00.000Z'),
      bericht('b-3', 'JA-3', '2027-02-19T10:00:00.000Z'),
    ];
    const vanaf = opslag.audit.length;

    // JA-2 is precies 48 uur geleden; JA-3 ligt bij een team van een ander.
    expect((await werk.teams(JOOST)).map((t) => [t.id, t.emailNietVerstuurd])).toEqual([
      ['jeugd', [{ id: 'JA-1', zaaknummer: '2027-000001' }]],
    ]);
    expect(auditVanaf(vanaf).map((r) => r[3])).toEqual(['jeugd', 'JA-2', 'JA-1']);

    opslag.gemaild.add('b-1');
    expect((await werk.teams(JOOST))[0]?.emailNietVerstuurd).toEqual([]);
  });

  it('de teamleider opent en behandelt niets', async () => {
    await expect(zaken.inzien(JOOST, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await expect(zaken.pakOp(JOOST, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
  });
});

describe('herverdelen (V-J11)', () => {
  it('de vorige consulent heeft direct geen toegang meer; de nieuwe moet zelf oppakken', async () => {
    await geefAan('u-jasmijn');
    await zaken.pakOp(JASMIJN, 'JA-1');
    const vanaf = opslag.audit.length;

    await geefAan('u-jelle', 'u-jasmijn', { reden: 'afwezig' });

    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    await expect(zaken.inzien(JASMIJN, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await expect(zaken.pakOp(JASMIJN, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect((await zaken.werkvoorraad(JELLE)).map((r) => [r.id, r.stand])).toEqual([['JA-1', 'toegewezen']]);
    expect((await zaken.pakOp(JELLE, 'JA-1')).stand).toBe('in behandeling');
    expect(auditVanaf(vanaf).map((r) => r.slice(1, 4))).toEqual([
      ['u-joost', 'herverdelen', 'JA-1'],
      ['u-jasmijn', 'raadplegen geweigerd', 'JA-1'],
      ['u-jasmijn', 'oppakken geweigerd', 'JA-1'],
      ['u-jelle', 'raadplegen', 'JA-1'],
      ['u-jelle', 'oppakken', 'JA-1'],
    ]);
    expect(opslag.toewijzingen).toMatchObject([
      { nummer: 1, consulent: 'u-jasmijn', reden: null },
      { nummer: 2, consulent: 'u-jelle', reden: 'afwezig', actor: 'u-joost', tijdstip: NU },
    ]);
  });

  it('komt de zaak terug bij wie haar eerder oppakte, dan telt dat oude oppakken niet', async () => {
    await geefAan('u-jasmijn');
    await zaken.pakOp(JASMIJN, 'JA-1');
    await geefAan('u-jelle', 'u-jasmijn', { reden: 'afwezig' });
    await geefAan('u-jasmijn', 'u-jelle', { reden: 'te hoge belasting' });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).stand).toBe('toegewezen');
  });

  it('op een verouderde lijst: 409, ook als de reden ontbreekt; er verandert niets', async () => {
    await geefAan('u-jasmijn');
    await expect(geefAan('u-jelle')).rejects.toBeInstanceOf(JeugdtoewijzingVeranderd);
    expect(opslag.toewijzingen).toHaveLength(1);
    expect(auditVanaf().at(-1)?.[2]).toBe('toewijzen geweigerd');
  });

  it('een invoerfout: 422 met de reden, met een auditregel', async () => {
    await geefAan('u-jasmijn');
    await expect(geefAan('u-jelle', 'u-jasmijn')).rejects.toEqual(new ToewijzenGeweigerd('reden ontbreekt'));
    expect(auditVanaf().at(-1)?.[2]).toBe('toewijzen geweigerd');
  });

  it.each([
    ['een consulent van een ander team', 'u-jip', 'JA-1'],
    ['een consulent van de Wmo', 'u-fatima', 'JA-1'],
    ['de teamleider zelf', 'u-joost', 'JA-1'],
    ['een aanvraag van een ander team', 'u-jip', 'JA-3'],
    ['een nummer dat niet bestaat', 'u-jasmijn', 'JA-9'],
  ])('%s: niet gevonden, met één auditregel', async (_omschrijving, naar, id) => {
    await expect(geefAan(naar, null, {}, id)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(auditVanaf()).toEqual([['vlietdorp', 'u-joost', 'toewijzen geweigerd', id, 'jeugd werk verdelen']]);
    expect(opslag.toewijzingen).toEqual([]);
  });

  it('een bezette aanvraag: bezet, met een auditregel, en er verandert niets', async () => {
    await geefAan('u-jasmijn');
    const vanaf = opslag.audit.length;
    opslag.bezet = true;
    await expect(geefAan('u-jelle', 'u-jasmijn', { reden: 'afwezig' })).rejects.toBeInstanceOf(MeldingBezet);
    await expect(zaken.pakOp(JASMIJN, 'JA-1')).rejects.toBeInstanceOf(MeldingBezet);
    expect(auditVanaf(vanaf).map((r) => r[2])).toEqual(['toewijzen bezet', 'oppakken bezet']);
    expect(opslag.toewijzingen).toHaveLength(1);
  });
});

describe('naar een ander Jeugdteam (R-041, AUD-017)', () => {
  const ANDER = wie('u-ander', 'jeugdteamleider');
  const JIP = wie('u-jip', 'jeugdconsulent');
  const naarOost = (anders: object = {}, m = JOOST, id = 'JA-1') =>
    werk.naarAnderTeam(m, id, { van: 'u-jasmijn', naar: 'jeugd-oost', reden: 'hoort bij een ander team', ...anders });

  it('GC-238: JA-1 gaat naar Jeugd Oost, zonder consulent; het oude team kan er niet meer bij', async () => {
    await geefAan('u-jasmijn');
    await zaken.pakOp(JASMIJN, 'JA-1');
    const vanaf = opslag.audit.length;

    expect(await naarOost()).toEqual({ id: 'JA-1', team: 'jeugd-oost' });

    expect(opslag.teamoverdrachten).toEqual([
      {
        aanvraag: 'JA-1',
        nummer: 2,
        vanTeam: 'jeugd',
        naarTeam: 'jeugd-oost',
        reden: 'hoort bij een ander team',
        toelichting: null,
        actor: 'u-joost',
        tijdstip: NU,
      },
    ]);
    await expect(zaken.inzien(JASMIJN, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await expect(geefAan('u-jelle')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect((await werk.teams(JOOST))[0]?.aanvragen.map((a) => a.id)).toEqual(['JA-2']);
    const [oost] = await werk.teams(ANDER);
    expect(oost?.aanvragen.filter((a) => a.id === 'JA-1')).toMatchObject([
      { stand: 'nog niet toegewezen', consulent: null, datumVanOntvangst: '2027-02-08' },
    ]);

    // De teamleider van Jeugd Oost wijst toe zonder reden: er is niemand van wie de zaak weggaat.
    await werk.wijsToe(ANDER, 'JA-1', { van: null, naar: 'u-jip' });
    expect((await zaken.inzien(JIP, 'JA-1')).stand).toBe('toegewezen');
    expect(opslag.toewijzingen.at(-1)).toMatchObject({ nummer: 3, consulent: 'u-jip', reden: null });
    expect(
      auditVanaf(vanaf)
        .filter((r) => r[2] !== 'raadplegen')
        .map((r) => r.slice(1, 4)),
    ).toEqual([
      ['u-joost', 'aan ander team overdragen', 'JA-1'],
      ['u-jasmijn', 'raadplegen geweigerd', 'JA-1'],
      ['u-joost', 'toewijzen geweigerd', 'JA-1'],
      ['u-ander', 'toewijzen', 'JA-1'],
    ]);
  });

  it('per team staan de andere Jeugdteams met een teamleider, alleen met ID en naam', async () => {
    opslag.teams.push({ gemeente: 'vlietdorp', id: 'jeugd-leeg', naam: 'Jeugd Leeg', leiders: [], consulenten: [] });
    expect((await werk.teams(JOOST))[0]?.andereTeams).toEqual([{ id: 'jeugd-oost', naam: 'Jeugd Oost' }]);
  });

  it.each([
    ['zonder team', { naar: '' }, 'team ontbreekt'],
    ['het eigen team', { naar: 'jeugd' }, 'zaak ligt al bij dit team'],
    ['een team zonder teamleider', { naar: 'jeugd-leeg' }, 'team zonder teamleider'],
    ['zonder reden', { reden: undefined }, 'reden ontbreekt'],
    ['een reden van herverdelen', { reden: 'uit dienst' }, 'onbekende reden'],
  ] as const)('%s: 422 met de reden, met een auditregel', async (_omschrijving, anders, reden) => {
    opslag.teams.push({ gemeente: 'vlietdorp', id: 'jeugd-leeg', naam: 'Jeugd Leeg', leiders: [], consulenten: [] });
    await geefAan('u-jasmijn');
    await expect(naarOost(anders)).rejects.toEqual(new ToewijzenGeweigerd(reden));
    expect(auditVanaf().at(-1)?.[2]).toBe('aan ander team overdragen geweigerd');
    expect(opslag.teamoverdrachten).toEqual([]);
  });

  it.each([
    ['de teamleider van het andere team', {}, ANDER, 'JA-1'],
    ['de consulent van de zaak', {}, JASMIJN, 'JA-1'],
    ['een teamleider van de Wmo', {}, TARA, 'JA-1'],
    ['een team dat er niet is, zoals een van de Wmo', { naar: 'standaard' }, JOOST, 'JA-1'],
    ['een nummer dat niet bestaat', {}, JOOST, 'JA-9'],
  ] as const)('%s: niet gevonden, met één auditregel', async (_omschrijving, anders, m, id) => {
    await geefAan('u-jasmijn');
    const vanaf = opslag.audit.length;
    await expect(naarOost(anders, m, id)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(auditVanaf(vanaf).map((r) => r[2])).toEqual(['aan ander team overdragen geweigerd']);
    expect(opslag.teamoverdrachten).toEqual([]);
  });

  it('op een verouderde lijst: 409; bezet: een auditregel; er verandert niets', async () => {
    await geefAan('u-jelle');
    await expect(naarOost()).rejects.toBeInstanceOf(JeugdtoewijzingVeranderd);
    opslag.bezet = true;
    await expect(naarOost({ van: 'u-jelle' })).rejects.toBeInstanceOf(MeldingBezet);
    expect(auditVanaf(1).map((r) => r[2])).toEqual([
      'aan ander team overdragen geweigerd',
      'aan ander team overdragen bezet',
    ]);
    expect(opslag.teamoverdrachten).toEqual([]);
  });
});

describe('het werk van een consulent in één keer overdragen (R-041, AUD-069)', () => {
  const allesNaarJelle = (anders: object = {}, m = JOOST, team = 'jeugd') =>
    werk.draagOver(m, team, { van: 'u-jasmijn', naar: 'u-jelle', reden: 'afwezig', ...anders });

  it('een zaak die zonder besluit dicht is, gaat mee: alleen wie haar heeft, kan haar heropenen (R-096)', async () => {
    await geefAan('u-jasmijn');
    opslag.sluithandelingen.push({
      ...{ aanvraag: 'JA-1', volgnummer: 1, handeling: 'gesloten', reden: 'overleden' },
      ...{ andereZaak: null, kanaal: null, door: 'u-jasmijn', op: NU },
    });
    expect(await zaken.geslotenZonderBesluit(JASMIJN)).toMatchObject([{ id: 'JA-1', reden: 'overleden' }]);
    expect((await allesNaarJelle()).aanvragen.map((a) => a.id)).toEqual(['JA-1']);
    expect(await zaken.geslotenZonderBesluit(JASMIJN)).toEqual([]);
    expect(await zaken.geslotenZonderBesluit(JELLE)).toMatchObject([{ id: 'JA-1' }]);
    await expect(zaken.geslotenZonderBesluit(JOOST)).rejects.toBeInstanceOf(GeenJeugdrol);
  });

  it('GC-242: alles van Jasmijn wat niet is afgedaan, gaat naar Jelle; wat dicht is en wat bij een ander ligt niet', async () => {
    opslag.aanvragen.push(
      { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-4') },
      { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-5') },
    );
    await geefAan('u-jasmijn');
    await zaken.pakOp(JASMIJN, 'JA-1');
    await geefAan('u-jasmijn', null, {}, 'JA-2');
    await geefAan('u-jasmijn', null, {}, 'JA-4');
    await geefAan('u-jelle', null, {}, 'JA-5');
    opslag.sluitingen.push({ aanvraag: 'JA-4', actor: 'u-jasmijn', tijdstip: NU, retourenGezien: 0 });
    const vanaf = opslag.audit.length;

    expect(await allesNaarJelle()).toEqual({
      team: 'jeugd',
      consulent: 'u-jelle',
      aanvragen: [
        { id: 'JA-1', zaaknummer: '2027-000001' },
        { id: 'JA-2', zaaknummer: '2027-000002' },
      ],
    });

    expect(auditVanaf(vanaf).map((r) => r.slice(1, 4))).toEqual([
      ['u-joost', 'overdragen', 'JA-1'],
      ['u-joost', 'overdragen', 'JA-2'],
    ]);
    expect(opslag.toewijzingen.slice(-2)).toEqual(
      ['JA-1', 'JA-2'].map((aanvraag) => ({
        aanvraag,
        nummer: 2,
        consulent: 'u-jelle',
        reden: 'afwezig',
        toelichting: null,
        actor: 'u-joost',
        tijdstip: NU,
      })),
    );
    // Jelle pakt haar zelf op, ook als Jasmijn dat al had gedaan; Jasmijn kan er niet meer bij.
    expect((await zaken.werkvoorraad(JELLE)).map((r) => [r.id, r.stand])).toEqual([
      ['JA-2', 'toegewezen'],
      ['JA-1', 'toegewezen'],
      ['JA-5', 'toegewezen'],
    ]);
    await expect(zaken.inzien(JASMIJN, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    // JA-4 is gesloten en blijft bij Jasmijn.
    expect((await zaken.inzien(JASMIJN, 'JA-4')).stand).toBe('gesloten');
  });

  it('heeft Jasmijn niets, dan is er niets overgedragen en staat er geen auditregel', async () => {
    expect(await allesNaarJelle()).toEqual({ team: 'jeugd', consulent: 'u-jelle', aanvragen: [] });
    expect(opslag.audit).toEqual([]);
  });

  it.each([
    ['geen reden', { reden: '' }, 'reden ontbreekt'],
    ['anders zonder toelichting', { reden: 'anders' }, 'toelichting ontbreekt'],
    ['geen vorige consulent', { van: ' ' }, 'vorige consulent ontbreekt'],
    ['geen nieuwe consulent', { naar: undefined }, 'consulent ontbreekt'],
    ['dezelfde consulent', { naar: ' u-jasmijn ' }, 'nieuwe consulent is dezelfde als de vorige'],
  ])('%s: 422 met de reden, met een auditregel op het team', async (_naam, anders, reden) => {
    await geefAan('u-jasmijn');
    const vanaf = opslag.audit.length;

    await expect(allesNaarJelle(anders)).rejects.toEqual(new ToewijzenGeweigerd(reden as ToewijzenGeweigerd['reden']));

    expect(auditVanaf(vanaf)).toEqual([
      ['vlietdorp', 'u-joost', 'overdragen geweigerd', 'jeugd', 'jeugd werk verdelen'],
    ]);
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it.each([
    ['een consulent buiten het team', { naar: 'u-jip' }, JOOST, 'jeugd'],
    ['een ander team', {}, JOOST, 'jeugd-oost'],
    ['een team dat er niet is', {}, JOOST, 'jeugd-west'],
    ['een jeugdconsulent', {}, JASMIJN, 'jeugd'],
    ['een Wmo-teamleider met het ID van de teamleider', {}, wie('u-joost', 'teamleider'), 'jeugd'],
  ])('%s: niet gevonden, met een auditregel op het team', async (_naam, anders, m, team) => {
    await geefAan('u-jasmijn');
    const vanaf = opslag.audit.length;

    await expect(allesNaarJelle(anders, m, team)).rejects.toEqual(new JeugdaanvraagNietGevonden());

    expect(auditVanaf(vanaf)).toEqual([['vlietdorp', m.id, 'overdragen geweigerd', team, 'jeugd werk verdelen']]);
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it('bezet: een auditregel, en er verandert niets', async () => {
    await geefAan('u-jasmijn');
    opslag.bezet = true;

    await expect(allesNaarJelle()).rejects.toBeInstanceOf(MeldingBezet);

    expect(auditVanaf().at(-1)).toEqual(['vlietdorp', 'u-joost', 'overdragen bezet', 'jeugd', 'jeugd werk verdelen']);
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it('de eigen teams met de consulenten op naam, zonder aanvragen; een auditregel per team', async () => {
    expect(await werk.eigenTeams(JOOST)).toEqual([
      {
        id: 'jeugd',
        naam: 'Team Jeugd',
        consulenten: [
          { id: 'u-jasmijn', naam: 'Jasmijn Synthetisch' },
          { id: 'u-jelle', naam: 'Jelle Synthetisch' },
        ],
      },
    ]);
    expect(auditVanaf()).toEqual([['vlietdorp', 'u-joost', 'raadplegen', 'jeugd', 'jeugd werk verdelen']]);
    await expect(werk.eigenTeams(TARA)).rejects.toBeInstanceOf(GeenJeugdrol);
  });
});

describe('wie geen toegang heeft (V-J21, V-J23)', () => {
  const pogingen = (m: Jeugdmedewerker, id: string) => [
    () => zaken.inzien(m, id),
    () => zaken.pakOp(m, id),
    () => werk.wijsToe(m, id, { van: 'u-jasmijn', naar: 'u-jelle', reden: 'afwezig' }),
    () => werk.naarAnderTeam(m, id, { van: 'u-jasmijn', naar: 'jeugd-oost', reden: 'te hoge belasting' }),
  ];

  it.each([
    ['een Wmo-consulent', FATIMA],
    ['een Wmo-teamleider, toetser en besluitvormer', TARA],
    ['een beheerder', BRAM],
    ['een andere jeugdconsulent', JELLE],
    ['een jeugdbesluitvormer', wie('u-jamila', 'jeugdbesluitvormer')],
    ['een Wmo-consulent met ook de rol jeugdconsulent', wie('u-fatima', 'consulent', 'jeugdconsulent')],
    ['een jeugdconsulent in een andere gemeente', JORIEN],
    ['iemand zonder rol met het ID van de consulent', wie('u-jasmijn')],
    ['een Wmo-consulent met het ID van de consulent', wie('u-jasmijn', 'consulent')],
    ['een Wmo-teamleider met het ID van de teamleider', wie('u-joost', 'teamleider')],
  ])('%s: elke poging is niet gevonden, met één auditregel in de eigen gemeente', async (_omschrijving, m) => {
    await geefAan('u-jasmijn');
    for (const id of ['JA-1', 'JA-9']) {
      for (const poging of pogingen(m, id)) {
        const vanaf = opslag.audit.length;
        await expect(poging()).rejects.toEqual(new JeugdaanvraagNietGevonden());
        const regels = auditVanaf(vanaf);
        expect(regels).toHaveLength(1);
        expect(regels[0]).toEqual([m.gemeente, m.id, expect.stringMatching(/ geweigerd$/), id, expect.any(String)]);
      }
    }
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it.each([FATIMA, TARA, BRAM])('de lijsten van Jeugd zijn er niet voor $rollen', async (m) => {
    await expect(zaken.werkvoorraad(m)).rejects.toBeInstanceOf(GeenJeugdrol);
    await expect(werk.teams(m)).rejects.toBeInstanceOf(GeenJeugdrol);
    expect(opslag.audit).toEqual([]);
  });

  it('een jeugdteamleider zonder team ziet geen aanvragen', async () => {
    expect(await werk.teams(wie('u-nieuw', 'jeugdteamleider'))).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });
});
