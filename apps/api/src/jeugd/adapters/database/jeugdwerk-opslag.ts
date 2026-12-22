import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from '../../application/jeugdwerkopslag.js';
import { JEUGD_TEAMROLLEN } from '../../domain/jeugdteam.js';
import { aanvragenVanJeugd, aanvraagUit, zonderDatabasefout } from './jeugd-opslag.js';

// De tabellen van Jeugd voor de medewerkers (migratie 0045 en 0046; R-041) in één transactie per gemeente. De app-rol leest
// en voegt toe. Een `select ... for update` vraagt het recht om te wijzigen, en dat heeft ze hier niet; daarom een
// advisory lock per aanvraag.

const metToewijzing = (trx: Transaction<Schema>) =>
  aanvragenVanJeugd(trx)
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('jeugdtoewijzing as t')
          .select(['t.nummer', 't.consulent'])
          .whereRef('t.aanvraag', '=', 'a.id')
          .orderBy('t.nummer', 'desc')
          .limit(1)
          .as('nu'),
      (join) => join.onTrue(),
    )
    .leftJoin('jeugdoppakking as p', (join) =>
      join.onRef('p.aanvraag', '=', 'a.id').onRef('p.nummer', '=', 'nu.nummer'),
    )
    .select(['nu.nummer as toewijzing', 'nu.consulent as consulent', 'p.nummer as opgepakt'])
    .orderBy('a.id');

type Rij = Awaited<ReturnType<ReturnType<typeof metToewijzing>['execute']>>[number];

const uitRij = (rij: Rij) => ({
  ...aanvraagUit(rij),
  toewijzing:
    rij.toewijzing === null || rij.consulent === null
      ? null
      : { nummer: rij.toewijzing, consulent: rij.consulent, opgepakt: rij.opgepakt !== null },
});

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Jeugdwerkopslag {
  const vergrendel = async (sleutel: string) => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${sleutel}, 0))`.execute(trx);
  };
  return {
    // Dezelfde sleutel als het beheer (`beheer-opslag.ts`, BE-T3).
    vergrendelTeam: (team) => vergrendel(`verdelen:${team}`),
    vergrendelAanvraag: (aanvraag) => vergrendel(`jeugdaanvraag:${aanvraag}`),
    aanvraag: async (id) => {
      const rij = await metToewijzing(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && uitRij(rij);
    },
    aanvragenBij: async (consulent) =>
      (await metToewijzing(trx).where('nu.consulent', '=', consulent).execute()).map(uitRij),
    aanvragenInTeams: async (teams) =>
      teams.length === 0
        ? []
        : (
            await metToewijzing(trx)
              .where('a.team', 'in', [...teams])
              .execute()
          ).map(uitRij),
    teamsGeleidDoor: async (medewerker) =>
      trx
        .selectFrom('teamlid as l')
        .innerJoin('team as t', 't.id', 'l.team')
        .select(['t.id', 't.naam'])
        .where('l.medewerker', '=', medewerker)
        .where('l.rol', '=', JEUGD_TEAMROLLEN.leidt)
        .where('t.domein', '=', 'jeugd')
        .execute(),
    consulentenVan: async (teams) =>
      teams.length === 0
        ? []
        : (
            await trx
              .selectFrom('teamlid as l')
              .leftJoin('medewerker as m', 'm.id', 'l.medewerker')
              .select(['l.team', 'l.medewerker', 'm.weergavenaam'])
              .where('l.team', 'in', [...teams])
              .where('l.rol', '=', JEUGD_TEAMROLLEN.behandelt)
              .execute()
          ).map((r) => ({ team: r.team, id: r.medewerker, naam: r.weergavenaam })),
    wieIs: (persoon) => personenopslagIn(trx).wieIs(persoon),
    voegToewijzingToe: async (t) => {
      await trx.insertInto('jeugdtoewijzing').values(t).execute();
    },
    voegOppakkingToe: async (aanvraag, nummer, tijdstip) => {
      await trx.insertInto('jeugdoppakking').values({ aanvraag, nummer, tijdstip }).execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class JeugdwerkOpslag implements Jeugdwerktransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdwerkopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
