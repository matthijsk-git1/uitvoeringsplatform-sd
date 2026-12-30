import { DeleteObjectCommand, ListObjectVersionsCommand, type S3Client } from '@aws-sdk/client-s3';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { bucketVan, type ObjectopslagBeheer } from './configuratie.js';
import { maakS3Client } from './s3-client.js';

// Vernietigen in de objectopslag (R-036; ADR-0030, aanvulling 2026-12-21; ADR-0041, optie 4A): elke versie en elke
// delete-marker van één object, in de bucket van één gemeente, met de sleutel beheer en het omzeilrecht op de
// GOVERNANCE-lock. Alleen het beheercommando dat vernietigt gebruikt dit; de API heeft de sleutel niet.
//
// De sleutel beheer komt bij elke bucket. Deze klasse krijgt daarom bij het maken de ene gemeente mee en weigert
// elke andere: er is geen code-pad naar de bucket van een andere gemeente.

/** Na het verwijderen stond er nog een versie: de opslag deed niet wat gevraagd werd. */
export class ObjectNietWeg extends Error {
  constructor() {
    super('Het object heeft na het verwijderen nog een versie in de objectopslag');
    this.name = 'ObjectNietWeg';
  }
}

interface Versie {
  readonly sleutel: string;
  readonly versie: string;
}

export class Objectvernietiger {
  readonly #client: S3Client;
  readonly #gemeente: GemeenteId;
  readonly #bucket: string;

  /** `bucket` is die van de Wmo, of voor Inkomen `inkomensbucketVan` (ADR-0050, optie 3A). */
  constructor(beheer: ObjectopslagBeheer, gemeente: GemeenteId, bucket: (gemeente: GemeenteId) => string = bucketVan) {
    this.#client = maakS3Client(beheer.url, beheer.sleutel, beheer.geheim);
    this.#gemeente = gemeente;
    this.#bucket = bucket(gemeente);
  }

  /** Elke versie en elke delete-marker met precies deze sleutel; de lijst werkt op een voorvoegsel. */
  async #versies(objectsleutel: string): Promise<Versie[]> {
    const gevonden: Versie[] = [];
    let sleutelmarkering: string | undefined;
    let versiemarkering: string | undefined;
    for (;;) {
      const uit = await this.#client.send(
        new ListObjectVersionsCommand({
          Bucket: this.#bucket,
          Prefix: objectsleutel,
          KeyMarker: sleutelmarkering,
          VersionIdMarker: versiemarkering,
        }),
      );
      for (const v of [...(uit.Versions ?? []), ...(uit.DeleteMarkers ?? [])]) {
        if (v.Key === objectsleutel && v.VersionId) gevonden.push({ sleutel: v.Key, versie: v.VersionId });
      }
      if (!uit.IsTruncated || (uit.NextKeyMarker === undefined && uit.NextVersionIdMarker === undefined)) {
        return gevonden;
      }
      sleutelmarkering = uit.NextKeyMarker;
      versiemarkering = uit.NextVersionIdMarker;
    }
  }

  /** Geeft het aantal verwijderde versies en delete-markers; nul als het object er al niet was. */
  async verwijderAlleVersies(gemeente: GemeenteId, objectsleutel: string): Promise<number> {
    if (gemeente !== this.#gemeente) throw new Error(`Geen objectopslag voor gemeente ${gemeente}`);
    if (objectsleutel.trim() === '') throw new Error('Een lege objectsleutel wordt niet vernietigd');
    const versies = await this.#versies(objectsleutel);
    for (const { sleutel, versie } of versies) {
      await this.#client.send(
        new DeleteObjectCommand({
          Bucket: this.#bucket,
          Key: sleutel,
          VersionId: versie,
          BypassGovernanceRetention: true,
        }),
      );
    }
    if (versies.length > 0 && (await this.#versies(objectsleutel)).length > 0) throw new ObjectNietWeg();
    return versies.length;
  }

  sluit(): void {
    this.#client.destroy();
  }
}
