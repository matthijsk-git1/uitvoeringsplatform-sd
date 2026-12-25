import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Correctie van het verslag tegen de echte Keycloak en database (job omgeving; R-017, ADR-0029). Het hele
// pad: Kees vraagt een correctie, de taak ligt bij de consulent van de melding en gaat mee als de melding
// naar een ander gaat, fatima verwerkt het verzoek tot versie 2, Kees vraagt nog een correctie, fatima neemt
// die niet over en Kees ziet de uitleg; met de negatieve tests uit security.md en een verzoek via een andere
// melding (S3 in docs/dreigingsmodel/verslag.md). Elke run maakt eigen meldingen.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let melding = '';
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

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

const verslag = (a: string) => ({
  onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    herkomst: 'gesprek',
  })),
});

/** Het `bijgewerkt` van het concept zoals de consulent het nu ziet (besluit B5, #257); null zonder concept. */
async function gezien(id: string = melding): Promise<string | null> {
  const rij = await databases
    .voor(vlietdorp)
    .selectFrom('verslagconcept')
    .innerJoin('verslag', 'verslag.id', 'verslagconcept.verslag')
    .select('verslagconcept.bijgewerkt')
    .where('verslag.melding', '=', id)
    .executeTakeFirst();
  return rij === undefined ? null : new Date(rij.bijgewerkt).toISOString();
}

/** De onderwerpen voor verwerken, met het concept zoals de consulent het zag. */
const teVerwerken = async (a: string, id: string = melding) => ({ ...verslag(a), bijgewerkt: await gezien(id) });

/** Wijst de melding als beheerrol toe, zoals herverdelen of overdragen het doet (ADR-0027). */
async function wijsToe(consulent: string, id: string = melding): Promise<void> {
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
      .set({ toegewezen_aan: sub(consulent) })
      .where('id', '=', id)
      .execute();
  } finally {
    await vd.destroy();
  }
}

type Detail = {
  taken: { soort: string; status: string; eigenaar: string | null }[];
  onderzoek: { uitgevoerdOp: string };
};
type Concept = {
  versies: { versie: number; status: string; correctieverzoeken: { id: string; status: string; tekst: string }[] }[];
};

const correcties = () => `/portaal/meldingen/${melding}/verslag/correcties`;
const afhandelen = (cv: string, hoe: 'verwerken' | 'niet-overnemen') =>
  `/meldingen/${melding}/verslag/correcties/${cv}/${hoe}`;
const correctieIds: string[] = [];
let eersteVerstrekking = '';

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

  const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
    hulpvraag: 'Synthetische hulpvraag voor de correctie',
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(gemeld.status).toBe(201);
  melding = ((await gemeld.json()) as { id: string }).id;
  await wijsToe('fatima');
  expect(
    (await vraag('PUT', `/meldingen/${melding}/verslag`, 'fatima', { ...verslag('woont alleen'), conceptversie: null }))
      .status,
  ).toBe(200);
  const verstrekt = await vraag('POST', `/meldingen/${melding}/verslag/verstrekken`, 'fatima', {
    bijgewerkt: await gezien(),
  });
  expect(verstrekt.status).toBe(200);
  eersteVerstrekking = ((await verstrekt.json()) as { verstrektOp: string }).verstrektOp;
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

describe('correctie vragen (R-017, GC-058)', () => {
  it('zonder token 401; een consulent 403; Marieke is niet de cliënt: 404; een lege tekst 422', async () => {
    expect((await vraag('POST', correcties(), undefined, { tekst: 'x' })).status).toBe(401);
    expect((await vraag('POST', correcties(), 'fatima', { tekst: 'x' })).status).toBe(403);
    expect((await vraag('POST', correcties(), 'marieke', { tekst: 'x' })).status).toBe(404);
    expect((await vraag('POST', correcties(), 'kees', { tekst: ' ' })).status).toBe(422);
  });

  it('Kees vraagt een correctie: 201; de taak ligt bij fatima en gaat mee naar daan', async () => {
    // GC-207 (ADR-0046): vijf keer tegelijk dezelfde inzending is één verzoek met één taak; hieronder staat er ook maar één.
    const body = { tekst: 'Ik woon niet alleen, ik woon samen.', inzending: randomUUID() };
    const antwoorden = await Promise.all(Array.from({ length: 5 }, () => vraag('POST', correcties(), 'kees', body)));
    expect(new Set(await Promise.all(antwoorden.slice(1).map((a) => a.text()))).size).toBe(1);
    expect((await vraag('POST', correcties(), 'kees', { ...body, tekst: 'Iets anders.' })).status).toBe(409);
    const db = databases.voor(vlietdorp);
    const verzoeken = await db
      .selectFrom('correctieverzoek')
      .select('id')
      .where('inzending', '=', body.inzending)
      .execute();
    expect(verzoeken).toHaveLength(1);
    const taken = db
      .selectFrom('taak')
      .select('id')
      .where('correctieverzoek', '=', verzoeken[0]?.id ?? '');
    expect(await taken.execute()).toHaveLength(1);
    const antwoord = antwoorden[0] as Response;
    expect(antwoord.status).toBe(201);
    const gevraagd = (await antwoord.json()) as { correctieverzoek: string; status: string; versie: number };
    expect(gevraagd).toMatchObject({ status: 'open', versie: 1 });
    correctieIds.push(gevraagd.correctieverzoek);

    const bijFatima = (await (await vraag('GET', `/meldingen/${melding}`, 'fatima')).json()) as Detail;
    expect(bijFatima.taken).toEqual([
      expect.objectContaining({ soort: 'correctieverzoek', status: 'open', eigenaar: sub('fatima') }),
    ]);

    await wijsToe('daan');
    const bijDaan = (await (await vraag('GET', `/meldingen/${melding}`, 'daan')).json()) as Detail;
    expect(bijDaan.taken).toEqual([expect.objectContaining({ status: 'open', eigenaar: sub('daan') })]);
    await wijsToe('fatima');
  });
});

describe('verwerken (R-017, GC-059)', () => {
  it('zonder token 401; een inwoner 403; zonder toewijzing 404; een consulent van een andere gemeente 404', async () => {
    const cv = correctieIds[0] ?? '';
    const body = await teVerwerken('woont samen');
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), undefined, body)).status).toBe(401);
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'kees', body)).status).toBe(403);
    // Een kale 404, zonder reden (ADR-0028, aanvulling 2026-11-14), ook met een verslag dat zelf 422 zou geven.
    for (const consulent of ['daan', 'iris']) {
      const antwoord = await vraag('POST', afhandelen(cv, 'verwerken'), consulent, {
        onderwerpen: [],
        bijgewerkt: body.bijgewerkt,
      });
      expect(antwoord.status).toBe(404);
      expect(await antwoord.json()).toEqual({ message: 'Not Found', statusCode: 404 });
    }
  });

  it('een invoerfout: 422 met de reden, en bij een leeg onderwerp de lege letters; één auditregel per keer', async () => {
    const cv = correctieIds[0] ?? '';
    const geweigerd = async () =>
      (
        await databases
          .voor(vlietdorp)
          .selectFrom('audit')
          .innerJoin('verslag', 'verslag.id', 'audit.object_id')
          .select('audit.handeling')
          .where('verslag.melding', '=', melding)
          .where('audit.handeling', '=', 'corrigeren geweigerd')
          .execute()
      ).length;
    const voor = await geweigerd();
    const vierTweeTwee = (message: string, veld: object) => ({
      message: `Ongeldige invoer: ${message}`,
      error: 'Unprocessable Entity',
      statusCode: 422,
      ...veld,
    });

    const onvolledig = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', {
      onderwerpen: [{ letter: 'a', inhoud: 'woont samen' }],
      bijgewerkt: await gezien(),
    });
    const ongeldig = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', {
      onderwerpen: [{ letter: 'h', inhoud: 'Synthetisch' }],
      bijgewerkt: await gezien(),
    });
    // ADR-0028, aanvulling 2026-12-04: het onderwerp dat niet klopt als veld.
    const zonderReden = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', {
      onderwerpen: [{ letter: 'f', nietVanToepassing: { reden: ' ' } }],
      bijgewerkt: await gezien(),
    });

    expect([onvolledig.status, ongeldig.status, zonderReden.status]).toEqual([422, 422, 422]);
    expect(await onvolledig.json()).toEqual(
      vierTweeTwee('onderwerp b, c, d, e, f, g leeg', {
        reden: 'leeg onderwerp',
        leeg: ['b', 'c', 'd', 'e', 'f', 'g'],
      }),
    );
    expect(await ongeldig.json()).toEqual(vierTweeTwee('onbekend onderwerp h', { reden: 'ongeldig onderwerp' }));
    expect(await zonderReden.json()).toEqual(
      vierTweeTwee('onderwerp f: reden ontbreekt', { reden: 'ongeldig onderwerp', onderwerp: 'f' }),
    );
    expect((await geweigerd()) - voor).toBe(3);
  });

  it('het concept is intussen opgeslagen (ander tabblad): 409 concept veranderd, een auditregel, niets verwerkt (B5)', async () => {
    const cv = correctieIds[0] ?? '';
    const zag = await teVerwerken('woont samen');
    // Een ander tabblad slaat het concept op; de inhoud blijft die van versie 1.
    expect(
      (await vraag('PUT', `/meldingen/${melding}/verslag`, 'fatima', { ...verslag('woont alleen'), conceptversie: 1 }))
        .status,
    ).toBe(200);
    const versies = async () =>
      (await databases.voor(vlietdorp).selectFrom('verslagversie').select('versie').execute()).length;
    const voor = await versies();

    const antwoord = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', zag);

    expect(antwoord.status).toBe(409);
    expect(await antwoord.json()).toEqual({
      message: 'Het concept is intussen opgeslagen',
      error: 'Conflict',
      statusCode: 409,
      reden: 'concept veranderd',
    });
    expect(await versies()).toBe(voor);
    // Zonder `bijgewerkt` neemt de API het verzoek niet aan.
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', verslag('woont samen'))).status).toBe(400);
  });

  it('zonder wijziging 422; met de wijziging 200 en versie 2; een tweede keer 409', async () => {
    const cv = correctieIds[0] ?? '';
    const zonderWijziging = await vraag(
      'POST',
      afhandelen(cv, 'verwerken'),
      'fatima',
      await teVerwerken('woont alleen'),
    );
    expect(zonderWijziging.status).toBe(422);
    expect(await zonderWijziging.json()).toEqual({
      message: 'Ongeldige invoer: het verslag verandert niet; neem de correctie dan niet over, met uitleg',
      error: 'Unprocessable Entity',
      statusCode: 422,
      reden: 'geen wijziging',
    });

    const antwoord = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', await teVerwerken('woont samen'));
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ versie: 2, status: 'verwerkt', correctieverzoek: cv });
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', await teVerwerken('woont samen'))).status).toBe(
      409,
    );

    const concept = (await (await vraag('GET', `/meldingen/${melding}/verslag`, 'fatima')).json()) as Concept;
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([
      [1, 'vervangen'],
      [2, 'verstrekt'],
    ]);
    expect(concept.versies[0]?.correctieverzoeken.map((c) => c.status)).toEqual(['verwerkt']);
    const detail = (await (await vraag('GET', `/meldingen/${melding}`, 'fatima')).json()) as Detail;
    expect(detail.onderzoek.uitgevoerdOp).toBe(eersteVerstrekking);
    expect(detail.taken.map((t) => [t.status, t.eigenaar])).toEqual([['afgehandeld', sub('fatima')]]);

    const portaal = (await (await vraag('GET', `/portaal/meldingen/${melding}/verslag`, 'kees')).json()) as {
      versie: number;
      onderwerpen: { letter: string; inhoud: string }[];
    };
    expect(portaal.versie).toBe(2);
    expect(portaal.onderwerpen.find((o) => o.letter === 'a')?.inhoud).toBe('woont samen');
  });

  it('Kees las versie 1 en reageert terwijl versie 2 er is: 409 met de reden, niets vastgelegd (GC-209, AUD-025)', async () => {
    const reactie = `/portaal/meldingen/${melding}/verslag/reactie`;
    for (const [pad, body] of [
      [reactie, { versie: 1, verslag: 'klopt' }],
      [correcties(), { versie: 1, tekst: 'Synthetisch' }],
    ] as const) {
      const antwoord = await vraag('POST', pad, 'kees', body);
      expect(antwoord.status).toBe(409);
      expect(await antwoord.json()).toMatchObject({ reden: 'verslag veranderd' });
    }
    const db = databases.voor(vlietdorp);
    const bij = (tabel: 'reactie' | 'correctieverzoek') =>
      db
        .selectFrom(tabel)
        .innerJoin('verslag', 'verslag.id', `${tabel}.verslag`)
        .select(`${tabel}.versie`)
        .where('verslag.melding', '=', melding)
        .execute();
    expect(await bij('reactie')).toEqual([]);
    expect(await bij('correctieverzoek')).toEqual([{ versie: 1 }]);

    expect((await vraag('POST', reactie, 'kees', { versie: 0, verslag: 'klopt' })).status).toBe(400);
    expect(await (await vraag('POST', reactie, 'kees', { versie: 2, verslag: 'klopt' })).json()).toMatchObject({
      versie: 2,
    });
  });

  it('V-KG6: na verwerken een tweede bericht bij versie 2; het bericht over versie 1 noemt de nieuwere versie', async () => {
    const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as {
      id: string;
      melding: string | null;
      soort: string;
    }[];
    const berichten = lijst.filter((b) => b.melding === melding && b.soort === 'verslag');
    expect(berichten).toHaveLength(2);

    const geopend = await Promise.all(
      berichten.map(
        async (b) =>
          (await (await vraag('GET', `/portaal/berichten/${b.id}`, 'kees')).json()) as {
            inhoud: { versie: number };
            nieuwereVersie: boolean;
          },
      ),
    );
    expect(geopend.map((b) => [b.inhoud.versie, b.nieuwereVersie]).sort()).toEqual([
      [1, true],
      [2, false],
    ]);
  });
});

describe('de verschillen tussen versies (R-017, #273)', () => {
  const verschillen = (versie: string) => `/meldingen/${melding}/verslag/versies/${versie}/verschillen`;
  /** De auditregels van deze actor op de melding en het verslag ervan, met handeling en doel. */
  const auditVan = async (gemeente: GemeenteId, actor: string) =>
    databases
      .voor(gemeente)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('actor', '=', actor)
      .where('object_id', 'in', [
        melding,
        ...(
          await databases.voor(vlietdorp).selectFrom('verslag').select('id').where('melding', '=', melding).execute()
        ).map((v) => v.id),
      ])
      .orderBy('id')
      .execute();

  it('fatima: versie 2 tegen versie 1, alleen onderwerp a veranderd; één auditregel raadplegen met doel onderzoek', async () => {
    const voor = (await auditVan(vlietdorp, sub('fatima'))).length;

    const antwoord = await vraag('GET', verschillen('2'), 'fatima');

    expect(antwoord.status).toBe(200);
    const lichaam = (await antwoord.json()) as {
      versie: number;
      vorigeVersie: number;
      onderwerpen: { letter: string; stand: string; vorige?: { inhoud: string }; nieuwe?: { inhoud: string } }[];
    };
    expect([lichaam.versie, lichaam.vorigeVersie]).toEqual([2, 1]);
    expect(lichaam.onderwerpen.filter((o) => o.stand === 'gewijzigd').map((o) => o.letter)).toEqual(['a']);
    expect(lichaam.onderwerpen[0]).toMatchObject({
      vorige: { inhoud: 'woont alleen' },
      nieuwe: { inhoud: 'woont samen' },
    });
    expect((await auditVan(vlietdorp, sub('fatima'))).slice(voor)).toEqual([
      { handeling: 'raadplegen', objecttype: 'verslag', doel: 'onderzoek' },
    ]);
  });

  it('zonder token 401; een inwoner 403; zonder toewijzing 404; een andere gemeente 404; versie 1 404; geen getal 400', async () => {
    const daanVoor = (await auditVan(vlietdorp, sub('daan'))).length;
    const irisVoor = (await auditVan(heuvelstad, sub('iris'))).length;

    expect((await vraag('GET', verschillen('2'))).status).toBe(401);
    expect((await vraag('GET', verschillen('2'), 'kees')).status).toBe(403);
    const zonderToewijzing = await vraag('GET', verschillen('2'), 'daan');
    expect(zonderToewijzing.status).toBe(404);
    expect(await zonderToewijzing.json()).toEqual({ message: 'Not Found', statusCode: 404 });
    expect((await vraag('GET', verschillen('2'), 'iris')).status).toBe(404);
    expect((await vraag('GET', verschillen('1'), 'fatima')).status).toBe(404);
    expect((await vraag('GET', verschillen('twee'), 'fatima')).status).toBe(400);

    expect((await auditVan(vlietdorp, sub('daan'))).slice(daanVoor)).toEqual([
      { handeling: 'raadplegen geweigerd', objecttype: 'melding', doel: 'onderzoek' },
    ]);
    // Iris is van Heuvelstad: de weigering staat in Heuvelstad, niets van haar in Vlietdorp.
    expect((await auditVan(heuvelstad, sub('iris'))).slice(irisVoor)).toEqual([
      { handeling: 'raadplegen geweigerd', objecttype: 'melding', doel: 'onderzoek' },
    ]);
    expect(await auditVan(vlietdorp, sub('iris'))).toEqual([]);
  });
});

describe('niet overnemen en inzien (R-017, GC-060, GC-061)', () => {
  it('Kees vraagt opnieuw; zonder uitleg 422; met uitleg 200; Kees ziet de uitleg, met een auditregel', async () => {
    const gevraagd = await vraag('POST', correcties(), 'kees', {
      tekst: 'Die algemene voorziening past niet bij mij.',
    });
    expect(gevraagd.status).toBe(201);
    const cv = ((await gevraagd.json()) as { correctieverzoek: string; versie: number }).correctieverzoek;
    const uitleg = 'Synthetisch: een professionele afweging, geen feitelijke fout.';

    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg: '' })).status).toBe(422);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'daan', { uitleg })).status).toBe(404);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg })).status).toBe(200);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg })).status).toBe(409);

    const pad = `${correcties()}/${cv}`;
    expect((await vraag('GET', pad, 'marieke')).status).toBe(404);
    expect((await vraag('GET', pad, 'fatima')).status).toBe(403);
    expect((await vraag('GET', pad)).status).toBe(401);
    const antwoord = await vraag('GET', pad, 'kees');
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ id: cv, versie: 2, status: 'niet overgenomen', uitleg });

    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', '=', cv)
      .orderBy('tijdstip')
      .execute();
    expect(regels).toEqual([
      { handeling: 'correctie afhandelen geweigerd', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'correctie afhandelen', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'correctie afhandelen geweigerd', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'raadplegen geweigerd', objecttype: 'correctieverzoek', doel: 'eigen zaak volgen' },
      { handeling: 'raadplegen', objecttype: 'correctieverzoek', doel: 'eigen zaak volgen' },
    ]);
    expect(
      JSON.stringify(
        await databases.voor(vlietdorp).selectFrom('audit').selectAll().where('object_id', '=', cv).execute(),
      ),
    ).not.toContain('voorziening past');
  });
});

describe('een andere gemeente (iris en anita, Heuvelstad)', () => {
  /** De auditregels in een gemeente op de melding, het verslag of een correctieverzoek van deze run. */
  async function auditOp(gemeente: GemeenteId, ...ids: string[]) {
    const verslagen = await databases
      .voor(vlietdorp)
      .selectFrom('verslag')
      .select('id')
      .where('melding', '=', melding)
      .execute();
    return databases
      .voor(gemeente)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype', 'object_id', 'gemeente'])
      .where('object_id', 'in', [melding, ...verslagen.map((v) => v.id), ...ids])
      .orderBy('id')
      .execute();
  }
  const verzoekenBijDeMelding = () =>
    databases
      .voor(vlietdorp)
      .selectFrom('correctieverzoek')
      .innerJoin('verslag', 'verslag.id', 'correctieverzoek.verslag')
      .select(['correctieverzoek.id', 'correctieverzoek.versie'])
      .where('verslag.melding', '=', melding)
      .orderBy('correctieverzoek.id')
      .execute();
  let cv = '';

  beforeAll(async () => {
    const gevraagd = await vraag('POST', correcties(), 'kees', { tekst: 'Synthetisch: nog een correctie.' });
    expect(gevraagd.status).toBe(201);
    cv = ((await gevraagd.json()) as { correctieverzoek: string }).correctieverzoek;
  });

  it('anita vraagt een correctie bij het verslag van Kees: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = await auditOp(vlietdorp, cv);
    const verzoeken = await verzoekenBijDeMelding();

    expect((await vraag('POST', correcties(), 'anita', { tekst: 'Synthetisch: van anita.' })).status).toBe(404);

    expect((await auditOp(heuvelstad)).map((r) => [r.handeling, r.object_id, r.gemeente])).toContainEqual([
      'correctie vragen geweigerd',
      melding,
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp, cv)).toEqual(inVlietdorp);
    expect(await verzoekenBijDeMelding()).toEqual(verzoeken);
  });

  it('anita ziet het correctieverzoek van Kees niet: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = await auditOp(vlietdorp, cv);

    const antwoord = await vraag('GET', `${correcties()}/${cv}`, 'anita');

    expect(antwoord.status).toBe(404);
    expect(await antwoord.text()).not.toContain('nog een correctie');
    expect((await auditOp(heuvelstad)).map((r) => [r.handeling, r.object_id, r.gemeente])).toContainEqual([
      'raadplegen geweigerd',
      melding,
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp, cv)).toEqual(inVlietdorp);
  });

  it('iris neemt het verzoek niet over: 404, geweigerd in Heuvelstad, niets in Vlietdorp; het verzoek blijft open', async () => {
    const inVlietdorp = await auditOp(vlietdorp, cv);
    const uitleg = 'Synthetisch: uitleg van iris.';

    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'iris', { uitleg })).status).toBe(404);

    expect((await auditOp(heuvelstad, cv)).map((r) => [r.actor, r.handeling, r.object_id, r.gemeente])).toContainEqual([
      sub('iris'),
      'correctie afhandelen geweigerd',
      melding,
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp, cv)).toEqual(inVlietdorp);
    expect(
      await databases
        .voor(vlietdorp)
        .selectFrom('correctieafhandeling')
        .select('correctieverzoek')
        .where('correctieverzoek', '=', cv)
        .execute(),
    ).toEqual([]);
    const bijKees = await vraag('GET', `${correcties()}/${cv}`, 'kees');
    expect(await bijKees.json()).toMatchObject({ id: cv, status: 'open' });
  });

  it('niet overnemen zonder token 401; een inwoner 403', async () => {
    const uitleg = 'Synthetisch: uitleg.';
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), undefined, { uitleg })).status).toBe(401);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'kees', { uitleg })).status).toBe(403);
  });

  // Het verzoek van deze describe weer afgehandeld, zodat de melding niets open laat staan.
  afterAll(async () => {
    await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg: 'Synthetisch: opgeruimd.' });
  });
});

describe('een verzoek via een andere melding (S3 in het dreigingsmodel, ADR-0020)', () => {
  // Kees heeft twee meldingen, beide bij fatima en elk met een verstrekt verslag. Het verzoek hoort bij de
  // eerste; via de tweede bestaat het niet. Zo zijn cliënt en toewijzing goed en toetst alleen dit de koppeling.
  let andere = '';
  let cv = '';
  const tekst = 'Synthetisch: correctie bij de eerste melding.';
  const viaAndere = (hoe: 'verwerken' | 'niet-overnemen') => `/meldingen/${andere}/verslag/correcties/${cv}/${hoe}`;
  const auditOpAndere = () =>
    databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype', 'object_id'])
      .where('object_id', 'in', [andere, cv])
      .orderBy('id')
      .execute();
  const afhandelingen = () =>
    databases
      .voor(vlietdorp)
      .selectFrom('correctieafhandeling')
      .select('correctieverzoek')
      .where('correctieverzoek', '=', cv)
      .execute();

  beforeAll(async () => {
    const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
      hulpvraag: 'Synthetische hulpvraag voor een tweede melding',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
    expect(gemeld.status).toBe(201);
    andere = ((await gemeld.json()) as { id: string }).id;
    await wijsToe('fatima', andere);
    expect(
      (
        await vraag('PUT', `/meldingen/${andere}/verslag`, 'fatima', {
          ...verslag('woont alleen'),
          conceptversie: null,
        })
      ).status,
    ).toBe(200);
    expect(
      (await vraag('POST', `/meldingen/${andere}/verslag/verstrekken`, 'fatima', { bijgewerkt: await gezien(andere) }))
        .status,
    ).toBe(200);

    const gevraagd = await vraag('POST', correcties(), 'kees', { tekst });
    expect(gevraagd.status).toBe(201);
    cv = ((await gevraagd.json()) as { correctieverzoek: string }).correctieverzoek;
  });

  it('Kees ziet het verzoek niet via de andere melding: 404 zonder gegevens, raadplegen geweigerd op die melding', async () => {
    const antwoord = await vraag('GET', `/portaal/meldingen/${andere}/verslag/correcties/${cv}`, 'kees');

    expect(antwoord.status).toBe(404);
    expect(await antwoord.text()).not.toContain('eerste melding');
    // De actor van een inwoner is de persoon of de inlog (actorVanInwoner), niet het account.
    expect((await auditOpAndere()).map((r) => [r.handeling, r.objecttype, r.object_id])).toContainEqual([
      'raadplegen geweigerd',
      'melding',
      andere,
    ]);
  });

  it('fatima verwerkt het verzoek niet via de andere melding: 404, corrigeren geweigerd; geen nieuwe versie', async () => {
    const antwoord = await vraag(
      'POST',
      viaAndere('verwerken'),
      'fatima',
      await teVerwerken('woont samen via de andere', andere),
    );

    expect(antwoord.status).toBe(404);
    expect(await antwoord.text()).not.toContain('eerste melding');
    expect((await auditOpAndere()).map((r) => [r.actor, r.handeling, r.objecttype, r.object_id])).toContainEqual([
      sub('fatima'),
      'corrigeren geweigerd',
      'melding',
      andere,
    ]);
    expect(await afhandelingen()).toEqual([]);
    const versies = await databases
      .voor(vlietdorp)
      .selectFrom('verslagversie')
      .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
      .select('verslagversie.versie')
      .where('verslag.melding', '=', andere)
      .execute();
    expect(versies.map((v) => v.versie)).toEqual([1]);
  });

  it('fatima neemt het verzoek niet over via de andere melding: 404, geweigerd; het verzoek blijft open', async () => {
    const antwoord = await vraag('POST', viaAndere('niet-overnemen'), 'fatima', {
      uitleg: 'Synthetisch: via de andere.',
    });

    expect(antwoord.status).toBe(404);
    expect((await auditOpAndere()).map((r) => [r.actor, r.handeling, r.objecttype, r.object_id])).toContainEqual([
      sub('fatima'),
      'correctie afhandelen geweigerd',
      'melding',
      andere,
    ]);
    expect(await afhandelingen()).toEqual([]);
    const bijKees = await vraag('GET', `${correcties()}/${cv}`, 'kees');
    expect(await bijKees.json()).toMatchObject({ id: cv, status: 'open' });
  });

  // Het verzoek weer afgehandeld via de eigen melding, zodat niets open blijft staan.
  afterAll(async () => {
    await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg: 'Synthetisch: opgeruimd.' });
  });
});
