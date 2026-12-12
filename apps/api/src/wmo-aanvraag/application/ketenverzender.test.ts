import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Retourbericht } from '../domain/toewijzingsbericht.js';
import type { Verzendpoging } from '../domain/verzending.js';
import { OngeldigBericht } from './berichtenformaat.js';
import type { Aanbieding, BerichtVoorDeKeten, Keten } from './keten.js';
import {
  type BerichtInWachtrij,
  Ketenverzender,
  type NieuwRetourbericht,
  type NieuweRetourtaak,
  type Verzendopslag,
  type Verzendtransacties,
} from './ketenverzender.js';

// R-033 en R-032 (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 4A en 5A). Concept-cases V-K7, V-K8 en V-K10.
// De keten en het formaat zijn nagebootst; de echte XML toetst `iwmo-berichten.test.ts`, de echte database de
// integratietest.

const vlietdorp = 'vlietdorp' as GemeenteId;
const NU = '2027-02-15T10:00:00.000Z';
const UB1: BerichtInWachtrij = { id: 'UB-1', identificatie: '41', dagtekening: '2027-02-15', inhoud: '<Bericht/>' };

class Wachtrij implements Verzendtransacties {
  readonly berichten = new Map<string, BerichtInWachtrij>([[UB1.id, UB1]]);
  readonly pogingen = new Map<string, Verzendpoging[]>();
  readonly retouren: NieuwRetourbericht[] = [];
  readonly taken: NieuweRetourtaak[] = [];
  readonly audit: AuditRegel[] = [];
  /** Berichten waarvan een andere verzender het slot heeft. */
  readonly bezet = new Set<string>();

  async teVersturen(): Promise<string[]> {
    return [...this.berichten.keys()].filter(
      (id) => !(this.pogingen.get(id) ?? []).some((p) => p.uitkomst === 'aangenomen'),
    );
  }

  async wachtendOpRetour(): Promise<string[]> {
    return [...this.berichten.keys()].filter(
      (id) =>
        (this.pogingen.get(id) ?? []).some((p) => p.uitkomst === 'aangenomen') &&
        !this.retouren.some((r) => r.bericht === id),
    );
  }

  async metSlot<T>(
    _: GemeenteId,
    bericht: string,
    werk: (opslag: Verzendopslag) => Promise<T>,
  ): Promise<T | undefined> {
    if (this.bezet.has(bericht)) return undefined;
    return werk({
      bericht: async (id) => this.berichten.get(id),
      pogingen: async (id) => [...(this.pogingen.get(id) ?? [])],
      heeftRetourbericht: async (id) => this.retouren.some((r) => r.bericht === id),
      meldingBij: async () => 'M-1',
      heeftRetourtaak: async (id) => this.taken.some((t) => t.bericht === id),
      voegRetourtaakToe: async (t) => {
        if (this.taken.some((x) => x.bericht === t.bericht)) throw new Error('tweede taak bij één bericht');
        this.taken.push(t);
      },
      voegPogingToe: async (p) => {
        const lijst = this.pogingen.get(p.bericht) ?? [];
        if (lijst.length + 1 !== p.volgnummer) throw new Error('volgnummer sluit niet aan');
        this.pogingen.set(p.bericht, [...lijst, { uitkomst: p.uitkomst, tijdstip: p.tijdstip }]);
      },
      voegRetourberichtToe: async (r) => {
        if (this.retouren.some((x) => x.bericht === r.bericht)) throw new Error('tweede retourbericht');
        this.retouren.push(r);
      },
      schrijfAudit: async (regel) => {
        this.audit.push(regel);
      },
    });
  }
}

/** Een keten die per aanroep doet wat de test zegt, en bijhoudt wat hij kreeg. */
class Proefketen implements Keten {
  readonly aangeboden: BerichtVoorDeKeten[] = [];
  aanbiedingen: (Aanbieding | 'gooit' | 'hangt')[] = [];
  retour: string | undefined | 'gooit' = undefined;

  async biedAan(_: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding> {
    this.aangeboden.push(bericht);
    const antwoord = this.aanbiedingen.shift() ?? 'aangenomen';
    if (antwoord === 'gooit') throw new Error('verbinding verbroken GEHEIM-UIT-BERICHT');
    if (antwoord === 'hangt') return new Promise(() => {});
    return antwoord;
  }

  async haalRetourOp(): Promise<string | undefined> {
    if (this.retour === 'gooit') throw new Error('keten weg');
    return this.retour;
  }
}

const RETOUR: Retourbericht = {
  afzender: '0518',
  ontvanger: '00000001',
  identificatie: '41',
  dagtekening: '2027-02-15',
  identificatieRetour: 'R41',
  dagtekeningRetour: '2027-02-16',
  uitkomst: 'goedgekeurd',
  retourcodes: [],
};

/** Het formaat leest de "XML" van de test als JSON; `kapot` past niet in het formaat. */
const formaat = {
  leesRetourbericht: (inhoud: string): Retourbericht => {
    if (inhoud === 'kapot') throw new OngeldigBericht('retourbericht', [{ element: 'document', fout: 'kapot' }]);
    return JSON.parse(inhoud) as Retourbericht;
  },
};

function opstelling(instellingen: { opnieuwNaSeconden?: number; timeoutMs?: number } = {}) {
  const wachtrij = new Wachtrij();
  const keten = new Proefketen();
  const verzender = new Ketenverzender(wachtrij, keten, formaat, instellingen);
  return { wachtrij, keten, verzender };
}

const VERSTREKT: AuditRegel = {
  actor: 'ketenverzender',
  actortype: 'systeem',
  handeling: 'verstrekken aan aanbieder',
  objecttype: 'uitgaand bericht',
  objectId: 'UB-1',
  doel: 'levering door aanbieder',
};

describe('R-033 de verzender biedt een bericht uit de wachtrij aan', () => {
  it('een aangenomen bericht: één poging en één auditregel voor de verstrekking (K6)', async () => {
    const { wachtrij, keten, verzender } = opstelling();

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag).toMatchObject({ aangenomen: 1, transportfouten: 0 });
    expect(keten.aangeboden).toEqual([UB1]);
    expect(wachtrij.pogingen.get('UB-1')).toEqual([{ uitkomst: 'aangenomen', tijdstip: NU }]);
    expect(wachtrij.audit).toEqual([VERSTREKT]);
  });

  it('een aangenomen bericht gaat in een volgende ronde niet nog eens', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);

    const verslag = await verzender.ronde(vlietdorp, '2027-02-15T11:00:00.000Z');

    expect(verslag.aangenomen).toBe(0);
    expect(keten.aangeboden).toHaveLength(1);
    expect(wachtrij.pogingen.get('UB-1')).toHaveLength(1);
  });

  it('na een transportfout hetzelfde bericht opnieuw, met dezelfde identificatie, en één verstrekking (V-K10)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout', 'aangenomen'];

    const eerste = await verzender.ronde(vlietdorp, NU);
    const teVroeg = await verzender.ronde(vlietdorp, '2027-02-15T10:04:00.000Z');
    const tweede = await verzender.ronde(vlietdorp, '2027-02-15T10:05:00.000Z');

    expect(eerste).toMatchObject({ aangenomen: 0, transportfouten: 1 });
    expect(teVroeg).toMatchObject({ aangenomen: 0, transportfouten: 0 });
    expect(tweede).toMatchObject({ aangenomen: 1, transportfouten: 0 });
    expect(keten.aangeboden.map((b) => b.identificatie)).toEqual(['41', '41']);
    expect(wachtrij.pogingen.get('UB-1')).toEqual([
      { uitkomst: 'transportfout', tijdstip: NU },
      { uitkomst: 'aangenomen', tijdstip: '2027-02-15T10:05:00.000Z' },
    ]);
    expect(wachtrij.audit.filter((r) => r.handeling === 'verstrekken aan aanbieder')).toHaveLength(1);
    expect(wachtrij.audit.map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder mislukt',
      'verstrekken aan aanbieder',
    ]);
  });

  it('een keten die een fout gooit is een transportfout; de fout komt nergens terecht (KB-I3)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['gooit'];

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.transportfouten).toBe(1);
    expect(JSON.stringify([verslag, wachtrij.audit, [...wachtrij.pogingen]])).not.toContain('GEHEIM-UIT-BERICHT');
  });

  it('een keten die niet antwoordt is na de time-out een transportfout (KB-D1)', async () => {
    const { wachtrij, keten, verzender } = opstelling({ timeoutMs: 5 });
    keten.aanbiedingen = ['hangt'];

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.transportfouten).toBe(1);
    expect(wachtrij.pogingen.get('UB-1')).toEqual([{ uitkomst: 'transportfout', tijdstip: NU }]);
  });

  it('heeft een andere verzender het slot, dan slaat hij het bericht over', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    wachtrij.bezet.add('UB-1');

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.aangenomen).toBe(0);
    expect(keten.aangeboden).toEqual([]);
    expect(wachtrij.audit).toEqual([]);
  });

  it('binnen het slot kijkt hij opnieuw: een bericht dat intussen is aangenomen gaat niet nog eens', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    // De lijst is van vóór het slot; een andere verzender was eerder klaar.
    wachtrij.teVersturen = async () => ['UB-1'];
    wachtrij.pogingen.set('UB-1', [{ uitkomst: 'aangenomen', tijdstip: NU }]);

    await verzender.ronde(vlietdorp, NU);

    expect(keten.aangeboden).toEqual([]);
    expect(wachtrij.pogingen.get('UB-1')).toHaveLength(1);
  });

  it('de hartslag klopt na elk bericht', async () => {
    const { verzender } = opstelling();
    let klop = 0;

    await verzender.ronde(vlietdorp, NU, async () => {
      klop += 1;
    });

    // Eén keer na het versturen en één keer na de vraag om het retourbericht.
    expect(klop).toBe(2);
  });
});

describe('R-032 de verzender verwerkt het retourbericht', () => {
  it('een goedkeurend retourbericht: bewaard met de uitkomst, één auditregel (V-K8)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify(RETOUR);

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag).toMatchObject({ aangenomen: 1, goedgekeurd: 1, afgekeurd: 0, geweigerdeRetourberichten: [] });
    expect(wachtrij.retouren).toEqual([
      {
        bericht: 'UB-1',
        uitkomst: 'goedgekeurd',
        retourcodes: [],
        identificatieRetour: 'R41',
        dagtekeningRetour: '2027-02-16',
        ontvangenOp: NU,
      },
    ]);
    expect(wachtrij.audit).toEqual([VERSTREKT, { ...VERSTREKT, handeling: 'retourbericht verwerken' }]);
  });

  it('een afkeurend retourbericht: bewaard met de retourcodes (V-K7)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag).toMatchObject({ goedgekeurd: 0, afgekeurd: 1 });
    expect(wachtrij.retouren[0]).toMatchObject({ uitkomst: 'afgekeurd', retourcodes: ['0001'] });
    expect(wachtrij.audit.filter((r) => r.handeling === 'retourbericht verwerken')).toHaveLength(1);
  });

  it('zonder retourbericht blijft het bericht wachten, zonder rij en zonder auditregel', async () => {
    const { wachtrij, verzender } = opstelling();

    const verslag = await verzender.ronde(vlietdorp, NU);
    const later = await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    expect(verslag).toMatchObject({ goedgekeurd: 0, afgekeurd: 0 });
    expect(later).toMatchObject({ aangenomen: 0, goedgekeurd: 0, afgekeurd: 0 });
    expect(wachtrij.retouren).toEqual([]);
    expect(wachtrij.audit).toEqual([VERSTREKT]);
  });

  it('een retourbericht komt hoogstens één keer (IV028)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify(RETOUR);
    await verzender.ronde(vlietdorp, NU);
    // De lijst is van vóór het slot: het bericht lijkt nog te wachten.
    wachtrij.wachtendOpRetour = async () => ['UB-1'];

    const verslag = await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    expect(verslag.goedgekeurd).toBe(0);
    expect(wachtrij.retouren).toHaveLength(1);
  });

  it('een retourbericht voor een bericht dat niet is aangenomen wordt niet opgehaald (KB-S2)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout'];
    keten.retour = JSON.stringify(RETOUR);
    wachtrij.wachtendOpRetour = async () => ['UB-1'];

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.goedgekeurd).toBe(0);
    expect(wachtrij.retouren).toEqual([]);
  });

  it('een retourbericht dat niet in het formaat past wordt geweigerd en niet bewaard (KB-T3)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = 'kapot';

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.geweigerdeRetourberichten).toEqual(['UB-1']);
    expect(wachtrij.retouren).toEqual([]);
    expect(wachtrij.audit).toEqual([VERSTREKT]);
  });

  it.each([
    ['een andere identificatie', { identificatie: '42' }],
    ['een andere dagtekening', { dagtekening: '2027-02-14' }],
  ])('een retourbericht met %s hoort niet bij het bericht en wordt geweigerd (KB-S2)', async (_, afwijking) => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify({ ...RETOUR, ...afwijking });

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag.geweigerdeRetourberichten).toEqual(['UB-1']);
    expect(wachtrij.retouren).toEqual([]);
  });

  it('een keten die bij het ophalen een fout geeft: de volgende ronde vraagt het opnieuw', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = 'gooit';
    await verzender.ronde(vlietdorp, NU);
    keten.retour = JSON.stringify(RETOUR);

    const verslag = await verzender.ronde(vlietdorp, '2027-02-15T10:01:00.000Z');

    expect(verslag.goedgekeurd).toBe(1);
    expect(wachtrij.retouren).toHaveLength(1);
  });
});

describe('R-032 de taak retourbericht', () => {
  const TAAK = { melding: 'M-1', bericht: 'UB-1' };

  it('een goedkeurend retourbericht geeft geen taak (V-K8)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify(RETOUR);

    await verzender.ronde(vlietdorp, NU);

    expect(wachtrij.taken).toEqual([]);
  });

  it('een afkeurend retourbericht geeft meteen een taak met de aanleiding afgekeurd (V-K7)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(wachtrij.taken).toEqual([{ ...TAAK, aanleiding: 'afgekeurd' }]);
    expect(verslag.uitgebleven).toBe(0);
    // Precies één regel voor het verwerken (V-K7, verwachting 3); de taak krijgt geen eigen regel.
    expect(wachtrij.audit.map((r) => r.handeling)).toEqual(['verstrekken aan aanbieder', 'retourbericht verwerken']);
  });

  it('blijft het retourbericht uit: geen taak tot en met de laatste dag van de termijn, op de werkdag erna wel (V-K6)', async () => {
    const { wachtrij, verzender } = opstelling();
    // Aangenomen op maandag 2027-02-15; de termijn loopt tot en met donderdag 2027-02-18.
    await verzender.ronde(vlietdorp, NU);

    const opDeLaatsteDag = await verzender.ronde(vlietdorp, '2027-02-18T22:30:00.000Z');
    expect(wachtrij.taken).toEqual([]);
    expect(opDeLaatsteDag.uitgebleven).toBe(0);

    // 23:30 UTC op donderdag is vrijdag 00:30 in Nederland.
    const deDagErna = await verzender.ronde(vlietdorp, '2027-02-18T23:30:00.000Z');

    expect(deDagErna.uitgebleven).toBe(1);
    expect(wachtrij.taken).toEqual([{ ...TAAK, aanleiding: 'uitgebleven' }]);
    expect(wachtrij.audit.map((r) => r.handeling)).toEqual(['verstrekken aan aanbieder', 'retourbericht uitgebleven']);
  });

  it('een volgende ronde maakt geen tweede taak (V-K6, verwachting 4)', async () => {
    const { wachtrij, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');

    const verslag = await verzender.ronde(vlietdorp, '2027-02-22T10:00:00.000Z');

    expect(verslag.uitgebleven).toBe(0);
    expect(wachtrij.taken).toHaveLength(1);
    expect(wachtrij.audit.filter((r) => r.handeling === 'retourbericht uitgebleven')).toHaveLength(1);
  });

  it('komt na de taak alsnog een afkeurend retourbericht, dan wordt het bewaard en blijft het bij één taak', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });

    await verzender.ronde(vlietdorp, '2027-02-22T10:00:00.000Z');

    expect(wachtrij.retouren).toHaveLength(1);
    expect(wachtrij.taken).toEqual([{ ...TAAK, aanleiding: 'uitgebleven' }]);
  });

  it('een geweigerd retourbericht telt als uitgebleven zodra de termijn voorbij is', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.retour = 'kapot';
    await verzender.ronde(vlietdorp, NU);

    const verslag = await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');

    expect(verslag).toMatchObject({ uitgebleven: 1, geweigerdeRetourberichten: ['UB-1'] });
    expect(wachtrij.taken).toEqual([{ ...TAAK, aanleiding: 'uitgebleven' }]);
  });

  it('een transportfout geeft geen taak (V-K10, verwachting 3)', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout'];

    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-15T10:01:00.000Z');

    expect(wachtrij.taken).toEqual([]);
  });
});

describe('R-005 de verzender en zijn doel', () => {
  it('eist bij het opstarten het doel `levering door aanbieder` voor de systeemactor', () => {
    const geeist: unknown[] = [];

    new Ketenverzender(new Wachtrij(), new Proefketen(), formaat, {}, (actor, doel) => {
      geeist.push([actor.id, doel]);
      return 'systeem';
    });

    expect(geeist).toEqual([['ketenverzender', 'levering door aanbieder']]);
  });
});
