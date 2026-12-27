import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { DatabaseOnbereikbaar } from '../../gemeente/gemeente-databases.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { centen } from '../domain/centen.js';
import {
  AntwoordKloptNiet,
  Betaler,
  type Betaleropslag,
  type Betaaltransactie,
  type NieuwBetaalantwoord,
  type NieuweVergelijking,
  type OpenBetaling,
  type TeLezenLijst,
} from './betaler.js';
import {
  type AanTeBiedenBetaling,
  type FinancieelSysteem,
  GeenAntwoordVanFinancieelSysteem,
  type OntvangenBetaling,
  type Systeemantwoord,
} from './financieel-systeem.js';
import { REKENING_VAN_NORA } from './geheugen-inkomenswerk.testhulp.js';

// R-069 Het betaalproces (docs/context/inkomen/regels.md; ADR-0049; V-I9, V-I20). Synthetische gegevens.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const HEUVELSTAD = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const [A, B] = ['a'.repeat(32), 'b'.repeat(32)];
const LEEG = {
  aangeboden: 0,
  onbekend: 0,
  bijgewerkt: 0,
  nietBekend: 0,
  gevonden: 0,
  geenAntwoord: false,
  onverwacht: [],
};
const stand = (naam: Systeemantwoord['stand'], reden: Systeemantwoord['reden'] = null) => ({ stand: naam, reden });

/** Het journaal van één gemeente, met dezelfde voorwaarden als de views en triggers van migratie 0102 en 0103. */
class GeheugenJournaal implements Betaleropslag {
  opdrachten: AanTeBiedenBetaling[] = [];
  pogingen: { kenmerk: string; nummer: number; rekening: number; tijdstip: string }[] = [];
  antwoorden: NieuwBetaalantwoord[] = [];
  beslissingen: { kenmerk: string; poging: number }[] = [];
  vergelijkingen: NieuweVergelijking[] = [];
  /** Het betalen staat stil na een herstel. */
  stop: string | null = null;
  /** De stops waarbij deze database de back-up niet kende. */
  teLezen: TeLezenLijst[] = [];
  lijsten: { stop: string; tijdstip: string; gevonden: readonly OntvangenBetaling[] }[] = [];
  audit: AuditRegel[] = [];
  bezet = new Set<string>();
  sinds: string[] = [];
  opslaanMislukt = false;

  #lees(kenmerk: string): OpenBetaling {
    const pogingen = this.pogingen.filter((p) => p.kenmerk === kenmerk).length;
    const antwoorden = this.antwoorden.filter((a) => a.kenmerk === kenmerk);
    const klaar = antwoorden.some((a) => ['uitgevoerd', 'geweigerd', 'teruggeboekt'].includes(a.soort));
    const vergeleken = this.vergelijkingen.some((v) => v.kenmerk === kenmerk && v.stop === this.stop);
    return {
      teVergelijken: klaar || vergeleken ? null : this.stop,
      kenmerk,
      pogingen,
      antwoorden: antwoorden.length,
      standen: antwoorden.flatMap((a) => (a.soort === 'niet bekend' ? [] : [a.soort])),
      nietBekend: antwoorden.some((a) => a.soort === 'niet bekend' && a.poging === pogingen),
    };
  }

  open(_gemeente: GemeenteId, uitgevoerdSinds: string) {
    this.sinds.push(uitgevoerdSinds);
    return Promise.resolve(this.opdrachten.map((o) => this.#lees(o.kenmerk)));
  }

  async metSlot(_gemeente: GemeenteId, kenmerk: string, werk: () => Promise<void>) {
    if (!this.bezet.has(kenmerk)) await werk();
  }

  async binnen<T>(_gemeente: GemeenteId, werk: (t: Betaaltransactie) => Promise<T>): Promise<T> {
    const voor = {
      pogingen: [...this.pogingen],
      antwoorden: [...this.antwoorden],
      audit: [...this.audit],
      vergelijkingen: [...this.vergelijkingen],
      teLezen: [...this.teLezen],
      lijsten: [...this.lijsten],
    };
    try {
      return await werk({
        betaling: (kenmerk) => Promise.resolve(this.#lees(kenmerk)),
        omAanTeBieden: (kenmerk) => {
          const opdracht = this.opdrachten.find((o) => o.kenmerk === kenmerk);
          const { pogingen, standen } = this.#lees(kenmerk);
          const besloten = this.beslissingen.some((b) => b.kenmerk === kenmerk && b.poging === pogingen);
          const mag =
            this.stop === null && opdracht !== undefined && standen.length === 0 && (pogingen === 0 || besloten);
          return Promise.resolve(mag ? { ...opdracht, rekening: 1 } : undefined);
        },
        voegPogingToe: (poging) => Promise.resolve(void this.pogingen.push(poging)),
        voegAntwoordToe: (antwoord) => {
          if (this.opslaanMislukt) return Promise.reject(new Error('synthetische fout'));
          return Promise.resolve(void this.antwoorden.push(antwoord));
        },
        voegVergelijkingToe: (vergelijking) => Promise.resolve(void this.vergelijkingen.push(vergelijking)),
        lijstTeLezen: () => Promise.resolve(this.teLezen[0]),
        bekendeKenmerken: () =>
          Promise.resolve(
            new Set([...this.opdrachten, ...this.lijsten.flatMap((l) => l.gevonden)].map((o) => o.kenmerk)),
          ),
        voegLijstToe: (lijst) => {
          this.teLezen = this.teLezen.filter((l) => l.stop !== lijst.stop);
          this.lijsten.push(lijst);
          return this.opslaanMislukt ? Promise.reject(new Error('synthetische fout')) : Promise.resolve();
        },
        schrijfAudit: (regel) => Promise.resolve(void this.audit.push(regel)),
      });
    } catch (fout) {
      Object.assign(this, voor);
      throw fout;
    }
  }
}

/** Telt wat het ontving, zoals het nagebootste systeem. */
class GeheugenSysteem implements FinancieelSysteem {
  ontvangen: AanTeBiedenBetaling[] = [];
  gevraagd: string[] = [];
  standen: Record<string, readonly Systeemantwoord[]> = {};
  storing = false;
  /** Wat er met een aanbieding gebeurt. */
  gedrag: 'antwoordt' | 'antwoordt niet' | 'ontvangt niet' = 'antwoordt';
  bijAanbieden: () => void = () => undefined;

  vraagNa(_gemeente: GemeenteId, kenmerk: string) {
    this.gevraagd.push(kenmerk);
    if (this.storing) return Promise.reject(new GeenAntwoordVanFinancieelSysteem('storing'));
    return Promise.resolve(this.standen[kenmerk] ?? []);
  }

  lijst: OntvangenBetaling[] = [];
  lijstSinds: (string | null)[] = [];

  ontvangenSinds(_gemeente: GemeenteId, sinds: string | null) {
    this.lijstSinds.push(sinds);
    if (this.storing) return Promise.reject(new GeenAntwoordVanFinancieelSysteem('storing'));
    return Promise.resolve(this.lijst);
  }

  biedAan(_gemeente: GemeenteId, betaling: AanTeBiedenBetaling) {
    this.bijAanbieden();
    if (this.gedrag !== 'ontvangt niet') {
      this.ontvangen.push(betaling);
      this.standen[betaling.kenmerk] ??= [stand('aangenomen')];
    }
    if (this.gedrag !== 'antwoordt') return Promise.reject(new GeenAntwoordVanFinancieelSysteem('te laat'));
    return Promise.resolve(this.standen[betaling.kenmerk] ?? []);
  }
}

let journaal: GeheugenJournaal;
let systeem: GeheugenSysteem;
let betaler: Betaler;
let nu: string;
const ronde = (gemeente = VLIETDORP) => betaler.ronde(gemeente, () => nu);
const later = (seconden: number) => (nu = new Date(Date.parse(nu) + seconden * 1000).toISOString());
const opdracht = (kenmerk: string): AanTeBiedenBetaling => ({
  kenmerk,
  rekeningnummer: REKENING_VAN_NORA,
  naam: 'Nora Synthetisch',
  bedrag: centen(19_600),
});
const antwoorden = () => journaal.antwoorden.map((a) => [a.kenmerk, a.volgnummer, a.poging, a.soort, a.reden]);

beforeEach(() => {
  nu = '2027-03-03T10:00:00.000Z';
  journaal = new GeheugenJournaal();
  journaal.opdrachten = [opdracht(A)];
  systeem = new GeheugenSysteem();
  betaler = new Betaler(journaal, systeem, { navraagNaSeconden: 600 });
});

describe('een vrijgegeven opdracht', () => {
  it('gaat één keer weg, met de poging vóór het aanbieden, en een auditregel zonder gegevens', async () => {
    systeem.bijAanbieden = () => expect(journaal.pogingen).toHaveLength(1);
    expect(await ronde()).toEqual({ ...LEEG, aangeboden: 1 });
    expect(systeem.ontvangen).toEqual([opdracht(A)]);
    expect(journaal.pogingen).toEqual([{ kenmerk: A, nummer: 1, rekening: 1, tijdstip: nu }]);
    expect(antwoorden()).toEqual([[A, 1, 1, 'aangenomen', null]]);
    const regel = { actor: 'betaler', actortype: 'systeem', objecttype: 'inkomensbetaling', objectId: A };
    expect(journaal.audit).toEqual([
      { ...regel, handeling: 'aanbieden aan het financiële systeem', doel: 'bijstand betalen' },
      { ...regel, handeling: 'stand aangenomen', doel: 'bijstand betalen' },
    ]);
    for (let i = 0; i < 3; i += 1) {
      later(601);
      expect(await ronde()).toEqual(LEEG);
    }
    expect(systeem.ontvangen).toHaveLength(1);
  });

  it('kent het systeem haar al, dan volgt er geen aanbieding (ADR-0049, een ronde, 1)', async () => {
    systeem.standen[A] = [stand('aangenomen'), stand('uitgevoerd')];
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1 });
    expect([systeem.ontvangen, journaal.pogingen]).toEqual([[], []]);
    expect(antwoorden()).toEqual([
      [A, 1, null, 'aangenomen', null],
      [A, 2, null, 'uitgevoerd', null],
    ]);
  });

  it('bij een storing stopt de ronde voor deze gemeente, zonder een poging', async () => {
    journaal.opdrachten = [opdracht(A), opdracht(B)];
    systeem.storing = true;
    expect(await ronde()).toEqual({ ...LEEG, geenAntwoord: true });
    expect([systeem.gevraagd, journaal.pogingen]).toEqual([[A], []]);
    systeem.storing = false;
    expect(await ronde()).toEqual({ ...LEEG, aangeboden: 2 });
  });

  it('is een ander met deze opdracht bezig, dan slaat het proces haar over', async () => {
    journaal.opdrachten = [opdracht(A), opdracht(B)];
    journaal.bezet.add(A);
    expect(await ronde()).toEqual({ ...LEEG, aangeboden: 1 });
    expect(systeem.ontvangen.map((o) => o.kenmerk)).toEqual([B]);
  });
});

describe('zonder uitkomst', () => {
  it('V-I9 het antwoord komt niet aan: onbekend, daarna alleen navragen, en één opdracht geteld', async () => {
    systeem.gedrag = 'antwoordt niet';
    journaal.opdrachten = [opdracht(A), opdracht(B)];
    expect(await ronde()).toEqual({ ...LEEG, onbekend: 1, geenAntwoord: true });
    expect(antwoorden()).toEqual([]);
    systeem.gedrag = 'antwoordt';
    later(601);
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1, aangeboden: 1 });
    expect(systeem.ontvangen.map((o) => o.kenmerk)).toEqual([A, B]);
    expect(antwoorden()[0]).toEqual([A, 1, null, 'aangenomen', null]);
  });

  it('V-I9 de opdracht kwam niet aan: één keer niet bekend, en pas na een beslissing van een mens nog een poging', async () => {
    systeem.gedrag = 'ontvangt niet';
    await ronde();
    systeem.gedrag = 'antwoordt';
    later(601);
    expect(await ronde()).toEqual({ ...LEEG, nietBekend: 1 });
    expect(antwoorden()).toEqual([[A, 1, 1, 'niet bekend', null]]);
    for (let i = 0; i < 3; i += 1) {
      later(86_400);
      expect(await ronde()).toEqual(LEEG);
    }
    expect([systeem.ontvangen, journaal.pogingen.length]).toEqual([[], 1]);

    journaal.beslissingen.push({ kenmerk: A, poging: 1 });
    later(601);
    expect(await ronde()).toEqual({ ...LEEG, aangeboden: 1 });
    expect(systeem.ontvangen).toEqual([opdracht(A)]);
    expect(journaal.pogingen.map((p) => p.nummer)).toEqual([1, 2]);
    expect(antwoorden().at(-1)).toEqual([A, 2, 2, 'aangenomen', null]);
  });

  it('V-I9 ook na de beslissing vraagt het proces eerst na: kwam ze toch aan, dan gaat ze niet nog eens', async () => {
    systeem.gedrag = 'ontvangt niet';
    await ronde();
    later(601);
    await ronde();
    journaal.beslissingen.push({ kenmerk: A, poging: 1 });
    systeem.standen[A] = [stand('aangenomen'), stand('uitgevoerd')];
    later(601);
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1 });
    expect([systeem.ontvangen, journaal.pogingen.length]).toEqual([[], 1]);
  });

  it('V-I20 het opslaan van het antwoord mislukt: een nieuw proces vraagt na en biedt niet opnieuw aan', async () => {
    journaal.opslaanMislukt = true;
    const eerste = await ronde();
    expect(eerste.onverwacht.map((o) => o.kenmerk)).toEqual([A]);
    expect([journaal.pogingen.length, journaal.antwoorden.length]).toEqual([1, 0]);
    journaal.opslaanMislukt = false;
    betaler = new Betaler(journaal, systeem, { navraagNaSeconden: 600 });
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1 });
    expect(systeem.ontvangen).toHaveLength(1);
  });
});

describe('navragen', () => {
  it('pas na de wachttijd, per gemeente, en ook na de uitvoering: een betaling kan terugkomen', async () => {
    await ronde();
    systeem.standen[A] = [stand('aangenomen'), stand('uitgevoerd')];
    later(599);
    expect(await ronde()).toEqual(LEEG);
    later(1);
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1 });
    systeem.standen[A] = [stand('aangenomen'), stand('uitgevoerd'), stand('teruggeboekt')];
    expect(await ronde(HEUVELSTAD)).toEqual({ ...LEEG, bijgewerkt: 1 });
    expect(antwoorden().map((a) => a[3])).toEqual(['aangenomen', 'uitgevoerd', 'teruggeboekt']);
    // Dertig dagen voor de laatste ronde.
    expect(journaal.sinds.at(-1)).toBe('2027-02-01T10:10:00.000Z');
  });

  it('bewaart de reden van een weigering', async () => {
    systeem.standen[A] = [stand('geweigerd', 'rekeningnummer')];
    await ronde();
    expect(antwoorden()).toEqual([[A, 1, null, 'geweigerd', 'rekeningnummer']]);
  });

  it('spreekt het systeem een eerder antwoord tegen, dan legt het niets vast; de andere opdrachten gaan door', async () => {
    journaal.opdrachten = [opdracht(A), opdracht(B)];
    await ronde();
    systeem.standen[B] = [stand('aangenomen'), stand('uitgevoerd')];
    for (const gezegd of [[], [stand('geweigerd')]]) {
      systeem.standen[A] = gezegd;
      later(601);
      const { onverwacht, geenAntwoord } = await ronde();
      expect(onverwacht).toEqual([{ kenmerk: A, fout: new AntwoordKloptNiet() }]);
      expect(geenAntwoord).toBe(false);
    }
    expect(antwoorden().map((a) => [a[0], a[3]])).toEqual([
      [A, 'aangenomen'],
      [B, 'aangenomen'],
      [B, 'uitgevoerd'],
    ]);
    expect(systeem.ontvangen).toHaveLength(2);
  });
});

describe('na een herstel staat het betalen stil (ADR-0049, V-I10)', () => {
  const vergeleken = () => journaal.vergelijkingen.map((v) => [v.kenmerk, v.uitkomst]);

  it('biedt niets aan, vraagt elke opdracht één keer meteen na en legt vast wat daaruit kwam', async () => {
    journaal.opdrachten = [opdracht(A), opdracht(B)];
    systeem.gedrag = 'antwoordt niet';
    await ronde();
    journaal.stop = 'BS-1';
    expect(await ronde()).toEqual({ ...LEEG, bijgewerkt: 1 });
    expect(await ronde()).toEqual(LEEG);
    expect(vergeleken()).toEqual([
      [A, 'nieuwe stand'],
      [B, 'niet bekend'],
    ]);
    expect(journaal.audit.map((r) => [r.handeling, r.objectId])).toEqual([
      ['aanbieden aan het financiële systeem', A],
      ['vergelijken na een herstel', A],
      ['stand aangenomen', A],
      ['vergelijken na een herstel', B],
    ]);
    expect(systeem.ontvangen.map((o) => o.kenmerk)).toEqual([A]);
    // Na een volgend herstel opnieuw: nu is er niets nieuws.
    journaal.stop = 'BS-2';
    await ronde();
    expect(vergeleken().slice(2)).toEqual([
      [A, 'gelijk'],
      [B, 'niet bekend'],
    ]);
    // Een mens zet het betalen weer aan: alleen wat nog nooit is aangeboden, gaat uit.
    journaal.stop = null;
    systeem.gedrag = 'antwoordt';
    expect(await ronde()).toEqual({ ...LEEG, aangeboden: 1 });
    expect(systeem.ontvangen.map((o) => o.kenmerk)).toEqual([A, B]);
  });

  it.each([[[]], [[stand('geweigerd')]]])('legt een tegenspraak vast: het systeem zegt nu %j', async (gezegd) => {
    await ronde();
    journaal.stop = 'BS-1';
    systeem.standen[A] = gezegd;
    expect(await ronde()).toEqual(LEEG);
    expect(vergeleken()).toEqual([[A, 'tegenspraak']]);
    expect(antwoorden().map((a) => a[3])).toEqual(['aangenomen']);
  });

  it('zonder antwoord van het systeem is er niets vergeleken', async () => {
    journaal.stop = 'BS-1';
    systeem.storing = true;
    expect(await ronde()).toEqual({ ...LEEG, geenAntwoord: true });
    expect(vergeleken()).toEqual([]);
  });
});

describe('de hele database was weg (ADR-0049, V-I21)', () => {
  const ontvangen = (kenmerk: string): OntvangenBetaling => ({
    ...opdracht(kenmerk),
    ontvangenOp: '2027-03-02T09:00:00.000Z',
    standen: [stand('aangenomen'), stand('uitgevoerd')],
  });
  beforeEach(() => {
    journaal.stop = 'BS-1';
    journaal.teLezen = [{ stop: 'BS-1', sinds: '2027-02-26T23:00:00.000Z' }];
    systeem.lijst = [ontvangen(A), ontvangen(B)];
  });

  it('leest één keer wat er sinds de back-up is ontvangen, met een dag speling, en bewaart wat hier niet bekend is', async () => {
    expect(await ronde()).toEqual({ ...LEEG, gevonden: 1 });
    expect(await ronde()).toEqual(LEEG);
    expect(systeem.lijstSinds).toEqual(['2027-02-25T23:00:00.000Z']);
    expect(journaal.lijsten).toEqual([{ stop: 'BS-1', tijdstip: nu, gevonden: [ontvangen(B)] }]);
    expect(journaal.audit.map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['gevonden na een herstel', 'inkomensbetaling', B],
      ['vergelijken na een herstel', 'inkomensbetaling', A],
    ]);
  });

  it('leest bij elke stop een eigen lijst, en een betaling die al is gevonden niet nog een keer', async () => {
    journaal.teLezen.push({ stop: 'BS-2', sinds: null });
    expect(await ronde()).toEqual({ ...LEEG, gevonden: 1 });
    expect(systeem.lijstSinds).toEqual(['2027-02-25T23:00:00.000Z', null]);
    expect(journaal.lijsten.map((l) => [l.stop, l.gevonden.length])).toEqual([
      ['BS-1', 1],
      ['BS-2', 0],
    ]);
  });

  it('zonder antwoord, of als opslaan mislukt, is de lijst niet gelezen en gebeurt er niets', async () => {
    systeem.storing = true;
    expect(await ronde()).toEqual({ ...LEEG, geenAntwoord: true });
    systeem.storing = false;
    journaal.opslaanMislukt = true;
    await expect(ronde()).rejects.toThrow('synthetische fout');
    expect([journaal.lijsten, journaal.audit, systeem.gevraagd]).toEqual([[], [], []]);
    journaal.opslaanMislukt = false;
    expect(await ronde()).toEqual({ ...LEEG, gevonden: 1 });
  });

  it('een ander proces is ermee bezig: dit leest de lijst niet', async () => {
    journaal.bezet.add('lijst');
    expect(await ronde()).toEqual(LEEG);
    expect(systeem.lijstSinds).toEqual([]);
  });
});

it('zonder database stopt de ronde met die fout, en op verzoek stopt ze na de lopende opdracht', async () => {
  journaal.opdrachten = [opdracht(A), opdracht(B)];
  let geklopt = 0;
  const na1 = await betaler.ronde(
    VLIETDORP,
    () => nu,
    () => Promise.resolve(void (geklopt += 1)),
    () => geklopt === 1,
  );
  expect([na1.aangeboden, geklopt]).toEqual([1, 1]);
  journaal.metSlot = () => Promise.reject(new DatabaseOnbereikbaar(new Error('weg')));
  await expect(ronde()).rejects.toBeInstanceOf(DatabaseOnbereikbaar);
});
