import { createHash, randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import type { GemeenteId } from '../gemeente/gemeente.js';
import type { ObjectopslagConfiguratie } from './configuratie.js';
import { maakS3Client } from './s3-client.js';

// Inhoud bewaren en terughalen in de objectopslag (ADR-0030). Per gemeente een eigen client met de
// eigen sleutel, die alleen bij de eigen bucket kan: er is geen code-pad naar de bucket van een andere
// gemeente. De sleutel van een object is een UUID, zonder persoonsgegevens. De database bewaart de
// sleutel, de versie en het SHA-256; terughalen gaat altijd om die ene versie en controleert het
// SHA-256, zodat overschrijven of een delete-marker niet verandert wat de API teruggeeft.

export interface OpgeslagenInhoud {
  readonly sleutel: string;
  /** De versie in de opslag; met Object Lock niet te verwijderen door de app. */
  readonly versie: string;
  /** Hex. */
  readonly sha256: string;
  readonly grootte: number;
}

/** De inhoud in de opslag is niet meer wat de database vastlegde. */
export class InhoudKloptNiet extends Error {
  constructor() {
    super('De inhoud in de objectopslag klopt niet met het vastgelegde SHA-256');
    this.name = 'InhoudKloptNiet';
  }
}

const sha256 = (inhoud: Uint8Array) => createHash('sha256').update(inhoud).digest('hex');

export class Objectopslag {
  readonly #per: ReadonlyMap<GemeenteId, { readonly client: S3Client; readonly bucket: string }>;

  constructor(configuratie: ObjectopslagConfiguratie) {
    this.#per = new Map(
      configuratie.gemeenten.map((g) => [
        g.gemeente,
        { client: maakS3Client(configuratie.url, g.sleutel, g.geheim), bucket: g.bucket },
      ]),
    );
  }

  #voor(gemeente: GemeenteId) {
    const per = this.#per.get(gemeente);
    if (per === undefined) throw new Error(`Geen objectopslag voor gemeente ${gemeente}`);
    return per;
  }

  async bewaar(gemeente: GemeenteId, inhoud: Uint8Array, mediatype: string): Promise<OpgeslagenInhoud> {
    const { client, bucket } = this.#voor(gemeente);
    const sleutel = randomUUID();
    const uit = await client.send(
      new PutObjectCommand({ Bucket: bucket, Key: sleutel, Body: inhoud, ContentType: mediatype }),
    );
    if (!uit.VersionId) throw new Error('De objectopslag gaf geen versie terug; staat versiebeheer aan?');
    return { sleutel, versie: uit.VersionId, sha256: sha256(inhoud), grootte: inhoud.byteLength };
  }

  async haal(gemeente: GemeenteId, opgeslagen: Omit<OpgeslagenInhoud, 'grootte'>): Promise<Uint8Array> {
    const { client, bucket } = this.#voor(gemeente);
    const uit = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: opgeslagen.sleutel, VersionId: opgeslagen.versie }),
    );
    const inhoud = (await uit.Body?.transformToByteArray()) ?? new Uint8Array();
    if (sha256(inhoud) !== opgeslagen.sha256) throw new InhoudKloptNiet();
    return inhoud;
  }

  sluit(): void {
    for (const { client } of this.#per.values()) client.destroy();
  }
}
