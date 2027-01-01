import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { STAPPEN_VELDEN } from '../../doorlooptijd/application/stappen.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Lidmaatschap } from '../domain/team.js';
import type { MeldingGegevens } from './poorten.js';
import { type AfgerondeZaken, StappenBekijken, type Stapmomenten, type Zaakmomenten } from './stappen-bekijken.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';
import { TeamNietGevonden } from './werk-overdragen.js';

// R-083: het overzicht per team en de zaken in één stap, met de toegang en de audit (ADR-0053). Synthetische gegevens.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const tara = { id: 'u-tara', gemeente: vlietdorp, rollen: ['teamleider'] };
const PEILDATUM = kalenderdatum('2027-03-31');

const GEEN: Stapmomenten = {
  eersteConsulent: null,
  zonderConsulentSinds: null,
  laatsteVerstrekking: null,
  aanbieding: null,
  teVersturenSinds: null,
  openTaakSinds: null,
  wachtOpAanbiederSinds: null,
};
const zaak = (
  nummer: number,
  melding: Partial<MeldingGegevens>,
  momenten: Partial<Stapmomenten> = {},
): Zaakmomenten => ({
  melding: {
    id: `M-${nummer}`,
    zaaknummer: `2027-00000${nummer}`,
    meldingsdatum: '2027-02-01',
    toegewezenAan: 'u-fatima',
    status: 'in behandeling',
    team: 'noord',
    ...melding,
  },
  momenten: { ...GEEN, ...momenten },
});
const ZAKEN = [
  zaak(1, { meldingsdatum: '2027-03-01' }, { eersteConsulent: '2027-03-01T10:00:00.000Z' }),
  zaak(2, {}, { eersteConsulent: '2027-02-01T10:00:00.000Z' }),
  zaak(3, { meldingsdatum: '2027-03-30', toegewezenAan: null }),
  zaak(4, { meldingsdatum: '2027-01-04', team: 'zuid' }, { eersteConsulent: '2027-01-04T10:00:00.000Z' }),
];

const d = kalenderdatum;
/** Een melding van 1 maart die na zoveel dagen een digitaal besluit kreeg, met een aanvraag op 4 maart. */
const klaarNa = (team: string, dag: string) => ({
  team,
  ontvangenOp: d('2027-03-01'),
  wissels: [{ op: d('2027-03-02'), metConsulent: true }],
  verslagen: [d('2027-03-03')],
  aanvraagOp: d('2027-03-04'),
  stukken: null,
  aanbiedingen: [{ op: d(dag), toetsen: false, toets: null }],
  vastgesteldOp: d(dag),
  bekendOp: d(dag),
});
const GEEN_AFGEROND: AfgerondeZaken = { besluiten: [], antwoorden: [] };

function opzet(
  zaken: readonly Zaakmomenten[] = ZAKEN,
  { toetst = true, afgerond = GEEN_AFGEROND }: { toetst?: boolean; afgerond?: AfgerondeZaken } = {},
) {
  const audit: AuditRegel[] = [];
  const gevraagd: (readonly string[])[] = [];
  const klaarSinds: (readonly string[])[] = [];
  const leden: Lidmaatschap[] = [
    { team: 'noord', rol: 'teamleider' },
    // In Team Zuid is Tara alleen consulent (T5).
    { team: 'zuid', rol: 'consulent' },
  ];
  const bekijken = new StappenBekijken(
    { lidmaatschappenVan: async (_gemeente, medewerker) => (medewerker === 'u-tara' ? leden : []) },
    {
      // Geeft expres alles terug: de use case filtert zelf nog eens op team.
      bijTeams: async (_gemeente, teams) => {
        gevraagd.push(teams);
        return [...zaken];
      },
      teamnamen: async () => [
        { id: 'noord', naam: 'Team Noord' },
        { id: 'zuid', naam: 'Team Zuid' },
      ],
      afgerond: async (_gemeente, teams, vanaf) => {
        klaarSinds.push([...teams, vanaf]);
        return afgerond;
      },
      toetst: async () => toetst,
      signaalgrenzen: async () => [],
    },
    { schrijf: async (_gemeente, regel) => void audit.push(regel) },
    () => PEILDATUM,
  );
  return { bekijken, audit, gevraagd, klaarSinds };
}

const regel = (handeling: string, objecttype: string, objectId: string) => ({
  actor: 'u-tara',
  actortype: 'medewerker',
  handeling,
  objecttype,
  objectId,
  doel: 'termijnen bewaken',
});

describe('waar ligt het werk (R-083)', () => {
  it('GC-295: per stap het aantal en de langst wachtende, en in een stap de langst wachtende bovenaan', async () => {
    const { bekijken, gevraagd } = opzet();
    const { peildatum, teams } = await bekijken.overzicht(tara);
    expect(peildatum).toBe('2027-03-31');
    expect(teams.map((t) => t.naam)).toEqual(['Team Noord']);
    expect(teams[0]?.stappen.filter((s) => s.aantal > 0)).toMatchObject([
      { stap: 'toewijzen', wachtOp: 'teamleider', aantal: 1, langstWachtend: 1 },
      { stap: 'onderzoek', wachtOp: 'consulent', aantal: 2, langstWachtend: 58 },
    ]);
    const { zaken, team } = await bekijken.zaken(tara, 'noord', 'onderzoek');
    expect(team).toEqual({ id: 'noord', naam: 'Team Noord' });
    expect(zaken.map((z) => [z.zaaknummer, z.dagen])).toEqual([
      ['2027-000002', 58],
      ['2027-000001', 30],
    ]);
    expect((await bekijken.zaken(tara, 'noord', 'toewijzen')).zaken.map((z) => z.zaaknummer)).toEqual(['2027-000003']);
    expect(JSON.stringify([teams, zaken])).not.toContain('2027-000004');
    expect(gevraagd).toEqual([['noord'], ['noord'], ['noord']]);
  });

  it('geeft alleen de vaste velden: geen naam en geen intern ID van een medewerker', async () => {
    const dagen = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-15', '2027-03-20'];
    const { bekijken } = opzet(ZAKEN, {
      afgerond: { besluiten: dagen.map((dag) => klaarNa('noord', dag)), antwoorden: [] },
    });
    const overzicht = await bekijken.overzicht(tara);
    const { terugblik, stappen } = overzicht.teams[0] ?? {};
    expect(Object.keys(terugblik ?? {})).toEqual([...STAPPEN_VELDEN.terugblik]);
    expect(Object.keys(terugblik?.geheel ?? {})).toEqual([...STAPPEN_VELDEN.duur]);
    expect(Object.keys(stappen?.[0]?.duurde ?? {})).toEqual([...STAPPEN_VELDEN.duur]);
    const lijst = await bekijken.zaken(tara, 'noord', 'onderzoek');
    expect(Object.keys(overzicht)).toEqual([...STAPPEN_VELDEN.overzicht]);
    expect(Object.keys(overzicht.teams[0] ?? {})).toEqual([...STAPPEN_VELDEN.team]);
    for (const stap of overzicht.teams[0]?.stappen ?? []) expect(Object.keys(stap)).toEqual([...STAPPEN_VELDEN.stap]);
    expect(Object.keys(lijst)).toEqual([...STAPPEN_VELDEN.zaken]);
    for (const z of lijst.zaken) expect(Object.keys(z)).toEqual([...STAPPEN_VELDEN.zaak]);
    expect(JSON.stringify([overzicht, lijst])).not.toContain('u-fatima');
  });

  it('GC-301: hoelang het duurde bij wat klaar kwam in de laatste drie maanden, per team, en niets bij te weinig zaken', async () => {
    const besluiten = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-15'].map((dag) => klaarNa('noord', dag));
    const vijfde = klaarNa('noord', '2027-03-30');
    const elders = klaarNa('zuid', '2027-03-30');
    const terugblikBij = async (afgerond: AfgerondeZaken) => {
      const { bekijken, klaarSinds } = opzet(ZAKEN, { afgerond });
      const [team] = (await bekijken.overzicht(tara)).teams;
      expect(klaarSinds).toEqual([['noord', '2027-01-01']]);
      return { terugblik: team?.terugblik, duurde: new Map(team?.stappen.map((s) => [s.stap, s.duurde])) };
    };
    const { terugblik, duurde } = await terugblikBij({ besluiten: [...besluiten, vijfde, elders], antwoorden: [] });
    expect(terugblik).toEqual({
      geheel: { aantal: 5, meestal: 11, negenVanTien: 29 },
      gemeente: { aantal: 5, meestal: 10, negenVanTien: 28 },
      inwoner: { aantal: 5, meestal: 1, negenVanTien: 1 },
    });
    expect(duurde.get('voorbereiden')).toEqual({ aantal: 5, meestal: 8, negenVanTien: 26 });
    expect(duurde.get('antwoord')).toBeNull();

    // De zaak van het andere team telt niet mee: vier is te weinig.
    const teWeinig = await terugblikBij({ besluiten: [...besluiten, elders], antwoorden: [] });
    expect(teWeinig.terugblik).toEqual({ geheel: null, gemeente: null, inwoner: null });
    expect(teWeinig.duurde.get('voorbereiden')).toBeNull();
  });

  it('toetst de gemeente niet meer, dan blijft de stap staan zolang de terugblik er een duur voor heeft', async () => {
    const getoetst = (dag: string) => ({
      ...klaarNa('noord', '2027-03-20'),
      aanbiedingen: [{ op: d('2027-03-10'), toetsen: true, toets: { op: d(dag), goedgekeurd: true } }],
    });
    const besluiten = ['2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15'].map(getoetst);
    const toetsen = async (afgerond: AfgerondeZaken) => {
      const { bekijken } = opzet(ZAKEN, { toetst: false, afgerond });
      return (await bekijken.overzicht(tara)).teams[0]?.stappen.find((s) => s.stap === 'toetsen');
    };
    expect(await toetsen({ besluiten, antwoorden: [] })).toMatchObject({
      aantal: 0,
      duurde: { aantal: 5, meestal: 3, negenVanTien: 5 },
    });
    expect(await toetsen({ besluiten: besluiten.slice(1), antwoorden: [] })).toBeUndefined();
  });

  it('de aantallen: één auditregel per team; een stap: één per getoonde zaak, en geen bij een lege stap', async () => {
    const { bekijken, audit } = opzet();
    await bekijken.overzicht(tara);
    expect(audit).toEqual([regel('stappen raadplegen', 'team', 'noord')]);
    audit.length = 0;
    await bekijken.zaken(tara, 'noord', 'onderzoek');
    expect(audit).toEqual([regel('raadplegen', 'melding', 'M-2'), regel('raadplegen', 'melding', 'M-1')]);
    audit.length = 0;
    expect((await bekijken.zaken(tara, 'noord', 'versturen')).zaken).toEqual([]);
    expect(audit).toEqual([]);
  });

  it.each(['zuid', 'bestaat-niet'])('een stap van team %s: niet gevonden, met één auditregel', async (team) => {
    const { bekijken, audit, gevraagd } = opzet();
    await expect(bekijken.zaken(tara, team, 'onderzoek')).rejects.toBeInstanceOf(TeamNietGevonden);
    expect(audit).toEqual([regel('stappen raadplegen geweigerd', 'team', team)]);
    expect(gevraagd).toEqual([]);
  });

  it('zonder de rol teamleider: geweigerd zonder auditregel en zonder te lezen', async () => {
    const { bekijken, audit, gevraagd } = opzet();
    const fatima = { ...tara, rollen: ['consulent'] };
    await expect(bekijken.overzicht(fatima)).rejects.toBeInstanceOf(GeenTeamleider);
    await expect(bekijken.zaken(fatima, 'noord', 'onderzoek')).rejects.toBeInstanceOf(GeenTeamleider);
    expect([audit, gevraagd]).toEqual([[], []]);
  });

  it('teamleider van geen enkel team: leeg, zonder auditregel', async () => {
    const { bekijken, audit } = opzet();
    expect((await bekijken.overzicht({ ...tara, id: 'u-tim' })).teams).toEqual([]);
    expect(audit).toEqual([]);
  });

  it('een zaak met een termijn noemt die, een afgeronde zaak niet', async () => {
    const { bekijken } = opzet([
      zaak(1, { aanvraagdatum: '2027-03-22' }, { eersteConsulent: '2027-02-01T10:00:00.000Z' }),
      zaak(
        2,
        { status: 'afgerond', aanvraagdatum: '2027-02-22' },
        { wachtOpAanbiederSinds: '2027-03-24T10:00:00.000Z' },
      ),
    ]);
    expect((await bekijken.zaken(tara, 'noord', 'voorbereiden')).zaken).toEqual([
      expect.objectContaining({ dagen: 9, termijn: 'beslistermijn', einddatum: '2027-04-05' }),
    ]);
    expect((await bekijken.zaken(tara, 'noord', 'antwoord')).zaken).toEqual([
      {
        zaaknummer: '2027-000002',
        dagen: 7,
        termijn: null,
        einddatum: null,
        termijnstatus: null,
        resterendeDagen: null,
      },
    ]);
  });

  it('een moment vlak na middernacht telt op de Nederlandse dag', async () => {
    // 23:30 UTC op 30 maart is 01:30 op 31 maart in Nederland (zomertijd sinds 28 maart 2027).
    const { bekijken } = opzet([zaak(1, {}, { eersteConsulent: '2027-03-30T23:30:00.000Z' })]);
    expect((await bekijken.zaken(tara, 'noord', 'onderzoek')).zaken[0]?.dagen).toBe(0);
  });
});
