import {
  CreateBucketCommand,
  GetBucketVersioningCommand,
  GetObjectLockConfigurationCommand,
  HeadBucketCommand,
  PutObjectLockConfigurationCommand,
} from '@aws-sdk/client-s3';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { bucketVan, inkomensbucketVan, type ObjectopslagBeheer, registerbucketVan } from './configuratie.js';
import { maakS3Client } from './s3-client.js';

// Per gemeente een bucket met versiebeheer en Object Lock (ADR-0030), aangemaakt door de migratie met de
// sleutel beheer, zoals de databases door de beheerrol (ADR-0012). Elke versie krijgt standaard een
// GOVERNANCE-lock: de app kan hem niet verwijderen; alleen beheer kan dat, met omzeilrecht, voor
// vernietigen volgens de bewaartermijn (`objectvernietiger.ts`, R-036).
// [P] Vijftien jaar, naar de bewaartermijn van het dossier (B-001 art. 5.3.4: vijftien jaar na de laatste
// wijziging; de lock telt vanaf het opslaan, dus nooit langer dan de wet vraagt). [Q] in ADR-0030.
// Daarnaast per gemeente een bucket voor het vernietigingsregister (ADR-0041, aanvulling 2026-12-24), met hetzelfde
// versiebeheer en dezelfde lock, en een bucket voor de documenten van Inkomen (ADR-0050, optie 3A).

export const BEWAARJAREN = 15;

export interface BucketUitkomst {
  readonly gemeente: GemeenteId;
  readonly bucket: string;
  readonly aangemaakt: boolean;
}

/** Per gemeente drie buckets: de documenten, het vernietigingsregister en de documenten van Inkomen. Maakt ze aan als ze ontbreken en controleert bij elke bucket versiebeheer en de standaardtermijn. */
export async function richtBucketsIn(
  beheer: ObjectopslagBeheer,
  gemeenten: readonly GemeenteId[],
): Promise<BucketUitkomst[]> {
  const client = maakS3Client(beheer.url, beheer.sleutel, beheer.geheim);
  try {
    const uitkomsten: BucketUitkomst[] = [];
    const buckets = gemeenten.flatMap((gemeente) => [
      { gemeente, bucket: bucketVan(gemeente) },
      { gemeente, bucket: registerbucketVan(gemeente) },
      { gemeente, bucket: inkomensbucketVan(gemeente) },
    ]);
    for (const { gemeente, bucket } of buckets) {
      const bestaat = await client.send(new HeadBucketCommand({ Bucket: bucket })).then(
        () => true,
        (fout: unknown) => {
          if ((fout as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return false;
          throw fout;
        },
      );
      if (!bestaat) {
        await client.send(new CreateBucketCommand({ Bucket: bucket, ObjectLockEnabledForBucket: true }));
        await client.send(
          new PutObjectLockConfigurationCommand({
            Bucket: bucket,
            ObjectLockConfiguration: {
              ObjectLockEnabled: 'Enabled',
              Rule: { DefaultRetention: { Mode: 'GOVERNANCE', Years: BEWAARJAREN } },
            },
          }),
        );
      }
      const versies = await client.send(new GetBucketVersioningCommand({ Bucket: bucket }));
      const lock = await client.send(new GetObjectLockConfigurationCommand({ Bucket: bucket }));
      const regel = lock.ObjectLockConfiguration?.Rule?.DefaultRetention;
      if (versies.Status !== 'Enabled' || regel?.Mode !== 'GOVERNANCE' || regel.Years !== BEWAARJAREN) {
        throw new Error(`Bucket ${bucket} heeft niet het versiebeheer en de Object Lock van ADR-0030`);
      }
      uitkomsten.push({ gemeente, bucket, aangemaakt: !bestaat });
    }
    return uitkomsten;
  } finally {
    client.destroy();
  }
}
