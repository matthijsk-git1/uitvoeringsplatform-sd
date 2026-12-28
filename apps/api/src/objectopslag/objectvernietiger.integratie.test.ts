import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { richtBucketsIn } from './buckets.js';
import { bucketVan, leesObjectopslagBeheer, leesObjectopslagConfiguratie } from './configuratie.js';
import { Objectopslag } from './objectopslag.js';
import { Objectvernietiger } from './objectvernietiger.js';
import { maakS3Client } from './s3-client.js';

// Vernietigen in de echte SeaweedFS (job omgeving; R-036, ADR-0030 aanvulling 2026-12-21): elke versie en elke
// delete-marker van één object gaat weg, ondanks de GOVERNANCE-lock, en verder niets. Synthetische inhoud; elke run
// maakt eigen objecten.

const namen = leesConfiguratie(process.env).gemeenten.map((g) => g.gemeente);
const configuratie = leesObjectopslagConfiguratie(process.env, namen);
const beheer = leesObjectopslagBeheer(process.env);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const opslag = new Objectopslag(configuratie);
const vernietiger = new Objectvernietiger(beheer, vlietdorp);
const alsBeheer: S3Client = maakS3Client(beheer.url, beheer.sleutel, beheer.geheim);
const appVlietdorp: S3Client = (() => {
  const g = configuratie.gemeenten.find((x) => x.gemeente === vlietdorp);
  if (!g) throw new Error('geen toegang voor vlietdorp');
  return maakS3Client(configuratie.url, g.sleutel, g.geheim);
})();
const inhoud = new TextEncoder().encode(`%PDF-1.7 synthetisch document om te vernietigen ${Date.now()}`);

/** Het aantal versies en delete-markers met precies deze sleutel. */
async function versiesVan(gemeente: GemeenteId, sleutel: string): Promise<number> {
  const uit = await alsBeheer.send(new ListObjectVersionsCommand({ Bucket: bucketVan(gemeente), Prefix: sleutel }));
  return [...(uit.Versions ?? []), ...(uit.DeleteMarkers ?? [])].filter((v) => v.Key === sleutel).length;
}

async function status(belofte: Promise<unknown>): Promise<number | undefined> {
  try {
    await belofte;
    return 200;
  } catch (fout) {
    return (fout as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  }
}

beforeAll(async () => {
  await richtBucketsIn(beheer, namen);
});

afterAll(() => {
  opslag.sluit();
  vernietiger.sluit();
  alsBeheer.destroy();
  appVlietdorp.destroy();
});

describe('vernietigen in de objectopslag (R-036, ADR-0030)', () => {
  it('één versie onder de lock: weg, en niet meer op te halen', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    expect(await versiesVan(vlietdorp, bewaard.sleutel)).toBe(1);

    expect(await vernietiger.verwijderAlleVersies(vlietdorp, bewaard.sleutel)).toBe(1);

    expect(await versiesVan(vlietdorp, bewaard.sleutel)).toBe(0);
    await expect(opslag.haal(vlietdorp, bewaard)).rejects.toThrow();
    expect(
      await status(
        alsBeheer.send(
          new GetObjectCommand({ Bucket: bucketVan(vlietdorp), Key: bewaard.sleutel, VersionId: bewaard.versie }),
        ),
      ),
    ).not.toBe(200);
  });

  it('alle versies en de delete-marker: een overschreven en "verwijderd" object gaat helemaal weg', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    const bucket = bucketVan(vlietdorp);
    await appVlietdorp.send(new PutObjectCommand({ Bucket: bucket, Key: bewaard.sleutel, Body: 'tweede versie' }));
    await appVlietdorp.send(new DeleteObjectCommand({ Bucket: bucket, Key: bewaard.sleutel }));
    expect(await versiesVan(vlietdorp, bewaard.sleutel)).toBe(3);

    expect(await vernietiger.verwijderAlleVersies(vlietdorp, bewaard.sleutel)).toBe(3);

    expect(await versiesVan(vlietdorp, bewaard.sleutel)).toBe(0);
    await expect(opslag.haal(vlietdorp, bewaard)).rejects.toThrow();
  });

  it('alleen dit object: een ander object, ook met een sleutel die ermee begint, blijft staan', async () => {
    const weg = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    const blijft = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    const buur = `${weg.sleutel}-buur`;
    await appVlietdorp.send(new PutObjectCommand({ Bucket: bucketVan(vlietdorp), Key: buur, Body: 'buur' }));

    await vernietiger.verwijderAlleVersies(vlietdorp, weg.sleutel);

    expect(await opslag.haal(vlietdorp, blijft)).toEqual(inhoud);
    expect(await versiesVan(vlietdorp, buur)).toBe(1);
  });

  it('een object dat er niet (meer) is: nul, zonder fout, ook een tweede keer', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    await vernietiger.verwijderAlleVersies(vlietdorp, bewaard.sleutel);

    expect(await vernietiger.verwijderAlleVersies(vlietdorp, bewaard.sleutel)).toBe(0);
    expect(await vernietiger.verwijderAlleVersies(vlietdorp, '00000000-0000-4000-8000-000000000000')).toBe(0);
  });

  it('een andere gemeente en een lege sleutel worden geweigerd vóór er iets naar de opslag gaat', async () => {
    const elders = await opslag.bewaar(heuvelstad, inhoud, 'application/pdf');

    await expect(vernietiger.verwijderAlleVersies(heuvelstad, elders.sleutel)).rejects.toThrow(/Geen objectopslag/);
    await expect(vernietiger.verwijderAlleVersies(vlietdorp, ' ')).rejects.toThrow(/lege objectsleutel/);
    // Dezelfde sleutel in de bucket van Vlietdorp vernietigen raakt het object van Heuvelstad niet.
    expect(await vernietiger.verwijderAlleVersies(vlietdorp, elders.sleutel)).toBe(0);
    expect(await opslag.haal(heuvelstad, elders)).toEqual(inhoud);
  });

  it('de app-sleutel kan dit niet: zonder beheer blijft elke versie staan', async () => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud, 'application/pdf');
    const g = configuratie.gemeenten.find((x) => x.gemeente === vlietdorp);
    if (!g) throw new Error('geen toegang voor vlietdorp');
    const alsApp = new Objectvernietiger(
      { url: configuratie.url, sleutel: g.sleutel as 'beheer', geheim: g.geheim },
      vlietdorp,
    );
    try {
      await expect(alsApp.verwijderAlleVersies(vlietdorp, bewaard.sleutel)).rejects.toThrow();
    } finally {
      alsApp.sluit();
    }
    expect(await opslag.haal(vlietdorp, bewaard)).toEqual(inhoud);
  });
});
