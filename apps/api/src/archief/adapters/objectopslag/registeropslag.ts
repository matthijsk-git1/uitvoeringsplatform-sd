import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import {
  type ObjectopslagBeheer,
  type ObjectopslagRegister,
  registerbucketVan,
} from '../../../objectopslag/configuratie.js';
import { maakS3Client } from '../../../objectopslag/s3-client.js';
import type { Registeropslag, Vernietigingsregister } from '../../application/vernietigingsregister.js';

// Het vernietigingsregister in de objectopslag (R-036; ADR-0041, aanvulling 2026-12-24): per gemeente één object in een
// eigen bucket, met versiebeheer en Object Lock zoals de documenten (ADR-0030). De app-sleutels komen er niet bij. De
// beheersleutel schrijft (het commando dat vernietigt); de sleutel `register` leest alleen (het herstel).
//
// Het schema is streng, ook bij het schrijven: komt er een kolom bij de verklaring, dan moet iemand eerst besluiten of die
// in het register mag. Een naam, BSN of adres hoort er nooit in.

const SLEUTEL = 'vernietigingsregister.json';
const dag = z.iso.date();
const tijdstip = z.iso.datetime({ offset: true });
const tekst = z.string().min(1);

const registerSchema = z
  .strictObject({
    gemeente: tekst,
    geschrevenOp: tijdstip,
    volledig: z.boolean(),
    verklaringen: z.array(
      z.strictObject({
        zaak: tekst,
        // Een register van vóór migratie 0114 kent alleen de Wmo.
        domein: z.enum(['wmo', 'inkomen']).default('wmo'),
        categorie: tekst,
        omschrijving: tekst,
        bewaartermijn_jaren: z.int().positive().nullable(),
        bewaartermijn_weken: z.int().positive().nullable().default(null),
        grondslag: tekst,
        laatste_wijziging: dag,
        vroegste_dag: dag,
        aanleiding: tekst,
        akkoord_door: tekst,
        akkoord_op: tijdstip,
        vernietigd_op: tijdstip,
        systeem: tekst,
        versie: tekst,
        wijze: tekst,
        aantal_documenten: z.int().nonnegative(),
        objecten_verwijderd_op: tijdstip.nullable(),
      }),
    ),
    objecten: z.array(z.strictObject({ zaak: tekst, objectsleutel: tekst })),
  })
  .refine(
    (r) => {
      const zaken = new Set(r.verklaringen.map((v) => v.zaak));
      return zaken.size === r.verklaringen.length && r.objecten.every((o) => zaken.has(o.zaak));
    },
    { error: 'elke zaak één keer, en elk object bij een verklaring' },
  );

/** Het register staat er, maar is niet te gebruiken. Zonder de inhoud: de melding komt in een log. */
export class RegisterOngeldig extends Error {
  override name = 'RegisterOngeldig';
}

export function leesRegister(inhoud: string): Vernietigingsregister {
  let json: unknown;
  try {
    json = JSON.parse(inhoud);
  } catch {
    throw new RegisterOngeldig('het vernietigingsregister is geen geldige JSON');
  }
  const uitkomst = registerSchema.safeParse(json);
  if (!uitkomst.success) throw new RegisterOngeldig('het vernietigingsregister heeft niet de verwachte vorm');
  return uitkomst.data;
}

export class ObjectRegisteropslag implements Registeropslag {
  readonly #client: S3Client;
  readonly #gemeente: GemeenteId;

  /** Gebonden aan één gemeente, zoals de objectvernietiger: de sleutel komt bij elk register. */
  constructor(toegang: ObjectopslagBeheer | ObjectopslagRegister, gemeente: GemeenteId) {
    this.#client = maakS3Client(toegang.url, toegang.sleutel, toegang.geheim);
    this.#gemeente = gemeente;
  }

  async lees(gemeente: GemeenteId): Promise<Vernietigingsregister | undefined> {
    const Bucket = this.#bucket(gemeente);
    try {
      const uit = await this.#client.send(new GetObjectCommand({ Bucket, Key: SLEUTEL }));
      return leesRegister((await uit.Body?.transformToString('utf-8')) ?? '');
    } catch (fout) {
      // Geen object, of nog geen bucket: er is geen register. Al het andere is een fout.
      if ((fout as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return undefined;
      throw fout;
    }
  }

  async schrijf(register: Vernietigingsregister): Promise<void> {
    const Bucket = this.#bucket(register.gemeente);
    const uitkomst = registerSchema.safeParse(register);
    if (!uitkomst.success)
      throw new RegisterOngeldig('de verklaringen hebben niet de vorm van het vernietigingsregister');
    await this.#client.send(
      new PutObjectCommand({
        Bucket,
        Key: SLEUTEL,
        Body: JSON.stringify(uitkomst.data),
        ContentType: 'application/json',
      }),
    );
  }

  #bucket(gemeente: string): string {
    if (gemeente !== this.#gemeente) throw new Error(`Geen vernietigingsregister voor gemeente ${gemeente}`);
    return registerbucketVan(this.#gemeente);
  }

  sluit(): void {
    this.#client.destroy();
  }
}
