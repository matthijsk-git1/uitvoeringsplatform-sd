import { type InsertObject, sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { wmoOpenWerk } from '../../../wmo-melding/adapters/database/open-werk.js';
import { leesParameters } from '../../../inkomen/adapters/database/parameters.js';
import { inkomenOpenWerk } from '../../../inkomen/adapters/database/open-werk.js';
import { jeugdOpenWerk } from '../../../jeugd/adapters/database/open-werk.js';
import type { Doel } from '../../../autorisatie/domain/doel.js';
import { DOMEINEN, type Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import { parseRolInTeam } from '../../../autorisatie/domain/teamrollen.js';
import { ondertekeningsrijen } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type {
  Beheeropslag,
  Beheertransacties,
  MedewerkerRij,
  Ondertekeningswijziging,
  Teamwijziging,
  TeamRij,
  Verdeelregelwijziging,
} from '../../application/poorten.js';
import { SOORTEN_TEAMWIJZIGING } from '../../domain/beheer.js';
import { hoogsteVersie, parseVerdeelsoort } from '../../../wmo-melding/domain/verdeelregel.js';
import { parseSoort } from '../../../gebruik/domain/gebruik.js';
import { leesControles } from '../../../controle/adapters/database/controle-lezen.js';
import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { regelversies, wijkteams } from '../../../wmo-melding/adapters/database/verdeelregel-lezen.js';
import { aanbodopslag } from './aanbod-opslag.js';
import { leesInrichting } from './inrichting-lezen.js';
import { namenBijWijziging } from './naam-bij-wijziging.js';
import { voorstelopslag } from './voorstel-opslag.js';

// De opslag van het beheer (R-023, ADR-0035). `databases` verbindt als teambeheer_<gemeente> (migratie 0027,
// `leesTeambeheerConfiguratie`), niet als de app-rol: die mag teams alleen lezen. Elke transactie zet eerst de
// beheerder als actor voor de trigger van migratie 0026 (`set_config(..., true)` geldt alleen voor deze transactie);
// zonder die instelling weigert de trigger elke wijziging van deze rol.

/**
 * Het open werk van een medewerker in een team, per domein (ADR-0042, optie 4A). Het beheer telt ze op en zegt alleen "nog
 * werk in dit team", nooit van welk domein (dreigingsmodel `jeugd.md` JG-I7).
 */
const OPEN_WERK_PER_DOMEIN: Readonly<
  Record<Domein, (trx: Transaction<Schema>, team: string, medewerker: string) => Promise<number>>
> = { wmo: wmoOpenWerk, jeugd: jeugdOpenWerk, inkomen: inkomenOpenWerk };

/** Waar de instelling het ontvangende team van een domein bewaart (AUD-017). */
const ONTVANGEND_TEAM = { wmo: 'wmo_team', jeugd: 'jeugdteam', inkomen: 'inkomensteam' } as const satisfies Readonly<
  Record<Domein, string>
>;

const teamsMetOntvangst = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('team as t')
    .leftJoin('gemeente_instelling as i', (join) =>
      join.on((eb) =>
        eb.or([
          eb('i.wmo_team', '=', eb.ref('t.id')),
          eb('i.jeugdteam', '=', eb.ref('t.id')),
          eb('i.inkomensteam', '=', eb.ref('t.id')),
        ]),
      ),
    )
    .select(['t.id', 't.naam', 't.domein', 'i.wmo_team', 'i.jeugdteam', 'i.inkomensteam']);

function teamUit(rij: {
  id: string;
  naam: string;
  domein: string;
  wmo_team: string | null;
  jeugdteam: string | null;
  inkomensteam: string | null;
}): TeamRij {
  const domein = DOMEINEN.find((d): d is Domein => d === rij.domein);
  if (domein === undefined) throw new Error(`Onbekend domein van een team: ${JSON.stringify(rij.domein)}`);
  return { id: rij.id, naam: rij.naam, domein, ontvangtNieuweZaken: rij[ONTVANGEND_TEAM[domein]] === rij.id };
}

const medewerkersMetInlog = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('medewerker')
    .leftJoin('ooit_ingelogd', 'ooit_ingelogd.medewerker', 'medewerker.id')
    .select(['medewerker.id', 'medewerker.weergavenaam', 'ooit_ingelogd.medewerker as ingelogd']);

const medewerkerUit = (rij: { id: string; weergavenaam: string; ingelogd: string | null }): MedewerkerRij => ({
  id: rij.id,
  naam: rij.weergavenaam,
  ingelogd: rij.ingelogd !== null,
});

function soortUit(waarde: string): Teamwijziging['soort'] {
  const soort = SOORTEN_TEAMWIJZIGING.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekende wijziging van een team: ${JSON.stringify(waarde)}`);
  return soort;
}

function soortVastlegging(rij: { tijdstip: Date | null; ingetrokken: boolean }): Ondertekeningswijziging['soort'] {
  if (rij.tijdstip === null) return 'beginstand';
  return rij.ingetrokken ? 'ingetrokken' : 'vastgelegd';
}

function soortRegelwijziging(rij: { soort: string; ingetrokken: boolean }): Verdeelregelwijziging['soort'] {
  if (rij.soort === 'beginstand') return 'beginstand';
  if (rij.soort === 'verwijderen') return 'verwijderd';
  return rij.ingetrokken ? 'ingetrokken' : 'vastgelegd';
}

/** Het doel waarmee de triggers vastleggen: teams en leden (migratie 0026) een ander dan de inrichting (migratie 0065). */
async function zetDoel(trx: Transaction<Schema>, doel: Doel): Promise<void> {
  await sql`select set_config('uitvoeringsplatform.doel', ${doel}, true)`.execute(trx);
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Beheeropslag {
  /** De triggers van de inrichting (migratie 0065) nemen dit doel over, in plaats van dat van de teams. */
  const metDoel =
    (doel: Doel) =>
    async (werk: () => Promise<unknown>): Promise<void> => {
      await zetDoel(trx, doel);
      await werk();
      await zetDoel(trx, 'toegang inrichten');
    };
  const alsInrichting = metDoel('inrichting beheren');
  const voegToe = (rij: InsertObject<Schema, 'ondertekening'>) =>
    alsInrichting(() => trx.insertInto('ondertekening').values(rij).execute());
  const aanbod = aanbodopslag(trx);
  return {
    // Dezelfde sleutel als verdelen, herverdelen en overdragen (`verdeel-opslag.ts`): ze wachten op elkaar (BE-T3).
    vergrendelTeam: async (team) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${team}`}, 0))`.execute(trx);
    },
    vergrendelMedewerker: async (medewerker) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`medewerker:${medewerker}`}, 0))`.execute(trx);
    },
    teams: async () => (await teamsMetOntvangst(trx).execute()).map(teamUit),
    team: async (id) => {
      const rij = await teamsMetOntvangst(trx).where('t.id', '=', id).executeTakeFirst();
      return rij && teamUit(rij);
    },
    leden: async (teams) => {
      if (teams.length === 0) return [];
      const rijen = await trx
        .selectFrom('teamlid')
        .leftJoin('medewerker', 'medewerker.id', 'teamlid.medewerker')
        .leftJoin('ooit_ingelogd', 'ooit_ingelogd.medewerker', 'teamlid.medewerker')
        .select([
          'teamlid.team',
          'teamlid.medewerker',
          'teamlid.rol',
          'medewerker.weergavenaam',
          'ooit_ingelogd.medewerker as ingelogd',
        ])
        .where('teamlid.team', 'in', teams)
        .execute();
      return rijen.map((r) => ({
        team: r.team,
        medewerker: r.medewerker,
        rol: parseRolInTeam(r.rol),
        naam: r.weergavenaam,
        ingelogd: r.ingelogd !== null,
      }));
    },
    // Alleen de view van migratie 0077: op de geschiedenis zelf heeft deze rol geen rechten.
    wijzigingen: async (team, hoogstens) => {
      const rijen = await trx
        .selectFrom('teamwijziging as w')
        .leftJoin(namenBijWijziging(trx, 'a'), 'a.id', 'w.actor')
        .leftJoin('medewerker as m', 'm.id', 'w.medewerker')
        .select(['w.tijdstip', 'w.soort', 'w.actor', 'w.actortype', 'w.naam', 'w.naam_oud', 'w.medewerker', 'w.rol'])
        .select(['a.weergavenaam as naam_actor', 'm.weergavenaam as naam_lid'])
        .where('w.team', '=', team)
        .orderBy('w.tijdstip', 'desc')
        .orderBy('w.bron', 'desc')
        .orderBy('w.nummer', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        soort: soortUit(r.soort),
        door: r.actortype === 'medewerker' ? { id: r.actor, naam: r.naam_actor } : null,
        naam: r.naam,
        naamOud: r.naam_oud,
        lid: r.medewerker === null ? null : { id: r.medewerker, naam: r.naam_lid },
        rol: r.rol === null ? null : parseRolInTeam(r.rol),
      }));
    },
    medewerkers: async () => (await medewerkersMetInlog(trx).execute()).map(medewerkerUit),
    medewerker: async (id) => {
      const rij = await medewerkersMetInlog(trx).where('medewerker.id', '=', id).executeTakeFirst();
      return rij && medewerkerUit(rij);
    },
    openWerk: async (team, medewerker) => {
      let aantal = 0;
      for (const tel of Object.values(OPEN_WERK_PER_DOMEIN)) aantal += await tel(trx, team, medewerker);
      return aantal;
    },
    ontvangendTeam: async (domein) => {
      const rij = await trx
        .selectFrom('gemeente_instelling')
        .select(['wmo_team', 'jeugdteam', 'inkomensteam'])
        .executeTakeFirst();
      return rij?.[ONTVANGEND_TEAM[domein]] ?? null;
    },
    kiesOntvangendTeam: (domein, team) =>
      alsInrichting(() =>
        trx
          .updateTable('gemeente_instelling')
          .set({ [ONTVANGEND_TEAM[domein]]: team })
          .execute(),
      ),
    maakTeam: async (team) => {
      await trx.insertInto('team').values(team).execute();
    },
    hernoemTeam: async (team) => {
      await trx.updateTable('team').set({ naam: team.naam }).where('id', '=', team.id).execute();
    },
    voegLidToe: async (team, medewerker, rol) => {
      await trx.insertInto('teamlid').values({ team, medewerker, rol }).execute();
    },
    beeindigLid: async (team, medewerker, rol) => {
      await trx
        .deleteFrom('teamlid')
        .where('team', '=', team)
        .where('medewerker', '=', medewerker)
        .where('rol', '=', rol)
        .execute();
    },
    voegMedewerkerToe: async (medewerker) => {
      await trx.insertInto('medewerker').values({ id: medewerker.id, weergavenaam: medewerker.naam }).execute();
    },
    wijzigNaam: async (medewerker) => {
      await trx
        .updateTable('medewerker')
        .set({ weergavenaam: medewerker.naam })
        .where('id', '=', medewerker.id)
        .execute();
    },
    beheerdernaam: async (id) => {
      const rij = await trx.selectFrom('beheerdernaam').select('weergavenaam').where('id', '=', id).executeTakeFirst();
      return rij?.weergavenaam ?? null;
    },
    // Twee eerste wijzigingen tegelijk van dezelfde beheerder: de tweede wacht op de eerste en schrijft dezelfde naam.
    bewaarBeheerdernaam: async (id, weergavenaam) => {
      await trx
        .insertInto('beheerdernaam')
        .values({ id, weergavenaam })
        .onConflict((oc) => oc.column('id').doUpdateSet({ weergavenaam }))
        .execute();
    },
    vergrendelOndertekening: async (domein) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`ondertekening:${domein}`}, 0))`.execute(trx);
    },
    ondertekeningen: (domein) => ondertekeningsrijen(trx, domein),
    // Alleen de view van migratie 0117, zoals bij een team.
    ondertekeningswijzigingen: async (domein, hoogstens) => {
      const rijen = await trx
        .selectFrom('ondertekening_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.ingetrokken', 'w.geldt_van', 'w.functie'])
        .select(['w.mandaatbesluit', 'm.weergavenaam'])
        .where('w.domein', '=', domein)
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actor !== null && r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        soort: soortVastlegging(r),
        ingangsdag: kalenderdatum(r.geldt_van),
        functie: r.functie,
        mandaatbesluit: r.mandaatbesluit,
      }));
    },
    aangebodenOndertekeningen: (domein) =>
      trx
        .selectFrom('aangeboden_ondertekening')
        .select(['functie', 'mandaatbesluit', 'aantal'])
        .where('domein', '=', domein)
        .execute(),
    voegOndertekeningToe: (domein, { geldtVan, functie, mandaatbesluit }) =>
      voegToe({ domein, geldt_van: geldtVan, functie, mandaatbesluit }),
    trekOndertekeningIn: (domein, geldtVan) => voegToe({ domein, geldt_van: geldtVan, ingetrokken: true }),
    verdeelregelversies: (team) => regelversies(trx, team),
    // Alleen de views en de functie van migratie 0120: geen geschiedenis, geen meldingen en geen afwezigheid.
    verdeelregelwijzigingen: async (team, hoogstens) => {
      const rijen = await trx
        .selectFrom('verdeelregel_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.soort', 'w.verdeling', 'w.geldt_van', 'w.ingetrokken'])
        .select('m.weergavenaam')
        .where('w.team', '=', team)
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actor !== null && r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        soort: soortRegelwijziging(r),
        verdeling: parseVerdeelsoort(r.verdeling),
        ingangsdag: r.geldt_van === null ? null : kalenderdatum(r.geldt_van),
      }));
    },
    verdeelbezetting: async (team, dag) => {
      const { rows } = await sql<{ doenMee: number; afwezig: number; nooitIngelogd: number }>`
        select doen_mee as "doenMee", afwezig, nooit_ingelogd as "nooitIngelogd" from verdeelbezetting(${team}, ${dag}::date)`.execute(
        trx,
      );
      return rows[0] ?? { doenMee: 0, afwezig: 0, nooitIngelogd: 0 };
    },
    onverdeeld: async (team) => {
      const rij = await trx
        .selectFrom('onverdeelde_melding')
        .select(['te_verdelen', 'voor_teamleider'])
        .where('team', '=', team)
        .executeTakeFirst();
      return { teVerdelen: rij?.te_verdelen ?? 0, voorTeamleider: rij?.voor_teamleider ?? 0 };
    },
    voegVerdeelregelToe: async (team, { soort, geldtVan, ingetrokken }) => {
      const versies = await regelversies(trx, team);
      const versie = hoogsteVersie(versies) + 1;
      const id = versies.find((v) => v.versie === versie - 1)?.id ?? `verdeelregel-${team}`;
      await alsInrichting(() =>
        trx.insertInto('verdeelregel').values({ id, versie, team, soort, geldt_van: geldtVan, ingetrokken }).execute(),
      );
    },
    vergrendelSignaalgrens: async (termijn) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`signaalgrens:${termijn}`}, 0))`.execute(trx);
    },
    signaalgrenzen: () => leesSignaalgrenzen(trx),
    // Alleen de view en de functie van migratie 0121: geen geschiedenis en geen zaken.
    signaalgrenswijzigingen: async (termijn, hoogstens) => {
      const rijen = await trx
        .selectFrom('signaalgrens_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.dagen', 'w.geldt_van', 'm.weergavenaam'])
        .where('w.termijn', '=', termijn)
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        soort: r.dagen === null ? 'ingetrokken' : 'vastgelegd',
        dagen: r.dagen,
        ingangsdag: kalenderdatum(r.geldt_van),
      }));
    },
    lopendeZaken: async (termijn) => {
      const { rows } = await sql<{
        begindag: string;
        gevraagd_op: string | null;
        uiterlijk: string | null;
        aangevuld_op: string | null;
        aantal: number;
        uitstel: { eersteDag: string; laatsteDag: string }[];
      }>`select * from lopende_termijnen(${termijn})`.execute(trx);
      return rows.map((r) => ({
        begindag: kalenderdatum(r.begindag),
        aanvulling:
          r.gevraagd_op === null || r.uiterlijk === null
            ? null
            : {
                gevraagdOp: kalenderdatum(r.gevraagd_op),
                uiterlijk: kalenderdatum(r.uiterlijk),
                aangevuldOp: r.aangevuld_op === null ? null : kalenderdatum(r.aangevuld_op),
              },
        uitstel: r.uitstel.map((u) => ({
          eersteDag: kalenderdatum(u.eersteDag),
          laatsteDag: kalenderdatum(u.laatsteDag),
        })),
        aantal: r.aantal,
      }));
    },
    voegSignaalgrensToe: ({ termijn, geldtVan, dagen }) =>
      alsInrichting(() => trx.insertInto('signaalgrens').values({ termijn, geldt_van: geldtVan, dagen }).execute()),
    vergrendelWijk: async (wijkcode) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`wijkteam:${wijkcode}`}, 0))`.execute(trx);
    },
    wijken: async () => {
      const laatste = await trx
        .selectFrom('wijktabel')
        .select('peildatum')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirst();
      return {
        peildatum: laatste === undefined ? null : kalenderdatum(laatste.peildatum),
        wijken: await trx.selectFrom('wijk').select(['code', 'naam', 'vervallen']).execute(),
      };
    },
    wijkteams: () => wijkteams(trx),
    // Alleen de view van migratie 0126: geen geschiedenis van andere tabellen.
    wijkteamwijzigingen: async (hoogstens) => {
      const rijen = await trx
        .selectFrom('wijkteam_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .leftJoin('team as t', 't.id', 'w.team')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.wijkcode', 'w.geldt_van', 'w.ingetrokken', 'w.team'])
        .select(['m.weergavenaam', 't.naam'])
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        soort: r.ingetrokken ? 'ingetrokken' : 'vastgelegd',
        wijkcode: r.wijkcode,
        team: r.team === null ? null : { id: r.team, naam: r.naam ?? r.team },
        ingangsdag: kalenderdatum(r.geldt_van),
      }));
    },
    voegWijkteamToe: ({ wijkcode, geldtVan, team, ingetrokken }) =>
      alsInrichting(() =>
        trx.insertInto('wijkteam').values({ wijkcode, geldt_van: geldtVan, team, ingetrokken }).execute(),
      ),
    teltGebruik: async () =>
      (await trx.selectFrom('gemeente_instelling').select('gebruik_tellen').executeTakeFirst())?.gebruik_tellen ??
      false,
    zetGebruikTellen: async (tellen) => {
      let anders = false;
      // Hetzelfde slot als het tellen (`gebruik-opslag.ts`): een telling die onderweg is, komt hier vóór, of ziet straks de nieuwe stand.
      await sql`select pg_advisory_xact_lock(hashtextextended('gebruik tellen', 0))`.execute(trx);
      await alsInrichting(async () => {
        const uitkomst = await trx
          .updateTable('gemeente_instelling')
          .set({ gebruik_tellen: tellen })
          .where('gebruik_tellen', '!=', tellen)
          .executeTakeFirst();
        anders = uitkomst.numUpdatedRows > 0n;
      });
      return anders;
    },
    gebruikstellers: async () => {
      const rijen = await trx.selectFrom('gebruiksteller').selectAll().execute();
      return rijen.map((r) => ({ ...r, week: kalenderdatum(r.week), soort: parseSoort(r.soort) }));
    },
    wisGebruikstellers: async () => {
      await trx.deleteFrom('gebruiksteller').execute();
    },
    vergrendelControle: async (controle) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`controle:${controle}`}, 0))`.execute(trx);
    },
    controles: () => leesControles(trx),
    // Alleen de view en de functie van migratie 0122: geen geschiedenis en geen zaken.
    controlewijzigingen: async (controle, hoogstens) => {
      const rijen = await trx
        .selectFrom('controle_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .leftJoin('voorstel as v', 'v.id', 'w.voorstel')
        .leftJoin(namenBijWijziging(trx, 'n'), 'n.id', 'v.actor')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.aan', 'w.geldt_van', 'm.weergavenaam'])
        .select(['v.actor as voorgesteld_door', 'v.waarom', 'n.weergavenaam as naam_voorgesteld'])
        .where('w.controle', '=', controle)
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actor !== null && r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        soort: r.tijdstip === null ? 'beginstand' : r.aan === null ? 'ingetrokken' : 'vastgelegd',
        aan: r.aan,
        ingangsdag: kalenderdatum(r.geldt_van),
        voorstel:
          r.voorgesteld_door === null || r.waarom === null
            ? null
            : { door: { id: r.voorgesteld_door, naam: r.naam_voorgesteld }, waarom: r.waarom },
      }));
    },
    aangebodenPerToets: async () => {
      const { rows } = await sql<{ toets: string; aantal: number }>`select * from aangeboden_per_toets()`.execute(trx);
      return rows.map(({ toets, aantal }) => ({ metToets: toets === 'altijd', aantal }));
    },
    zetControleAan: (controle, geldtVan) =>
      alsInrichting(() => trx.insertInto('controle').values({ controle, geldt_van: geldtVan, aan: true }).execute()),
    trekControleIn: (controle, geldtVan) =>
      alsInrichting(() => trx.insertInto('controle').values({ controle, geldt_van: geldtVan, aan: null }).execute()),
    vergrendelBeleid: async () => {
      await sql`select pg_advisory_xact_lock(hashtextextended('beleid', 0))`.execute(trx);
    },
    parameters: () => leesParameters(trx),
    // Alleen de view van migratie 0124: één regel per vastlegging.
    beleidswijzigingen: async (hoogstens) => {
      const rijen = await trx
        .selectFrom('beleid_wijziging as w')
        .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
        .leftJoin('voorstel as v', 'v.id', 'w.voorstel')
        .leftJoin(namenBijWijziging(trx, 'n'), 'n.id', 'v.actor')
        .select(['w.tijdstip', 'w.actor', 'w.actortype', 'w.geldt_van', 'w.geldt_tot_en_met', 'w.bron'])
        .select(['m.weergavenaam', 'v.actor as voorgesteld_door', 'v.waarom', 'n.weergavenaam as naam_voorgesteld'])
        .orderBy('w.id', 'desc')
        .limit(hoogstens)
        .execute();
      return rijen.map((r) => ({
        tijdstip: r.tijdstip,
        door: r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
        ingangsdag: kalenderdatum(r.geldt_van),
        laatsteDag: kalenderdatum(r.geldt_tot_en_met),
        bron: r.bron,
        voorstel:
          r.voorgesteld_door === null || r.waarom === null
            ? null
            : { door: { id: r.voorgesteld_door, naam: r.naam_voorgesteld }, waarom: r.waarom },
      }));
    },
    ...voorstelopslag(trx, alsInrichting, metDoel('inrichting goedkeuren')),
    ...aanbod,
    legAanbodVast: (vastleggingen) => alsInrichting(() => aanbod.legAanbodVast(vastleggingen)),
    inrichting: () => leesInrichting(trx),
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class BeheerOpslag implements Beheertransacties {
  readonly #databases: GemeenteDatabases;

  /** `databases` met de verbindingen van teambeheer_<gemeente> (`leesTeambeheerConfiguratie`). */
  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, actor: string, werk: (opslag: Beheeropslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute(async (trx) => {
          await sql`select set_config('uitvoeringsplatform.actor', ${actor}, true)`.execute(trx);
          await zetDoel(trx, 'toegang inrichten');
          return werk(opslagIn(trx, gemeente));
        }),
    );
  }
}
