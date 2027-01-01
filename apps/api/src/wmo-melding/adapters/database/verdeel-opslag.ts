import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { teamVanDomein } from '../../../herverdeling/adapters/database/teams-van-domein.js';
import { adresVan } from '../../../personen/adapters/database/personen-opslag.js';
import { heeftWijktabel, wijkBij } from '../../../wijk/adapters/database/wijktabel-opslag.js';
import type { Onverdeeld, OnverdeeldLezer } from '../../application/onverdeeld-verdelen.js';
import type { Verdeelopslag, Verdeeltransacties } from '../../application/verdeelopslag.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { parseStatus, toonstatus } from '../../domain/status.js';
import { parseTeamrol } from '../../domain/team.js';
import { geldendeVersie, soortOp } from '../../domain/verdeelregel.js';
import { geldendWijkteam } from '../../domain/wijkteam.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { cliëntVan } from './client-lezen.js';
import { heeftOpenTaak } from './open-taak.js';
import { isGesloten } from './zaakeinde.js';
import { perTeam, regelversies, wijkteams } from './verdeelregel-lezen.js';

// Verdelen, herverdelen en overdragen in één transactie per gemeente (R-009, R-010; ADR-0027). De lock op het team is een advisory lock
// voor de duur van de transactie: `select ... for update` op `team` vraagt UPDATE-rechten, en de
// app-rol mag teams alleen lezen (ADR-0020). Alle verdelingen in een team wachten zo op elkaar.

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Verdeelopslag {
  return {
    vergrendelTeam: async (team) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${team}`}, 0))`.execute(trx);
    },
    haalMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'team', 'wijkcode', 'wijkuitkomst', 'toegewezen_aan', 'status'])
        .where('id', '=', id)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          team: rij.team,
          wijkBepaald: rij.wijkuitkomst !== null || rij.wijkcode !== null,
          toegewezenAan: rij.toegewezen_aan,
          status: parseStatus(rij.status),
        }
      );
    },
    heeftWijktabel: () => heeftWijktabel(trx),
    adresVanCliënt: async (melding) => {
      const persoon = await cliëntVan(trx, melding);
      return persoon === undefined ? null : adresVan(trx, persoon);
    },
    wijkBij: (adres) => wijkBij(trx, adres),
    wijkteamOp: async (wijkcode, dag) => {
      const rij = geldendWijkteam(await wijkteams(trx, wijkcode), wijkcode, dag);
      return rij === undefined || rij.team === null ? undefined : { id: rij.id, team: rij.team };
    },
    legWijkVast: async (melding, { wijkcode, uitkomst }, wijkteam) => {
      await trx
        .updateTable('melding')
        .set({ wijkcode, wijkuitkomst: uitkomst, wijkteam })
        .where('id', '=', melding)
        .where('wijkuitkomst', 'is', null)
        .execute();
    },
    isVerdeeld: async (melding) =>
      (await trx.selectFrom('toewijzing').select('id').where('melding', '=', melding).limit(1).executeTakeFirst()) !==
      undefined,
    verdeelregelVan: async (team, dag) => {
      const regel = geldendeVersie(await regelversies(trx, team), dag);
      if (regel?.soort !== 'caseload') return undefined;
      return { id: regel.id, versie: regel.versie, soort: 'caseload' };
    },
    consulentenIn: async (team) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('medewerker')
          .where('team', '=', team)
          .where('rol', '=', 'consulent')
          .orderBy('medewerker')
          .execute()
      ).map((r) => r.medewerker),
    afwezighedenVan: async (medewerkers) =>
      medewerkers.length === 0
        ? []
        : (
            await trx
              .selectFrom('afwezigheid')
              .select(['medewerker', 'van', 'tot_en_met'])
              .where('medewerker', 'in', medewerkers)
              .execute()
          ).map((r) => ({
            medewerker: r.medewerker,
            van: kalenderdatum(r.van),
            totEnMet: r.tot_en_met === null ? null : kalenderdatum(r.tot_en_met),
          })),
    nooitIngelogdVan: async (medewerkers) => {
      if (medewerkers.length === 0) return [];
      const rijen = await trx
        .selectFrom('ooit_ingelogd')
        .select('medewerker')
        .where('medewerker', 'in', medewerkers)
        .execute();
      const ingelogd = new Set(rijen.map((r) => r.medewerker));
      return medewerkers.filter((m) => !ingelogd.has(m));
    },
    andereMeldingenIn: async (team, behalve) =>
      (
        await trx
          .selectFrom('melding')
          .select(['toegewezen_aan', 'status'])
          .select(isGesloten('melding.id').as('gesloten'))
          .where('team', '=', team)
          .where('id', '<>', behalve)
          .execute()
      ).map((r) => ({
        toegewezenAan: r.toegewezen_aan,
        status: toonstatus({ status: parseStatus(r.status), gesloten: Boolean(r.gesloten) }),
      })),
    laatsteToewijzingen: async (consulenten) => {
      const rijen =
        consulenten.length === 0
          ? []
          : await trx
              .selectFrom('toewijzing')
              .select(['consulent', (eb) => eb.fn.max('tijdstip').as('laatste')])
              .where('consulent', 'in', consulenten)
              .groupBy('consulent')
              .execute();
      const laatste = new Map(rijen.map((r) => [r.consulent, new Date(r.laatste).toISOString()]));
      return new Map(consulenten.map((c) => [c, laatste.get(c) ?? null]));
    },
    wijsToe: async (melding, consulent) => {
      await trx.updateTable('melding').set({ toegewezen_aan: consulent }).where('id', '=', melding).execute();
    },
    voegToewijzingToe: async (t) => {
      await trx
        .insertInto('toewijzing')
        .values({
          melding: t.melding,
          consulent: t.consulent,
          tijdstip: t.tijdstip,
          soort: t.soort,
          actor: t.actor,
          ...(t.soort === 'verdeelregel'
            ? {
                verdeelregel: t.verdeelregel.id,
                verdeelregel_versie: t.verdeelregel.versie,
                geen_consulent_reden: t.geenConsulentReden,
              }
            : {
                reden: t.reden,
                toelichting: t.toelichting,
                ...(t.soort === 'ander team' ? { van_team: t.vanTeam, naar_team: t.naarTeam } : {}),
              }),
        })
        .execute();
    },
    herverdeel: async (melding, van, naar) => {
      const uitkomst = await trx
        .updateTable('melding')
        .set({ toegewezen_aan: naar })
        .where('id', '=', melding)
        .where((eb) => (van === null ? eb('toegewezen_aan', 'is', null) : eb('toegewezen_aan', '=', van)))
        .executeTakeFirst();
      return uitkomst.numUpdatedRows === 1n;
    },
    wmoTeam: (id) => teamVanDomein(trx, 'wmo', id),
    naarTeam: async (melding, van, naar) => {
      const uitkomst = await trx
        .updateTable('melding')
        .set({ team: naar, toegewezen_aan: null })
        .where('id', '=', melding)
        .where('team', '=', van.team)
        .where((eb) =>
          van.consulent === null ? eb('toegewezen_aan', 'is', null) : eb('toegewezen_aan', '=', van.consulent),
        )
        .executeTakeFirst();
      return uitkomst.numUpdatedRows === 1n;
    },
    teamrollenVan: async (team, medewerker) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('rol')
          .where('team', '=', team)
          .where('medewerker', '=', medewerker)
          .execute()
      ).map((r) => parseTeamrol(r.rol)),
    meldingenVan: async (team, consulent) =>
      (
        await trx
          .selectFrom('melding')
          .select(['id', 'zaaknummer', 'status'])
          // Een open taak telt, ook bij een afgeronde melding (ADR-0038, optie 6A).
          .select((eb) => [heeftOpenTaak(eb).as('open_taak'), isGesloten('melding.id').as('gesloten')])
          .where('team', '=', team)
          .where('toegewezen_aan', '=', consulent)
          .execute()
      ).map((r) => ({
        id: r.id,
        zaaknummer: r.zaaknummer,
        status: parseStatus(r.status),
        gesloten: Boolean(r.gesloten),
        openTaak: Boolean(r.open_taak),
      })),
    voegTaakToe: async (taak) => {
      await trx.insertInto('taak').values({ soort: taak.soort, melding: taak.melding }).execute();
    },
    voegSignaalToe: async (s) => {
      await trx
        .insertInto('signaal')
        .values({ melding: s.melding, team: s.team, reden: s.reden, tijdstip: s.tijdstip })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class VerdeelOpslag implements Verdeeltransacties, OnverdeeldLezer {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) op het team of een melding wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verdeelopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }

  async onverdeeld(
    gemeente: GemeenteId,
    ontvangenVoor: string,
    dag: Kalenderdatum,
    hoogstens: number,
    na?: Onverdeeld,
  ): Promise<Onverdeeld[]> {
    const db = this.#databases.voor(gemeente);
    const teams = [...perTeam(await regelversies(db))].flatMap(([team, versies]) =>
      soortOp(versies, dag) === 'caseload' ? [team] : [],
    );
    const rijen = await db
      .selectFrom('melding as m')
      .select(['m.id', 'm.ontvangen_op'])
      .where('m.status', '=', 'nieuw')
      .where('m.toegewezen_aan', 'is', null)
      .where('m.ontvangen_op', '<', new Date(ontvangenVoor))
      .where(({ exists, not, selectFrom }) =>
        not(exists(selectFrom('toewijzing as t').select('t.id').whereRef('t.melding', '=', 'm.id'))),
      )
      .where((eb) => eb.not(isGesloten('m.id')))
      // Ook zonder verdeelregel, als de wijk nog niet is opgezocht (R-081).
      .where((eb) =>
        eb.or([
          eb.and([eb('m.wijkuitkomst', 'is', null), eb('m.wijkcode', 'is', null)]),
          ...(teams.length === 0 ? [] : [eb('m.team', 'in', teams)]),
        ]),
      )
      .where((eb) =>
        na === undefined
          ? eb.lit(true)
          : eb(eb.refTuple('m.ontvangen_op', 'm.id'), '>', eb.tuple(new Date(na.ontvangenOp), na.id)),
      )
      .orderBy('m.ontvangen_op')
      .orderBy('m.id')
      .limit(hoogstens)
      .execute();
    // Zonder tijdstip van ontvangst komt een melding hier niet: `ontvangen_op` is kleiner dan een tijdstip.
    return rijen.flatMap((r) => (r.ontvangen_op ? [{ id: r.id, ontvangenOp: r.ontvangen_op.toISOString() }] : []));
  }
}
