import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandBeoordelen } from './bijstand-beoordelen.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandVervolgen } from './bijstand-vervolgen.js';
import { BijstandsbesluitVoorbereiden } from './bijstandsbesluit-voorbereiden.js';
import { InkomensdossierSluiten } from './dossier-sluiten.js';
import { bijstandsaanvraag, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { RekeningnummerWijzigen } from './rekeningnummer-wijzigen.js';
import { VervolgbesluitVoorbereiden } from './vervolgbesluit-voorbereiden.js';
import { BIJSTANDSZAAKKOP_VELDEN } from './zaakkop.js';

// De kop van de zaak bij bijzondere bijstand (R-072 van inkomen; AUD-060 en AUD-068): op elk onderdeel hetzelfde als op het overzicht. Synthetische ID's.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const wie = (id: string): Inkomensmedewerker => ({ id, gemeente: VLIETDORP, rollen: ['inkomensconsulent'] });
const IVO = wie('u-ivo');
const IMRE = wie('u-imre');
const nu = () => '2027-02-22T10:00:00.000Z';

let opslag: GeheugenInkomenswerk;

beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  opslag.personen = { 'p-nora': { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' } };
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.toewijzingen = [
    {
      aanvraag: 'IA-1',
      nummer: 1,
      consulent: 'u-ivo',
      reden: null,
      toelichting: null,
      actor: 'u-imke',
      tijdstip: '2027-02-08T10:00:00.000Z',
    },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
});

const onderdelen = {
  beoordeling: (consulent = IVO) => new BijstandBeoordelen(opslag, nu).inzien(consulent, 'IA-1'),
  berekening: (consulent = IVO) => new BijstandBerekenen(opslag, nu).inzien(consulent, 'IA-1'),
  besluit: (consulent = IVO) => new BijstandsbesluitVoorbereiden(opslag, nu).inzien(consulent, 'IA-1'),
  betaling: (consulent = IVO) => new RekeningnummerWijzigen(opslag, nu, () => 'x').inzien(consulent, 'IA-1'),
  'wijziging na het besluit': (consulent = IVO) => new BijstandVervolgen(opslag, nu).inzien(consulent, 'IA-1'),
  dossier: (consulent = IVO) => new InkomensdossierSluiten(opslag, nu).inzien(consulent, 'IA-1'),
  terugvordering: (consulent = IVO) => new VervolgbesluitVoorbereiden(opslag, nu).inzien(consulent, 'IA-1'),
};

describe.each(Object.entries(onderdelen))('de kop bij de %s', (_, open) => {
  it('heeft precies de vaste velden, zonder BSN, geboortedatum of rekeningnummer', async () => {
    const { zaakkop } = await open();

    expect(Object.keys(zaakkop)).toEqual(BIJSTANDSZAAKKOP_VELDEN.zaakkop);
    expect(Object.keys(zaakkop.inwoner)).toEqual(BIJSTANDSZAAKKOP_VELDEN.inwoner);
    expect(JSON.stringify(zaakkop)).not.toMatch(/bsn|iban|1992-02-09|p-nora/i);
  });

  it('zegt hetzelfde als het overzicht van de zaak', async () => {
    const { zaakkop } = await open();
    const overzicht = await new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), nu).inzien(IVO, 'IA-1');

    expect(overzicht).toMatchObject({ ...zaakkop, inwoner: { naam: 'Nora Synthetisch' } });
    expect(zaakkop.termijn).toEqual({ status: 'ruim', resterendeDagen: 42 });
  });

  it('kost geen extra auditregel, en een collega krijgt niets', async () => {
    await open();
    expect(opslag.audit).toHaveLength(1);
    await expect(open(IMRE)).rejects.toThrow(InkomensaanvraagNietGevonden);
  });
});

it('na het vastleggen klopt de kop met wat er dan is', async () => {
  const beoordelen = new BijstandBeoordelen(opslag, nu);
  const opgeslagen = await beoordelen.slaOp(IVO, 'IA-1', 0, LEGE_BEOORDELING);
  expect(opgeslagen.zaakkop.buitenDeRoute).toEqual([]);

  const leefvorm = opgeslagen.feiten.find((f) => f.soort === 'leefvorm');
  const { zaakkop } = await beoordelen.legFeitVast(IVO, 'IA-1', {
    waarde: { soort: 'leefvorm', leefvorm: 'met partner' },
    geldtVanaf: leefvorm?.geldtVanaf ?? kalenderdatum('2027-02-08'),
    gezien: Math.max(...opgeslagen.feiten.map((f) => f.volgnummer)),
    bekendOp: kalenderdatum('2027-02-22'),
    vervangt: leefvorm?.volgnummer ?? null,
  });

  expect(zaakkop.buitenDeRoute).toEqual(['niet alleenstaand']);
});
