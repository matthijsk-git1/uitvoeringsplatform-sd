import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type {
  Besluitconcept,
  Besluitstukken,
  Inkomensaanbieding,
  Vastgelegd,
} from '../../application/inkomenswerkopslag.js';
import { type Centen, centen } from '../../domain/centen.js';
import { AFWIJZINGSGRONDEN, type Besluitkern, type Ondertekening } from '../../domain/inkomensbesluit.js';
import { uitLijst } from './uit-lijst.js';

// Het voorbereiden van een besluit over bijzondere bijstand (migratie 0096; R-068, ADR-0047). Alleen lezen en toevoegen.

export async function leesOndertekening(trx: Transaction<Schema>): Promise<Ondertekening> {
  const rij = await trx
    .selectFrom('gemeente_instelling')
    .select(['inkomen_functie as functie', 'inkomen_mandaatbesluit as mandaatbesluit'])
    .executeTakeFirst();
  return rij ?? { functie: null, mandaatbesluit: null };
}

function kernUit(rij: { bedrag: number | null; grond: string | null }): Besluitkern {
  if (rij.bedrag !== null) return { soort: 'toekenning', bedrag: centen(rij.bedrag) };
  return { soort: 'afwijzing', grond: uitLijst(AFWIJZINGSGRONDEN, rij.grond ?? '') };
}

export async function leesBesluitstukken(
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer: number,
): Promise<Besluitstukken> {
  const concepten = await trx
    .selectFrom('inkomensbesluitconcept')
    .selectAll()
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .orderBy('versie')
    .execute();
  const aanbiedingen = await trx
    .selectFrom('inkomensaanbieding')
    .selectAll()
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .execute();
  // Wie beoordeelde, rekende of een feit vastlegde, bereidde het besluit ook voor: het rust erop.
  const eerder = await trx
    .selectFrom('inkomensbeoordeling')
    .select('actor')
    .where('aanvraag', '=', aanvraag)
    .union(trx.selectFrom('inkomensberekening').select('actor').where('aanvraag', '=', aanvraag))
    .union(
      trx
        .selectFrom('inkomensfeit')
        .select('vastgelegd_door as actor')
        .where('aanvraag', '=', aanvraag)
        .where('herkomst', '=', 'medewerker'),
    )
    .execute();
  const rij = concepten.at(-1);
  const aanbieding = aanbiedingen.find((a) => a.versie === rij?.versie);
  const kern = rij && kernUit(rij);
  return {
    concept: rij &&
      kern && {
        volgnummer,
        versie: rij.versie,
        kern,
        keuzes: {
          motivering: rij.motivering,
          weigertOmDrempel: rij.weigert_om_drempel,
          afwijking:
            rij.afwijking_reden === null || kern.soort !== 'toekenning'
              ? null
              : { bedrag: kern.bedrag, reden: rij.afwijking_reden },
        },
        rustOp: { beoordeling: rij.beoordeling, berekening: rij.berekening, feit: rij.feit },
        tijdstip: rij.tijdstip.toISOString(),
      },
    aanbieding: aanbieding && {
      volgnummer,
      versie: aanbieding.versie,
      ondertekening: { functie: aanbieding.functie, mandaatbesluit: aanbieding.mandaatbesluit },
    },
    voorbereiders: [...new Set([...eerder, ...concepten, ...aanbiedingen].map((v) => v.actor))],
  };
}

const bedragVan = (kern: Besluitkern): Centen | null => (kern.soort === 'toekenning' ? kern.bedrag : null);

export async function schrijfBesluitconcept(
  trx: Transaction<Schema>,
  { aanvraag, volgnummer, versie, actor, tijdstip, kern, keuzes, rustOp }: Vastgelegd & Besluitconcept,
): Promise<void> {
  await trx
    .insertInto('inkomensbesluitconcept')
    .values({
      aanvraag,
      volgnummer,
      versie,
      soort: kern.soort,
      bedrag: bedragVan(kern),
      grond: kern.soort === 'afwijzing' ? kern.grond : null,
      beoordeling: rustOp.beoordeling,
      berekening: rustOp.berekening,
      feit: rustOp.feit,
      weigert_om_drempel: keuzes.weigertOmDrempel,
      afwijking_reden: keuzes.afwijking?.reden ?? null,
      motivering: keuzes.motivering,
      actor,
      tijdstip,
    })
    .execute();
}

export async function schrijfInkomensaanbieding(
  trx: Transaction<Schema>,
  { aanvraag, volgnummer, versie, actor, tijdstip, ondertekening }: Vastgelegd & Inkomensaanbieding,
): Promise<void> {
  const { functie, mandaatbesluit } = ondertekening;
  if (functie === null || mandaatbesluit === null) throw new Error('Aanbieden zonder ondertekening');
  await trx
    .insertInto('inkomensaanbieding')
    .values({ aanvraag, volgnummer, versie, functie, mandaatbesluit, actor, tijdstip })
    .execute();
}
