import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { NieuwDraagkrachtverbruik, Vastgelegd } from '../../application/inkomenswerkopslag.js';
import type { Bijstandsberekening } from '../../domain/bijstandsberekening.js';
import { centen } from '../../domain/centen.js';
import type { LopendeDraagkracht, VastgesteldePeriode } from '../../domain/draagkrachtperiode.js';

// De draagkracht van een inwoner per periode (migratie 0098; R-065, ADR-0048). Alleen lezen en toevoegen.

export async function leesDraagkrachtperioden(
  trx: Transaction<Schema>,
  persoon: string,
): Promise<readonly VastgesteldePeriode[]> {
  const perioden = await trx
    .selectFrom('draagkrachtperiode as p')
    .innerJoin('draagkrachtvaststelling as v', (join) =>
      join.onRef('v.persoon', '=', 'p.persoon').onRef('v.vanaf', '=', 'p.vanaf'),
    )
    .distinctOn('p.vanaf')
    .select(['p.vanaf', 'p.tot_en_met', 'v.volgnummer', 'v.bedrag', 'p.verbruikt_door_vernietigde'])
    .where('p.persoon', '=', persoon)
    .orderBy('p.vanaf')
    .orderBy('v.volgnummer', 'desc')
    .execute();
  const verbruik = await trx
    .selectFrom('draagkrachtverbruik')
    .select(['vanaf', 'aanvraag', 'bedrag', 'herkomst'])
    .where('persoon', '=', persoon)
    .orderBy('aanvraag')
    .orderBy('besluit')
    .orderBy('nummer')
    .execute();
  return perioden.map((p) => ({
    begin: kalenderdatum(p.vanaf),
    einde: kalenderdatum(p.tot_en_met),
    vaststelling: p.volgnummer,
    bedrag: centen(p.bedrag),
    verbruik: [
      ...(p.verbruikt_door_vernietigde === 0
        ? []
        : [{ aanvraag: null, bedrag: centen(p.verbruikt_door_vernietigde), herkomst: null }]),
      ...verbruik
        .filter((v) => v.vanaf === p.vanaf)
        .map(({ aanvraag, bedrag, herkomst }) => ({ aanvraag, bedrag: centen(bedrag), herkomst })),
    ],
  }));
}

export async function schrijfDraagkrachtverbruik(
  trx: Transaction<Schema>,
  nieuw: Vastgelegd & NieuwDraagkrachtverbruik,
): Promise<void> {
  const { aanvraag, persoon, periode, besluit, berekening, vaststelling, eigenKosten, andereKosten } = nieuw;
  const vanaf = periode.begin;
  if (vaststelling?.volgnummer === 1) {
    await trx.insertInto('draagkrachtperiode').values({ persoon, vanaf, tot_en_met: periode.einde }).execute();
  }
  if (vaststelling !== null) {
    const { actor, tijdstip } = nieuw;
    await trx
      .insertInto('draagkrachtvaststelling')
      .values({ persoon, vanaf, ...vaststelling, aanvraag, berekening, actor, tijdstip })
      .execute();
  }
  // Eerst wat de consulent opgaf: de eigen kosten gaan af van wat er dan nog over is, en de database rekent dat na.
  const regels = [
    ...andereKosten.map((k, i) => ({ nummer: i + 1, ...k })),
    { nummer: 0, bedrag: eigenKosten, herkomst: null },
  ];
  for (const regel of regels) {
    await trx
      .insertInto('draagkrachtverbruik')
      .values({ aanvraag, besluit, persoon, vanaf, ...regel })
      .execute();
  }
}

/** Waarmee een berekening binnen een lopende periode rekende. De inwoner volgt uit de aanvraag. */
export async function schrijfLopendeDraagkracht(
  trx: Transaction<Schema>,
  aanvraag: string,
  berekening: number,
  { lopend, invoer }: Bijstandsberekening,
): Promise<void> {
  if (lopend === null) return;
  const { persoon } = await trx
    .selectFrom('inkomensaanvraag')
    .select('persoon')
    .where('id', '=', aanvraag)
    .executeTakeFirstOrThrow();
  const { begin: vanaf, vaststelling, verbruikt } = lopend;
  await trx
    .insertInto('inkomensberekening_draagkracht')
    .values({ aanvraag, berekening, persoon, vanaf, vaststelling, verbruikt, verlaging: invoer.verlaging })
    .execute();
}

export async function leesLopendeDraagkracht(
  trx: Transaction<Schema>,
  aanvraag: string,
  berekening: number,
): Promise<{ readonly lopend: LopendeDraagkracht | null; readonly verlaging: string | null }> {
  const rij = await trx
    .selectFrom('inkomensberekening_draagkracht as d')
    .innerJoin('draagkrachtperiode as p', (join) =>
      join.onRef('p.persoon', '=', 'd.persoon').onRef('p.vanaf', '=', 'd.vanaf'),
    )
    .innerJoin('draagkrachtvaststelling as v', (join) =>
      join
        .onRef('v.persoon', '=', 'd.persoon')
        .onRef('v.vanaf', '=', 'd.vanaf')
        .onRef('v.volgnummer', '=', 'd.vaststelling'),
    )
    .select(['p.vanaf', 'p.tot_en_met', 'd.vaststelling', 'v.bedrag', 'd.verbruikt', 'd.verlaging'])
    .where('d.aanvraag', '=', aanvraag)
    .where('d.berekening', '=', berekening)
    .executeTakeFirst();
  if (rij === undefined) return { lopend: null, verlaging: null };
  return {
    lopend: {
      begin: kalenderdatum(rij.vanaf),
      einde: kalenderdatum(rij.tot_en_met),
      vaststelling: rij.vaststelling,
      bedrag: centen(rij.bedrag),
      verbruikt: centen(rij.verbruikt),
    },
    verlaging: rij.verlaging,
  };
}
