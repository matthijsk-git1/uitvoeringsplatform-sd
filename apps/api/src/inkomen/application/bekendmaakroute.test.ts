import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { maakBekend } from '../domain/bekendmaking.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandAanvullen } from './bijstand-aanvullen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandInstemmen, InstemmenPastNiet } from './bijstand-instemmen.js';
import { BijstandsbesluitVersturen } from './bijstandsbesluit-versturen.js';
import { BijstandsbesluitVoorbereiden } from './bijstandsbesluit-voorbereiden.js';
import { Bijstandsbesluiten } from './bijstandsbesluiten.js';
import { EigenBijstandsaanvragen } from './eigen-bijstandsaanvragen.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// R-060 en R-068 Een besluit bekendmaken, via het portaal of per post, en later alsnog instemmen (docs/context/inkomen/regels.md). Synthetische ID's.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const INES: Inkomensmedewerker = { id: 'u-ines', gemeente: VLIETDORP, rollen: ['inkomensbesluitvormer'] };
const INGESTEMD = '2027-02-08T09:15:00.000Z';
const KENMERK = '0a1b2c3d00004000800000000000000f';
const MOTIVERING = 'De Raad legde een toevoeging en een eigen bijdrage op.';

let nu: string;
let opslag: GeheugenInkomenswerk;
let besluiten: Bijstandsbesluiten;
let voorbereiden: BijstandsbesluitVoorbereiden;
let versturen: BijstandsbesluitVersturen;

/** V-I3: het besluit over IA-1 ligt bij Ines. */
async function aangeboden(instemmingPortaalOp: string | null): Promise<void> {
  const ja = { antwoord: 'ja', toelichting: '' } as const;
  const feit = (waarde: object, volgnummer: number, vervangt: number | null) =>
    ({
      ...waarde,
      volgnummer,
      geldtVanaf: kalenderdatum('2027-01-01'),
      bekendOp: kalenderdatum('2027-02-22'),
      vervangt,
      herkomst: 'medewerker',
      vastgelegdOp: nu,
    }) as VastgelegdFeit;
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { instemmingPortaalOp }) }];
  const toewijzing = { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null };
  opslag.toewijzingen = [{ ...toewijzing, actor: 'u-iman', tijdstip: nu }];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  const beoordeling = { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja };
  opslag.beoordelingen = [{ aanvraag: 'IA-1', versie: 1, beoordeling, tijdstip: nu, actor: 'u-ivo' }];
  opslag.feiten['IA-1'] = [
    ...FEITEN_VAN_NORA,
    feit({ soort: 'eigen bijdrage', bedrag: 42_400 }, 4, null),
    feit({ soort: 'inkomen', bedrag: 180_000 }, 5, 1),
  ];
  const opgave = { andereKosten: [], eerdereKosten: null, verlaging: null };
  await new BijstandBerekenen(opslag, () => nu).legVast(IVO, 'IA-1', { ...opgave, gezien: 0, bijstand: centen(4_996) });
  await voorbereiden.slaOp(IVO, 'IA-1', {
    gezien: 0,
    rustOp: { beoordeling: 1, berekening: 1, feit: 5 },
    keuzes: { motivering: MOTIVERING, nietBehandelen: false, weigertOmDrempel: null, afwijking: null },
    aanbieden: true,
  });
  opslag.audit = [];
}

const audit = () => opslag.audit.map(({ regel }) => [regel.handeling, regel.objecttype, regel.objectId]);
const pastNiet = (reden: ConstructorParameters<typeof InkomensstandPastNiet>[0]) => new InkomensstandPastNiet(reden);

beforeEach(() => {
  nu = '2027-02-22T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => nu);
  versturen = new BijstandsbesluitVersturen(
    opslag,
    () => nu,
    () => KENMERK,
  );
  besluiten = new Bijstandsbesluiten(
    opslag,
    new GeheugenInhoudsopslag(),
    () => nu,
    'proefversie',
    () => 'IB-1',
  );
});

describe('een besluit bekendmaken (R-068)', () => {
  it('met instemming staat het meteen in het portaal, met de laatste dag voor bezwaar', async () => {
    await aangeboden(INGESTEMD);
    expect(await besluiten.inzien(INES, 'IA-1')).toMatchObject({ kanaal: 'portaal' });
    const vast = { kenmerk: 'B-2027-000001', dagtekening: '2027-02-22', bezwaarTot: '2027-04-05' };
    expect(await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).toEqual({ id: 'IA-1', ...vast });

    expect(opslag.berichten).toMatchObject([
      {
        id: 'IB-1',
        aanvraag: 'IA-1',
        soort: 'besluit',
        toegankelijkOp: nu,
        inhoud: { ...vast, volgnummer: 1, motivering: MOTIVERING, kern: { soort: 'toekenning', bedrag: 4_996 } },
      },
    ]);
    expect(audit().slice(-3)).toEqual([
      ['bekendmaken', 'inkomensbesluit', 'IA-1/1'],
      ['klaarzetten', 'inkomensbetaling', 'ib1'],
      ['vaststellen', 'inkomensbesluit', 'IA-1/1'],
    ]);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'bekendgemaakt',
      bekendmaking: { kanaal: 'portaal', bekendgemaaktOp: '2027-02-22', bezwaarTot: '2027-04-05', eerder: [] },
    });
    // Er valt niets meer te versturen.
    await expect(versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-22')).rejects.toEqual(pastNiet('al bekendgemaakt'));
  });

  it('zonder instemming pas op de dag dat de brief op de post ging, en één keer', async () => {
    await aangeboden(null);
    await expect(versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-22')).rejects.toEqual(
      pastNiet('nog niet vastgesteld'),
    );
    expect(await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).toMatchObject({ bezwaarTot: null });
    expect(opslag.berichten).toEqual([]);
    expect(opslag.bekendmakingen).toEqual([]);

    nu = '2027-02-24T10:00:00.000Z';
    for (const [dag, reden] of [
      ['gisteren', 'verzenddag is geen datum'],
      ['2027-02-25', 'verzenddag in de toekomst'],
      ['2027-02-21', 'verzenddag voor het vaststellen'],
    ] as const) {
      await expect(versturen.legVerzendingVast(IVO, 'IA-1', dag)).rejects.toEqual(new InkomensinvoerGeweigerd(reden));
      expect(audit().at(-1)).toEqual(['verzending vastleggen geweigerd', 'inkomensbesluit', 'IA-1']);
    }
    expect(await versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-23')).toMatchObject({
      stand: 'bekendgemaakt',
      tekst: { kenmerk: 'B-2027-000001', dagtekening: '2027-02-22' },
      bekendmaking: { kanaal: 'post', bekendgemaaktOp: '2027-02-23', bezwaarTot: '2027-04-06' },
    });
    // De toekenning staat meteen klaar om te betalen (R-069), en niet eerder dan nu.
    expect(audit().slice(-2)).toEqual([
      ['verzending vastleggen', 'inkomensbesluit', 'IA-1/1'],
      ['klaarzetten', 'inkomensbetaling', KENMERK],
    ]);
    expect(opslag.betaalopdrachten).toMatchObject([{ kenmerk: KENMERK, aanvraag: 'IA-1', besluit: 1, bedrag: 4_996 }]);
    expect(opslag.berichten).toEqual([]);
    await expect(versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-24')).rejects.toEqual(pastNiet('al bekendgemaakt'));
  });

  it('versturen kan alleen de consulent van de aanvraag', async () => {
    await aangeboden(null);
    await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
    for (const ander of [INES, { ...IVO, id: 'u-iris' }, { ...IVO, rollen: ['wmo-consulent'] }]) {
      await expect(versturen.legVerzendingVast(ander, 'IA-1', '2027-02-22')).rejects.toBeInstanceOf(
        InkomensaanvraagNietGevonden,
      );
      expect(audit().at(-1)).toEqual(['verzending vastleggen geweigerd', 'inkomensbesluit', 'IA-1']);
    }
    expect(opslag.bekendmakingen).toEqual([]);
  });

  describe('de dag van verzending verbeteren (V-I33)', () => {
    const REDEN = 'Synthetisch: de brief ging twee dagen eerder op de post.';
    const EERSTE = { bekendgemaaktOp: '2027-02-24', bezwaarTot: '2027-04-07' };

    /** Ivo legde op 24 februari vast dat de brief die dag wegging. */
    async function verstuurd(): Promise<void> {
      await aangeboden(null);
      await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
      nu = '2027-02-24T10:00:00.000Z';
      await versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-24');
      nu = '2027-03-01T10:00:00.000Z';
    }

    it('de nieuwe dag geldt voor het bezwaar en het betalen, en de eerste blijft zichtbaar', async () => {
      await verstuurd();
      const opdrachten = [...opslag.betaalopdrachten];
      expect(await versturen.verbeterVerzending(IVO, 'IA-1', { dag: '2027-02-22', reden: ` ${REDEN} ` })).toMatchObject(
        {
          stand: 'bekendgemaakt',
          bekendmaking: {
            kanaal: 'post',
            bekendgemaaktOp: '2027-02-22',
            bezwaarTot: '2027-04-05',
            eerder: [{ ...EERSTE, verbeterdOp: '2027-03-01', reden: REDEN }],
          },
        },
      );
      // Zonder de reden, en er komt geen tweede betaling.
      expect(audit().at(-1)).toEqual(['verzending verbeteren', 'inkomensbesluit', 'IA-1/1']);
      expect(JSON.stringify(opslag.audit)).not.toContain('Synthetisch');
      expect(opslag.betaalopdrachten).toEqual(opdrachten);
      const betaling = await opslag.binnen(VLIETDORP, (o) => o.laatsteBetaalopdracht('IA-1'));
      expect(betaling).toMatchObject({ kenmerk: KENMERK, bekendgemaaktOp: '2027-02-22' });

      const weer = await versturen.verbeterVerzending(IVO, 'IA-1', {
        dag: '2027-02-23',
        reden: 'Synthetisch: nagevraagd.',
      });
      expect(weer.bekendmaking).toMatchObject({
        bekendgemaaktOp: '2027-02-23',
        eerder: [
          { bekendgemaaktOp: '2027-02-24' },
          { bekendgemaaktOp: '2027-02-22', reden: 'Synthetisch: nagevraagd.' },
        ],
      });
    });

    it.each([
      ['gisteren', REDEN, 'verzenddag is geen datum'],
      ['2027-03-02', REDEN, 'verzenddag in de toekomst'],
      ['2027-02-21', REDEN, 'verzenddag voor het vaststellen'],
      ['2027-02-24', REDEN, 'verzenddag niet veranderd'],
      ['2027-02-22', '  ', 'geen reden'],
      ['2027-02-22', 'x'.repeat(501), 'reden te lang'],
    ] as const)('dag %s, reden "%.12s": %s', async (dag, reden, fout) => {
      await verstuurd();
      await expect(versturen.verbeterVerzending(IVO, 'IA-1', { dag, reden })).rejects.toEqual(
        new InkomensinvoerGeweigerd(fout),
      );
      expect(audit().at(-1)).toEqual(['verzending verbeteren geweigerd', 'inkomensbesluit', 'IA-1']);
      expect(opslag.verzendverbeteringen).toEqual([]);
    });

    it('alleen als er een dag staat, en niet bij een besluit via het portaal', async () => {
      const nieuw = { dag: '2027-02-22', reden: REDEN };
      const verbeter = () => versturen.verbeterVerzending(IVO, 'IA-1', nieuw);
      await aangeboden(null);
      await expect(verbeter()).rejects.toEqual(pastNiet('nog niet vastgesteld'));
      await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
      await expect(verbeter()).rejects.toEqual(pastNiet('nog niet bekendgemaakt'));
      await expect(versturen.verbeterVervolgverzending(IVO, 'IA-1', 2, nieuw)).rejects.toEqual(
        pastNiet('nog niet vastgesteld'),
      );
      const [eerste] = opslag.besluiten;
      if (eerste === undefined) throw new Error('geen besluit');
      const vast = { aanvraag: 'IA-1', volgnummer: 1, actor: 'u-ines', tijdstip: nu };
      opslag.bekendmakingen = [{ ...vast, ...maakBekend('portaal', eerste.besluit.dagtekening) }];
      await expect(verbeter()).rejects.toEqual(pastNiet('via het portaal bekendgemaakt'));
    });

    it('alleen de consulent van de aanvraag', async () => {
      await verstuurd();
      for (const ander of [INES, { ...IVO, id: 'u-iris' }, { ...IVO, rollen: ['wmo-consulent'] }]) {
        await expect(
          versturen.verbeterVerzending(ander, 'IA-1', { dag: '2027-02-22', reden: REDEN }),
        ).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
        expect(audit().at(-1)).toEqual(['verzending verbeteren geweigerd', 'inkomensbesluit', 'IA-1']);
      }
    });
  });

  it('wie later instemde, kreeg de vraag om stukken nog per post', async () => {
    await aangeboden(null);
    const aanvullen = new BijstandAanvullen(
      opslag,
      () => nu,
      () => 'IB-2',
    );
    const vraag = { stukken: ['bewijs van inkomen'], uiterlijk: kalenderdatum('2027-03-08') } as const;
    expect(await aanvullen.vraag(IVO, 'IA-1', vraag)).toMatchObject({ viaPortaal: false });
    const later = bijstandsaanvraag('IA-1', { instemmingPortaalOp: '2027-02-23T08:00:00.000Z' });
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: later }];
    nu = '2027-02-24T10:00:00.000Z';
    const stuk = { soort: 'bewijs van inkomen', ontvangenOp: kalenderdatum('2027-02-24') } as const;
    expect(await aanvullen.legOntvangstVast(IVO, 'IA-1', stuk)).toMatchObject({ viaPortaal: false });
  });
});

describe('later alsnog instemmen met het portaal (R-060)', () => {
  const NORA: Inwoner = {
    id: 'kc-nora',
    gemeente: VLIETDORP,
    rollen: ['inwoner'],
    bsn: parseBsn('999990019'),
  } as Inwoner;
  let portaal: GeheugenInkomensopslag;
  let instemmen: BijstandInstemmen;
  const laatste = () => portaal.audit.at(-1)?.regel;

  beforeEach(() => {
    portaal = new GeheugenInkomensopslag();
    portaal.personen = [{ id: 'p-nora', bsn: NORA.bsn } as never];
    portaal.aanvragen = [
      { ...bijstandsaanvraag('IA-1'), grond: 'bsn', koppelherkomst: 'IH-1' } as never,
      { ...bijstandsaanvraag('IA-9', { persoon: 'p-ander' }), grond: 'bsn', koppelherkomst: 'IH-9' } as never,
    ];
    instemmen = new BijstandInstemmen(portaal, () => nu);
  });

  it('één keer per aanvraag, met een auditregel', async () => {
    await instemmen.stemIn(NORA, 'IA-1');
    expect([...portaal.instemmingen]).toEqual([['IA-1', nu]]);
    expect(laatste()).toMatchObject({ handeling: 'instemmen met het portaal', objectId: 'IA-1', actor: 'p-nora' });
    await expect(instemmen.stemIn(NORA, 'IA-1')).rejects.toEqual(new InstemmenPastNiet('al ingestemd'));
    expect(laatste()).toMatchObject({ handeling: 'instemmen met het portaal geweigerd' });
  });

  it('niet meer als het besluit is vastgesteld: de brief gaat dan al per post', async () => {
    portaal.vastgesteld.add('IA-1');
    await expect(instemmen.stemIn(NORA, 'IA-1')).rejects.toEqual(new InstemmenPastNiet('al vastgesteld'));
    expect(portaal.instemmingen.size).toBe(0);
  });

  it.each(['IA-9', 'IA-404'])('aanvraag %s van een ander, of die er niet is: hetzelfde antwoord', async (id) => {
    await expect(instemmen.stemIn(NORA, id)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(laatste()).toMatchObject({ handeling: 'instemmen met het portaal geweigerd', objectId: id });
  });

  it('de inwoner ziet het besluit met de berekening zodra het is bekendgemaakt, ook als het per post kwam', async () => {
    await aangeboden(null);
    await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
    portaal.vastgesteld.add('IA-1');
    portaal.rekeningen = [{ vastlegging: { aanvraag: 'IA-1' }, volgnummer: 1, nummer: 'NL91ABNA0417164300' } as never];
    portaal.feiten = FEITEN_VAN_NORA.map((feit) => ({ vastlegging: { aanvraag: 'IA-1' } as never, feit }));
    const eigen = new EigenBijstandsaanvragen(portaal, () => nu);
    expect(await eigen.inzien(NORA, 'IA-1')).toMatchObject({
      beslotenOp: null,
      besluiten: [],
      kanNogInstemmen: false,
    });

    const { bekendmaking, tekst } = await versturen.legVerzendingVast(IVO, 'IA-1', '2027-02-22');
    if (bekendmaking === null || tekst === null || !('kenmerk' in tekst)) throw new Error('niet bekendgemaakt');
    portaal.besluiten.set('IA-1', [{ ...tekst, ...bekendmaking, volgnummer: 1 }]);
    expect(await eigen.bekijk(NORA)).toMatchObject([{ id: 'IA-1', beslotenOp: '2027-02-22' }]);
    expect(await eigen.inzien(NORA, 'IA-1')).toMatchObject({
      beslotenOp: '2027-02-22',
      besluiten: [{ volgnummer: 1, kanaal: 'post', bezwaarTot: '2027-04-05', motivering: MOTIVERING }],
    });
  });
});
