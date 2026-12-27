import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { NagebootstFinancieelSysteem } from '../inkomen/adapters/financieel/nagebootst-financieel-systeem.js';
import {
  type AanTeBiedenBetaling,
  GeenAntwoordVanFinancieelSysteem,
} from '../inkomen/application/financieel-systeem.js';
import { centen } from '../inkomen/domain/centen.js';
import { leesRekeningnummer } from '../inkomen/domain/rekeningnummer.js';
import type { Administratie, Antwoord } from './administratie.js';
import { GEDRAGINGEN, standenNa } from './gedrag.js';
import { leesFinancieelInstellingen } from './instellingen.js';
import { maakServer } from './server.js';

// Het nagebootste financiële systeem en de verbinding ermee (ADR-0049, optie 5A), over echte HTTP. Een rekeningnummer uit de documentatie van IBAN.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const KENMERK = 'a'.repeat(32);
const REKENING = leesRekeningnummer('NL91ABNA0417164300')!;
const BETALING: AanTeBiedenBetaling = {
  kenmerk: KENMERK,
  rekeningnummer: REKENING,
  naam: 'Nóra Synthetisch',
  bedrag: centen(19_600),
};
const SINDS = '2027-02-26T23:00:00.000Z';
const AANGENOMEN = [{ stand: 'aangenomen', reden: null }] as const;

let server: Server;
let url: string;
let ontvangen: unknown[];
let gemeld: unknown[];
let antwoord: () => Antwoord;

beforeEach(async () => {
  [ontvangen, gemeld, antwoord] = [[], [], () => AANGENOMEN];
  const administratie: Pick<Administratie, 'ontvang' | 'standen' | 'ontvangenSinds'> = {
    ontvang: (gemeente, betaling) => {
      ontvangen.push([gemeente, betaling]);
      return Promise.resolve(antwoord());
    },
    standen: () => Promise.resolve(antwoord() ?? []),
    ontvangenSinds: (gemeente, sinds) => {
      ontvangen.push([gemeente, sinds]);
      return Promise.resolve([{ ...BETALING, ontvangenOp: SINDS, standen: antwoord() ?? [] }]);
    },
  };
  server = maakServer(administratie as Administratie, (fout) => gemeld.push(fout));
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

describe('aanbieden en navragen', () => {
  it('geeft de opdracht door en leest alle standen', async () => {
    const systeem = new NagebootstFinancieelSysteem(url);
    expect(await systeem.biedAan(VLIETDORP, BETALING)).toEqual(AANGENOMEN);
    expect(ontvangen).toEqual([['vlietdorp', BETALING]]);
    antwoord = () => [];
    expect(await systeem.vraagNa(VLIETDORP, KENMERK)).toEqual([]);
    antwoord = () => [{ stand: 'geweigerd', reden: 'rekeningnummer' }];
    expect(await systeem.vraagNa(VLIETDORP, KENMERK)).toEqual([{ stand: 'geweigerd', reden: 'rekeningnummer' }]);
  });

  it('geeft de lijst van alles wat sinds een moment is ontvangen, of van alles', async () => {
    const systeem = new NagebootstFinancieelSysteem(url);
    const verwacht = [{ ...BETALING, ontvangenOp: SINDS, standen: AANGENOMEN }];
    expect(await systeem.ontvangenSinds(VLIETDORP, SINDS)).toEqual(verwacht);
    expect(await systeem.ontvangenSinds(VLIETDORP, null)).toEqual(verwacht);
    expect(ontvangen).toEqual([
      ['vlietdorp', SINDS],
      ['vlietdorp', null],
    ]);
    // Een opdracht zonder stand kan niet: dan klopt de lijst niet.
    antwoord = () => [];
    await expect(systeem.ontvangenSinds(VLIETDORP, null)).rejects.toBeInstanceOf(GeenAntwoordVanFinancieelSysteem);
  });

  it('geen antwoord, een fout, een onbekende vorm of geen verbinding is hetzelfde, en de fout noemt geen gegevens', async () => {
    const systeem = new NagebootstFinancieelSysteem(url);
    const gevallen: (() => Antwoord)[] = [
      () => undefined,
      () => {
        throw new Error('synthetische storing');
      },
      () => [{ stand: 'betaald' as never, reden: null }],
    ];
    for (const geval of gevallen) {
      antwoord = geval;
      const fout: unknown = await systeem.biedAan(VLIETDORP, BETALING).catch((f: unknown) => f);
      expect(fout).toBeInstanceOf(GeenAntwoordVanFinancieelSysteem);
      expect(`${String(fout)} ${String((fout as Error).cause)}`).not.toMatch(/NL91|Synthetisch/);
    }
    expect(gemeld).toHaveLength(1);
    server.closeAllConnections();
    await new Promise((klaar) => server.close(klaar));
    await expect(systeem.vraagNa(VLIETDORP, KENMERK)).rejects.toBeInstanceOf(GeenAntwoordVanFinancieelSysteem);
  });

  it('wacht niet langer dan de grens', async () => {
    const traag = new NagebootstFinancieelSysteem(url, 50);
    server.removeAllListeners('request');
    server.on('request', () => undefined);
    await expect(traag.vraagNa(VLIETDORP, KENMERK)).rejects.toBeInstanceOf(GeenAntwoordVanFinancieelSysteem);
  });

  it.each([
    ['GET', '/health', undefined, 200],
    ['GET', '/', undefined, 404],
    ['GET', `/gemeenten/vlietdorp/opdrachten/${'a'.repeat(36)}`, undefined, 404],
    ['GET', '/gemeenten/vlietdorp/opdrachten?sinds=gisteren', undefined, 400],
    ['PUT', '/gemeenten/vlietdorp/opdrachten', undefined, 404],
    ['DELETE', `/gemeenten/vlietdorp/opdrachten/${KENMERK}`, undefined, 405],
    ['PUT', `/gemeenten/vlietdorp/opdrachten/${KENMERK}`, 'geen json', 400],
    ['PUT', `/gemeenten/vlietdorp/opdrachten/${KENMERK}`, 'x'.repeat(20_000), 400],
    [
      'PUT',
      `/gemeenten/vlietdorp/opdrachten/${KENMERK}`,
      '{"rekeningnummer":"NL00ABNA0417164300","naam":"N","bedrag":1}',
      400,
    ],
    [
      'PUT',
      `/gemeenten/vlietdorp/opdrachten/${KENMERK}`,
      '{"rekeningnummer":"NL91ABNA0417164300","naam":"N","bedrag":0}',
      400,
    ],
  ])('%s %s met %j geeft een vast antwoord', async (method, pad, body, status) => {
    const uitkomst = await fetch(`${url}${pad}`, { method, ...(body === undefined ? {} : { body }) });
    expect(uitkomst.status).toBe(status);
    expect(ontvangen).toEqual([]);
  });
});

describe('standenNa', () => {
  const na = (verstreken: number) =>
    Object.fromEntries(GEDRAGINGEN.map((g) => [g, standenNa(g, verstreken, 5).map((s) => s.stand)]));

  it('neemt eerst aan, voert daarna uit, en boekt nog later terug als dat is gevraagd', () => {
    const geweigerd = {
      'weigeren om het rekeningnummer': ['geweigerd'],
      'weigeren omdat het kenmerk bekend is': ['geweigerd'],
      'weigeren zonder reden': ['geweigerd'],
      'alleen aannemen': ['aangenomen'],
    };
    const overal = (standen: string[]) => ({
      uitvoeren: standen,
      terugboeken: standen,
      'geen antwoord': standen,
      'niet ontvangen': standen,
    });
    expect(na(4.9)).toEqual({ ...geweigerd, ...overal(['aangenomen']) });
    expect(na(5)).toEqual({ ...geweigerd, ...overal(['aangenomen', 'uitgevoerd']) });
    expect(na(10)).toEqual({
      ...geweigerd,
      ...overal(['aangenomen', 'uitgevoerd']),
      terugboeken: ['aangenomen', 'uitgevoerd', 'teruggeboekt'],
    });
  });
});

describe('leesFinancieelInstellingen', () => {
  it('luistert standaard op de eigen machine, en noemt bij een fout alleen de variabele', () => {
    const omgeving = { DB_HOST: 'localhost', DB_PORT: '5432', FINANCIEEL_NAGEBOOTST_PASSWORD: 'geheim' };
    expect(leesFinancieelInstellingen(omgeving)).toEqual({
      database: { host: 'localhost', poort: 5432, wachtwoord: 'geheim' },
      host: '127.0.0.1',
      poort: 3004,
      uitvoerenNaSeconden: 5,
    });
    expect(() => leesFinancieelInstellingen({ ...omgeving, FINANCIEEL_NAGEBOOTST_PASSWORD: '' })).toThrow(
      /^Ongeldige of ontbrekende configuratie: FINANCIEEL_NAGEBOOTST_PASSWORD$/,
    );
  });
});
