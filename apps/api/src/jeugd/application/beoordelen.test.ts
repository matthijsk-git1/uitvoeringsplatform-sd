import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { JEUGDDOCUMENTSOORTEN } from '../domain/document.js';
import { Beoordelen, BEOORDELING_VELDEN } from './beoordelen.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet } from './eigen-aanvraag.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { JEUGDDOCUMENT_VELDEN, JeugddocumentenBehandelen } from './jeugddocumenten-consulent.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JEUGDZAAKKOP_VELDEN } from './zaakkop.js';

// R-042 Beoordelen, met documenten (docs/context/jeugd/regels.md), met de concept-cases V-J11 en V-J12 voor zover J5 ze raakt;
// aanbieden komt in J6. Synthetische ID's en inhoud.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const wie = (id: string, rol: string): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen: [rol] });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JOOST = wie('u-joost', 'jeugdteamleider');
const FATIMA = wie('u-fatima', 'consulent');
const VOL = {
  hulpvraag: 'MERKWOORD slaapt slecht',
  problemen: 'Spanning',
  nodigeHulp: 'Een uur per week',
  eigenMogelijkheden: 'Oma helpt',
  andereWet: 'Geen',
  betrokkenheidKind: '',
  verantwoordelijke: 'jeugd- en gezinsprofessional',
};
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
const stuk = (anders: object = {}) => ({ soort: 'informatie van school', inhoud: PDF, ...anders });

let opslag: GeheugenJeugdwerk;
let inhoud: GeheugenInhoudsopslag;
let beoordelen: Beoordelen;
let documenten: JeugddocumentenBehandelen;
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
const herverdeelNaarJelle = () => void opslag.toewijzingen.push(toewijzing(2, 'u-jelle'));

beforeEach(() => {
  nu = '2027-03-01T10:00:00.000Z';
  let teller = 0;
  opslag = new GeheugenJeugdwerk();
  inhoud = new GeheugenInhoudsopslag();
  beoordelen = new Beoordelen(opslag, () => nu);
  documenten = new JeugddocumentenBehandelen(
    opslag,
    inhoud,
    () => nu,
    () => `JD-${(teller += 1)}`,
  );
  opslag.aanvragen = ['JA-1', 'JA-2'].map((id) => ({ gemeente: 'vlietdorp', aanvraag: jeugdaanvraag(id) }));
  opslag.toewijzingen = [toewijzing(1, 'u-jasmijn'), { ...toewijzing(1, 'u-jasmijn'), aanvraag: 'JA-2' }];
  opslag.oppakkingen = ['JA-1', 'JA-2'].map((aanvraag) => ({ aanvraag, nummer: 1 }));
});

const handelingen = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId]);

describe('de beoordeling (R-042)', () => {
  it('V-J12: opslaan geeft versie 1 en noemt wat ontbreekt; ingevuld geeft het versie 2 en ontbreekt er niets', async () => {
    expect(await beoordelen.inzien(JASMIJN, 'JA-1')).toMatchObject({ versie: 0, opgeslagenOp: null, hulpvraag: '' });

    const eerste = await beoordelen.slaOp(JASMIJN, 'JA-1', 0, VOL);
    expect(eerste).toMatchObject({ versie: 1, ontbreekt: ['betrokkenheid van het kind'] });

    const tweede = await beoordelen.slaOp(JASMIJN, 'JA-1', 1, { ...VOL, betrokkenheidKind: 'Kai is te jong' });
    expect(tweede).toEqual({
      ...VOL,
      aanvraag: 'JA-1',
      zaaknummer: '2027-000001',
      versie: 2,
      opgeslagenOp: nu,
      betrokkenheidKind: 'Kai is te jong',
      ontbreekt: [],
    });
    const { zaakkop, ...gelezen } = await beoordelen.inzien(JASMIJN, 'JA-1');
    expect(gelezen).toEqual(tweede);
    expect(Object.keys(zaakkop)).toEqual(JEUGDZAAKKOP_VELDEN.zaakkop);
    expect(Object.keys(tweede).sort()).toEqual([...BEOORDELING_VELDEN].sort());
    expect(opslag.beoordelingen.map((b) => [b.versie, b.beoordeling.betrokkenheidKind])).toEqual([
      [1, ''],
      [2, 'Kai is te jong'],
    ]);
    expect(handelingen()).toEqual([
      ['u-jasmijn', 'raadplegen', 'jeugdbeoordeling', 'JA-1'],
      ['u-jasmijn', 'opslaan', 'jeugdbeoordeling', 'JA-1'],
      ['u-jasmijn', 'opslaan', 'jeugdbeoordeling', 'JA-1'],
      ['u-jasmijn', 'raadplegen', 'jeugdbeoordeling', 'JA-1'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
  });

  it('een tweede scherm met een oude versie overschrijft niets', async () => {
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, VOL);
    await expect(beoordelen.slaOp(JASMIJN, 'JA-1', 0, LEGE_BEOORDELING)).rejects.toEqual(
      new JeugdstandPastNiet('beoordeling veranderd'),
    );
    expect(opslag.beoordelingen).toHaveLength(1);
  });

  it('een invoerfout: niets opgeslagen, de reden, en één auditregel', async () => {
    const poging = beoordelen.slaOp(JASMIJN, 'JA-1', 0, { ...VOL, verantwoordelijke: 'professional 12345' });
    await expect(poging).rejects.toEqual(new JeugdinvoerGeweigerd('verantwoordelijke met een nummer'));
    expect(opslag.beoordelingen).toEqual([]);
    expect(handelingen()).toEqual([['u-jasmijn', 'opslaan geweigerd', 'jeugdbeoordeling', 'JA-1']]);
  });

  it.each([JELLE, JOOST, FATIMA])('$id leest en schrijft niets', async (m) => {
    await expect(beoordelen.inzien(m, 'JA-1')).rejects.toThrow(JeugdaanvraagNietGevonden);
    await expect(beoordelen.slaOp(m, 'JA-1', 0, VOL)).rejects.toThrow(JeugdaanvraagNietGevonden);
    expect(opslag.beoordelingen).toEqual([]);
    expect(handelingen().map(([, h]) => h)).toEqual(['raadplegen geweigerd', 'opslaan geweigerd']);
  });

  it('V-J11: na het herverdelen kan Jasmijn niet meer opslaan, en ziet Jelle haar laatste versie', async () => {
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, VOL);
    herverdeelNaarJelle();
    await expect(beoordelen.slaOp(JASMIJN, 'JA-1', 1, VOL)).rejects.toThrow(JeugdaanvraagNietGevonden);
    expect(await beoordelen.inzien(JELLE, 'JA-1')).toMatchObject({ versie: 1, hulpvraag: VOL.hulpvraag });
    await expect(beoordelen.slaOp(JELLE, 'JA-1', 1, VOL)).rejects.toEqual(new JeugdstandPastNiet('nog niet opgepakt'));
  });

  it('bezet: niets opgeslagen, met een auditregel', async () => {
    opslag.bezet = true;
    await expect(beoordelen.slaOp(JASMIJN, 'JA-1', 0, VOL)).rejects.toThrow(MeldingBezet);
    expect(handelingen()).toEqual([['u-jasmijn', 'opslaan bezet', 'jeugdbeoordeling', 'JA-1']]);
  });
});

describe('documenten bij de aanvraag (R-042)', () => {
  it('toevoegen, zien, ophalen en vrijgeven, elk met een auditregel op het document', async () => {
    const toegevoegd = await documenten.voegToe(JASMIJN, 'JA-1', stuk());
    expect(toegevoegd).toEqual({
      id: 'JD-1',
      aanvraag: 'JA-1',
      soort: 'informatie van school',
      mediatype: 'application/pdf',
      grootte: PDF.byteLength,
      toegevoegdOp: nu,
      vrijgegevenOp: null,
    });
    expect(Object.keys(toegevoegd)).toEqual(JEUGDDOCUMENT_VELDEN);
    const lijst = await documenten.lijst(JASMIJN, 'JA-1');
    expect(lijst).toEqual({ zaaknummer: '2027-000001', zaakkop: lijst.zaakkop, documenten: [toegevoegd] });
    expect(Object.keys(lijst.zaakkop)).toEqual(JEUGDZAAKKOP_VELDEN.zaakkop);
    expect(await documenten.haal(JASMIJN, 'JA-1', 'JD-1')).toEqual({
      id: 'JD-1',
      mediatype: 'application/pdf',
      inhoud: PDF,
    });
    expect(await documenten.geefVrij(JASMIJN, 'JA-1', 'JD-1')).toEqual({ ...toegevoegd, vrijgegevenOp: nu });
    await expect(documenten.geefVrij(JASMIJN, 'JA-1', 'JD-1')).rejects.toEqual(
      new JeugdstandPastNiet('al vrijgegeven'),
    );
    expect(handelingen()).toEqual(
      ['toevoegen', 'raadplegen', 'raadplegen', 'vrijgeven', 'vrijgeven geweigerd'].map((h) => [
        'u-jasmijn',
        h,
        'jeugddocument',
        'JD-1',
      ]),
    );
  });

  it.each([
    [{ soort: '' }, 'soort ontbreekt'],
    [{ soort: 'medisch advies' }, 'onbekende soort'],
    [{ inhoud: new Uint8Array() }, 'het document is leeg'],
    [{ inhoud: new TextEncoder().encode('<html>') }, 'alleen PDF, JPEG of PNG'],
  ])('%j: "%s", en er gaat niets naar de objectopslag', async (anders, reden) => {
    await expect(documenten.voegToe(JASMIJN, 'JA-1', stuk(anders))).rejects.toEqual(new JeugdinvoerGeweigerd(reden));
    expect([opslag.documenten, inhoud.objecten.size]).toEqual([[], 0]);
    expect(handelingen()).toEqual([['u-jasmijn', 'toevoegen geweigerd', 'jeugdaanvraag', 'JA-1']]);
  });

  it('elke soort uit de lijst mag', async () => {
    for (const soort of JEUGDDOCUMENTSOORTEN) await documenten.voegToe(JASMIJN, 'JA-1', stuk({ soort }));
    expect((await documenten.lijst(JASMIJN, 'JA-1')).documenten.map((d) => d.soort)).toEqual(JEUGDDOCUMENTSOORTEN);
  });

  it.each([JELLE, JOOST, FATIMA])('$id krijgt overal "niet gevonden", en er wordt geen inhoud opgehaald', async (m) => {
    await documenten.voegToe(JASMIJN, 'JA-1', stuk());
    opslag.audit = [];
    for (const poging of [
      () => documenten.voegToe(m, 'JA-1', stuk()),
      () => documenten.lijst(m, 'JA-1'),
      () => documenten.haal(m, 'JA-1', 'JD-1'),
      () => documenten.geefVrij(m, 'JA-1', 'JD-1'),
    ]) {
      await expect(poging()).rejects.toThrow(JeugdaanvraagNietGevonden);
    }
    expect([inhoud.objecten.size, inhoud.gehaald, opslag.documenten[0]?.vrijgegevenOp]).toEqual([1, [], null]);
    expect(handelingen().map(([, h]) => h)).toEqual([
      'toevoegen geweigerd',
      'raadplegen geweigerd',
      'raadplegen geweigerd',
      'vrijgeven geweigerd',
    ]);
  });

  // Ook zonder documenten staan in de kop de naam en de leeftijd van het kind (R-041).
  it('zonder documenten: één auditregel op de aanvraag, want de kop toont wel persoonsgegevens', async () => {
    const { zaakkop, documenten: geen } = await documenten.lijst(JASMIJN, 'JA-1');
    expect([Object.keys(zaakkop), geen]).toEqual([JEUGDZAAKKOP_VELDEN.zaakkop, []]);
    expect(handelingen()).toEqual([['u-jasmijn', 'raadplegen', 'jeugdaanvraag', 'JA-1']]);
  });

  it('een document van een andere aanvraag is hier niet te vinden, ook niet voor wie beide heeft', async () => {
    await documenten.voegToe(JASMIJN, 'JA-1', stuk());
    await expect(documenten.haal(JASMIJN, 'JA-2', 'JD-1')).rejects.toThrow(JeugdaanvraagNietGevonden);
    await expect(documenten.geefVrij(JASMIJN, 'JA-2', 'JD-1')).rejects.toThrow(JeugdaanvraagNietGevonden);
    expect(await documenten.lijst(JASMIJN, 'JA-2')).toMatchObject({ zaaknummer: '2027-000002', documenten: [] });
  });

  it('V-J11: herverdeeld terwijl de inhoud wordt opgeslagen: het document komt er niet bij', async () => {
    inhoud.tijdensBewaren = herverdeelNaarJelle;
    await expect(documenten.voegToe(JASMIJN, 'JA-1', stuk())).rejects.toThrow(JeugdaanvraagNietGevonden);
    expect(opslag.documenten).toEqual([]);
    expect(handelingen()).toEqual([['u-jasmijn', 'toevoegen geweigerd', 'jeugdaanvraag', 'JA-1']]);
  });
});
