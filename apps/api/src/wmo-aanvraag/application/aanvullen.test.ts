import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { regelVoor, wachtOpBij } from '../../wmo-melding/application/werkvoorraad-regel.js';
import { tekstVoor } from '../../wmo-melding/domain/kennisgeving.js';
import { AANVULVRAAG_VELDEN } from '../domain/aanvulvraag.js';
import { AANVULBRIEF_VELDEN, AANVULLING_GEVRAAGD_VELDEN } from './aanvullen.js';
import { AANVULLING_VELDEN, StandVeranderd } from './dossier.js';
import { EIGEN_AANVRAAG_VELDEN, EigenAanvraagInzien } from './eigen-aanvraag.js';
import {
  ALLEEN_TOETSER,
  CONCEPT,
  FATIMA,
  fout,
  metAanvraag,
  opzet,
  TARA,
  vastgesteldVoorDePost,
  vlietdorp,
  zoalsFatimaHetZiet,
} from './vaststellen.testhulp.js';

// R-090 Om aanvulling vragen, en een aanvraag niet behandelen (docs/context/wmo-aanvraag/regels.md; ADR-0055). Kees (P-1) vroeg op 2027-02-08 aan.
const OFFERTE = 'een offerte van de traplift';
const VRAAG = { stukken: [OFFERTE], uiterlijk: '2027-02-24' };
const STUK = { stuk: 1, dag: '2027-02-19', weg: 'balie' };
const NIET_BEHANDELEN = {
  uitkomst: 'niet behandelen',
  motivering: 'Synthetische motivering: zonder de offerte kan de gemeente de aanvraag niet beoordelen.',
};
type Opzet = ReturnType<typeof opzet>;
const op = (o: Opzet, dag: string) => (o.klok.nu = `${dag}T09:00:00.000Z`);

/** Fatima vroeg op 2027-02-10 om een offerte. */
async function gevraagd(anders: object = {}) {
  const o = opzet();
  op(o, '2027-02-10');
  await o.aanvullen.vraag(FATIMA, 'M-1', { ...VRAAG, ...anders });
  o.opslag.audit = [];
  return o;
}

const termijn = async (o: Opzet) => (await zoalsFatimaHetZiet(o)).aanvraag.beslistermijn;

const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const mijnZaak = async (o: Opzet) => {
  const portaal: PortaalLezer = {
    persoonMetBsn: async () => 'P-1',
    rollenBij: async () => ['cliënt'],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  const { aanvraag } = await new EigenAanvraagInzien(portaal, o.opslag, () => o.klok.nu).inzien(KEES, 'M-1');
  if (aanvraag === null) throw new Error('geen aanvraag');
  return aanvraag;
};

describe('R-090 om aanvulling vragen en niet behandelen', () => {
  it('GC-316: een gevraagd stuk komt, of blijft uit', async () => {
    const o = opzet();
    op(o, '2027-02-10');
    expect((await termijn(o)).einddatum).toBe('2027-02-22');
    const antwoord = await o.aanvullen.vraag(FATIMA, 'M-1', VRAAG);
    expect(antwoord).toEqual({ aanvraag: 'A-1', melding: 'M-1', uiterlijk: '2027-02-24', kanaal: 'portaal' });
    expect(Object.keys(antwoord).sort()).toEqual([...AANVULLING_GEVRAAGD_VELDEN].sort());
    expect(o.opslag.berichten).toMatchObject([
      {
        id: 'BER-A',
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'aanvulling gevraagd',
        reactieTot: '2027-02-24',
        inhoud: { dagtekening: '2027-02-10', stukken: [OFFERTE], uiterlijk: '2027-02-24', aanvraagdatum: '2027-02-08' },
      },
    ]);
    expect(Object.keys(o.opslag.berichten[0]?.inhoud as object).sort()).toEqual([...AANVULVRAAG_VELDEN].sort());

    // 1. De termijn staat stil vanaf 2027-02-11: nergens een uiterste datum, en Kees leest waarom.
    op(o, '2027-02-11');
    const stil = { einddatum: null, staatStil: true, uitleg: expect.stringContaining('11 februari 2027') };
    expect(await termijn(o)).toEqual(stil);
    const eigen = await mijnZaak(o);
    expect(eigen.beslistermijn).toEqual(stil);
    expect(Object.keys(eigen.beslistermijn).sort()).toEqual([...EIGEN_AANVRAAG_VELDEN.beslistermijn].sort());
    const [melding] = o.opslag.meldingen;
    if (melding === undefined) throw new Error('geen melding');
    const inDeLijst = () => ({
      ...melding,
      aanvraagdatum: '2027-02-08',
      aanvulling: o.opslag.aanvullingBij('A-1'),
    });
    expect(regelVoor(inDeLijst(), kalenderdatum('2027-02-11'), [])).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: 'staat stil',
      resterendeDagen: null,
    });
    expect(wachtOpBij(inDeLijst(), kalenderdatum('2027-02-24'))).toBe('inwoner');
    expect(wachtOpBij(inDeLijst(), kalenderdatum('2027-02-25'))).toBe('consulent');

    // 2. De offerte kwam op 2027-02-19; Fatima legt dat op 2027-02-22 vast.
    const opTijd = await gevraagd();
    op(opTijd, '2027-02-22');
    expect(await opTijd.aanvullen.legStukVast(FATIMA, 'M-1', STUK)).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      ontvangenOp: '2027-02-19',
      stand: 'compleet',
    });
    expect(await termijn(opTijd)).toMatchObject({ einddatum: '2027-03-03', staatStil: false });

    // 3. Er komt niets.
    op(o, '2027-02-25');
    expect(await termijn(o)).toMatchObject({ einddatum: '2027-03-08', staatStil: false });

    // 4. Niet behandelen van 2027-02-25 tot en met 2027-03-24.
    const slaOp = (gezien: number | null) => o.voorbereiden.opslaan(FATIMA, 'M-1', NIET_BEHANDELEN, gezien);
    for (const dag of ['2027-02-24', '2027-03-25']) {
      op(o, dag);
      expect(await fout(slaOp(null))).toMatchObject({ reden: 'niet behandelen past niet' });
      expect((await zoalsFatimaHetZiet(o)).aanvulling?.nietBehandelenTotEnMet).toBeNull();
    }
    for (const dag of ['2027-03-24', '2027-02-25']) {
      op(o, dag);
      expect((await zoalsFatimaHetZiet(o)).aanvulling).toMatchObject({ nietBehandelenTotEnMet: '2027-03-24' });
    }
    await slaOp(null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });

    // 6. De offerte komt binnen terwijl het besluit bij Tara ligt.
    await o.aanvullen.legStukVast(FATIMA, 'M-1', { ...STUK, dag: '2027-02-25' });
    expect(await zoalsFatimaHetZiet(o)).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'niet behandelen kan niet meer',
    });
    expect(await fout(o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 1, verslagversie: 1 }))).toMatchObject({
      reden: 'niet behandelen kan niet meer',
    });

    // 7. Een tweede vraag wordt geweigerd.
    const tweede = await fout(o.aanvullen.vraag(FATIMA, 'M-1', { ...VRAAG, uiterlijk: '2027-03-10' }));
    expect(tweede).toBeInstanceOf(StandVeranderd);
    expect(tweede).toMatchObject({ reden: 'aanvulling al gevraagd' });
    expect(o.opslag.aanvulverzoeken).toHaveLength(1);

    // 5. Zonder offerte: de brief.
    const zonder = await gevraagd();
    op(zonder, '2027-02-25');
    await zonder.voorbereiden.opslaan(FATIMA, 'M-1', NIET_BEHANDELEN, null);
    const versies = { versie: 1, verslagversie: 1 };
    await zonder.voorbereiden.aanbieden(FATIMA, 'M-1', versies);
    await zonder.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', versies);
    await zonder.vaststellen.stelVast(TARA, 'A-1', versies);
    const besluit = zonder.opslag.berichten.find((b) => b.soort === 'beschikking');
    expect(besluit?.inhoud).toMatchObject({
      uitkomst: 'niet behandelen',
      ontbreekt: [OFFERTE],
      gevraagdOp: '2027-02-10',
      uiterlijk: '2027-02-24',
      nieuweAanvraag: expect.stringContaining('opnieuw een aanvraag'),
      motivering: NIET_BEHANDELEN.motivering,
    });
    expect(JSON.stringify(besluit?.inhoud)).toContain('Algemene wet bestuursrecht, art. 4:5');
    expect(JSON.stringify(besluit?.inhoud)).toMatch(/bezwaar/);
    // Geen toewijzing, en de melding is klaar.
    expect([zonder.opslag.toewijzingen, zonder.opslag.uitgaand]).toEqual([[], []]);
    expect(zonder.opslag.meldingen[0]?.status).toBe('afgerond');
  });

  it('twee stukken: de termijn loopt pas weer als alles er is, en telt de dag van het laatste', async () => {
    const o = await gevraagd({ stukken: [OFFERTE, 'een kopie van het huurcontract'] });
    op(o, '2027-02-16');
    const vast = (stuk: number, dag: string) => o.aanvullen.legStukVast(FATIMA, 'M-1', { stuk, dag, weg: 'e-mail' });
    expect(await vast(2, '2027-02-16')).toMatchObject({ stand: 'wacht' });
    expect((await termijn(o)).staatStil).toBe(true);
    expect(await vast(1, '2027-02-15')).toMatchObject({ stand: 'compleet' });
    // Zes dagen erbij.
    expect((await termijn(o)).einddatum).toBe('2027-03-01');
    const { aanvulling } = await zoalsFatimaHetZiet(o);
    expect(aanvulling).toEqual({
      stand: 'compleet',
      stukken: [
        { stuk: 1, omschrijving: OFFERTE, ontvangenOp: '2027-02-15', weg: 'e-mail' },
        { stuk: 2, omschrijving: 'een kopie van het huurcontract', ontvangenOp: '2027-02-16', weg: 'e-mail' },
      ],
      gevraagdOp: '2027-02-10',
      uiterlijk: '2027-02-24',
      kanaal: 'portaal',
      nietBehandelenTotEnMet: null,
    });
    expect(Object.keys(aanvulling ?? {}).sort()).toEqual([...AANVULLING_VELDEN.aanvulling].sort());
    expect(Object.keys(aanvulling?.stukken[0] ?? {}).sort()).toEqual([...AANVULLING_VELDEN.stuk].sort());
    // Tara ziet het ook.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    expect((await o.besluiten.inzien(TARA, 'A-1')).aanvulling).toEqual(aanvulling);
  });

  it('een stuk na het aanbieden laat ook een toekenning vervallen; daarna kan de consulent haar opnieuw aanbieden', async () => {
    const o = await gevraagd();
    const versies = { versie: 1, verslagversie: 1 };
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', versies);
    op(o, '2027-02-19');
    await o.aanvullen.legStukVast(FATIMA, 'M-1', STUK);
    expect(await zoalsFatimaHetZiet(o)).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'aanvulling ontvangen',
    });
    expect(await fout(o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', versies))).toMatchObject({
      reden: 'aanvulling ontvangen',
    });
    expect(metAanvraag(await o.voorbereiden.aanbieden(FATIMA, 'M-1', versies)).stand).toBe('wacht op toets');
  });

  it('liggen de vier weken voorbij terwijl het besluit bij de besluitvormer ligt, dan kan vaststellen niet meer', async () => {
    const o = await gevraagd();
    const versies = { versie: 1, verslagversie: 1 };
    op(o, '2027-03-24');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', NIET_BEHANDELEN, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', versies);
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', versies);
    op(o, '2027-03-25');
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', versies))).toMatchObject({
      reden: 'niet behandelen kan niet meer',
    });
    expect(o.opslag.beschikkingen).toEqual([]);
  });

  it('vragen: de velden, en niet als het besluit bij een ander ligt', async () => {
    const o = opzet();
    op(o, '2027-02-10');
    const vraag = (anders: object = {}) => fout(o.aanvullen.vraag(FATIMA, 'M-1', { ...VRAAG, ...anders }));
    expect(await vraag({ stukken: [' '] })).toMatchObject({ reden: 'geen stuk ingevuld' });
    expect(await vraag({ uiterlijk: '2027-02-10' })).toMatchObject({ reden: 'uiterste dag niet na vandaag' });
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    expect(await vraag()).toMatchObject({ reden: 'al aangeboden' });
    expect([o.opslag.aanvulverzoeken, o.opslag.berichten]).toEqual([[], []]);
  });

  it('een stuk: alleen als het is gevraagd, één keer, en op een dag die kan', async () => {
    const zonder = opzet();
    op(zonder, '2027-02-10');
    expect(await fout(zonder.aanvullen.legStukVast(FATIMA, 'M-1', STUK))).toMatchObject({
      reden: 'geen aanvulling gevraagd',
    });
    const o = await gevraagd();
    op(o, '2027-02-19');
    const vast = (anders: object = {}) => fout(o.aanvullen.legStukVast(FATIMA, 'M-1', { ...STUK, ...anders }));
    expect(await vast({ stuk: 2 })).toMatchObject({ reden: 'stuk niet gevraagd' });
    expect(await vast({ dag: '2027-02-20' })).toMatchObject({ reden: 'dag van ontvangen in de toekomst' });
    expect(await vast()).toBeUndefined();
    const nogEens = await vast();
    expect(nogEens).toBeInstanceOf(StandVeranderd);
    expect(nogEens).toMatchObject({ reden: 'stuk is er al' });
  });

  it('zonder instemming met het portaal een brief, zo vaak als nodig, elke keer met een auditregel', async () => {
    const o = opzet();
    op(o, '2027-02-10');
    const open = () => o.aanvullen.openBrief(FATIMA, 'M-1');
    expect(await fout(open())).toMatchObject({ reden: 'niet in deze stand' });
    o.opslag.instemmingen.clear();
    expect((await o.aanvullen.vraag(FATIMA, 'M-1', VRAAG)).kanaal).toBe('post');
    expect(o.opslag.berichten).toEqual([]);
    o.opslag.audit = [];
    const brief = await open();
    expect(brief).toMatchObject({ zaaknummer: '2027-000001', aan: 'Kees de Hoop', stukken: [OFFERTE] });
    expect(Object.keys(brief).sort()).toEqual([...AANVULBRIEF_VELDEN].sort());
    await open();
    expect(o.audit()).toEqual(Array(2).fill('C-15: brief openen beschikking A-1 (besluit voorbereiden)'));
    // De termijn staat stil vanaf de vraag, ook als de brief later de deur uitgaat.
    expect((await termijn(o)).staatStil).toBe(true);
  });

  it('een vraag via het portaal heeft geen brief', async () => {
    const o = await gevraagd();
    expect(await fout(o.aanvullen.openBrief(FATIMA, 'M-1'))).toBeInstanceOf(StandVeranderd);
  });

  it('de mail noemt de laatste dag, en niet wat er ontbreekt of wat er kan gebeuren', () => {
    const mail = tekstVoor({ soort: 'aanvulling gevraagd', aanvullenTot: kalenderdatum('2027-02-24') });
    expect(mail.termijn).toContain('24 februari 2027');
    expect(JSON.stringify(mail)).not.toMatch(/niet (te )?behandelen|offerte/i);
  });
});

describe('R-090 de toegang', () => {
  const handelingen = (o: Opzet) =>
    [
      ['aanvulling vragen', (wie: typeof FATIMA) => o.aanvullen.vraag(wie, 'M-1', VRAAG)],
      ['brief openen', (wie: typeof FATIMA) => o.aanvullen.openBrief(wie, 'M-1')],
      ['aanvulling vastleggen', (wie: typeof FATIMA) => o.aanvullen.legStukVast(wie, 'M-1', STUK)],
    ] as const;

  it('alleen de consulent van de melding; elke handeling en elke weigering een auditregel, zonder wat er ontbreekt', async () => {
    const o = opzet();
    op(o, '2027-02-10');
    for (const [, doe] of handelingen(o)) {
      expect(await fout(doe({ ...FATIMA, id: 'C-16' }))).toBeInstanceOf(MeldingNietGevonden);
      expect(await fout(doe(TARA))).toBeInstanceOf(MeldingNietGevonden);
    }
    expect(o.audit()).toEqual(
      handelingen(o).flatMap(([naam]) =>
        ['C-16', 'T-1'].map((wie) => `${wie}: ${naam} geweigerd melding M-1 (besluit voorbereiden)`),
      ),
    );
    o.opslag.audit = [];
    await o.aanvullen.vraag(FATIMA, 'M-1', VRAAG);
    op(o, '2027-02-19');
    await o.aanvullen.legStukVast(FATIMA, 'M-1', STUK);
    expect(o.audit()).toEqual([
      'C-15: aanvulling vragen beschikking A-1 (besluit voorbereiden)',
      'C-15: aanvulling vastleggen beschikking A-1 (besluit voorbereiden)',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toMatch(/offerte/);
  });

  it('na het vaststellen verandert er niets meer', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    for (const [naam, doe] of handelingen(o)) {
      const geweigerd = await fout(doe(FATIMA));
      expect(geweigerd, naam).toBeInstanceOf(StandVeranderd);
      expect(geweigerd, naam).toMatchObject({ reden: 'al vastgesteld' });
    }
    expect([o.opslag.aanvulverzoeken, o.opslag.ontvangsten]).toEqual([[], []]);
  });

  it('een bezette melding: even later opnieuw, met een auditregel', async () => {
    const o = await gevraagd();
    o.opslag.bezet.add('M-1');
    for (const [, doe] of handelingen(o)) expect(await fout(doe(FATIMA))).toBeInstanceOf(MeldingBezet);
    expect(o.audit()).toHaveLength(3);
    expect(o.audit().every((r) => r.includes(' bezet '))).toBe(true);
  });
});
