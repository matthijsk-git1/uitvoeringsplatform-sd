import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Verzendpoging } from '../domain/verzending.js';
import type { Keten } from './keten.js';
import { rondeLangsDomeinen } from './langs-domeinen.js';
import {
  type Aanleiding,
  type BerichtInWachtrij,
  type NieuwRetourbericht,
  type Verzenddomein,
  type Verzendopslag,
  Verzendproces,
  type Verzendtransacties,
} from './verzendproces.js';

// Het verzendproces los van een domein (ADR-0044, optie 1A en 2A), met een verzonnen domein. Wat het proces met een bericht doet,
// toetst `wmo-aanvraag/application/ketenverzender.test.ts` met de Wmo; hier alleen wat een domein zelf levert, en twee domeinen
// in één ronde.

const vlietdorp = 'vlietdorp' as GemeenteId;
const MAANDAG = '2027-02-15T10:00:00.000Z';
const NA_DE_TERMIJN = '2027-02-19T10:00:00.000Z';

interface Proefopslag extends Verzendopslag {
  readonly taken: string[];
}

/** Een domein met één bericht, `<naam>-1`. */
class Proefdomein implements Verzenddomein<Proefopslag>, Verzendtransacties<Proefopslag> {
  readonly doel = 'levering door aanbieder';
  readonly transacties = this;
  readonly pogingen: Verzendpoging[] = [];
  readonly retouren: NieuwRetourbericht[] = [];
  readonly taken: string[] = [];
  readonly audit: AuditRegel[] = [];
  readonly aangeboden: string[] = [];
  /** Hoe vaak de inhoud, met de persoonsgegevens, uit de wachtrij is gelezen. */
  inhoudGelezen = 0;
  /** Undefined: de opslag geeft de inhoud niet meer. */
  inhoud: string | undefined = '<Bericht/>';
  readonly bericht: BerichtInWachtrij;
  antwoord: 'aangenomen' | 'transportfout' = 'aangenomen';
  retour: string | undefined;
  wachtrijStuk = false;
  /** Bij deze auditregel valt de opslag één keer uit: wat er in die transactie gebeurde, is dan weg. */
  uitvalBij: string | undefined;
  /** Wat er tussen twee transacties met het bericht gebeurt, bijvoorbeeld door de consulent. */
  ertussen: (() => void) | undefined;
  ingetrokken = false;
  /** Wat er vaststond op het moment van aanbieden, dus ook als de lopende transactie daarna mislukt. */
  bevestigd: { pogingen: Verzendpoging[]; audit: string[] } = { pogingen: [], audit: [] };
  bijAanbieden: { pogingen: Verzendpoging[]; audit: string[] } | undefined;

  constructor(readonly objecttype: string) {
    this.bericht = { id: `${objecttype}-1`, identificatie: '41', dagtekening: '2027-02-15' };
  }

  readonly keten: Keten = {
    biedAan: async (_, bericht) => {
      this.aangeboden.push(bericht.id);
      this.bijAanbieden = this.bevestigd;
      return this.antwoord;
    },
    haalRetourOp: async () => this.retour,
  };

  readonly formaat = { leesRetourbericht: (inhoud: string) => JSON.parse(inhoud) };

  async teVersturen(): Promise<string[]> {
    if (this.wachtrijStuk) throw new Error(`wachtrij van ${this.objecttype} stuk`);
    return this.pogingen.some((p) => p.uitkomst === 'aangenomen') ? [] : [this.bericht.id];
  }

  async wachtendOpRetour(): Promise<string[]> {
    return this.pogingen.some((p) => p.uitkomst === 'aangenomen') && this.retouren.length === 0
      ? [this.bericht.id]
      : [];
  }

  /** Een transactie: lukt het werk niet, dan is er niets gebeurd. */
  async metSlot<T>(_: GemeenteId, __: string, werk: (opslag: Proefopslag) => Promise<T>): Promise<T | undefined> {
    const lijsten: unknown[][] = [this.pogingen, this.retouren, this.taken, this.audit];
    const vooraf = lijsten.map((lijst) => [...lijst]);
    try {
      const uitkomst = await werk(this.opslag());
      this.bevestigd = { pogingen: [...this.pogingen], audit: this.audit.map((r) => r.handeling) };
      this.ertussen?.();
      return uitkomst;
    } catch (fout) {
      lijsten.forEach((lijst, i) => lijst.splice(0, lijst.length, ...(vooraf[i] ?? [])));
      throw fout;
    }
  }

  private opslag(): Proefopslag {
    return {
      taken: this.taken,
      bericht: async () => (this.ingetrokken ? undefined : this.bericht),
      inhoud: async () => {
        this.inhoudGelezen += 1;
        return this.inhoud;
      },
      pogingen: async () => [...this.pogingen],
      heeftRetourbericht: async () => this.retouren.length > 0,
      voegPogingToe: async ({ uitkomst, tijdstip }) => {
        this.pogingen.push({ uitkomst, tijdstip });
      },
      legUitkomstVast: async (_, volgnummer, uitkomst) => {
        const poging = this.pogingen[volgnummer - 1];
        if (poging?.uitkomst !== 'onbekend') throw new Error('geen poging zonder uitkomst');
        this.pogingen[volgnummer - 1] = { ...poging, uitkomst };
      },
      voegRetourberichtToe: async (retour) => {
        this.retouren.push(retour);
      },
      schrijfAudit: async (regel) => {
        if (regel.handeling === this.uitvalBij) {
          this.uitvalBij = undefined;
          throw new Error('de database valt weg');
        }
        this.audit.push(regel);
      },
    };
  }

  async maakTaak(bericht: string, aanleiding: Aanleiding, opslag: Proefopslag): Promise<boolean> {
    if (opslag.taken.length > 0) return false;
    opslag.taken.push(`${bericht}: ${aanleiding}`);
    return true;
  }
}

/** Een domein dat vlak voor elke poging toetst, zoals Jeugd het gezag (R-039 en R-044 van jeugd). */
class ToetsendDomein extends Proefdomein {
  mag = true;
  readonly getoetst: string[] = [];

  async magWeg(gemeente: GemeenteId, bericht: string, nu: string, opslag: Proefopslag): Promise<boolean> {
    this.getoetst.push(`${gemeente} ${bericht} ${nu}`);
    if (!this.mag) opslag.taken.push(`${bericht}: gezagsdrager veranderd`);
    return this.mag;
  }
}

const RETOUR = {
  identificatie: '41',
  dagtekening: '2027-02-15',
  identificatieRetour: 'R41',
  dagtekeningRetour: '2027-02-16',
  uitkomst: 'afgekeurd',
  retourcodes: ['0001'],
};

describe('het verzendproces met wat een domein levert (ADR-0044, optie 1A)', () => {
  it('schrijft elke auditregel met het objecttype en het doel van het domein', async () => {
    const domein = new Proefdomein('proefbericht');
    domein.retour = JSON.stringify(RETOUR);

    await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

    const vast = {
      actor: 'ketenverzender',
      actortype: 'systeem',
      objecttype: 'proefbericht',
      objectId: 'proefbericht-1',
      doel: 'levering door aanbieder',
    };
    expect(domein.audit).toEqual([
      { ...vast, handeling: 'verstrekken aan aanbieder begonnen' },
      { ...vast, handeling: 'verstrekken aan aanbieder' },
      { ...vast, handeling: 'retourbericht verwerken' },
    ]);
  });

  it('laat het domein de taak maken, met de aanleiding', async () => {
    const afgekeurd = new Proefdomein('afgekeurd');
    afgekeurd.retour = JSON.stringify(RETOUR);
    const stil = new Proefdomein('stil');
    const onbereikbaar = new Proefdomein('onbereikbaar');
    onbereikbaar.antwoord = 'transportfout';

    for (const domein of [afgekeurd, stil, onbereikbaar]) {
      const proces = new Verzendproces(domein);
      await proces.ronde(vlietdorp, MAANDAG);
      await proces.ronde(vlietdorp, NA_DE_TERMIJN);
    }

    expect(afgekeurd.taken).toEqual(['afgekeurd-1: afgekeurd']);
    expect(stil.taken).toEqual(['stil-1: uitgebleven']);
    expect(onbereikbaar.taken).toEqual(['onbereikbaar-1: niet verzonden']);
  });

  it('een bericht dat het domein tegenhoudt: geen aanbieding, geen poging en geen verstrekking; het blijft klaarstaan', async () => {
    const domein = new ToetsendDomein('proefbericht');
    domein.mag = false;
    const proces = new Verzendproces(domein);

    const verslag = await proces.ronde(vlietdorp, MAANDAG);

    expect(verslag).toMatchObject({ aangenomen: 0, transportfouten: 0, tegengehouden: 1 });
    expect(domein.aangeboden).toEqual([]);
    expect(domein.pogingen).toEqual([]);
    expect(domein.audit).toEqual([]);
    expect(domein.taken).toEqual(['proefbericht-1: gezagsdrager veranderd']);
    expect(domein.inhoudGelezen).toBe(0);

    // Mag het later wel, dan gaat hetzelfde bericht alsnog weg.
    domein.mag = true;
    expect(await proces.ronde(vlietdorp, NA_DE_TERMIJN)).toMatchObject({ aangenomen: 1, tegengehouden: 0 });
    expect(domein.aangeboden).toEqual(['proefbericht-1']);
  });

  it('leest de inhoud alleen om het bericht aan te bieden, niet voor het retourbericht (#545, punt 2)', async () => {
    const domein = new Proefdomein('proefbericht');
    const proces = new Verzendproces(domein);
    await proces.ronde(vlietdorp, MAANDAG);
    expect(domein.inhoudGelezen).toBe(1);
    domein.inhoud = undefined;
    domein.retour = JSON.stringify(RETOUR);

    expect(await proces.ronde(vlietdorp, MAANDAG)).toMatchObject({ aangenomen: 0, afgekeurd: 1 });
    expect(domein.inhoudGelezen).toBe(1);
  });

  it('een te versturen bericht zonder inhoud is een fout: geen poging en geen verstrekking in de audit', async () => {
    const domein = new Proefdomein('proefbericht');
    domein.inhoud = undefined;

    const { onverwacht } = await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

    expect(onverwacht).toMatchObject([
      { bericht: 'proefbericht-1', fout: { message: expect.stringMatching(/zonder inhoud/) as unknown } },
    ]);
    expect(domein.aangeboden).toEqual([]);
    expect(domein.pogingen).toEqual([]);
    expect(domein.audit).toEqual([]);
  });

  it('toetst vlak voor elke poging opnieuw, ook na een transportfout', async () => {
    const domein = new ToetsendDomein('proefbericht');
    domein.antwoord = 'transportfout';
    const proces = new Verzendproces(domein);
    await proces.ronde(vlietdorp, MAANDAG);
    domein.mag = false;

    const verslag = await proces.ronde(vlietdorp, '2027-02-15T10:05:00.000Z');

    expect(verslag).toMatchObject({ transportfouten: 0, tegengehouden: 1 });
    expect(domein.aangeboden).toHaveLength(1);
    expect(domein.getoetst).toEqual([
      'vlietdorp proefbericht-1 2027-02-15T10:00:00.000Z',
      'vlietdorp proefbericht-1 2027-02-15T10:05:00.000Z',
    ]);
  });
});

describe('een poging staat vast voordat het bericht weggaat (AUD-044)', () => {
  const VIJF_MINUTEN_LATER = '2027-02-15T10:05:00.000Z';

  it('legt eerst vast dat de poging begint, biedt dan pas aan, en legt daarna de uitkomst vast', async () => {
    const domein = new Proefdomein('proefbericht');

    await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

    expect(domein.bijAanbieden).toEqual({
      pogingen: [{ uitkomst: 'onbekend', tijdstip: MAANDAG }],
      audit: ['verstrekken aan aanbieder begonnen'],
    });
    expect(domein.pogingen).toEqual([{ uitkomst: 'aangenomen', tijdstip: MAANDAG }]);
  });

  it('valt het opslaan na het aanbieden uit, dan blijft er een poging met een onbekende uitkomst; daarna hetzelfde bericht', async () => {
    const domein = new Proefdomein('proefbericht');
    domein.uitvalBij = 'verstrekken aan aanbieder';
    const proces = new Verzendproces(domein);

    const { aangenomen, onverwacht } = await proces.ronde(vlietdorp, MAANDAG);

    expect({ aangenomen, onverwacht: onverwacht.map((m) => m.bericht) }).toEqual({
      aangenomen: 0,
      onverwacht: ['proefbericht-1'],
    });
    expect(domein.pogingen).toEqual([{ uitkomst: 'onbekend', tijdstip: MAANDAG }]);
    expect(domein.audit.map((r) => r.handeling)).toEqual(['verstrekken aan aanbieder begonnen']);

    await proces.ronde(vlietdorp, '2027-02-15T10:04:00.000Z');
    expect(domein.aangeboden).toHaveLength(1);

    await proces.ronde(vlietdorp, VIJF_MINUTEN_LATER);
    expect(domein.aangeboden).toEqual(['proefbericht-1', 'proefbericht-1']);
    expect(domein.pogingen).toEqual([
      { uitkomst: 'onbekend', tijdstip: MAANDAG },
      { uitkomst: 'aangenomen', tijdstip: VIJF_MINUTEN_LATER },
    ]);
  });

  it('is het bericht ingetrokken nadat de poging begon, dan gaat het niet weg en is de poging mislukt', async () => {
    const domein = new Proefdomein('proefbericht');
    domein.ertussen = () => {
      domein.ingetrokken = true;
    };

    const verslag = await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

    expect(domein.aangeboden).toEqual([]);
    expect(domein.pogingen).toEqual([{ uitkomst: 'transportfout', tijdstip: MAANDAG }]);
    expect(domein.audit.map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
    ]);
    expect(verslag).toMatchObject({ aangenomen: 0, transportfouten: 1, nietVerzonden: 0, onverwacht: [] });
  });

  it('nam een andere verzender het bericht intussen over, dan biedt deze het niet ook aan', async () => {
    const domein = new Proefdomein('proefbericht');
    domein.ertussen = () => {
      domein.ertussen = undefined;
      domein.pogingen.push({ uitkomst: 'aangenomen', tijdstip: VIJF_MINUTEN_LATER });
    };

    await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

    expect(domein.aangeboden).toEqual([]);
    expect(domein.pogingen.map((p) => p.uitkomst)).toEqual(['onbekend', 'aangenomen']);
  });
});

/** Een wachtrij met een kapot bericht vooraan: wat het domein met een bericht doet, gooit daar altijd een fout. */
class WachtrijMetKapotBericht {
  readonly kapot = new Proefdomein('kapot');
  readonly heel = new Proefdomein('heel');
  readonly domein: Verzenddomein<Proefopslag>;

  constructor(waar: 'versturen' | 'retour') {
    const beide = [this.kapot, this.heel];
    const van = (id: string) => (id === this.kapot.bericht.id ? this.kapot : this.heel);
    const elk = async (vraag: (d: Proefdomein) => Promise<string[]>) => (await Promise.all(beide.map(vraag))).flat();
    if (waar === 'versturen') this.kapot.inhoud = undefined;
    else this.kapot.retour = 'geen JSON';
    this.heel.retour = JSON.stringify(RETOUR);
    this.domein = {
      doel: this.heel.doel,
      objecttype: 'proefbericht',
      formaat: this.heel.formaat,
      keten: {
        biedAan: (gemeente, bericht) => van(bericht.id).keten.biedAan(gemeente, bericht),
        haalRetourOp: (gemeente, bericht) => van(bericht.id).keten.haalRetourOp(gemeente, bericht),
      },
      transacties: {
        teVersturen: () => elk((d) => d.teVersturen()),
        wachtendOpRetour: () => elk((d) => d.wachtendOpRetour()),
        metSlot: (gemeente, id, werk) => van(id).metSlot(gemeente, id, werk),
      },
      maakTaak: (id, aanleiding, opslag) => van(id).maakTaak(id, aanleiding, opslag),
    };
  }
}

describe('een bericht met een onverwachte fout (AUD-043)', () => {
  it.each(['versturen', 'retour'] as const)(
    'bij %s: het volgende bericht wordt in dezelfde ronde verwerkt',
    async (waar) => {
      const { domein, kapot, heel } = new WachtrijMetKapotBericht(waar);

      const verslag = await new Verzendproces(domein).ronde(vlietdorp, MAANDAG);

      expect(heel.retouren).toHaveLength(1);
      expect(verslag.afgekeurd).toBe(1);
      expect(verslag.onverwacht.map((m) => m.bericht)).toEqual(['kapot-1']);
      expect(kapot.taken).toEqual([]);
    },
  );

  it.each([
    ['versturen', 'niet verzonden', 'bericht niet verzonden'],
    ['retour', 'uitgebleven', 'retourbericht uitgebleven'],
  ] as const)('bij %s na de termijn: ook dan één taak `%s`, zodat iemand het merkt', async (waar, taak, handeling) => {
    const { domein, kapot } = new WachtrijMetKapotBericht(waar);
    const proces = new Verzendproces(domein);
    await proces.ronde(vlietdorp, MAANDAG);

    const na = await proces.ronde(vlietdorp, NA_DE_TERMIJN);
    const daarna = await proces.ronde(vlietdorp, NA_DE_TERMIJN);

    expect(kapot.taken).toEqual([`kapot-1: ${taak}`]);
    expect(kapot.audit.filter((r) => r.handeling === handeling)).toHaveLength(1);
    expect(na).toMatchObject(taak === 'uitgebleven' ? { uitgebleven: 1 } : { nietVerzonden: 1 });
    expect(daarna).toMatchObject({ uitgebleven: 0, nietVerzonden: 0 });
    expect(daarna.onverwacht).toHaveLength(1);
  });
});

describe('een ronde langs de domeinen (ADR-0044, optie 2A)', () => {
  it('doet de domeinen na elkaar en telt ze op', async () => {
    const een = new Proefdomein('een');
    const twee = new Proefdomein('twee');
    twee.antwoord = 'transportfout';
    let klop = 0;

    const verslag = await rondeLangsDomeinen(
      [new Verzendproces(een), new Verzendproces(twee)],
      vlietdorp,
      MAANDAG,
      async () => {
        klop += 1;
      },
    );

    expect(verslag).toEqual({
      aangenomen: 1,
      transportfouten: 1,
      goedgekeurd: 0,
      afgekeurd: 0,
      uitgebleven: 0,
      nietVerzonden: 0,
      tegengehouden: 0,
      geweigerdeRetourberichten: [],
      onverwacht: [],
    });
    // Eén keer per bericht dat verstuurd werd, en één keer voor de vraag om het retourbericht van het eerste.
    expect(klop).toBe(3);
  });

  it.each([
    ['het eerste', 0],
    ['het tweede', 1],
  ])('faalt %s domein, dan gaan de berichten van het andere toch weg; daarna faalt de ronde', async (_, kapot) => {
    const domeinen = [new Proefdomein('een'), new Proefdomein('twee')];
    const stuk = domeinen[kapot];
    const heel = domeinen[1 - kapot];
    if (stuk === undefined || heel === undefined) throw new Error('twee domeinen verwacht');
    stuk.wachtrijStuk = true;

    await expect(
      rondeLangsDomeinen(
        domeinen.map((d) => new Verzendproces(d)),
        vlietdorp,
        MAANDAG,
      ),
    ).rejects.toThrow(`wachtrij van ${stuk.objecttype} stuk`);

    expect(heel.aangeboden).toEqual([heel.bericht.id]);
    expect(stuk.aangeboden).toEqual([]);
  });
});
