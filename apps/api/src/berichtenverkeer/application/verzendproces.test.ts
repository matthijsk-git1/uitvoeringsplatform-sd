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

  constructor(readonly objecttype: string) {
    this.bericht = { id: `${objecttype}-1`, identificatie: '41', dagtekening: '2027-02-15' };
  }

  readonly keten: Keten = {
    biedAan: async (_, bericht) => {
      this.aangeboden.push(bericht.id);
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

  async metSlot<T>(_: GemeenteId, __: string, werk: (opslag: Proefopslag) => Promise<T>): Promise<T | undefined> {
    return werk({
      taken: this.taken,
      bericht: async () => this.bericht,
      inhoud: async () => {
        this.inhoudGelezen += 1;
        return this.inhoud;
      },
      pogingen: async () => [...this.pogingen],
      heeftRetourbericht: async () => this.retouren.length > 0,
      voegPogingToe: async ({ uitkomst, tijdstip }) => {
        this.pogingen.push({ uitkomst, tijdstip });
      },
      voegRetourberichtToe: async (retour) => {
        this.retouren.push(retour);
      },
      schrijfAudit: async (regel) => {
        this.audit.push(regel);
      },
    });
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

    await expect(new Verzendproces(domein).ronde(vlietdorp, MAANDAG)).rejects.toThrow(/zonder inhoud/);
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
