import { beforeEach, describe, expect, it } from 'vitest';
import { STAPPEN_VELDEN } from '../../doorlooptijd/application/stappen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { AfgerondeAanvragen } from './inkomenswerkopslag.js';
import type { Systeemstand, Weigerreden } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { bijstandsaanvraag } from './geheugen-inkomenswerk.testhulp.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';
import { InkomensstappenBekijken } from './inkomensstappen-bekijken.js';
import { VervolgbesluitVoorbereiden } from './vervolgbesluit-voorbereiden.js';
import { IVO, TERUG, VERLAAGD, Vervolgopstelling, VLIETDORP } from './vervolgopstelling.testhulp.js';

// R-085 (docs/context/inkomen/regels.md): het overzicht per team en de aanvragen in één stap, met de toegang en de audit. Synthetische ID's.

const TESSA: Inkomensmedewerker = { id: 'u-tessa', gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
const DOEL = 'inkomen werk verdelen';

let proef: Vervolgopstelling;
let stappen: InkomensstappenBekijken;

beforeEach(() => {
  proef = new Vervolgopstelling();
  stappen = new InkomensstappenBekijken(proef.opslag, () => proef.nu);
  const team = { gemeente: 'vlietdorp', consulenten: ['u-ivo'] };
  proef.opslag.teams = [
    { ...team, id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'] },
    { ...team, id: 'inkomen-oost', naam: 'Inkomen Oost', leiders: ['u-ander'] },
  ];
});

const d = kalenderdatum;
/** Vijf aanvragen van 1 februari met een digitaal besluit op 15 februari, vijf dagen wachten op stukken, en een betaling op 18 februari. */
const VIJF_KLAAR: AfgerondeAanvragen = {
  besluiten: Array.from({ length: 5 }, () => ({
    team: 'inkomen',
    ontvangenOp: d('2027-02-01'),
    eersteConsulentOp: d('2027-02-02'),
    stukken: { gevraagdOp: d('2027-02-03'), einde: d('2027-02-08') },
    aanbiedingen: [{ op: d('2027-02-11'), teruggestuurdOp: null }],
    vastgesteldOp: d('2027-02-15'),
    bekendOp: d('2027-02-15'),
  })),
  betalingen: Array.from({ length: 5 }, () => ({
    team: 'inkomen',
    bekendOp: d('2027-02-15'),
    uitgevoerdOp: d('2027-02-18'),
  })),
};
const audit = () => proef.audit().filter(([actor]) => actor === 'u-tessa');
/** De stappen waar iets in ligt, met de langst wachtende, op deze dag. */
async function ligt(dag: string) {
  proef.nu = `${dag}T10:00:00.000Z`;
  const { teams } = await stappen.overzicht(TESSA);
  return teams[0]?.stappen.flatMap((s) => (s.aantal > 0 ? [s.stap, s.langstWachtend] : []));
}
const betaald = (systeemstand: Systeemstand, weigerreden: Weigerreden | null = null) => {
  const kenmerk = proef.opslag.betaalopdrachten.at(-1)?.kenmerk ?? '';
  proef.opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand, weigerreden };
};

describe('waar ligt het werk bij bijzondere bijstand (R-085)', () => {
  it('van het voorbereiden tot de betaling', async () => {
    expect(await ligt('2027-03-08')).toEqual(['voorbereiden', 7]);
    await proef.besluit();
    expect(await ligt('2027-03-10')).toEqual(['betalen', 2]);
    betaald('aangenomen');
    expect(await ligt('2027-03-11')).toEqual(['betalen', 3]);
    // Het financiële systeem weigert het rekeningnummer: dan is de consulent aan zet.
    betaald('geweigerd', 'rekeningnummer');
    proef.opslag.nietBetaaldOp['IA-1'] = '2027-03-12T09:00:00.000Z';
    expect(await ligt('2027-03-15')).toEqual(['taak', 3]);
    betaald('uitgevoerd');
    expect(await ligt('2027-03-16')).toEqual([]);
  });

  it('wacht de gemeente op stukken, dan ligt de aanvraag bij de inwoner; daarna begint het voorbereiden opnieuw', async () => {
    const verzoek = {
      stukken: ['nota van de advocaat'],
      gevraagdOp: kalenderdatum('2027-03-03'),
      tijdstip: '2027-03-03T10:00:00.000Z',
      uiterlijk: kalenderdatum('2027-03-17'),
    } as const;
    await proef.opslag.binnen(VLIETDORP, async (o) => {
      await o.vergrendelAanvraag('IA-1');
      await o.voegAanvulverzoekToe('IA-1', 'u-ivo', verzoek);
    });
    expect(await ligt('2027-03-09')).toEqual(['stukken', 6]);
    const { zaken } = await stappen.zaken(TESSA, 'inkomen', 'stukken');
    // De termijn staat stil: de laatste dag is nog niet bekend.
    expect(zaken[0]).toMatchObject({ termijn: 'beslistermijn', einddatum: null, termijnstatus: null });
    expect(await ligt('2027-03-20')).toEqual(['voorbereiden', 3]);
  });

  it('bij terugvorderen eerst een taak, en na het aanbieden het vaststellen', async () => {
    await proef.besluit();
    betaald('uitgevoerd');
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    await proef.leg(TERUG, 5);
    expect(await ligt('2027-05-12')).toEqual(['taak', 2]);
    await new VervolgbesluitVoorbereiden(proef.opslag, () => proef.nu).slaOp(IVO, 'IA-1', {
      volgnummer: 2,
      gezien: 0,
      feit: 6,
      bedrag: centen(22_800),
      motivering: 'Nora kreeg het geld in april terug.',
      aanbieden: true,
    });
    expect(await ligt('2027-05-17')).toEqual(['vaststellen', 5]);
  });

  it('een andere consulent zet de teller niet terug, ook niet als die nog niet oppakte', async () => {
    const [eerste] = proef.opslag.toewijzingen;
    if (eerste === undefined) throw new Error('geen toewijzing');
    proef.opslag.toewijzingen.push({ ...eerste, nummer: 2, consulent: 'u-isa', tijdstip: '2027-03-05T10:00:00.000Z' });
    expect(await ligt('2027-03-08')).toEqual(['voorbereiden', 7]);
  });

  it('één auditregel per team, en één per aanvraag in een stap; de langst wachtende bovenaan', async () => {
    const nieuw = (id: string, dag: string) => ({
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag(id, { datumVanOntvangst: kalenderdatum(dag) }),
    });
    proef.opslag.aanvragen.push(nieuw('IA-2', '2027-02-25'), nieuw('IA-3', '2027-02-22'));
    const { teams } = await stappen.overzicht(TESSA);
    expect(teams.map((t) => t.naam)).toEqual(['Team Inkomen']);
    expect(teams[0]?.stappen[0]).toMatchObject({
      stap: 'toewijzen',
      wachtOp: 'teamleider',
      aantal: 2,
      langstWachtend: 7,
    });
    expect(audit()).toEqual([['u-tessa', 'stappen raadplegen', 'inkomensteam', 'inkomen', DOEL]]);
    const { zaken } = await stappen.zaken(TESSA, 'inkomen', 'toewijzen');
    expect(zaken.map((z) => z.dagen)).toEqual([7, 4]);
    expect(
      audit()
        .slice(1)
        .map(([, handeling, , id]) => [handeling, id]),
    ).toEqual([
      ['raadplegen', 'IA-3'],
      ['raadplegen', 'IA-2'],
    ]);
  });

  it('hoelang het duurde bij vijf aanvragen die klaar zijn, met de tijd bij de inwoner apart, en de betaling', async () => {
    proef.opslag.afgerond = VIJF_KLAAR;
    const [team] = (await stappen.overzicht(TESSA)).teams;
    expect(team?.terugblik).toEqual({
      vanaf: expect.any(String) as string,
      geheel: { aantal: 5, meestal: 14, negenVanTien: 14 },
      gemeente: { aantal: 5, meestal: 9, negenVanTien: 9 },
      inwoner: { aantal: 5, meestal: 5, negenVanTien: 5 },
    });
    expect(team?.stappen.map((s) => [s.stap, s.duurde?.meestal])).toEqual([
      ['toewijzen', 1],
      ['taak', undefined],
      ['voorbereiden', 4],
      ['stukken', 5],
      ['vaststellen', 4],
      ['versturen', undefined],
      ['betalen', 3],
    ]);
  });

  it('geeft alleen de vaste velden: geen medewerker, inwoner of bedrag', async () => {
    proef.opslag.afgerond = VIJF_KLAAR;
    const overzicht = await stappen.overzicht(TESSA);
    const lijst = await stappen.zaken(TESSA, 'inkomen', 'voorbereiden');
    expect(Object.keys(overzicht)).toEqual([...STAPPEN_VELDEN.overzicht]);
    const [team] = overzicht.teams;
    expect(Object.keys(team?.terugblik ?? {})).toEqual([...STAPPEN_VELDEN.terugblik]);
    expect(Object.keys(team?.terugblik.geheel ?? {})).toEqual([...STAPPEN_VELDEN.duur]);
    for (const team of overzicht.teams) {
      expect(Object.keys(team)).toEqual([...STAPPEN_VELDEN.team]);
      for (const stap of team.stappen) expect(Object.keys(stap)).toEqual([...STAPPEN_VELDEN.stap]);
    }
    expect(Object.keys(lijst)).toEqual([...STAPPEN_VELDEN.zaken]);
    expect(lijst.zaken).toHaveLength(1);
    for (const zaak of lijst.zaken) expect(Object.keys(zaak)).toEqual([...STAPPEN_VELDEN.zaak]);
    const tekst = JSON.stringify([overzicht, lijst]);
    for (const woord of ['u-ivo', 'p-nora', 'Nora', 'IA-1']) expect(tekst).not.toContain(woord);
  });

  it.each(['inkomen-oost', 'bestaat-niet'])('een stap van team %s: niet gevonden, met één auditregel', async (team) => {
    await expect(stappen.zaken(TESSA, team, 'toewijzen')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(audit()).toEqual([['u-tessa', 'stappen raadplegen geweigerd', 'inkomensteam', team, DOEL]]);
  });

  it('zonder de rol inkomensteamleider: geweigerd, zonder auditregel', async () => {
    for (const rollen of [['inkomensconsulent'], ['teamleider'], []]) {
      await expect(stappen.overzicht({ ...TESSA, rollen })).rejects.toBeInstanceOf(GeenInkomensrol);
      await expect(stappen.zaken({ ...TESSA, rollen }, 'inkomen', 'taak')).rejects.toBeInstanceOf(GeenInkomensrol);
    }
    expect(audit()).toEqual([]);
  });
});
