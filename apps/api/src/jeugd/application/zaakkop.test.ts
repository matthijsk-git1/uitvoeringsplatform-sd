import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { Beoordelen } from './beoordelen.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import { JEUGDZAAKKOP_VELDEN } from './zaakkop.js';

// De kop van de zaak bij Jeugd (R-041; AUD-060 en AUD-068): op elk onderdeel hetzelfde als op het overzicht.

const wie = (id: string): Jeugdmedewerker => ({
  id,
  gemeente: parseGemeente('vlietdorp', ['vlietdorp']),
  rollen: ['jeugdconsulent'],
});
const JASMIJN = wie('u-jasmijn');
const JELLE = wie('u-jelle');

let opslag: GeheugenJeugdwerk;
const klok = () => '2027-03-01T10:00:00.000Z';

beforeEach(() => {
  opslag = new GeheugenJeugdwerk();
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') }];
  opslag.toewijzingen = [
    {
      aanvraag: 'JA-1',
      nummer: 1,
      consulent: 'u-jasmijn',
      reden: null,
      toelichting: null,
      actor: 'u-joost',
      tijdstip: '2027-02-22T10:00:00.000Z',
    },
  ];
  opslag.oppakkingen = [{ aanvraag: 'JA-1', nummer: 1 }];
});

describe('de kop bij de beoordeling', () => {
  it('heeft precies de vaste velden, zonder BSN of geboortedatum', async () => {
    const { zaakkop } = await new Beoordelen(opslag, klok).inzien(JASMIJN, 'JA-1');

    expect(Object.keys(zaakkop)).toEqual(JEUGDZAAKKOP_VELDEN.zaakkop);
    expect(Object.keys(zaakkop.kind)).toEqual(JEUGDZAAKKOP_VELDEN.kind);
    expect(Object.keys(zaakkop.aanvrager ?? {})).toEqual(JEUGDZAAKKOP_VELDEN.aanvrager);
    expect(zaakkop.kind).toEqual({ naam: 'Kai Synthetisch', leeftijd: 10 });
    expect(zaakkop.aanvrager).toEqual({ naam: 'Olga Synthetisch' });
    expect(JSON.stringify(zaakkop)).not.toMatch(/bsn|2016-05-01|1990-01-01|p-kind|p-ouder/i);
  });

  it('zegt hetzelfde als het overzicht van de zaak', async () => {
    const { zaakkop } = await new Beoordelen(opslag, klok).inzien(JASMIJN, 'JA-1');
    const overzicht = await new JeugdzakenBehandelen(opslag, klok).inzien(JASMIJN, 'JA-1');

    expect(overzicht).toMatchObject({
      stand: zaakkop.stand,
      termijn: zaakkop.termijn,
      kind: zaakkop.kind,
      aanvrager: zaakkop.aanvrager,
    });
  });

  it('kost geen extra auditregel, en een collega krijgt niets', async () => {
    const beoordelen = new Beoordelen(opslag, klok);
    await beoordelen.inzien(JASMIJN, 'JA-1');
    expect(opslag.audit).toHaveLength(1);
    await expect(beoordelen.inzien(JELLE, 'JA-1')).rejects.toThrow();
  });
});
