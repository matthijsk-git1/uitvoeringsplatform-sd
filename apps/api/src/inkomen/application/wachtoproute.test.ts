import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import type { Systeemstand } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { InkomenswerkVerdelen } from './inkomenswerk-verdelen.js';
import { VervolgbesluitVoorbereiden } from './vervolgbesluit-voorbereiden.js';
import { IVO, TERUG, VERLAAGD, Vervolgopstelling, VLIETDORP } from './vervolgopstelling.testhulp.js';

// V-I30 Op wie een aanvraag wacht, en hoe dringend het besluit is (R-061 en R-072; docs/context/inkomen/regels.md). De consulent en de teamleider zien
// hetzelfde.

const TESSA: Inkomensmedewerker = { id: 'u-tessa', gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };

let proef: Vervolgopstelling;

beforeEach(() => {
  proef = new Vervolgopstelling();
  proef.opslag.teams = [
    { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
  ];
});

/** Wat de consulent en de teamleider in hun lijst zien. */
async function gezien() {
  const klok = () => proef.nu;
  const [eigen] = await new BijstandBehandelen(proef.opslag, new GeheugenInhoudsopslag(), klok).werkvoorraad(IVO);
  const [team] = await new InkomenswerkVerdelen(proef.opslag, klok).teams(TESSA);
  const vanHetTeam = team?.aanvragen[0];
  expect([vanHetTeam?.wachtOp, vanHetTeam?.termijn]).toEqual([eigen?.wachtOp, eigen?.termijn]);
  return [eigen?.wachtOp, eigen?.termijn?.status ?? null];
}
const betaald = (systeemstand: Systeemstand) => {
  const kenmerk = proef.opslag.betaalopdrachten[0]?.kenmerk ?? '';
  proef.opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand, weigerreden: null };
};

describe('V-I30 wie aan zet is', () => {
  it('na de toekenning de uitkeringsadministrateur, en na de betaling de consulent; er loopt geen termijn meer', async () => {
    expect(await gezien()).toEqual(['consulent', 'ruim']);
    await proef.besluit();
    expect(await gezien()).toEqual(['uitkeringsadministrateur', null]);
    betaald('aangenomen');
    expect(await gezien()).toEqual(['uitkeringsadministrateur', null]);
    betaald('uitgevoerd');
    expect(await gezien()).toEqual(['consulent', null]);
  });

  it('bij terugvorderen eerst de consulent, en na het aanbieden de besluitvormer', async () => {
    await proef.besluit();
    betaald('uitgevoerd');
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    await proef.leg(TERUG, 5);
    expect(await gezien()).toEqual(['consulent', null]);
    await new VervolgbesluitVoorbereiden(proef.opslag, () => proef.nu).slaOp(IVO, 'IA-1', {
      volgnummer: 2,
      gezien: 0,
      feit: 6,
      bedrag: centen(22_800),
      motivering: 'Nora kreeg het geld in april terug.',
      aanbieden: true,
    });
    expect(await gezien()).toEqual(['besluitvormer', null]);
  });
});
