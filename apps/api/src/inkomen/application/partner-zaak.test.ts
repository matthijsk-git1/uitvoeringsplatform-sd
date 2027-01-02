import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import type { Toestemming } from '../domain/inkomensfeit.js';
import { BijstandAanvullen } from './bijstand-aanvullen.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandBeoordelen } from './bijstand-beoordelen.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandsbesluitVoorbereiden, InkomensbesluitOnvolledig } from './bijstandsbesluit-voorbereiden.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// V-I40 Nora vroeg aan met Sam als partner (R-098 en R-099 in docs/context/inkomen/regels.md; ADR-0056): wat de consulent ziet en doet. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const VANDAAG = kalenderdatum('2027-02-10');
const NIETS = { andereKosten: [], eerdereKosten: null, verlaging: null } as const;

let nu: string;
let opslag: GeheugenInkomenswerk;
let zaken: BijstandBehandelen;
let beoordelen: BijstandBeoordelen;
let rekenen: BijstandBerekenen;
let aanvullen: BijstandAanvullen;
let voorbereiden: BijstandsbesluitVoorbereiden;

beforeEach(() => {
  nu = '2027-02-10T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  const klok = () => nu;
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), klok);
  beoordelen = new BijstandBeoordelen(opslag, klok);
  rekenen = new BijstandBerekenen(opslag, klok);
  aanvullen = new BijstandAanvullen(opslag, klok, () => 'bericht-1');
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, klok);
  opslag.aanvragen = [
    {
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag('IA-1', { partner: 'p-sam', instemmingPortaalOp: '2027-02-08T09:15:00.000Z' }),
    },
  ];
  opslag.personen['p-nora'] = { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' };
  opslag.toewijzingen = [
    { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-tessa', tijdstip: nu },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  opslag.feiten['IA-1'] = FEITEN_VAN_NORA.map((f) => {
    if (f.soort === 'inkomen') return { ...f, bedrag: centen(250_000) };
    if (f.soort === 'vermogen') return { ...f, getoondeGrens: centen(1_653_000) };
    return f.soort === 'leefvorm' ? { ...f, leefvorm: 'met partner' } : f;
  });
});

const antwoord = (toestemming: Toestemming, gezien = 3) =>
  beoordelen.legFeitVast(IVO, 'IA-1', {
    waarde: { soort: 'toestemming partner', toestemming },
    geldtVanaf: VANDAAG,
    bekendOp: VANDAAG,
    vervangt: null,
    gezien,
  });
const ja = { antwoord: 'ja', toelichting: '' } as const;
/** Het besluit van de Raad, € 496,00, en elke vraag met ja beantwoord. */
async function beoordeel(gezien: number) {
  await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', {
    gezien,
    bekendOp: VANDAAG,
    vervangt: null,
    eigenBijdrage: centen(49_600),
    besluit: {
      datum: kalenderdatum('2027-02-01'),
      kenmerk: '4AB1234',
      soort: 'gewone toevoeging',
      verlaging: true,
      ontvangenDoorAdvocaat: null,
    },
  });
  await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja });
}

describe('V-I40: de toestemming van de partner bij de consulent (R-098)', () => {
  it('zolang de partner niet antwoordde, staat dat er, en past de aanvraag gewoon in de route', async () => {
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({
      buitenDeRoute: [],
      ontbrekendeOpgaven: ['toestemming partner'],
    });
    expect((await beoordelen.inzien(IVO, 'IA-1')).nogOnbekend).toEqual([
      { soort: 'toestemming partner', geldtVanaf: VANDAAG },
    ]);
  });

  it('de consulent legt vast wat de partner op papier schreef; een nee brengt de aanvraag bij een medewerker, ook later nog', async () => {
    const na = await antwoord('ja');
    expect([na.nogOnbekend, na.buitenDeRoute]).toEqual([[], []]);
    expect((await antwoord('nee', 4)).buitenDeRoute).toEqual(['partner stemt niet in']);
    expect((await zaken.inzien(IVO, 'IA-1')).buitenDeRoute).toEqual(['partner stemt niet in']);
    expect((await antwoord('ja', 5)).buitenDeRoute).toEqual([]);
  });

  it('zonder partner bij de aanvraag is er geen toestemming vast te leggen', async () => {
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
    await expect(antwoord('ja')).rejects.toEqual(new InkomensinvoerGeweigerd('geen partner bij de aanvraag'));
    expect(opslag.feiten['IA-1']).toHaveLength(3);
  });

  it('de consulent vraagt erom met een termijn; antwoordt de partner zelf in het portaal, dan is de vraag compleet', async () => {
    const gevraagd = await aanvullen.vraag(IVO, 'IA-1', {
      stukken: ['toestemming partner'],
      uiterlijk: kalenderdatum('2027-02-24'),
    });
    expect(gevraagd.brief.stukken[0]?.uitleg).toContain('uw partner');
    expect((await zaken.inzien(IVO, 'IA-1')).beslissing.staatStil).toBe(true);
    nu = '2027-02-12T10:00:00.000Z';
    opslag.feiten['IA-1'] = [
      ...(opslag.feiten['IA-1'] ?? []),
      {
        soort: 'toestemming partner',
        toestemming: 'ja',
        volgnummer: 4,
        geldtVanaf: kalenderdatum('2027-02-12'),
        bekendOp: kalenderdatum('2027-02-12'),
        vervangt: null,
        herkomst: 'partner',
        vastgelegdOp: nu,
      },
    ];
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({
      aanvulling: {
        stand: 'compleet',
        stukken: [{ soort: 'toestemming partner', ontvangenOp: '2027-02-12' }],
      },
      beslissing: { staatStil: false },
      ontbrekendeOpgaven: [],
    });
  });

  it('is het antwoord er al, dan vraagt de consulent er niet om', async () => {
    await antwoord('ja');
    await expect(
      aanvullen.vraag(IVO, 'IA-1', { stukken: ['toestemming partner'], uiterlijk: kalenderdatum('2027-02-24') }),
    ).rejects.toEqual(new InkomensinvoerGeweigerd('stuk is er al'));
  });
});

describe('V-I40: rekenen en besluiten voor een stel (R-099)', () => {
  it('zonder toestemming is er geen berekening; daarna telt het gezamenlijke inkomen tegen de norm voor een stel', async () => {
    await beoordeel(3);
    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toEqual({
      soort: 'feiten ontbreken',
      feiten: ['toestemming partner'],
    });
    await antwoord('ja', 4);
    const na = await rekenen.legVast(IVO, 'IA-1', { ...NIETS, gezien: 0, bijstand: centen(39_014) });
    expect(na.berekening).toMatchObject({
      parameters: { 'norm gehuwden': { waarde: 206_863 }, 'vermogensgrens gehuwden': { waarde: 1_653_000 } },
      draagkracht: 10_586,
      bijstand: 39_014,
    });
    expect(opslag.berekeningen[0]?.feiten).toEqual([1, 2, 3, 4, 5]);
    // Een later antwoord hoort bij de onderbouwing: de berekening is dan verouderd.
    await antwoord('ja', 5);
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(true);
  });

  it('loopt er bij een van beiden een periode alleen, dan rekent het systeem niet', async () => {
    await beoordeel(3);
    await antwoord('ja', 4);
    opslag.aanvragen.push({ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-2', { persoon: 'p-sam' }) });
    opslag.draagkracht = [
      {
        aanvraag: 'IA-2',
        besluit: 1,
        personen: ['p-sam'],
        periode: { begin: kalenderdatum('2026-11-01'), einde: kalenderdatum('2027-10-31') },
        berekening: 1,
        vaststelling: { volgnummer: 1, bedrag: centen(0), reden: null },
        eigenKosten: centen(0),
        andereKosten: [],
        actor: 'u-ines',
        tijdstip: nu,
      },
    ];
    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toEqual({ soort: 'andere draagkrachtperiode' });
    await expect(rekenen.legVast(IVO, 'IA-1', { ...NIETS, gezien: 0, bijstand: centen(39_014) })).rejects.toEqual(
      new InkomensstandPastNiet('andere draagkrachtperiode'),
    );
  });

  it('zonder antwoord van de partner is ook een afwijzing niet aan te bieden', async () => {
    const nee = { antwoord: 'nee', toelichting: 'Synthetisch' } as const;
    await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: nee });
    const { rustOp, ontbreekt } = await voorbereiden.inzien(IVO, 'IA-1');
    expect(ontbreekt).toEqual(['toestemming partner', 'motivering']);
    const keuzes = { motivering: 'Synthetisch', nietBehandelen: false, weigertOmDrempel: null, afwijking: null };
    await expect(voorbereiden.slaOp(IVO, 'IA-1', { gezien: 0, rustOp, keuzes, aanbieden: true })).rejects.toEqual(
      new InkomensbesluitOnvolledig(['toestemming partner']),
    );
  });

  it('kwam de gevraagde toestemming niet, dan kan de gemeente de aanvraag niet behandelen', async () => {
    await aanvullen.vraag(IVO, 'IA-1', {
      stukken: ['toestemming partner'],
      uiterlijk: kalenderdatum('2027-02-24'),
    });
    nu = '2027-02-25T10:00:00.000Z';
    const { rustOp, kanNietBehandelen } = await voorbereiden.inzien(IVO, 'IA-1');
    expect(kanNietBehandelen?.stukken).toEqual(['toestemming partner']);
    const keuzes = { motivering: 'Synthetisch', nietBehandelen: true, weigertOmDrempel: null, afwijking: null };
    const na = await voorbereiden.slaOp(IVO, 'IA-1', { gezien: 0, rustOp, keuzes, aanbieden: true });
    expect(na.stand).toBe('wacht op vaststellen');
  });
});

describe('zonder partner verandert er niets', () => {
  it('een aanvraag van wie alleen woont, vraagt niet om toestemming', async () => {
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
    opslag.feiten['IA-1'] = FEITEN_VAN_NORA;
    expect((await zaken.inzien(IVO, 'IA-1')).ontbrekendeOpgaven).toEqual([]);
  });
});
