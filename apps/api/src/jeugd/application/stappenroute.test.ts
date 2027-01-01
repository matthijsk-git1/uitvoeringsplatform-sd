import { beforeEach, describe, expect, it } from 'vitest';
import { STAPPEN_VELDEN } from '../../doorlooptijd/application/stappen.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import type { AfgerondeAanvragen } from './jeugdwerkopslag.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { GeenJeugdrol, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdstappenBekijken } from './jeugdstappen-bekijken.js';

// R-084 (docs/context/jeugd/regels.md): het overzicht per Jeugdteam en de aanvragen in één stap, met de toegang en de audit. Synthetische ID's.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const JOOST: Jeugdmedewerker = { id: 'u-joost', gemeente: VLIETDORP, rollen: ['jeugdteamleider'] };
const OP_1_FEBRUARI = kalenderdatum('2027-02-01');

let opslag: GeheugenJeugdwerk;
let stappen: JeugdstappenBekijken;

const wijsToe = (aanvraag: string, tijdstip: string, nummer = 1, consulent = 'u-jasmijn') =>
  opslag.toewijzingen.push({
    aanvraag,
    nummer,
    consulent,
    reden: null,
    toelichting: null,
    actor: 'u-joost',
    tijdstip,
  });

beforeEach(() => {
  opslag = new GeheugenJeugdwerk();
  stappen = new JeugdstappenBekijken(opslag, () => '2027-03-01T10:00:00.000Z');
  const team = { gemeente: 'vlietdorp', consulenten: ['u-jasmijn'] };
  opslag.teams = [
    { ...team, id: 'jeugd-west', naam: 'Jeugd West', leiders: ['u-joost'] },
    { ...team, id: 'jeugd', naam: 'Jeugd', leiders: ['u-joost'] },
    { ...team, id: 'jeugd-oost', naam: 'Jeugd Oost', leiders: ['u-ander'] },
  ];
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-2', { datumVanOntvangst: OP_1_FEBRUARI }) },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-3', { datumVanOntvangst: OP_1_FEBRUARI }) },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-4', { team: 'jeugd-oost' }) },
    { gemeente: 'heuvelstad', aanvraag: jeugdaanvraag('JA-5') },
  ];
  wijsToe('JA-1', '2027-02-15T10:00:00.000Z');
  wijsToe('JA-2', '2027-02-10T10:00:00.000Z');
});

const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const DOEL = 'jeugd werk verdelen';

const d = kalenderdatum;
/** Vijf aanvragen van 1 februari met een digitaal besluit op 15 februari, en een antwoord op 21 februari. */
const VIJF_KLAAR: AfgerondeAanvragen = {
  besluiten: Array.from({ length: 5 }, () => ({
    team: 'jeugd',
    ontvangenOp: d('2027-02-01'),
    wissels: [{ op: d('2027-02-02'), metConsulent: true }],
    aanbiedingen: [{ op: d('2027-02-11'), teruggestuurdOp: null }],
    stukken: null,
    vastgesteldOp: d('2027-02-15'),
    bekendOp: d('2027-02-15'),
  })),
  antwoorden: Array.from({ length: 5 }, () => ({
    team: 'jeugd',
    bekendOp: d('2027-02-15'),
    goedgekeurdOp: d('2027-02-21'),
  })),
};

describe('waar ligt het werk bij Jeugd (R-084)', () => {
  it('per eigen team en per stap het aantal en de langst wachtende, met één auditregel per team', async () => {
    const { peildatum, teams } = await stappen.overzicht(JOOST);
    expect(peildatum).toBe('2027-03-01');
    expect(teams.map((t) => t.naam)).toEqual(['Jeugd', 'Jeugd West']);
    expect(teams[0]?.stappen).toMatchObject([
      { stap: 'toewijzen', wachtOp: 'teamleider', aantal: 1, langstWachtend: 28 },
      { stap: 'taak', wachtOp: 'consulent', aantal: 0, langstWachtend: null },
      { stap: 'voorbereiden', wachtOp: 'consulent', aantal: 2, langstWachtend: 19 },
      { stap: 'stukken', wachtOp: 'inwoner', aantal: 0, langstWachtend: null },
      { stap: 'vaststellen', wachtOp: 'besluitvormer', aantal: 0, langstWachtend: null },
      { stap: 'versturen', wachtOp: 'consulent', aantal: 0, langstWachtend: null },
      { stap: 'antwoord', wachtOp: 'aanbieder', aantal: 0, langstWachtend: null },
    ]);
    expect(teams[1]?.stappen.every((s) => s.aantal === 0)).toBe(true);
    expect(audit()).toEqual([
      ['u-joost', 'stappen raadplegen', 'team', 'jeugd', DOEL],
      ['u-joost', 'stappen raadplegen', 'team', 'jeugd-west', DOEL],
    ]);
  });

  it('in een stap de langst wachtende bovenaan, met de termijn en een auditregel per aanvraag', async () => {
    const lijst = await stappen.zaken(JOOST, 'jeugd', 'voorbereiden');
    expect(lijst.team).toEqual({ id: 'jeugd', naam: 'Jeugd' });
    const [oudste, jongste] = lijst.zaken;
    expect([oudste?.dagen, jongste?.dagen]).toEqual([19, 14]);
    // Acht weken na 1 februari is tweede paasdag; de termijn eindigt dan een dag later (V-J2).
    expect(oudste).toMatchObject({ termijn: 'beslistermijn', einddatum: '2027-03-30', resterendeDagen: 29 });
    expect(audit()).toEqual([
      ['u-joost', 'raadplegen', 'jeugdaanvraag', 'JA-2', DOEL],
      ['u-joost', 'raadplegen', 'jeugdaanvraag', 'JA-1', DOEL],
    ]);
  });

  it('een andere consulent zet de teller niet terug, een ander team wel', async () => {
    wijsToe('JA-1', '2027-02-25T10:00:00.000Z', 2, 'u-jelle');
    expect((await stappen.zaken(JOOST, 'jeugd', 'voorbereiden')).zaken.map((z) => z.dagen)).toEqual([19, 14]);
    opslag.teamoverdrachten.push({
      aanvraag: 'JA-1',
      nummer: 3,
      vanTeam: 'jeugd-oost',
      naarTeam: 'jeugd',
      reden: 'anders' as never,
      toelichting: null,
      actor: 'u-ander',
      tijdstip: '2027-02-27T10:00:00.000Z',
    });
    expect((await stappen.zaken(JOOST, 'jeugd', 'toewijzen')).zaken.map((z) => z.dagen)).toEqual([28, 2]);
  });

  it('hoelang het duurde bij vijf aanvragen van het team die klaar zijn, en van het antwoord van de aanbieder', async () => {
    opslag.afgerond = VIJF_KLAAR;
    const [jeugd, west] = (await stappen.overzicht(JOOST)).teams;
    expect(jeugd?.terugblik).toEqual({
      geheel: { aantal: 5, meestal: 14, negenVanTien: 14 },
      gemeente: { aantal: 5, meestal: 14, negenVanTien: 14 },
      inwoner: { aantal: 5, meestal: 0, negenVanTien: 0 },
    });
    expect(jeugd?.stappen.map((s) => [s.stap, s.duurde?.meestal])).toEqual([
      ['toewijzen', 1],
      ['taak', undefined],
      ['voorbereiden', 9],
      ['stukken', undefined],
      ['vaststellen', 4],
      ['versturen', undefined],
      ['antwoord', 6],
    ]);
    expect(west?.terugblik.geheel).toBeNull();
  });

  it('geeft alleen de vaste velden: geen medewerker, kind, ouder of voorziening', async () => {
    opslag.afgerond = VIJF_KLAAR;
    const overzicht = await stappen.overzicht(JOOST);
    const lijst = await stappen.zaken(JOOST, 'jeugd', 'voorbereiden');
    expect(Object.keys(overzicht)).toEqual([...STAPPEN_VELDEN.overzicht]);
    const [team] = overzicht.teams;
    expect(Object.keys(team?.terugblik ?? {})).toEqual([...STAPPEN_VELDEN.terugblik]);
    expect(Object.keys(team?.terugblik.geheel ?? {})).toEqual([...STAPPEN_VELDEN.duur]);
    for (const team of overzicht.teams) {
      expect(Object.keys(team)).toEqual([...STAPPEN_VELDEN.team]);
      for (const stap of team.stappen) expect(Object.keys(stap)).toEqual([...STAPPEN_VELDEN.stap]);
    }
    expect(Object.keys(lijst)).toEqual([...STAPPEN_VELDEN.zaken]);
    for (const zaak of lijst.zaken) expect(Object.keys(zaak)).toEqual([...STAPPEN_VELDEN.zaak]);
    const tekst = JSON.stringify([overzicht, lijst]);
    for (const woord of ['u-jasmijn', 'p-kind', 'p-ouder', 'jeugdhulp', 'MERKWOORD', 'JA-1']) {
      expect(tekst).not.toContain(woord);
    }
  });

  it.each(['jeugd-oost', 'bestaat-niet'])('een stap van team %s: niet gevonden, met één auditregel', async (team) => {
    await expect(stappen.zaken(JOOST, team, 'voorbereiden')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(audit()).toEqual([['u-joost', 'stappen raadplegen geweigerd', 'team', team, DOEL]]);
  });

  it('zonder de rol jeugdteamleider: geweigerd, zonder auditregel', async () => {
    for (const rollen of [['jeugdconsulent'], ['teamleider'], []]) {
      await expect(stappen.overzicht({ ...JOOST, rollen })).rejects.toBeInstanceOf(GeenJeugdrol);
      await expect(stappen.zaken({ ...JOOST, rollen }, 'jeugd', 'taak')).rejects.toBeInstanceOf(GeenJeugdrol);
    }
    expect(audit()).toEqual([]);
  });

  it('teamleider van geen enkel team: leeg, zonder auditregel', async () => {
    expect((await stappen.overzicht({ ...JOOST, id: 'u-tim' })).teams).toEqual([]);
    expect(audit()).toEqual([]);
  });
});
