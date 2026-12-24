import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { taakVan } from '../../wmo-melding/domain/taak.js';
import { bepaalRetourtermijn } from '../../berichtenverkeer/domain/retourtermijn.js';
import type { Retourbericht } from '../../berichtenverkeer/domain/retourbericht.js';
import type { Verzendpoging } from '../../berichtenverkeer/domain/verzending.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Aanbieding, BerichtVoorDeKeten, Keten } from '../../berichtenverkeer/application/keten.js';
import {
  type BerichtInWachtrij,
  Ketenverzender,
  type NieuwRetourbericht,
  type NieuweRetourtaak,
  type Verzendopslag,
  type Verzendtransacties,
} from './ketenverzender.js';

// R-033 en R-032 (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 4A en 5A). Concept-cases GC-164, GC-165 en GC-167.
// De keten en het formaat zijn nagebootst; de echte XML toetst `iwmo-berichten.test.ts`, de echte database de
// integratietest.

const vlietdorp = 'vlietdorp' as GemeenteId;
const NU = '2027-02-15T10:00:00.000Z';
const UB1: BerichtInWachtrij = { id: 'UB-1', identificatie: '41', dagtekening: '2027-02-15' };

class Wachtrij implements Verzendtransacties {
  readonly berichten = new Map<string, BerichtInWachtrij>([[UB1.id, UB1]]);
  readonly pogingen = new Map<string, Verzendpoging[]>();
  readonly retouren: NieuwRetourbericht[] = [];
  readonly taken: NieuweRetourtaak[] = [];
  /** Taken die de consulent afhandelde. */
  readonly afgehandeld = new Set<NieuweRetourtaak>();
  readonly audit: AuditRegel[] = [];
  /** Berichten waarvan een andere verzender het slot heeft. */
  readonly bezet = new Set<string>();
  /** Valt de database één keer weg bij het vastleggen van de uitkomst? */
  opslagValtUit = false;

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
      inhoud: async () => '<Bericht/>',
      pogingen: async (id) => [...(this.pogingen.get(id) ?? [])],
      heeftRetourbericht: async (id) => this.retouren.some((r) => r.bericht === id),
      meldingBij: async () => 'M-1',
      retourtakenBij: async (id) =>
        this.taken
          .filter((t) => t.bericht === id)
          .map((t) => ({ aanleiding: t.aanleiding, afgehandeld: this.afgehandeld.has(t) })),
      voegRetourtaakToe: async (t) => {
        if (this.taken.some((x) => x.bericht === t.bericht && x.aanleiding === t.aanleiding)) {
          throw new Error('tweede taak met dezelfde aanleiding');
        }
        this.taken.push(t);
      },
      voegPogingToe: async (p) => {
        const lijst = this.pogingen.get(p.bericht) ?? [];
        if (lijst.length + 1 !== p.volgnummer) throw new Error('volgnummer sluit niet aan');
        this.pogingen.set(p.bericht, [...lijst, { uitkomst: p.uitkomst, tijdstip: p.tijdstip }]);
      },
      legUitkomstVast: async (id, volgnummer, uitkomst) => {
        if (this.opslagValtUit) {
          this.opslagValtUit = false;
          throw new Error('de database valt weg');
        }
        const lijst = this.pogingen.get(id) ?? [];
        if (lijst[volgnummer - 1]?.uitkomst !== 'onbekend') throw new Error('geen poging zonder uitkomst');
        this.pogingen.set(
          id,
          lijst.map((p, i) => (i === volgnummer - 1 ? { ...p, uitkomst } : p)),
        );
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
/** Vastgelegd voordat het bericht de keten in gaat (AUD-044). */
const BEGONNEN: AuditRegel = { ...VERSTREKT, handeling: 'verstrekken aan aanbieder begonnen' };

describe('R-033 de verzender biedt een bericht uit de wachtrij aan', () => {
  it('een aangenomen bericht: één poging en één auditregel voor de verstrekking (K6)', async () => {
    const { wachtrij, keten, verzender } = opstelling();

    const verslag = await verzender.ronde(vlietdorp, NU);

    expect(verslag).toMatchObject({ aangenomen: 1, transportfouten: 0 });
    expect(keten.aangeboden).toEqual([{ id: 'UB-1', identificatie: '41', inhoud: '<Bericht/>' }]);
    expect(wachtrij.pogingen.get('UB-1')).toEqual([{ uitkomst: 'aangenomen', tijdstip: NU }]);
    expect(wachtrij.audit).toEqual([BEGONNEN, VERSTREKT]);
  });

  it('een aangenomen bericht gaat in een volgende ronde niet nog eens', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);

    const verslag = await verzender.ronde(vlietdorp, '2027-02-15T11:00:00.000Z');

    expect(verslag.aangenomen).toBe(0);
    expect(keten.aangeboden).toHaveLength(1);
    expect(wachtrij.pogingen.get('UB-1')).toHaveLength(1);
  });

  it('GC-167: na een transportfout hetzelfde bericht opnieuw, met dezelfde identificatie, en één verstrekking', async () => {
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
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder',
    ]);
    // 1 en 2. Hetzelfde bericht, twee keer aangeboden; er is nog steeds één bericht in de wachtrij.
    expect(keten.aangeboden.map((b) => b.id)).toEqual(['UB-1', 'UB-1']);
    expect([...wachtrij.berichten.keys()]).toEqual(['UB-1']);
    // 3. De transportfout zelf geeft geen taak.
    expect(wachtrij.taken).toEqual([]);
  });

  it('GC-231: valt de database weg na het aannemen, dan staat er een poging zonder uitkomst; daarna hetzelfde bericht opnieuw', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    wachtrij.opslagValtUit = true;

    const eerste = await verzender.ronde(vlietdorp, NU);

    // 1. Eén poging zonder uitkomst en één auditregel; de ronde meldt het bericht als mislukt.
    expect(eerste).toMatchObject({ aangenomen: 0, transportfouten: 0, onverwacht: [{ bericht: 'UB-1' }] });
    expect(wachtrij.pogingen.get('UB-1')).toEqual([{ uitkomst: 'onbekend', tijdstip: NU }]);
    expect(wachtrij.audit.map((r) => r.handeling)).toEqual(['verstrekken aan aanbieder begonnen']);

    // 2 en 3. Na vijf minuten hetzelfde bericht, met dezelfde identificatie. De eerste poging blijft staan zoals ze was.
    await verzender.ronde(vlietdorp, '2027-02-15T10:04:00.000Z');
    expect(keten.aangeboden).toHaveLength(1);
    await verzender.ronde(vlietdorp, '2027-02-15T10:05:00.000Z');
    expect(keten.aangeboden.map((b) => b.identificatie)).toEqual(['41', '41']);
    expect(wachtrij.pogingen.get('UB-1')).toEqual([
      { uitkomst: 'onbekend', tijdstip: NU },
      { uitkomst: 'aangenomen', tijdstip: '2027-02-15T10:05:00.000Z' },
    ]);
    expect(wachtrij.audit.filter((r) => r.handeling === 'verstrekken aan aanbieder')).toHaveLength(1);
  });

  it('alleen transportfouten: geen taak tot en met de laatste dag van de retourtermijn, één taak niet verzonden op de werkdag erna', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    // Dagtekening maandag 2027-02-15; de termijn loopt tot en met donderdag 2027-02-18 (R-032).
    keten.aanbiedingen = ['transportfout', 'transportfout', 'transportfout', 'transportfout'];
    await verzender.ronde(vlietdorp, NU);

    // Op de laatste dag (22:30 UTC is 23:30 in Nederland) geen taak.
    const opDeLaatsteDag = await verzender.ronde(vlietdorp, '2027-02-18T22:30:00.000Z');
    expect(opDeLaatsteDag).toMatchObject({ transportfouten: 1, nietVerzonden: 0 });
    expect(wachtrij.taken).toEqual([]);

    // 23:30 UTC op donderdag is vrijdag 00:30 in Nederland: één taak, en het bericht blijft in de wachtrij.
    const deDagErna = await verzender.ronde(vlietdorp, '2027-02-18T23:30:00.000Z');
    expect(deDagErna).toMatchObject({ transportfouten: 1, nietVerzonden: 1, uitgebleven: 0 });
    expect(wachtrij.taken).toEqual([{ melding: 'M-1', bericht: 'UB-1', aanleiding: 'niet verzonden' }]);
    expect(wachtrij.audit.map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
      'bericht niet verzonden',
    ]);
    expect(wachtrij.audit.at(-1)).toEqual({ ...VERSTREKT, handeling: 'bericht niet verzonden' });

    // Een volgende mislukte poging geeft geen tweede taak en geen tweede auditregel voor de taak.
    const later = await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    expect(later).toMatchObject({ transportfouten: 1, nietVerzonden: 0 });
    expect(wachtrij.taken).toHaveLength(1);
    expect(wachtrij.audit.filter((r) => r.handeling === 'bericht niet verzonden')).toHaveLength(1);
  });

  it('na de taak niet verzonden neemt de keten het bericht alsnog aan: een afkeur geeft geen tweede taak naast de open taak', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout', 'transportfout', 'aangenomen'];
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    expect(wachtrij.taken).toEqual([{ melding: 'M-1', bericht: 'UB-1', aanleiding: 'niet verzonden' }]);
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });

    const verslag = await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');

    expect(verslag).toMatchObject({ aangenomen: 1, afgekeurd: 1, nietVerzonden: 0 });
    expect(keten.aangeboden.map((b) => b.identificatie)).toEqual(['41', '41', '41']);
    // De open taak blijft de enige; opnieuw versturen kan daarna vanuit die taak (R-033).
    expect(wachtrij.taken).toHaveLength(1);
  });

  it('GC-210: is de taak niet verzonden al afgehandeld, dan geeft een late afkeur weer precies één open taak', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout', 'transportfout', 'aangenomen'];
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    // Op 2027-02-19 handelt de consulent de taak `niet verzonden` af.
    wachtrij.afgehandeld.add(wachtrij.taken[0]!);

    // Op 2027-02-22 neemt de keten het bericht alsnog aan. Het antwoord met retourcode 0001 komt op 2027-02-23.
    await verzender.ronde(vlietdorp, '2027-02-22T09:00:00.000Z');
    expect(wachtrij.taken).toHaveLength(1);
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });
    const verslag = await verzender.ronde(vlietdorp, '2027-02-23T09:00:00.000Z');
    await verzender.ronde(vlietdorp, '2027-02-24T09:00:00.000Z');

    expect(verslag).toMatchObject({ afgekeurd: 1 });
    expect(wachtrij.taken).toEqual([
      { melding: 'M-1', bericht: 'UB-1', aanleiding: 'niet verzonden' },
      { melding: 'M-1', bericht: 'UB-1', aanleiding: 'afgekeurd' },
    ]);
    expect(wachtrij.taken.filter((t) => !wachtrij.afgehandeld.has(t))).toHaveLength(1);
  });

  it('is de taak uitgebleven al afgehandeld, dan geeft een afkeur daarna ook een nieuwe taak', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    wachtrij.afgehandeld.add(wachtrij.taken[0]!);
    // Nog steeds geen antwoord: dezelfde aanleiding geeft geen tweede taak.
    expect(await verzender.ronde(vlietdorp, '2027-02-22T09:00:00.000Z')).toMatchObject({ uitgebleven: 0 });

    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });
    await verzender.ronde(vlietdorp, '2027-02-23T09:00:00.000Z');

    expect(wachtrij.taken.map((t) => t.aanleiding)).toEqual(['uitgebleven', 'afgekeurd']);
  });

  it('blijft na een afgehandelde taak niet verzonden ook het antwoord uit, dan is dat een nieuwe taak', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    keten.aanbiedingen = ['transportfout', 'transportfout', 'aangenomen'];
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    wachtrij.afgehandeld.add(wachtrij.taken[0]!);
    await verzender.ronde(vlietdorp, '2027-02-22T09:00:00.000Z');

    // Aangenomen op maandag 2027-02-22: de termijn loopt tot en met donderdag 2027-02-25.
    await verzender.ronde(vlietdorp, '2027-02-26T09:00:00.000Z');

    expect(wachtrij.taken.map((t) => t.aanleiding)).toEqual(['niet verzonden', 'uitgebleven']);
  });

  it('een aangenomen bericht krijgt nooit de taak niet verzonden, ook niet na de retourtermijn', async () => {
    const { wachtrij, verzender } = opstelling();
    await verzender.ronde(vlietdorp, NU);

    const verslag = await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');

    expect(verslag.nietVerzonden).toBe(0);
    expect(wachtrij.taken).toEqual([{ melding: 'M-1', bericht: 'UB-1', aanleiding: 'uitgebleven' }]);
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
  it('een goedkeurend retourbericht: bewaard met de uitkomst, één auditregel (GC-165)', async () => {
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
    expect(wachtrij.audit).toEqual([BEGONNEN, VERSTREKT, { ...VERSTREKT, handeling: 'retourbericht verwerken' }]);
  });

  it('een afkeurend retourbericht: bewaard met de retourcodes (GC-164)', async () => {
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
    expect(wachtrij.audit).toEqual([BEGONNEN, VERSTREKT]);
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
    expect(wachtrij.audit).toEqual([BEGONNEN, VERSTREKT]);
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

  it('GC-165: een goedkeurend retourbericht geeft geen taak, ook niet na de retourtermijn; één auditregel', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    // Verzonden op maandag 2027-02-15; het retourbericht zonder retourcodes komt op 2027-02-16.
    await verzender.ronde(vlietdorp, NU);
    keten.retour = JSON.stringify(RETOUR);
    wachtrij.audit.length = 0;

    await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');
    // 1. Ook de dag na de retourtermijn, vrijdag 2027-02-19, komt er geen taak bij M-1.
    await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');

    expect(wachtrij.taken.filter((t) => t.melding === 'M-1')).toEqual([]);
    // 2. Precies één regel voor het verwerken, van de systeemactor.
    expect(wachtrij.audit).toEqual([
      {
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'retourbericht verwerken',
        objecttype: 'uitgaand bericht',
        objectId: 'UB-1',
        doel: 'levering door aanbieder',
      },
    ]);
    // 3. Het bericht is goedgekeurd: zo ziet de consulent bij de zaak dat de aanbieder de toewijzing ontving.
    expect(wachtrij.retouren).toMatchObject([{ bericht: 'UB-1', uitkomst: 'goedgekeurd', retourcodes: [] }]);
  });

  it('GC-164: een afkeurend retourbericht geeft meteen een taak met de aanleiding afgekeurd en de retourcode', async () => {
    const { wachtrij, keten, verzender } = opstelling();
    // Verzonden op maandag 2027-02-15; op dinsdag 2027-02-16 komt de afkeur met retourcode 0001.
    await verzender.ronde(vlietdorp, NU);
    keten.retour = JSON.stringify({ ...RETOUR, uitkomst: 'afgekeurd', retourcodes: ['0001'] });
    wachtrij.audit.length = 0;

    const verslag = await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    // 1. Meteen één taak bij M-1; de eigenaar is de consulent van de melding (ADR-0029).
    expect(wachtrij.taken).toEqual([{ melding: 'M-1', bericht: 'UB-1', aanleiding: 'afgekeurd' }]);
    expect(verslag.uitgebleven).toBe(0);
    expect(wachtrij.retouren).toMatchObject([{ bericht: 'UB-1', uitkomst: 'afgekeurd', retourcodes: ['0001'] }]);
    const taak = taakVan(
      {
        id: 'TAAK-1',
        soort: 'retourbericht',
        correctieverzoek: null,
        retourbericht: { aanleiding: 'afgekeurd', retourcodes: ['0001'] },
        afgehandeld: null,
      },
      'C-15',
    );
    expect(taak).toMatchObject({ soort: 'retourbericht', status: 'open', eigenaar: 'C-15' });
    // 2. Het bericht blijft één keer aangenomen in de wachtrij staan; de verzender raakt de toewijzing niet aan.
    expect(wachtrij.pogingen.get('UB-1')).toHaveLength(1);
    // 3. Precies één regel voor het verwerken; de taak krijgt geen eigen regel.
    expect(wachtrij.audit).toEqual([
      {
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'retourbericht verwerken',
        objecttype: 'uitgaand bericht',
        objectId: 'UB-1',
        doel: 'levering door aanbieder',
      },
    ]);
  });

  it('GC-163: blijft het retourbericht uit, dan geen taak tot en met de laatste dag en één taak op de werkdag erna', async () => {
    const { wachtrij, verzender } = opstelling();
    // Aangenomen op maandag 2027-02-15; de termijn loopt tot en met donderdag 2027-02-18.
    await verzender.ronde(vlietdorp, NU);
    expect(bepaalRetourtermijn(kalenderdatum('2027-02-15'))).toMatchObject({
      einddatum: '2027-02-18',
      taakVanaf: '2027-02-19',
    });

    // 1. Op de laatste dag (22:30 UTC is 23:30 in Nederland) is er geen taak.
    const opDeLaatsteDag = await verzender.ronde(vlietdorp, '2027-02-18T22:30:00.000Z');
    expect(wachtrij.taken).toEqual([]);
    expect(opDeLaatsteDag.uitgebleven).toBe(0);

    // 2. 23:30 UTC op donderdag is vrijdag 00:30 in Nederland: één taak bij M-1, met de aanleiding uitgebleven.
    const deDagErna = await verzender.ronde(vlietdorp, '2027-02-18T23:30:00.000Z');

    expect(deDagErna.uitgebleven).toBe(1);
    expect(wachtrij.taken).toEqual([{ melding: 'M-1', bericht: 'UB-1', aanleiding: 'uitgebleven' }]);
    expect(wachtrij.audit).toEqual([BEGONNEN, VERSTREKT, { ...VERSTREKT, handeling: 'retourbericht uitgebleven' }]);
    // 2 en 3. De eigenaar is de consulent van de melding; zo staat de taak in mijn taken van Fatima (ADR-0029).
    const taak = taakVan(
      {
        id: 'TAAK-1',
        soort: 'retourbericht',
        correctieverzoek: null,
        retourbericht: { aanleiding: 'uitgebleven', retourcodes: [] },
        afgehandeld: null,
      },
      'C-15',
    );
    expect(taak).toMatchObject({ soort: 'retourbericht', status: 'open', eigenaar: 'C-15' });

    // 4. Een volgende ronde maakt geen tweede taak.
    const later = await verzender.ronde(vlietdorp, '2027-02-22T10:00:00.000Z');
    expect(later.uitgebleven).toBe(0);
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

  it('een transportfout geeft geen taak (GC-167, verwachting 3)', async () => {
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
