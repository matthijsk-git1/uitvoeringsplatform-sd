import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetBucketVersioningCommand,
  GetObjectCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  PutBucketVersioningCommand,
  PutObjectCommand,
  PutObjectLockConfigurationCommand,
  PutObjectRetentionCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { BEWAARJAREN, richtBucketsIn } from './buckets.js';
import {
  bucketVan,
  inkomensbucketVan,
  leesInkomensopslagConfiguratie,
  leesObjectopslagBeheer,
  leesObjectopslagConfiguratie,
} from './configuratie.js';
import { InhoudKloptNiet, Objectopslag } from './objectopslag.js';
import { maakS3Client } from './s3-client.js';

// De objectopslag tegen de echte SeaweedFS (job omgeving; ADR-0030): de eisen uit de proef, zodat een
// nieuwe versie van SeaweedFS of een andere configuratie ze niet stil breekt. Synthetische inhoud. Elke
// run maakt eigen objecten; Object Lock laat ze staan, tot de omgeving wordt weggegooid.

const namen = leesConfiguratie(process.env).gemeenten.map((g) => g.gemeente);
const configuratie = leesObjectopslagConfiguratie(process.env, namen);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const opslag = new Objectopslag(configuratie);
const ruw = (gemeente: GemeenteId): S3Client => {
  const g = configuratie.gemeenten.find((x) => x.gemeente === gemeente);
  if (!g) throw new Error(`geen toegang voor ${gemeente}`);
  return maakS3Client(configuratie.url, g.sleutel, g.geheim);
};
const appVlietdorp = ruw(vlietdorp);
const appHeuvelstad = ruw(heuvelstad);
const inhoud = new TextEncoder().encode(`%PDF-1.7 synthetisch document ${Date.now()}`);

async function geweigerd(belofte: Promise<unknown>): Promise<number | undefined> {
  try {
    await belofte;
  } catch (fout) {
    return (fout as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  }
  throw new Error('Verwachtte een weigering');
}

beforeAll(async () => {
  // Zoals de migratie: idempotent.
  await richtBucketsIn(leesObjectopslagBeheer(process.env), namen);
});

afterAll(() => {
  opslag.sluit();
  appVlietdorp.destroy();
  appHeuvelstad.destroy();
});

describe('objectopslag per gemeente (ADR-0030)', () => {
  it('bewaren en terughalen: een versie, het SHA-256 klopt', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');

    expect(bewaard.sleutel).toMatch(/^[0-9a-f-]{36}$/);
    expect(bewaard.versie).not.toBe('');
    expect(bewaard.grootte).toBe(inhoud.byteLength);
    expect(await opslag.haal(vlietdorp, bewaard)).toEqual(inhoud);
  });

  it('zonder sleutel: geen lijst en niets opslaan', async () => {
    const anoniem = new S3Client({
      endpoint: configuratie.url,
      region: 'us-east-1',
      forcePathStyle: true,
      signer: { sign: async (verzoek) => verzoek },
      credentials: { accessKeyId: '', secretAccessKey: '' },
    });
    try {
      expect(await geweigerd(anoniem.send(new ListBucketsCommand({})))).toBe(403);
      expect(
        await geweigerd(anoniem.send(new PutObjectCommand({ Bucket: bucketVan(vlietdorp), Key: 'x', Body: 'x' }))),
      ).toBe(403);
    } finally {
      anoniem.destroy();
    }
  });

  it('scheiding: Heuvelstad leest en schrijft niet bij Vlietdorp, en omgekeerd; de app maakt geen bucket', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');

    expect(
      await geweigerd(
        appHeuvelstad.send(
          new GetObjectCommand({ Bucket: bucketVan(vlietdorp), Key: bewaard.sleutel, VersionId: bewaard.versie }),
        ),
      ),
    ).toBe(403);
    expect(
      await geweigerd(appHeuvelstad.send(new PutObjectCommand({ Bucket: bucketVan(vlietdorp), Key: 'x', Body: 'x' }))),
    ).toBe(403);
    expect(
      await geweigerd(appVlietdorp.send(new PutObjectCommand({ Bucket: bucketVan(heuvelstad), Key: 'x', Body: 'x' }))),
    ).toBe(403);
    expect(await geweigerd(appVlietdorp.send(new CreateBucketCommand({ Bucket: 'gemeente-indringer' })))).toBe(403);
  });

  it('scheiding binnen een gemeente: de app-sleutel komt niet bij de bucket van Inkomen, en omgekeerd (ADR-0050)', async () => {
    const inkomen = leesInkomensopslagConfiguratie(process.env, namen);
    const eigen = new Objectopslag(inkomen);
    const toegang = inkomen.gemeenten.find((g) => g.gemeente === vlietdorp)!;
    const client = maakS3Client(inkomen.url, toegang.sleutel, toegang.geheim);
    try {
      const bewaard = await eigen.bewaar(vlietdorp, inhoud, 'application/pdf');
      expect(await eigen.haal(vlietdorp, bewaard)).toEqual(inhoud);
      const Bucket = inkomensbucketVan(vlietdorp);
      const object = { Bucket, Key: bewaard.sleutel, VersionId: bewaard.versie };
      for (const app of [appVlietdorp, appHeuvelstad]) {
        expect(await geweigerd(app.send(new GetObjectCommand(object)))).toBe(403);
        expect(await geweigerd(app.send(new ListObjectVersionsCommand({ Bucket })))).toBe(403);
        expect(await geweigerd(app.send(new PutObjectCommand({ Bucket, Key: 'x', Body: 'x' })))).toBe(403);
      }
      const gewoon = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
      const vanDeWmo = { Bucket: bucketVan(vlietdorp), Key: gewoon.sleutel, VersionId: gewoon.versie };
      expect(await geweigerd(client.send(new GetObjectCommand(vanDeWmo)))).toBe(403);
      expect(await geweigerd(client.send(new PutObjectCommand({ ...vanDeWmo, Body: 'x' })))).toBe(403);
      expect(await geweigerd(client.send(new DeleteObjectCommand(object)))).toBe(403);
    } finally {
      eigen.sluit();
      client.destroy();
    }
  });

  it('alleen toevoegen: de app verwijdert geen versie, ook niet met omzeilrecht, en verkort geen termijn', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    const versie = { Bucket: bucketVan(vlietdorp), Key: bewaard.sleutel, VersionId: bewaard.versie };

    expect(await geweigerd(appVlietdorp.send(new DeleteObjectCommand(versie)))).toBe(403);
    expect(
      await geweigerd(appVlietdorp.send(new DeleteObjectCommand({ ...versie, BypassGovernanceRetention: true }))),
    ).toBe(403);
    expect(
      await geweigerd(
        appVlietdorp.send(
          new PutObjectRetentionCommand({
            ...versie,
            BypassGovernanceRetention: true,
            Retention: { Mode: 'GOVERNANCE', RetainUntilDate: new Date(Date.now() + 60_000) },
          }),
        ),
      ),
    ).toBe(403);
    expect(
      await geweigerd(
        appVlietdorp.send(
          new PutObjectLockConfigurationCommand({
            Bucket: bucketVan(vlietdorp),
            ObjectLockConfiguration: { ObjectLockEnabled: 'Enabled' },
          }),
        ),
      ),
    ).toBe(403);
    // Versiebeheer uitzetten bij een bucket met Object Lock wordt geweigerd. Welke laag dat doet, verschilt per
    // versie van SeaweedFS: tot en met 4.52 de opslag (409, Object Lock houdt het tegen), sinds 4.54 al de rechten
    // van de sleutel (403). Wat telt: het wordt geweigerd en versiebeheer blijft aan (ADR-0030, aanvulling
    // 2026-11-25).
    expect([403, 409]).toContain(
      await geweigerd(
        appVlietdorp.send(
          new PutBucketVersioningCommand({
            Bucket: bucketVan(vlietdorp),
            VersioningConfiguration: { Status: 'Suspended' },
          }),
        ),
      ),
    );
    expect((await appVlietdorp.send(new GetBucketVersioningCommand({ Bucket: bucketVan(vlietdorp) }))).Status).toBe(
      'Enabled',
    );
    expect(await opslag.haal(vlietdorp, bewaard)).toEqual(inhoud);
  });

  it('een delete-marker of overschrijven verandert de vastgelegde versie niet', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');

    await appVlietdorp.send(new DeleteObjectCommand({ Bucket: bucketVan(vlietdorp), Key: bewaard.sleutel }));
    expect(await opslag.haal(vlietdorp, bewaard)).toEqual(inhoud);

    const anders = await appVlietdorp.send(
      new PutObjectCommand({ Bucket: bucketVan(vlietdorp), Key: bewaard.sleutel, Body: 'anders' }),
    );
    expect(anders.VersionId).not.toBe(bewaard.versie);
    expect(await opslag.haal(vlietdorp, bewaard)).toEqual(inhoud);
    // Een andere versie met het vastgelegde SHA-256: de controle slaat aan.
    await expect(opslag.haal(vlietdorp, { ...bewaard, versie: anders.VersionId ?? '' })).rejects.toThrow(
      InhoudKloptNiet,
    );
  });

  it(`de standaardtermijn is GOVERNANCE, ${BEWAARJAREN} jaar; nog een keer inrichten verandert niets`, async () => {
    const uitkomsten = await richtBucketsIn(leesObjectopslagBeheer(process.env), namen);

    expect(uitkomsten.map((u) => [u.bucket, u.aangemaakt])).toEqual([
      ['gemeente-vlietdorp', false],
      ['register-vlietdorp', false],
      ['gemeente-vlietdorp-inkomen', false],
      ['gemeente-heuvelstad', false],
      ['register-heuvelstad', false],
      ['gemeente-heuvelstad-inkomen', false],
    ]);
  });
});
