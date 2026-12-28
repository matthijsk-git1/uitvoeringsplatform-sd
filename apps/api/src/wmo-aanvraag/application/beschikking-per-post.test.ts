import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { BESCHIKKINGTEKST_VELDEN } from '../domain/beschikking.js';
import { BRIEF_VELDEN, VERZONDEN_VELDEN } from './beschikking-per-post.js';
import { BeschikkingGeweigerd, StandVeranderd } from './dossier.js';
import {
  CONCEPT,
  FATIMA,
  fout,
  KEES,
  klaarVoorVaststellen,
  MOTIVERING,
  opzet,
  TARA,
  TOEWIJZEN,
  vastgesteldVoorDePost,
} from './vaststellen.testhulp.js';

// R-030 Een besluit per post (docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-23). Kees stemde niet in met
// berichten via het portaal; Tara stelde vast op maandag 15 februari 2027.
const ANDERE_CONSULENT = { ...FATIMA, id: 'C-16' };
const OPENEN = 'C-15: brief openen beschikking A-1 (besluit voorbereiden)';
const VERZENDEN = 'C-15: verzending vastleggen beschikking A-1 (besluit voorbereiden)';

describe('de brief', () => {
  it('is de vastgestelde tekst met de naam van de cliënt; zo vaak als nodig, elke keer een auditregel', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);

    const brief = await o.perPost.openBrief(FATIMA, 'M-1');

    expect(brief).toMatchObject({
      aanvraag: 'A-1',
      zaaknummer: '2027-000001',
      aan: 'Kees de Hoop',
      dagtekening: '2027-02-15',
      aanvraagdatum: '2027-02-08',
      motivering: MOTIVERING,
    });
    expect(brief.rechtsmiddelen).toContain('zes weken');
    // Geen adres, geen BSN, en geen laatste dag voor bezwaar: die volgt pas uit de verzending.
    expect(Object.keys(brief).sort()).toEqual([...BRIEF_VELDEN].sort());
    expect([...BRIEF_VELDEN].sort()).toEqual(['aan', 'aanvraag', 'zaaknummer', ...BESCHIKKINGTEKST_VELDEN].sort());
    expect(JSON.stringify(brief)).not.toMatch(new RegExp(`${KEES.bsn}|${KEES.postcode}|bezwaarTot`));

    await o.perPost.openBrief(FATIMA, 'M-1');
    expect(o.audit()).toEqual([OPENEN, OPENEN]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'vastgesteld, nog te versturen' });
  });
});

describe('de verzending', () => {
  it('GC-199: de dag waarop de brief op de post ging, maakt de beschikking bekend', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    o.klok.nu = '2027-02-18T10:00:00.000Z';

    // 3. Een dag die niet kan, verandert niets.
    for (const [dag, reden] of [
      ['2027-02-14', 'verzenddag voor het vaststellen'],
      ['2027-02-19', 'verzenddag in de toekomst'],
      ['17 februari', 'verzenddag is geen datum'],
    ] as const) {
      const geweigerd = await fout(o.perPost.legVerzendingVast(FATIMA, 'M-1', dag));
      expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
      expect(geweigerd).toMatchObject({ reden });
    }
    expect(o.opslag.verzendingen).toEqual([]);
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.audit()).toEqual(
      Array(3).fill('C-15: verzending vastleggen geweigerd beschikking A-1 (besluit voorbereiden)'),
    );
    o.opslag.audit = [];

    // 1. Fatima legt op 2027-02-18 vast dat de brief op 2027-02-17 op de post ging.
    const verzonden = await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-17');
    expect(verzonden).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      verzondenOp: '2027-02-17',
      bezwaarTot: '2027-03-31',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });
    expect(Object.keys(verzonden).sort()).toEqual([...VERZONDEN_VELDEN].sort());
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'bekendgemaakt',
      kanaal: 'post',
      vastgesteld: { dagtekening: '2027-02-15', bekendgemaaktOp: '2027-02-17', bezwaarTot: '2027-03-31' },
    });
    // 2. Nu pas is M-1 `afgerond` en krijgt de aanbieder één toewijzing met één bericht; P-1 krijgt niets in het portaal.
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'afgerond' }]);
    expect(o.opslag.toewijzingen).toMatchObject([{ aanvraag: 'A-1', toegewezenOp: '2027-02-18T10:00:00.000Z' }]);
    expect(o.opslag.uitgaand).toMatchObject([
      { soort: 'WMO301', aanleiding: 'bekendmaking', dagtekening: '2027-02-18' },
    ]);
    expect(o.opslag.berichten.filter((b) => b.persoon === 'P-1')).toEqual([]);
    expect(o.opslag.berichten).toEqual([]);
    expect(o.audit()[0]).toBe(TOEWIJZEN.replace('TW-1', 'BER-2'));
    expect(o.audit()).toContain(VERZENDEN);

    // 4. Een tweede keer verandert niets.
    for (const tweede of [
      o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-18'),
      o.perPost.openBrief(FATIMA, 'M-1'),
    ]) {
      const geweigerd = await fout(tweede);
      expect(geweigerd).toBeInstanceOf(StandVeranderd);
      expect(geweigerd).toMatchObject({ reden: 'al bekendgemaakt' });
    }
    expect(o.opslag.verzendingen).toHaveLength(1);
    expect(o.opslag.toewijzingen).toHaveLength(1);
  });

  it('de termijn loopt tot het versturen: na de uiterste datum is het te laat, ook als het vaststellen op tijd was', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    o.klok.nu = '2027-02-23T10:00:00.000Z';

    expect(await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-23')).toMatchObject({
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: false,
    });
  });

  it('het verloop noemt de dag van vaststellen en de dag van versturen', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    const momenten = async () => (await o.voorbereiden.momenten(FATIMA, 'M-1')).slice(2);
    expect(await momenten()).toEqual([{ dag: '2027-02-15', soort: 'vastgesteld' }]);
    o.klok.nu = '2027-02-18T10:00:00.000Z';
    await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-17');
    expect(await momenten()).toEqual([
      { dag: '2027-02-15', soort: 'vastgesteld' },
      { dag: '2027-02-17', soort: 'bekendgemaakt' },
    ]);
  });

  it('niet via het berichtenverkeer: een toewijzing zonder bericht', async () => {
    const o = opzet();
    const nietVia = { nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: 'Synthetische reden' };
    await vastgesteldVoorDePost(o, { ...CONCEPT, ...nietVia });
    await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-15');
    expect(o.opslag.toewijzingen).toMatchObject([{ redenNietViaBerichtenverkeer: 'Synthetische reden' }]);
    expect(o.opslag.uitgaand).toEqual([]);
  });

  it('kan de aanbieder zijn bericht niet krijgen, dan is er ook niets bekendgemaakt', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    o.brp.personen = {};
    expect(await fout(o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-15'))).toMatchObject({
      reden: 'cliënt niet in de BRP',
    });
    expect(o.opslag.verzendingen).toEqual([]);
    expect(o.opslag.meldingen).toMatchObject([{ status: 'in behandeling' }]);
  });
});

describe('wie en wanneer', () => {
  const handelingen = [
    ['brief openen', (o: ReturnType<typeof opzet>, wie = FATIMA) => o.perPost.openBrief(wie, 'M-1')],
    [
      'verzending vastleggen',
      (o: ReturnType<typeof opzet>, wie = FATIMA) => o.perPost.legVerzendingVast(wie, 'M-1', '2027-02-15'),
    ],
  ] as const;

  it.each(handelingen)('%s: alleen de consulent van de melding; een ander krijgt niets te weten', async (naam, doe) => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    for (const wie of [ANDERE_CONSULENT, TARA]) {
      expect(await fout(doe(o, wie))).toBeInstanceOf(MeldingNietGevonden);
    }
    expect(o.audit()).toEqual(['C-16', 'T-1'].map((a) => `${a}: ${naam} geweigerd melding M-1 (besluit voorbereiden)`));
    expect(o.opslag.verzendingen).toEqual([]);
  });

  it.each(handelingen)('%s: zonder vastgesteld besluit is er niets te versturen', async (naam, doe) => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    const geweigerd = await fout(doe(o));
    expect(geweigerd).toBeInstanceOf(StandVeranderd);
    expect(geweigerd).toMatchObject({ reden: 'nog niet vastgesteld' });
    expect(o.audit()).toEqual([`C-15: ${naam} geweigerd beschikking A-1 (besluit voorbereiden)`]);
  });

  it.each(handelingen)('%s: na een bekendmaking via het portaal is er geen brief', async (_naam, doe) => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    expect(await fout(doe(o))).toMatchObject({ reden: 'al bekendgemaakt' });
  });

  it.each(handelingen)('%s: een bezette melding geeft de auditregel `... bezet`', async (naam, doe) => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    o.opslag.bezet.add('M-1');
    expect(await fout(doe(o))).toBeInstanceOf(MeldingBezet);
    expect(o.audit()).toEqual([`C-15: ${naam} bezet melding M-1 (besluit voorbereiden)`]);
  });
});
