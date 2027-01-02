import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { NieuwDraagkrachtverbruik, Vastgelegd } from '../../application/inkomenswerkopslag.js';
import type { Bijstandsberekening } from '../../domain/bijstandsberekening.js';
import { centen } from '../../domain/centen.js';
import type { Draagkrachtperiode, LopendeDraagkracht, PeriodeVanPersonen } from '../../domain/draagkrachtperiode.js';

// De draagkracht van een inwoner per periode (migratie 0098; R-065, ADR-0048). Alleen lezen en toevoegen.
// Een periode van een stel (migratie 0138; R-099) staat op naam van wie haar met een aanvraag opende: `persoon` en `vanaf` zijn de sleutel, en bij een aanvraag van de
// ander zoekt de opslag die sleutel op.

export async function leesDraagkrachtperioden(
  trx: Transaction<Schema>,
  personen: readonly string[],
): Promise<readonly PeriodeVanPersonen[]> {
  const wie = [...personen];
  const perioden = await trx
    .selectFrom('draagkrachtperiode as p')
    .innerJoin('draagkrachtvaststelling as v', (join) =>
      join.onRef('v.persoon', '=', 'p.persoon').onRef('v.vanaf', '=', 'p.vanaf'),
    )
    .distinctOn(['p.vanaf', 'p.persoon'])
    .select([
      'p.persoon',
      'p.partner',
      'p.vanaf',
      'p.tot_en_met',
      'v.volgnummer',
      'v.bedrag',
      'p.verbruikt_door_vernietigde',
    ])
    .where((eb) => eb.or([eb('p.persoon', 'in', wie), eb('p.partner', 'in', wie)]))
    .orderBy('p.vanaf')
    .orderBy('p.persoon')
    .orderBy('v.volgnummer', 'desc')
    .execute();
  const verbruik = await trx
    .selectFrom('draagkrachtverbruik')
    .select(['persoon', 'vanaf', 'aanvraag', 'bedrag', 'herkomst'])
    .where('persoon', 'in', [...wie, ...perioden.map((p) => p.persoon)])
    .orderBy('aanvraag')
    .orderBy('besluit')
    .orderBy('nummer')
    .execute();
  return perioden.map((p) => ({
    personen: p.partner === null ? [p.persoon] : [p.persoon, p.partner],
    begin: kalenderdatum(p.vanaf),
    einde: kalenderdatum(p.tot_en_met),
    vaststelling: p.volgnummer,
    bedrag: centen(p.bedrag),
    verbruik: [
      ...(p.verbruikt_door_vernietigde === 0
        ? []
        : [{ aanvraag: null, bedrag: centen(p.verbruikt_door_vernietigde), herkomst: null }]),
      ...verbruik
        .filter((v) => v.persoon === p.persoon && v.vanaf === p.vanaf)
        .map(({ aanvraag, bedrag, herkomst }) => ({ aanvraag, bedrag: centen(bedrag), herkomst })),
    ],
  }));
}

export async function schrijfDraagkrachtverbruik(
  trx: Transaction<Schema>,
  nieuw: Vastgelegd & NieuwDraagkrachtverbruik,
): Promise<void> {
  const { aanvraag, personen, periode, besluit, berekening, vaststelling, eigenKosten, andereKosten } = nieuw;
  const vanaf = periode.begin;
  if (vaststelling?.volgnummer === 1) {
    const [aanvrager = '', partner = null] = personen;
    await trx
      .insertInto('draagkrachtperiode')
      .values({ persoon: aanvrager, partner, vanaf, tot_en_met: periode.einde })
      .execute();
  }
  const persoon = await opNaamVan(trx, aanvraag, periode);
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

/** Op wiens naam deze periode van de mensen van de aanvraag staat. De database bewaakt dat het er precies die zijn. */
async function opNaamVan(
  trx: Transaction<Schema>,
  aanvraag: string,
  { begin }: Pick<Draagkrachtperiode, 'begin'>,
): Promise<string> {
  const { persoon } = await trx
    .selectFrom('draagkrachtperiode as p')
    .innerJoin('inkomensaanvraag as a', (join) => join.on(sql<boolean>`a.persoon = p.persoon or a.persoon = p.partner`))
    .select('p.persoon')
    .where('a.id', '=', aanvraag)
    .where('p.vanaf', '=', begin)
    .executeTakeFirstOrThrow();
  return persoon;
}

/** Waarmee een berekening binnen een lopende periode rekende. De inwoner volgt uit de aanvraag. */
export async function schrijfLopendeDraagkracht(
  trx: Transaction<Schema>,
  aanvraag: string,
  berekening: number,
  { lopend, invoer }: Bijstandsberekening,
): Promise<void> {
  if (lopend === null) return;
  const persoon = await opNaamVan(trx, aanvraag, lopend);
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
