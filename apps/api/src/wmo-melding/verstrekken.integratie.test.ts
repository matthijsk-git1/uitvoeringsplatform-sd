import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';

// Verstrekken en het verslag in het portaal tegen de echte Keycloak en database (job omgeving; R-014,
// ADR-0028). Het hele pad: melden in het portaal met en zonder instemming (B-007 art. 2:8), het concept,
// verstrekken, en het verslag voor de cliënt; met de negatieve tests uit security.md. Elke run maakt eigen
// meldingen; personen bestaan per BSN maar één keer en blijven tussen runs bestaan.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const BSN_KEES: string = TESTINWONERS.kees.bsn;

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

/** De meldingen van deze run: van Kees met instemming, van Marieke namens Kees, en van Marieke zonder instemming. */
const melding = { kees: '', namens: '', marieke: '' };

async function vraag(methode: string, pad: string, gebruiker?: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(gebruiker ? { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function meld(gebruiker: string, voor: unknown, instemmingPortaal?: boolean): Promise<string> {
  const antwoord = await vraag('POST', '/portaal/meldingen', gebruiker, {
    hulpvraag: 'Synthetische hulpvraag voor het verslag',
    melding: voor,
    ...(instemmingPortaal === undefined ? {} : { instemmingPortaal }),
  });
  expect(antwoord.status).toBe(201);
  return ((await antwoord.json()) as { id: string }).id;
}

const volledig = {
  onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) =>
    letter === 'd'
      ? { letter, nietVanToepassing: { reden: 'Synthetisch: geen mantelzorger' }, herkomst: 'gesprek' }
      : { letter, inhoud: `Synthetisch: onderwerp ${letter}`, herkomst: 'gesprek' },
  ),
};

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'marieke'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'iris'],
    ['heuvelstad', 'anita'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();

  melding.kees = await meld('kees', { voor: 'zichzelf' }, true);
  melding.namens = await meld('marieke', { voor: 'ander', cliënt: { bsn: BSN_KEES } });
  melding.marieke = await meld('marieke', { voor: 'zichzelf' });

  // De beheerrol wijst de meldingen aan fatima toe; de verdeelregels doen in het standaardteam niets.
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  const vd = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
  try {
    await vd
      .updateTable('melding')
      .set({ toegewezen_aan: sub('fatima') })
      .where('id', 'in', [melding.kees, melding.namens, melding.marieke])
      .execute();
  } finally {
    await vd.destroy();
  }
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const verslagVan = (id: string) => `/meldingen/${id}/verslag`;

/** De auditregels in een gemeente op een melding van deze run en op het verslag ervan in Vlietdorp. */
async function auditOp(gemeente: GemeenteId, id: string) {
  const verslagen = await databases
    .voor(vlietdorp)
    .selectFrom('verslag')
    .select('id')
    .where('melding', '=', id)
    .execute();
  return databases
    .voor(gemeente)
    .selectFrom('audit')
    .select(['actor', 'handeling', 'objecttype', 'object_id', 'gemeente'])
    .where('object_id', 'in', [id, ...verslagen.map((v) => v.id)])
    .orderBy('id')
    .execute();
}
/** Het `bijgewerkt` van het concept zoals de consulent het nu ziet (besluit B5, #257); null zonder concept. */
async function gezien(id: string): Promise<string | null> {
  const rij = await databases
    .voor(vlietdorp)
    .selectFrom('verslagconcept')
    .innerJoin('verslag', 'verslag.id', 'verslagconcept.verslag')
    .select('verslagconcept.bijgewerkt')
    .where('verslag.melding', '=', id)
    .executeTakeFirst();
  return rij === undefined ? null : new Date(rij.bijgewerkt).toISOString();
}
/** Verstrekken met het concept zoals de consulent het nu ziet, of met `bijgewerkt` zoals opgegeven. */
const verstrek = async (id: string, gebruiker?: string, bijgewerkt?: string | null) =>
  vraag('POST', `${verslagVan(id)}/verstrekken`, gebruiker, {
    bijgewerkt: bijgewerkt === undefined ? await gezien(id) : bijgewerkt,
  });

describe('verstrekken (R-014, ADR-0028)', () => {
  it('zonder token 401; een inwoner 403; een consulent zonder toewijzing 404', async () => {
    expect((await verstrek(melding.kees)).status).toBe(401);
    expect((await verstrek(melding.kees, 'kees')).status).toBe(403);
    const zonderToewijzing = await verstrek(melding.kees, 'daan');
    expect(zonderToewijzing.status).toBe(404);
    // Een kale 404, zonder reden (ADR-0028, aanvulling 2026-11-14): de reden hoort alleen bij een 422.
    expect(await zonderToewijzing.json()).toEqual({ message: 'Not Found', statusCode: 404 });
  });

  it('een consulent van een andere gemeente (iris): 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = (await auditOp(vlietdorp, melding.kees)).length;

    expect((await verstrek(melding.kees, 'iris')).status).toBe(404);

    expect(
      (await auditOp(heuvelstad, melding.kees)).map((r) => [r.actor, r.handeling, r.objecttype, r.gemeente]),
    ).toContainEqual([sub('iris'), 'verstrekken geweigerd', 'melding', 'heuvelstad']);
    expect(await auditOp(vlietdorp, melding.kees)).toHaveLength(inVlietdorp);
    expect((await auditOp(vlietdorp, melding.kees)).map((r) => r.actor)).not.toContain(sub('iris'));
  });

  it('zonder verslag of met een leeg onderwerp: 422 met de reden en de lege letters; niets verstrekt', async () => {
    const geweigerd = async () =>
      (await auditOp(vlietdorp, melding.kees)).filter((r) => r.handeling === 'verstrekken geweigerd').length;
    const voor = await geweigerd();

    const zonderVerslag = await verstrek(melding.kees, 'fatima');
    expect(zonderVerslag.status).toBe(422);
    expect(await zonderVerslag.json()).toEqual({
      message: 'Ongeldige invoer: er is nog geen verslag',
      error: 'Unprocessable Entity',
      statusCode: 422,
      reden: 'geen verslag',
    });
    await vraag('PUT', verslagVan(melding.kees), 'fatima', {
      conceptversie: null,
      onderwerpen: [{ letter: 'a', inhoud: 'Synthetisch' }],
    });
    const antwoord = await verstrek(melding.kees, 'fatima');
    expect(antwoord.status).toBe(422);
    // message blijft zoals voorheen; reden en leeg komen erbij (ADR-0028, aanvulling 2026-11-14).
    expect(await antwoord.json()).toEqual({
      message: 'Ongeldige invoer: onderwerp b, c, d, e, f, g leeg',
      error: 'Unprocessable Entity',
      statusCode: 422,
      reden: 'leeg onderwerp',
      leeg: ['b', 'c', 'd', 'e', 'f', 'g'],
    });
    // De audit verandert niet: één regel `verstrekken geweigerd` per weigering.
    expect((await geweigerd()) - voor).toBe(2);
  });

  it('het concept is intussen opgeslagen (ander tabblad): 409 concept veranderd, een auditregel, niets verstrekt (B5)', async () => {
    expect((await vraag('PUT', verslagVan(melding.kees), 'fatima', { ...volledig, conceptversie: 1 })).status).toBe(
      200,
    );
    const zag = await gezien(melding.kees);
    expect((await vraag('PUT', verslagVan(melding.kees), 'fatima', { ...volledig, conceptversie: 2 })).status).toBe(
      200,
    );
    const geweigerd = async () =>
      (await auditOp(vlietdorp, melding.kees)).filter((r) => r.handeling === 'verstrekken geweigerd').length;
    const voor = await geweigerd();

    const antwoord = await verstrek(melding.kees, 'fatima', zag);
    const nogNiets = await verstrek(melding.kees, 'fatima', null);

    expect([antwoord.status, nogNiets.status]).toEqual([409, 409]);
    expect(await antwoord.json()).toEqual({
      message: 'Het concept is intussen opgeslagen',
      error: 'Conflict',
      statusCode: 409,
      reden: 'concept veranderd',
    });
    expect((await geweigerd()) - voor).toBe(2);
    const versies = await databases
      .voor(vlietdorp)
      .selectFrom('verslagversie')
      .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
      .select('versie')
      .where('verslag.melding', '=', melding.kees)
      .execute();
    expect(versies).toEqual([]);
    // Zonder `bijgewerkt` neemt de API het verzoek niet aan.
    expect((await vraag('POST', `${verslagVan(melding.kees)}/verstrekken`, 'fatima')).status).toBe(400);
  });

  it('een volledig verslag aan Kees, die instemde: 200, één keer; de tweede keer 409', async () => {
    expect((await vraag('PUT', verslagVan(melding.kees), 'fatima', { ...volledig, conceptversie: 3 })).status).toBe(
      200,
    );

    const antwoord = await verstrek(melding.kees, 'fatima');
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ versie: 1 });
    expect((await verstrek(melding.kees, 'fatima')).status).toBe(409);

    const detail = (await (await vraag('GET', `/meldingen/${melding.kees}`, 'fatima')).json()) as {
      onderzoek: { uitgevoerdOp: string | null; binnenTermijn: string | null };
    };
    expect(detail.onderzoek.uitgevoerdOp).not.toBeNull();
    expect(detail.onderzoek.binnenTermijn).toBe('ja');
  });

  it('Marieke stemde niet in: verstrekken aan Marieke weigert met 422 (Awb 2:8)', async () => {
    await vraag('PUT', verslagVan(melding.marieke), 'fatima', { ...volledig, conceptversie: null });
    const antwoord = await verstrek(melding.marieke, 'fatima');

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toEqual({
      message: 'Ongeldige invoer: verstrekken per post is nog niet mogelijk',
      error: 'Unprocessable Entity',
      statusCode: 422,
      reden: 'geen instemming',
    });
  });
});

describe('het bericht bij het verslag (R-014, R-021; V-KG5)', () => {
  it('na verstrekken staat voor Kees een bericht verslag bij zijn melding, met versie 1 en zonder de onderwerpen', async () => {
    const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as {
      id: string;
      melding: string | null;
      soort: string;
    }[];
    const berichten = lijst.filter((b) => b.melding === melding.kees && b.soort === 'verslag');
    expect(berichten).toHaveLength(1);

    const antwoord = await vraag('GET', `/portaal/berichten/${berichten[0]?.id ?? ''}`, 'kees');
    expect(antwoord.status).toBe(200);
    const bericht = (await antwoord.json()) as { inhoud: Record<string, unknown>; nieuwereVersie: boolean };
    expect(bericht.inhoud).toMatchObject({ versie: 1 });
    expect(Object.keys(bericht.inhoud).sort()).toEqual(['versie', 'verslag', 'verstrektOp']);
    expect(bericht.nieuwereVersie).toBe(false);
    // Een eigen, willekeurig ID: niet afgeleid van de melding (KG11).
    expect(berichten[0]?.id).not.toContain(melding.kees);
  });

  it('het bericht krijgt geen eigen auditregel: bij verstrekken alleen verstrekken op het verslag', async () => {
    const regels = await auditOp(vlietdorp, melding.kees);
    expect(regels.filter((r) => r.objecttype === 'bericht')).toEqual([]);
    expect(regels.filter((r) => r.handeling === 'verstrekken')).toHaveLength(1);
  });

  it('Marieke deed de melding namens Kees en ziet het bericht niet; zonder verstrekken geen bericht', async () => {
    const vanMarieke = (await (await vraag('GET', '/portaal/berichten', 'marieke')).json()) as {
      melding: string | null;
      soort: string;
    }[];
    expect(vanMarieke.filter((b) => b.soort === 'verslag' && b.melding === melding.kees)).toEqual([]);
    expect(vanMarieke.filter((b) => b.soort === 'verslag' && b.melding === melding.marieke)).toEqual([]);
  });
});

describe('het verslag in het portaal (R-014, GC-065, GC-066)', () => {
  it('Kees ziet het verstrekte verslag, en in "mijn zaak" een verwijzing', async () => {
    const zaak = (await (await vraag('GET', `/portaal/meldingen/${melding.kees}`, 'kees')).json()) as {
      verslagVerstrekt: boolean;
    };
    expect(zaak.verslagVerstrekt).toBe(true);

    const antwoord = await vraag('GET', `/portaal/meldingen/${melding.kees}/verslag`, 'kees');
    expect(antwoord.status).toBe(200);
    const verslag = (await antwoord.json()) as { versie: number; onderwerpen: { letter: string; stand: string }[] };
    expect(verslag.versie).toBe(1);
    expect(verslag.onderwerpen.map((o) => [o.letter, o.stand])).toContainEqual(['d', 'niet van toepassing']);
  });

  it('Marieke deed de melding namens Kees en ziet het verslag niet: 404 met een auditregel op het verslag', async () => {
    await vraag('PUT', verslagVan(melding.namens), 'fatima', { ...volledig, conceptversie: null });
    expect((await verstrek(melding.namens, 'fatima')).status).toBe(200);

    expect((await vraag('GET', `/portaal/meldingen/${melding.namens}/verslag`, 'marieke')).status).toBe(404);
    expect((await vraag('GET', `/portaal/meldingen/${melding.namens}/verslag`, 'kees')).status).toBe(200);
    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .innerJoin('verslag', 'verslag.id', 'audit.object_id')
      .select(['audit.handeling', 'audit.objecttype', 'audit.doel'])
      .where('verslag.melding', '=', melding.namens)
      .where('audit.handeling', '=', 'raadplegen geweigerd')
      .execute();
    expect(regels).toEqual([{ handeling: 'raadplegen geweigerd', objecttype: 'verslag', doel: 'eigen zaak volgen' }]);
  });

  it('een inwoner van een andere gemeente (anita) ziet het verslag van Kees niet: 404, niets in Vlietdorp', async () => {
    const inVlietdorp = (await auditOp(vlietdorp, melding.kees)).length;

    const antwoord = await vraag('GET', `/portaal/meldingen/${melding.kees}/verslag`, 'anita');

    expect(antwoord.status).toBe(404);
    expect(await antwoord.text()).not.toContain('Synthetisch: onderwerp a');
    expect((await auditOp(heuvelstad, melding.kees)).map((r) => [r.handeling, r.object_id, r.gemeente])).toContainEqual(
      ['raadplegen geweigerd', melding.kees, 'heuvelstad'],
    );
    expect(await auditOp(vlietdorp, melding.kees)).toHaveLength(inVlietdorp);
  });

  it('zonder token 401', async () => {
    expect((await vraag('GET', `/portaal/meldingen/${melding.kees}/verslag`)).status).toBe(401);
  });

  it('een concept is nooit zichtbaar in het portaal: 404 voor Marieke bij haar eigen melding', async () => {
    expect((await vraag('GET', `/portaal/meldingen/${melding.marieke}/verslag`, 'marieke')).status).toBe(404);
  });
});

describe('reageren op het verslag (R-015, R-016, GC-057, GC-062)', () => {
  const reactie = (id: string) => `/portaal/meldingen/${id}/verslag/reactie`;

  it('Kees reageert: 201, de laatste reactie staat bij het verslag, en aanvragen is mogelijk', async () => {
    const eerste = await vraag('POST', reactie(melding.kees), 'kees', { verslag: 'klopt' });
    expect(eerste.status).toBe(201);
    const tweede = await vraag('POST', reactie(melding.kees), 'kees', {
      verslag: 'klopt',
      oplossing: 'niet eens',
      aanvraag: 'wil aanvragen',
    });
    expect(tweede.status).toBe(201);

    const verslag = (await (await vraag('GET', `/portaal/meldingen/${melding.kees}/verslag`, 'kees')).json()) as {
      reactie: { oplossing: string; aanvraag: string } | null;
    };
    expect(verslag.reactie).toMatchObject({ oplossing: 'niet eens', aanvraag: 'wil aanvragen' });
    const zaak = (await (await vraag('GET', `/portaal/meldingen/${melding.kees}`, 'kees')).json()) as {
      aanvragenMogelijk: { mogelijk: boolean; reden: string | null };
    };
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: true, reden: 'onderzoek uitgevoerd' });
  });

  it('een onbekend antwoord 422; Marieke bij de melding namens Kees 404; zonder token 401', async () => {
    expect((await vraag('POST', reactie(melding.kees), 'kees', { verslag: 'misschien' })).status).toBe(422);
    expect((await vraag('POST', reactie(melding.namens), 'marieke', { verslag: 'klopt' })).status).toBe(404);
    expect((await vraag('POST', reactie(melding.kees), undefined, { verslag: 'klopt' })).status).toBe(401);
  });

  it('een inwoner van een andere gemeente (anita) reageert op het verslag van Kees: 404, niets in Vlietdorp', async () => {
    const inVlietdorp = (await auditOp(vlietdorp, melding.kees)).length;
    const verslag = await databases
      .voor(vlietdorp)
      .selectFrom('verslag')
      .select('id')
      .where('melding', '=', melding.kees)
      .executeTakeFirstOrThrow();
    const reactiesVoor = await databases
      .voor(vlietdorp)
      .selectFrom('reactie')
      .selectAll()
      .where('verslag', '=', verslag.id)
      .execute();

    const antwoord = await vraag('POST', reactie(melding.kees), 'anita', { verslag: 'klopt niet' });

    expect(antwoord.status).toBe(404);
    expect((await auditOp(heuvelstad, melding.kees)).map((r) => [r.handeling, r.object_id, r.gemeente])).toContainEqual(
      ['reageren geweigerd', melding.kees, 'heuvelstad'],
    );
    expect(await auditOp(vlietdorp, melding.kees)).toHaveLength(inVlietdorp);
    const reactiesNa = await databases
      .voor(vlietdorp)
      .selectFrom('reactie')
      .selectAll()
      .where('verslag', '=', verslag.id)
      .execute();
    expect(reactiesNa).toEqual(reactiesVoor);
  });

  it('een consulent kan niet reageren: 403', async () => {
    expect((await vraag('POST', reactie(melding.kees), 'fatima', { verslag: 'klopt' })).status).toBe(403);
  });
});
