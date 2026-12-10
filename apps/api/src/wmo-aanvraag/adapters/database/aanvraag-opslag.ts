import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { vertaalLockTimeout } from '../../../wmo-melding/adapters/database/lock-timeout.js';
import { meldingpoortIn } from '../../../wmo-melding/adapters/database/meldingpoort.js';
import { kalenderdatum } from '../../../wmo-melding/domain/kalenderdatum.js';
import type { OpgeslagenAanvraag } from '../../application/aanvraagopslag.js';
import type { Beschikkingopslag, Beschikkingtransacties } from '../../application/beschikkingopslag.js';
import { WEGEN_BIJ_REGISTREREN, type Weg } from '../../domain/aanvraag.js';
import { TOETSINSTELLINGEN, type Toetsinstelling, type Toetsuitkomst } from '../../domain/conceptbeschikking.js';

// De aanvraag, de conceptbeschikking en de toets in één transactie per gemeente (R-025, R-028, R-029; ADR-0037). De
// app-rol voegt alleen toe (migratie 0029); de stand wordt afgeleid in de applicatielaag. De
// melding, de cliënt, de instemming en het bericht gaan via de poort van wmo-melding, in dezelfde transactie; deze
// adapter raakt de tabellen van de melding niet zelf aan.

function alsWeg(waarde: string): Weg {
  const weg = waarde === 'portaal' ? waarde : WEGEN_BIJ_REGISTREREN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende weg van een aanvraag in de database');
  return weg;
}

const tijdstip = (waarde: Date | null): string | null => (waarde === null ? null : new Date(waarde).toISOString());

function alsToetsinstelling(waarde: string): Toetsinstelling {
  const toets = TOETSINSTELLINGEN.find((t) => t === waarde);
  if (toets === undefined) throw new Error('Onbekende instelling van de toets in de database');
  return toets;
}

function alsUitkomst(waarde: string): Toetsuitkomst {
  if (waarde !== 'goedgekeurd' && waarde !== 'teruggestuurd') throw new Error('Onbekende uitkomst van een toets');
  return waarde;
}

const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

interface AanvraagRij {
  id: string;
  melding: string;
  aanvraagdatum: string;
  weg: string;
  ontvangen_op: Date | null;
  geregistreerd_op: Date | null;
  geregistreerd_door: string | null;
  voorziening_id: string;
  voorziening_naam: string;
}

const aanvraagUit = (rij: AanvraagRij): OpgeslagenAanvraag => ({
  id: rij.id,
  melding: rij.melding,
  voorziening: { id: rij.voorziening_id, naam: rij.voorziening_naam },
  aanvraagdatum: kalenderdatum(rij.aanvraagdatum),
  weg: alsWeg(rij.weg),
  ontvangenOp: tijdstip(rij.ontvangen_op),
  geregistreerdOp: tijdstip(rij.geregistreerd_op),
  geregistreerdDoor: rij.geregistreerd_door,
});

const aanvragen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('aanvraag as a')
    .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
    .select([
      'a.id',
      'a.melding',
      'a.aanvraagdatum',
      'a.weg',
      'a.ontvangen_op',
      'a.geregistreerd_op',
      'a.geregistreerd_door',
      'v.id as voorziening_id',
      'v.naam as voorziening_naam',
    ]);

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Beschikkingopslag {
  return {
    ...meldingpoortIn(trx),
    voorziening: (id) => trx.selectFrom('voorziening').select(['id', 'naam']).where('id', '=', id).executeTakeFirst(),
    aanvraagBij: async (melding) => {
      const rij = await aanvragen(trx).where('a.melding', '=', melding).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    aanvraag: async (id) => {
      const rij = await aanvragen(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    voorzieningen: () => trx.selectFrom('voorziening').select(['id', 'naam']).orderBy('naam').orderBy('id').execute(),
    instelling: async () => {
      const rij = await trx
        .selectFrom('gemeente_instelling')
        .select(['toets', 'functie', 'mandaatbesluit'])
        .executeTakeFirst();
      return rij && { toets: alsToetsinstelling(rij.toets), functie: rij.functie, mandaatbesluit: rij.mandaatbesluit };
    },
    conceptversies: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('conceptbeschikking')
        .select([
          'volgnummer',
          'motivering',
          'ingangsdatum',
          'einddatum',
          'omvang_volume',
          'omvang_eenheid',
          'omvang_frequentie',
          'opgeslagen_door',
          'opgeslagen_op',
        ])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        motivering: r.motivering,
        ingangsdatum: datumOfNull(r.ingangsdatum),
        einddatum: datumOfNull(r.einddatum),
        omvang: { volume: r.omvang_volume, eenheid: r.omvang_eenheid, frequentie: r.omvang_frequentie },
        opgeslagenDoor: r.opgeslagen_door,
        opgeslagenOp: new Date(r.opgeslagen_op).toISOString(),
      }));
    },
    aanbiedingen: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('aanbieding')
        .select(['volgnummer', 'aangeboden_door', 'aangeboden_op'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        door: r.aangeboden_door,
        op: new Date(r.aangeboden_op).toISOString(),
      }));
    },
    toetsen: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('toets')
        .select(['volgnummer', 'uitkomst', 'reden', 'getoetst_door', 'getoetst_op'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        uitkomst: alsUitkomst(r.uitkomst),
        reden: r.reden,
        door: r.getoetst_door,
        op: new Date(r.getoetst_op).toISOString(),
      }));
    },
    isBekendgemaakt: async (aanvraag) =>
      (await trx.selectFrom('beschikking').select('aanvraag').where('aanvraag', '=', aanvraag).executeTakeFirst()) !==
      undefined,
    bekendmaking: async (aanvraag) => {
      const rij = await trx
        .selectFrom('beschikking')
        .select(['dagtekening', 'bekendgemaakt_op'])
        .where('aanvraag', '=', aanvraag)
        .executeTakeFirst();
      return (
        rij && {
          dagtekening: kalenderdatum(rij.dagtekening),
          bekendgemaaktOp: new Date(rij.bekendgemaakt_op).toISOString(),
        }
      );
    },
    // De lijst Besluiten (PL6): de aanvragen waarvan de laatste versie van het concept is aangeboden en die nog niet
    // zijn bekendgemaakt, met de uitkomst van de toets op die aanbieding. Eén query, zonder inhoud.
    aangebodenAanvragen: async () => {
      const rijen = await trx
        .selectFrom('aanvraag as a')
        .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
        .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
        .leftJoin('toets as t', (join) =>
          join.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
        )
        .select(['a.id', 'a.melding', 'a.aanvraagdatum', 'v.naam', 't.uitkomst'])
        .where('ab.volgnummer', '=', (eb) =>
          eb
            .selectFrom('conceptbeschikking as c')
            .select((e) => e.fn.max('c.volgnummer').as('laatste'))
            .whereRef('c.aanvraag', '=', 'a.id'),
        )
        .where((eb) =>
          eb.not(eb.exists(eb.selectFrom('beschikking as b').select('b.aanvraag').whereRef('b.aanvraag', '=', 'a.id'))),
        )
        .orderBy('a.id')
        .execute();
      return rijen.map((r) => ({
        aanvraag: r.id,
        melding: r.melding,
        voorziening: r.naam,
        aanvraagdatum: kalenderdatum(r.aanvraagdatum),
        uitkomst: r.uitkomst === null ? null : alsUitkomst(r.uitkomst),
      }));
    },
    voegConceptversieToe: async (_melding, aanvraag, v) => {
      await trx
        .insertInto('conceptbeschikking')
        .values({
          aanvraag,
          volgnummer: v.volgnummer,
          motivering: v.motivering,
          ingangsdatum: v.ingangsdatum,
          einddatum: v.einddatum,
          omvang_volume: v.omvang.volume,
          omvang_eenheid: v.omvang.eenheid,
          omvang_frequentie: v.omvang.frequentie,
          opgeslagen_door: v.opgeslagenDoor,
          opgeslagen_op: v.opgeslagenOp,
        })
        .execute();
    },
    voegAanbiedingToe: async (_melding, aanvraag, a) => {
      await trx
        .insertInto('aanbieding')
        .values({ aanvraag, volgnummer: a.volgnummer, aangeboden_door: a.door, aangeboden_op: a.op })
        .execute();
    },
    voegToetsToe: async (_melding, aanvraag, t) => {
      await trx
        .insertInto('toets')
        .values({
          aanvraag,
          volgnummer: t.volgnummer,
          uitkomst: t.uitkomst,
          reden: t.reden,
          getoetst_door: t.door,
          getoetst_op: t.op,
        })
        .execute();
    },
    voegBeschikkingToe: async (_melding, aanvraag, b) => {
      await trx
        .insertInto('beschikking')
        .values({
          aanvraag,
          volgnummer: b.volgnummer,
          inhoud: JSON.stringify(b.inhoud),
          sjabloonversie: b.sjabloonversie,
          toets: b.toets,
          dagtekening: b.dagtekening,
          bekendgemaakt_op: b.bekendgemaaktOp,
          vastgesteld_door: b.vastgesteldDoor,
        })
        .execute();
    },
    voegAanvraagToe: async (a) => {
      await trx
        .insertInto('aanvraag')
        .values({
          id: a.id,
          melding: a.melding,
          voorziening: a.voorziening.id,
          aanvraagdatum: a.aanvraagdatum,
          weg: a.weg,
          ontvangen_op: a.ontvangenOp,
          geregistreerd_op: a.geregistreerdOp,
          geregistreerd_door: a.geregistreerdDoor,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class AanvraagOpslag implements Beschikkingtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
