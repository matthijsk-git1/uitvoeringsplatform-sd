import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { DocumentenBekijken } from './documenten-consulent.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import type { MeldingGegevens } from './poorten.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { regelVoor } from './werkvoorraad-regel.js';
import { ZAAKKOP_VELDEN, zaakkopVan } from './zaakkop.js';
import { parseGemeente } from '../../gemeente/gemeente.js';

// De kop van de zaak (R-052; AUD-060 en AUD-068): op elk onderdeel dezelfde status en termijn als in de werkvoorraad.

const C15 = { id: 'C-15', gemeente: parseGemeente('vlietdorp', ['vlietdorp']), rollen: ['consulent'] };
const M1: MeldingGegevens = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2026-09-28',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
};
const GEEN = { eersteVerstrekking: null, aanvraagdatum: null, signaalgrenzen: [] };

describe('de kop van de zaak', () => {
  it('neemt status, termijn, termijnstatus en resterende dagen over uit de werkvoorraadregel, en niets anders', () => {
    const peildatum = kalenderdatum('2026-11-05');
    const kop = zaakkopVan(M1, GEEN, peildatum);

    expect(Object.keys(kop)).toEqual(ZAAKKOP_VELDEN);
    expect(regelVoor({ ...M1, ...GEEN }, peildatum, [])).toMatchObject(kop);
    expect(kop).toMatchObject({ status: 'in behandeling', termijn: 'onderzoekstermijn' });
  });

  it.each([
    ['zonder verslag loopt de onderzoekstermijn', GEEN, 'onderzoekstermijn'],
    [
      'na de aanvraag loopt de beslistermijn',
      { eersteVerstrekking: '2026-11-02T09:00:00.000Z', aanvraagdatum: '2026-11-04' },
      'beslistermijn',
    ],
  ] as const)('%s', (_, feiten, termijn) => {
    expect(zaakkopVan(M1, { ...feiten, signaalgrenzen: [] }, kalenderdatum('2026-11-05')).termijn).toBe(termijn);
  });

  it('na het verstrekken van het verslag is het onderzoek uitgevoerd', () => {
    const feiten = { eersteVerstrekking: '2026-11-02T09:00:00.000Z', aanvraagdatum: null, signaalgrenzen: [] };
    expect(zaakkopVan(M1, feiten, kalenderdatum('2026-12-01')).termijnstatus).toBe('onderzoek uitgevoerd');
  });
});

describe('de kop bij het verslag en de documenten', () => {
  it('staat bij het verslag op de gevraagde peildatum, en anders op vandaag; elke keer één auditregel', async () => {
    const opslag = new GeheugenVerslagopslag();
    opslag.meldingen = [M1];
    const inzien = new ConceptInzien(opslag, () => kalenderdatum('2026-10-01'));

    const vandaag = await inzien.inzien(C15, 'M-1');
    const later = await inzien.inzien(C15, 'M-1', kalenderdatum('2026-11-05'));

    expect(vandaag.zaakkop).toEqual(zaakkopVan(M1, GEEN, kalenderdatum('2026-10-01')));
    expect(later.zaakkop).toEqual(zaakkopVan(M1, GEEN, kalenderdatum('2026-11-05')));
    expect(later.zaakkop.resterendeDagen).not.toBe(vandaag.zaakkop.resterendeDagen);
    expect(opslag.audit).toHaveLength(2);
  });

  it('staat bij de documenten ook als er nog geen document is; een ander krijgt niets', async () => {
    const opslag = new GeheugenDocumentopslag();
    opslag.meldingen = [M1];
    const bekijken = new DocumentenBekijken(opslag, opslag, () => kalenderdatum('2026-11-05'));

    const { zaakkop, documenten } = await bekijken.lijst(C15, 'M-1');

    expect(documenten).toEqual([]);
    expect(zaakkop).toEqual(zaakkopVan(M1, GEEN, kalenderdatum('2026-11-05')));
    await expect(bekijken.lijst({ ...C15, id: 'C-16' }, 'M-1')).rejects.toThrow('niet gevonden');
  });
});
