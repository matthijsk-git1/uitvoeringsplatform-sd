import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import type { Aanvulstuk } from '../domain/document.js';
import { BijstandAanvullen } from './bijstand-aanvullen.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandBeoordelen } from './bijstand-beoordelen.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandsbesluitVoorbereiden, InkomensbesluitOnvolledig } from './bijstandsbesluit-voorbereiden.js';
import { InkomensinvoerGeweigerd } from './inkomensfouten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { RekeningnummerWijzigen } from './rekeningnummer-wijzigen.js';

// V-I39 Een aanvraag op papier waarin iets ontbreekt (R-097 in docs/context/inkomen/regels.md): wat de consulent daarna ziet en doet. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const DAG = kalenderdatum('2027-02-08');
const VANDAAG = kalenderdatum('2027-02-10');

let nu: string;
let opslag: GeheugenInkomenswerk;
let zaken: BijstandBehandelen;
let beoordelen: BijstandBeoordelen;
let aanvullen: BijstandAanvullen;
let voorbereiden: BijstandsbesluitVoorbereiden;
let rekening: RekeningnummerWijzigen;

/** In de brief staan de woonsituatie en het inkomen, niet het vermogen en het rekeningnummer. */
beforeEach(() => {
  nu = '2027-02-10T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  const klok = () => nu;
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), klok);
  beoordelen = new BijstandBeoordelen(opslag, klok);
  aanvullen = new BijstandAanvullen(opslag, klok, () => 'bericht-1');
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, klok);
  rekening = new RekeningnummerWijzigen(opslag, klok, () => '0A1B2C3D-0000-4000-8000-00000000000F');
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { weg: 'post', ontvangenOp: nu }) }];
  opslag.personen['p-nora'] = { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' };
  opslag.toewijzingen = [
    { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-tessa', tijdstip: nu },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  opslag.zonderRekeningnummer = ['IA-1'];
  opslag.feiten['IA-1'] = FEITEN_VAN_NORA.filter((f) => f.soort !== 'vermogen').map((f, i) => ({
    ...f,
    volgnummer: i + 1,
    herkomst: 'op papier' as const,
  }));
});

const vraag = (...stukken: Aanvulstuk[]) =>
  aanvullen.vraag(IVO, 'IA-1', { stukken, uiterlijk: kalenderdatum('2027-02-24') });

describe('V-I39: de zaak bij de consulent', () => {
  it('wat de brief niet zegt, is onbekend en niet nul; de dag van ontvangst telt', async () => {
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({
      weg: 'post',
      datumVanOntvangst: DAG,
      beslissing: { einddatum: '2027-04-05' },
      antwoorden: { leefvorm: 'alleen', maandinkomen: 144_805, vermogen: null, getoondeGrens: null },
      ontbrekendeOpgaven: ['opgave vermogen', 'opgave rekeningnummer'],
    });
    expect((await beoordelen.inzien(IVO, 'IA-1')).nogOnbekend).toEqual([{ soort: 'vermogen', geldtVanaf: DAG }]);
  });

  it('een lege brief noemt elk gegeven, het inkomen over de maand ervoor; wat de consulent vastlegt, is daarna bekend', async () => {
    opslag.feiten['IA-1'] = [];
    const [inkomen] = (await beoordelen.inzien(IVO, 'IA-1')).nogOnbekend;
    expect(inkomen).toEqual({ soort: 'inkomen', geldtVanaf: '2027-01-01' });
    const na = await beoordelen.legFeitVast(IVO, 'IA-1', {
      waarde: { soort: 'leefvorm', leefvorm: 'met partner' },
      geldtVanaf: DAG,
      bekendOp: VANDAAG,
      vervangt: null,
      gezien: 0,
    });
    expect(na.nogOnbekend.map((o) => o.soort)).toEqual(['inkomen', 'vermogen']);
    expect(na.buitenDeRoute).toEqual(['niet alleenstaand']);
  });

  it('de consulent vraagt alleen om een opgave die er niet is; de brief noemt de grens en gaat per post', async () => {
    await expect(vraag('opgave woonsituatie')).rejects.toEqual(new InkomensinvoerGeweigerd('stuk is er al'));
    const gevraagd = await vraag('opgave vermogen', 'opgave rekeningnummer');
    expect(gevraagd.viaPortaal).toBe(false);
    expect(gevraagd.brief.stukken.map((s) => s.uitleg).join(' ')).toContain('€ 8.265,00');
    expect((await zaken.inzien(IVO, 'IA-1')).beslissing.staatStil).toBe(true);
  });
});

describe('V-I39: het besluit', () => {
  const ja = { antwoord: 'ja', toelichting: '' } as const;
  const keuzes = { motivering: 'Synthetisch', nietBehandelen: false, weigertOmDrempel: null, afwijking: null };

  it('zonder rekeningnummer kan de gemeente niet toekennen; na het vastleggen van het nummer wel', async () => {
    const vast = { bekendOp: VANDAAG, vervangt: null };
    await beoordelen.legFeitVast(IVO, 'IA-1', {
      waarde: { soort: 'vermogen', getoondeGrens: centen(826_500), bedrag: null },
      geldtVanaf: DAG,
      gezien: 2,
      ...vast,
    });
    await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', {
      ...vast,
      gezien: 3,
      eigenBijdrage: centen(19_600),
      besluit: {
        datum: kalenderdatum('2027-02-01'),
        kenmerk: '4AB1234',
        soort: 'gewone toevoeging',
        verlaging: true,
        ontvangenDoorAdvocaat: null,
      },
    });
    await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja });
    const rekenen = new BijstandBerekenen(opslag, () => nu);
    const opgave = { andereKosten: [], eerdereKosten: null, verlaging: null };
    await rekenen.legVast(IVO, 'IA-1', { ...opgave, gezien: 0, bijstand: centen(19_600) });

    const voorstel = await voorbereiden.inzien(IVO, 'IA-1');
    expect(voorstel).toMatchObject({
      voorstel: { soort: 'toekenning', bedrag: 19_600 },
      ontbreekt: ['rekeningnummer', 'motivering'],
    });
    const aanbod = { gezien: 0, rustOp: voorstel.rustOp, keuzes, aanbieden: true };
    await expect(voorbereiden.slaOp(IVO, 'IA-1', aanbod)).rejects.toEqual(
      new InkomensbesluitOnvolledig(['rekeningnummer']),
    );

    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ rekening: 0, stand: null, mogelijk: 'wijzigen' });
    const nummer = { gezien: 0, rekeningnummer: 'NL20INGB0001234567' };
    expect(await rekening.wijzig(IVO, 'IA-1', nummer)).toMatchObject({ rekening: 1 });
    expect(await voorbereiden.slaOp(IVO, 'IA-1', aanbod)).toMatchObject({ stand: 'wacht op vaststellen' });
  });

  it('zonder de woonsituatie is ook afwijzen niet aan te bieden: dan is niet te zeggen of de inwoner alleen aanvraagt', async () => {
    opslag.feiten['IA-1'] = [];
    const nee = { antwoord: 'nee', toelichting: 'Synthetisch' } as const;
    await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: nee });
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      voorstel: { soort: 'afwijzing' },
      ontbreekt: ['woonsituatie', 'motivering'],
    });
  });

  it('kwam geen enkele opgave, dan kan de gemeente de aanvraag niet behandelen, ook zonder een enkel gegeven', async () => {
    opslag.feiten['IA-1'] = [];
    await vraag('opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer');
    nu = '2027-02-25T10:00:00.000Z';
    const { rustOp, kanNietBehandelen } = await voorbereiden.inzien(IVO, 'IA-1');
    expect(rustOp).toEqual({ beoordeling: 0, berekening: null, feit: 0 });
    expect(kanNietBehandelen?.stukken).toEqual(['opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer']);
    const na = await voorbereiden.slaOp(IVO, 'IA-1', {
      gezien: 0,
      rustOp,
      keuzes: { ...keuzes, nietBehandelen: true },
      aanbieden: true,
    });
    expect(na.stand).toBe('wacht op vaststellen');
  });
});
