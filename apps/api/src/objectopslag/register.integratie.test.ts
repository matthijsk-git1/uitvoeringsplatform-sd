import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ObjectRegisteropslag } from '../archief/adapters/objectopslag/registeropslag.js';
import type { Vernietigingsregister } from '../archief/application/vernietigingsregister.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { richtBucketsIn } from './buckets.js';
import {
  bucketVan,
  leesObjectopslagBeheer,
  leesObjectopslagConfiguratie,
  leesObjectopslagRegister,
  registerbucketVan,
} from './configuratie.js';
import { maakS3Client } from './s3-client.js';

// Het vernietigingsregister tegen de echte SeaweedFS (job omgeving; ADR-0041, aanvulling 2026-12-24; AUD-038): wie erbij kan.
// Het register van Heuvelstad, want geen andere test in deze omgeving vernietigt daar met het beheercommando.

const namen = leesConfiguratie(process.env).gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const beheer = leesObjectopslagBeheer(process.env);
const lezer = leesObjectopslagRegister(process.env);
const schrijft = new ObjectRegisteropslag(beheer, heuvelstad);
const leest = new ObjectRegisteropslag(lezer, heuvelstad);
const ruweLezer = maakS3Client(lezer.url, lezer.sleutel, lezer.geheim);
const { url, gemeenten } = leesObjectopslagConfiguratie(process.env, namen);
const apps: S3Client[] = gemeenten.map((g) => maakS3Client(url, g.sleutel, g.geheim));

const SLEUTEL = 'vernietigingsregister.json';
const register: Vernietigingsregister = {
  gemeente: heuvelstad,
  geschrevenOp: '2042-02-18T10:00:00+01:00',
  volledig: true,
  verklaringen: [],
  objecten: [],
};

async function geweigerd(belofte: Promise<unknown>): Promise<number | undefined> {
  try {
    await belofte;
  } catch (fout) {
    return (fout as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  }
  throw new Error('Verwachtte een weigering');
}

beforeAll(async () => {
  await richtBucketsIn(beheer, namen);
});

afterAll(() => {
  schrijft.sluit();
  leest.sluit();
  ruweLezer.destroy();
  for (const app of apps) app.destroy();
});

describe('het vernietigingsregister in de objectopslag (AUD-038)', () => {
  it('beheer schrijft en de sleutel register leest het laatste terug', async () => {
    await schrijft.schrijf({ ...register, volledig: false });
    await schrijft.schrijf(register);

    expect(await leest.lees(heuvelstad)).toEqual(register);
  });

  it('geen enkele app-sleutel leest of schrijft een register', async () => {
    await schrijft.schrijf(register);
    for (const app of apps) {
      const Bucket = registerbucketVan(heuvelstad);
      expect(await geweigerd(app.send(new GetObjectCommand({ Bucket, Key: SLEUTEL })))).toBe(403);
      expect(await geweigerd(app.send(new PutObjectCommand({ Bucket, Key: SLEUTEL, Body: '{}' })))).toBe(403);
    }
  });

  it('de sleutel register schrijft niet, en leest geen documenten', async () => {
    const naarRegister = new PutObjectCommand({ Bucket: registerbucketVan(heuvelstad), Key: SLEUTEL, Body: '{}' });

    expect(await geweigerd(ruweLezer.send(naarRegister))).toBe(403);
    expect(await geweigerd(ruweLezer.send(new GetObjectCommand({ Bucket: bucketVan(vlietdorp), Key: 'x' })))).toBe(403);
  });

  it('gebonden aan één gemeente', async () => {
    await expect(leest.lees(vlietdorp)).rejects.toThrow('Geen vernietigingsregister voor gemeente vlietdorp');
  });
});
