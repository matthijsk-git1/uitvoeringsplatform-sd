import type { Kysely } from 'kysely';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { alsTekst, Log } from '../log/log.js';
import { Beschikbaarheid } from './beschikbaarheid.js';
import { leesConfiguratie } from './configuratie.js';
import { parseGemeente } from './gemeente.js';
import { GemeenteDatabases, type Verbinding } from './gemeente-databases.js';

// ADR-0014, aanvulling 2026-12-23 (AUD-007, AUD-048). De databases zijn nagebootst: `stand` zegt per database wat ze antwoordt.
const NU = '0056-app-leest-de-stand';
const configuratie = leesConfiguratie({
  DB_HOST: 'db.lokaal',
  DB_PORT: '6543',
  GEMEENTEN: 'vlietdorp,heuvelstad',
  APP_VLIETDORP_PASSWORD: 'geheim-v',
  APP_HEUVELSTAD_PASSWORD: 'geheim-h',
});
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const heuvelstad = parseGemeente('heuvelstad', ['heuvelstad']);

type Antwoord = () => Promise<string | null>;
const geeft =
  (stand: string | null): Antwoord =>
  async () =>
    stand;
const weigert =
  (code: string): Antwoord =>
  async () => {
    throw Object.assign(new Error('synthetisch'), { code });
  };
const hangt: Antwoord = () => new Promise(() => undefined);

let antwoord: Record<string, Antwoord>;
let gevraagd: string[];
let regels: string[];
let beschikbaarheid: Beschikbaarheid;

beforeEach(() => {
  antwoord = { gemeente_vlietdorp: geeft(NU), gemeente_heuvelstad: geeft(NU) };
  gevraagd = [];
  regels = [];
  const databases = new GemeenteDatabases(configuratie, (verbinding) => ({ verbinding }) as unknown as Kysely<Schema>);
  beschikbaarheid = new Beschikbaarheid(databases, NU, {
    wachttijdMs: 20,
    leesStand: (database) => {
      const { verbinding } = database as unknown as { verbinding: Verbinding };
      gevraagd.push(`${verbinding.gebruiker}@${verbinding.database}`);
      return antwoord[verbinding.database]!();
    },
    logboek: new Log(
      {
        info: (r) => regels.push(`info ${r}`),
        waarschuwing: (r) => regels.push(`waarschuwing ${r}`),
        fout: (r) => regels.push(`fout ${r}`),
      },
      alsTekst,
    ),
  });
});

const standen = async () => Object.fromEntries(await beschikbaarheid.standen());

describe('Beschikbaarheid.standen', () => {
  it('elke gemeente beschikbaar, elk gevraagd met de eigen verbinding en rol; geen regel in de log', async () => {
    expect(await standen()).toEqual({ vlietdorp: 'beschikbaar', heuvelstad: 'beschikbaar' });
    expect(gevraagd.sort()).toEqual(['app_heuvelstad@gemeente_heuvelstad', 'app_vlietdorp@gemeente_vlietdorp']);
    expect(regels).toEqual([]);
  });

  it.each([
    ['weigert de verbinding', weigert('ECONNREFUSED')],
    ['antwoordt niet op tijd', hangt],
    ['wacht op een lock', weigert('55P03')],
  ])('een database die %s is onbereikbaar; de andere gemeente niet', async (_naam, wat) => {
    antwoord['gemeente_vlietdorp'] = wat;
    expect(await standen()).toEqual({ vlietdorp: 'onbereikbaar', heuvelstad: 'beschikbaar' });
  });

  it.each([
    ['een oudere migratie', geeft('0055-eerder')],
    ['geen migratie', geeft(null)],
    ['een schema waarin de app de stand nog niet mag lezen', weigert('42501')],
    ['geen tabel met migraties', weigert('42P01')],
  ])('%s: het schema loopt achter', async (_naam, wat) => {
    antwoord['gemeente_vlietdorp'] = wat;
    expect(await standen()).toEqual({ vlietdorp: 'schema loopt achter', heuvelstad: 'beschikbaar' });
  });

  it('een nieuwere migratie dan de code kent: beschikbaar, met een waarschuwing', async () => {
    antwoord['gemeente_vlietdorp'] = geeft('0057-later');
    expect(await standen()).toEqual({ vlietdorp: 'beschikbaar', heuvelstad: 'beschikbaar' });
    expect(regels).toEqual([
      `waarschuwing vlietdorp: gereedheid: het schema (0057-later) is nieuwer dan de code (${NU})`,
    ]);
  });

  it('meldt elke verandering één keer, met de gemeente', async () => {
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    await standen();
    await standen();
    antwoord['gemeente_vlietdorp'] = geeft('0055-eerder');
    await standen();
    await standen();
    antwoord['gemeente_vlietdorp'] = geeft(NU);
    await standen();
    await standen();
    expect(regels).toEqual([
      'waarschuwing vlietdorp: gereedheid: de database antwoordt niet',
      `fout vlietdorp: gereedheid: het schema (0055-eerder) loopt achter op de code (${NU}); deze gemeente krijgt 503`,
      'info vlietdorp: gereedheid: weer beschikbaar',
    ]);
  });

  it('zolang een vraag hangt, start een volgende controle geen nieuwe; daarna wel', async () => {
    let klaar: (stand: string) => void = () => undefined;
    antwoord['gemeente_vlietdorp'] = () => new Promise((ok) => (klaar = ok));
    const voor = () => gevraagd.filter((g) => g.endsWith('vlietdorp')).length;

    expect((await standen())['vlietdorp']).toBe('onbereikbaar');
    expect((await standen())['vlietdorp']).toBe('onbereikbaar');
    expect(voor()).toBe(1);

    klaar(NU);
    expect((await standen())['vlietdorp']).toBe('beschikbaar');
    antwoord['gemeente_vlietdorp'] = geeft(NU);
    await standen();
    expect(voor()).toBe(2);
  });
});

describe('Beschikbaarheid.schemaPast (vóór elk verzoek)', () => {
  it('vraagt een gemeente één keer, en daarna niet meer zolang het goed gaat', async () => {
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
    expect(gevraagd).toEqual(['app_vlietdorp@gemeente_vlietdorp']);
  });

  it('loopt het schema achter, dan nee, tot de migratie er is; de andere gemeente merkt niets', async () => {
    antwoord['gemeente_vlietdorp'] = geeft('0055-eerder');
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(false);
    expect(await beschikbaarheid.schemaPast(heuvelstad)).toBe(true);
    antwoord['gemeente_vlietdorp'] = geeft(NU);
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
  });

  it('een database die niet antwoordt, houdt het verzoek hier niet tegen: dat loopt zelf op de database', async () => {
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
  });

  it('een storing kost een verzoek geen extra controle; na de storing ziet de volgende controle een ouder schema', async () => {
    await beschikbaarheid.schemaPast(vlietdorp);
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    await standen();
    gevraagd = [];
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
    expect(gevraagd).toEqual([]);

    antwoord['gemeente_vlietdorp'] = geeft('0055-eerder');
    await standen();
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(false);
  });

  it.each([
    ['weigert de verbinding', weigert('ECONNREFUSED')],
    ['antwoordt niet op tijd', hangt],
    ['wacht op een lock', weigert('55P03')],
  ])(
    'een vastgestelde achterstand blijft gelden als de database daarna %s; de andere gemeente werkt door',
    async (_naam, wat) => {
      antwoord['gemeente_vlietdorp'] = geeft('0055-eerder');
      expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(false);

      antwoord['gemeente_vlietdorp'] = wat;
      expect(await Promise.all([1, 2, 3].map(() => beschikbaarheid.schemaPast(vlietdorp)))).toEqual([
        false,
        false,
        false,
      ]);
      expect(await beschikbaarheid.schemaPast(heuvelstad)).toBe(true);
    },
  );

  it('ook een achterstand die de probe vaststelde blijft gelden na een mislukte controle, tot de migratie er is', async () => {
    await beschikbaarheid.schemaPast(vlietdorp);
    antwoord['gemeente_vlietdorp'] = geeft('0055-eerder');
    await standen();
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    expect((await standen())['vlietdorp']).toBe('onbereikbaar');
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(false);

    antwoord['gemeente_vlietdorp'] = geeft(NU);
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    await standen();
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);
  });

  it('een antwoord dat pas na de wachttijd komt, telt mee voor het volgende verzoek', async () => {
    let klaar: (stand: string) => void = () => undefined;
    antwoord['gemeente_vlietdorp'] = () => new Promise((ok) => (klaar = ok));
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(true);

    klaar('0055-eerder');
    await new Promise((verder) => setTimeout(verder, 0));
    antwoord['gemeente_vlietdorp'] = weigert('ECONNREFUSED');
    expect(await beschikbaarheid.schemaPast(vlietdorp)).toBe(false);
  });
});
