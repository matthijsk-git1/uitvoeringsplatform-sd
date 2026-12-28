import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type {
  Besluitconcept,
  Besluitstukken,
  Inkomensaanbieding,
  Inkomensterugsturing,
  NieuwInkomensbesluit,
  Vastgelegd,
} from '../../application/inkomenswerkopslag.js';
import { type Centen, centen } from '../../domain/centen.js';
import { INKOMENSDOCUMENTSOORTEN } from '../../domain/document.js';
import {
  AFWIJZINGSGRONDEN,
  type Besluitkern,
  isVervolgkern,
  type Ondertekening,
  type VastgesteldBesluit,
} from '../../domain/inkomensbesluit.js';
import { vervolgkern } from '../../domain/vervolgbesluit.js';
import { leesBekendmaking } from './bekendmaking-opslag.js';
import { uitLijst } from './uit-lijst.js';

// Het voorbereiden van een besluit over bijzondere bijstand (migraties 0096 en 0101), en het vaststellen of terugsturen (migratie 0097; R-068,
// ADR-0047), ook van een later besluit (migratie 0108; R-070). Alleen lezen en toevoegen.

export async function leesOndertekening(trx: Transaction<Schema>): Promise<Ondertekening> {
  const rij = await trx
    .selectFrom('gemeente_instelling')
    .select(['inkomen_functie as functie', 'inkomen_mandaatbesluit as mandaatbesluit'])
    .executeTakeFirst();
  return rij ?? { functie: null, mandaatbesluit: null };
}

function kernUit(rij: {
  bedrag: number | null;
  grond: string | null;
  stukken: string[] | null;
  hoogstens: number | null;
}): Besluitkern {
  if (rij.hoogstens !== null) {
    return vervolgkern(rij.bedrag === null ? null : centen(rij.bedrag), centen(rij.hoogstens));
  }
  if (rij.bedrag !== null) return { soort: 'toekenning', bedrag: centen(rij.bedrag) };
  if (rij.stukken !== null) {
    return { soort: 'niet behandelen', stukken: rij.stukken.map((s) => uitLijst(INKOMENSDOCUMENTSOORTEN, s)) };
  }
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
  const terugsturing = await trx
    .selectFrom('inkomensterugsturing')
    .select(['reden', 'tijdstip'])
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .where('versie', '=', rij?.versie ?? 0)
    .executeTakeFirst();
  const besluit = await trx
    .selectFrom('inkomensbesluit')
    .select('tekst')
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .executeTakeFirst();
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
          nietBehandelen: kern.soort === 'niet behandelen',
          weigertOmDrempel: rij.weigert_om_drempel,
          afwijking:
            rij.afwijking_reden === null || kern.soort !== 'toekenning'
              ? null
              : { bedrag: kern.bedrag, reden: rij.afwijking_reden },
        },
        rustOp: { beoordeling: rij.beoordeling ?? 0, berekening: rij.berekening, feit: rij.feit },
        tijdstip: rij.tijdstip.toISOString(),
      },
    aanbieding: aanbieding && {
      volgnummer,
      versie: aanbieding.versie,
      ondertekening: { functie: aanbieding.functie, mandaatbesluit: aanbieding.mandaatbesluit },
    },
    ooitAangeboden: aanbiedingen.length > 0,
    terugsturing: rij &&
      terugsturing && {
        volgnummer,
        versie: rij.versie,
        reden: terugsturing.reden,
        tijdstip: terugsturing.tijdstip.toISOString(),
      },
    // De momentopname zoals `schrijfInkomensbesluit` haar opsloeg; niemand kan haar daarna wijzigen.
    besluit: besluit && (besluit.tekst as VastgesteldBesluit),
    bekendmaking: await leesBekendmaking(trx, aanvraag, volgnummer),
    voorbereiders: [...new Set([...eerder, ...concepten, ...aanbiedingen].map((v) => v.actor))],
  };
}

const bedragVan = (kern: Besluitkern): Centen | null => ('bedrag' in kern ? kern.bedrag : null);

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
      stukken: kern.soort === 'niet behandelen' ? [...kern.stukken] : null,
      hoogstens: isVervolgkern(kern) ? kern.hoogstens : null,
      // Niet behandelen kan ook als er nog niets is beoordeeld, en een later besluit rust alleen op de berekening en de feiten.
      beoordeling: rustOp.beoordeling === 0 ? null : rustOp.beoordeling,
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

export async function schrijfInkomensbesluit(
  trx: Transaction<Schema>,
  { aanvraag, volgnummer, versie, actor, tijdstip, besluit, programmaversie, rol }: Vastgelegd & NieuwInkomensbesluit,
): Promise<void> {
  await trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer,
      vorig: volgnummer === 1 ? null : volgnummer - 1,
      versie,
      soort: besluit.kern.soort,
      bedrag: bedragVan(besluit.kern),
      kenmerk: besluit.kenmerk,
      dagtekening: besluit.dagtekening,
      tekst: JSON.stringify(besluit),
      vastgesteld_door: actor,
      vastgesteld_op: tijdstip,
      programmaversie,
      rol,
    })
    .execute();
}

export async function schrijfInkomensterugsturing(
  trx: Transaction<Schema>,
  { aanvraag, volgnummer, versie, actor, tijdstip, reden }: Vastgelegd & Inkomensterugsturing,
): Promise<void> {
  await trx
    .insertInto('inkomensterugsturing')
    .values({ aanvraag, volgnummer, versie, reden, actor, tijdstip })
    .execute();
}
