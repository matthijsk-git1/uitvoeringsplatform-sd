import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { personenverwijderaarIn } from '../../../personen/adapters/database/personen-verwijderen.js';
import type { Personenverwijderaar } from '../../../personen/application/personenopslag.js';
import { isLockTimeout } from '../../../bezet/lock-timeout.js';
import { MeldingBezet } from '../../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../../wmo-melding/domain/raadpleging.js';
import type { Vernietigopslag, Vernietigtransacties } from '../../application/vernietigen.js';
import { BEKENDGEMAAKT_OP, leesCategorieen, leesZaak } from './bewaring-opslag.js';
import { type PersoonInGebruik, persoonInGebruik } from './persoon-in-gebruik.js';

// Vernietigen in de database van één gemeente (R-036; ADR-0041, opties 3A en 4A; migraties 0038 en 0039), als de rol
// vernietiger_<gemeente>. Die rol leest alleen sleutels, de status en de audit zonder actor, en verwijdert alleen uit
// de tabellen van een zaak en van een persoon; wijzigen mag ze nergens. De lock op de melding neemt ze daarom met de
// functie `vergrendel_melding_voor_vernietigen` (migratie 0039).
//
// De vreemde sleutels zijn `no action`: de volgorde hieronder gaat van de bladeren naar de melding. Een tabel die
// ontbreekt, laat het verwijderen mislukken en de transactie terugdraaien; er blijft dus nooit een halve zaak achter.
// De auditregels, de oordelen en de verklaringen verwijzen niet met een sleutel en blijven staan (ST6).
//
// Alleen de database van de eigen gemeente; de zaak is altijd een parameter, nooit samengevoegde tekst.

type Trx = Transaction<Schema>;

/** Verwijdert de rijen van de zaak, van de bladeren naar de melding. Geeft de personen en de herkomsten terug. */
async function verwijderRijenVanZaak(trx: Trx, zaak: string): Promise<{ personen: string[]; herkomsten: string[] }> {
  const vanVerslag = sql`(select v.id from verslag v where v.melding = ${zaak})`;
  const vanBericht = sql`(select b.id from bericht b where b.melding = ${zaak})`;
  const vanAanvraag = sql`(select a.id from aanvraag a where a.melding = ${zaak})`;
  const vanToewijzing = sql`(select t.id from toewijzing_aanbieder t where t.melding = ${zaak})`;
  const vanUitgaandBericht = sql`(select u.id from uitgaand_bericht u where u.toewijzing in ${vanToewijzing})`;

  const stappen = [
    sql`delete from taakafhandeling where taak in (select t.id from taak t where t.melding = ${zaak})`,
    sql`delete from taak where melding = ${zaak}`,
    sql`delete from kennisgevingverzending where bericht in ${vanBericht}`,
    sql`delete from kennisgeving_opnieuw_instellen where bericht in ${vanBericht}`,
    sql`delete from bericht where melding = ${zaak}`,
    sql`delete from correctieafhandeling where verslag in ${vanVerslag}`,
    sql`delete from correctieverzoek where verslag in ${vanVerslag}`,
    sql`delete from reactie where verslag in ${vanVerslag}`,
    sql`delete from versieonderwerp where verslag in ${vanVerslag}`,
    sql`delete from verslagversie where verslag in ${vanVerslag}`,
    sql`delete from conceptonderwerp where verslag in ${vanVerslag}`,
    sql`delete from verslagconcept where verslag in ${vanVerslag}`,
    sql`delete from verslag where melding = ${zaak}`,
    sql`delete from documentvrijgave where document in (select d.id from document d where d.melding = ${zaak})`,
    sql`delete from document where melding = ${zaak}`,
    sql`delete from verzendpoging where bericht in ${vanUitgaandBericht}`,
    sql`delete from retourbericht where bericht in ${vanUitgaandBericht}`,
    sql`delete from uitgaand_bericht where toewijzing in ${vanToewijzing}`,
    sql`delete from toewijzing_aanbieder where melding = ${zaak}`,
    sql`delete from toets where aanvraag in ${vanAanvraag}`,
    sql`delete from aanvraagintrekking where aanvraag in ${vanAanvraag}`,
    sql`delete from beschikking_verzending where aanvraag in ${vanAanvraag}`,
    sql`delete from beschikking where aanvraag in ${vanAanvraag}`,
    sql`delete from aanbieding where aanvraag in ${vanAanvraag}`,
    sql`delete from conceptbeschikking where aanvraag in ${vanAanvraag}`,
    sql`delete from nagebootste_keten_aanwijzing where aanvraag in ${vanAanvraag}`,
    sql`delete from aanvraag where melding = ${zaak}`,
    sql`delete from contactmomentmelding where melding = ${zaak}`,
    sql`delete from signaal where melding = ${zaak}`,
    sql`delete from toewijzing where melding = ${zaak}`,
  ];
  for (const stap of stappen) await stap.execute(trx);

  const betrokken = await sql<{ persoon: string; koppelherkomst: string | null }>`
    delete from betrokkenheid where melding = ${zaak} returning persoon, koppelherkomst`.execute(trx);
  await sql`delete from melding where id = ${zaak}`.execute(trx);
  return {
    personen: [...new Set(betrokken.rows.map((r) => r.persoon))].sort(),
    herkomsten: betrokken.rows.flatMap((r) => (r.koppelherkomst === null ? [] : [r.koppelherkomst])),
  };
}

/**
 * R-036 (P9): de persoon gaat mee als geen enkel domein hem daarna nog kent (`persoon-in-gebruik.ts`; ADR-0042, optie
 * 4A). Geeft de herkomsten van de persoon terug, of undefined als hij blijft. De persoon zelf verwijdert de module
 * personen (ADR-0025).
 */
async function verwijderPersoonZonderZaak(
  trx: Trx,
  personen: Personenverwijderaar,
  persoon: string,
  inGebruik: PersoonInGebruik,
): Promise<string[] | undefined> {
  if (await inGebruik(trx, persoon)) return undefined;

  await sql`delete from kennisgeving_opnieuw_instellen where persoon = ${persoon}`.execute(trx);
  await sql`delete from kennisgevingverzending
    where voorkeur in (select k.id from kennisgevingvoorkeur k where k.persoon = ${persoon})
      or bericht in (select b.id from bericht b where b.persoon = ${persoon} and b.melding is null)`.execute(trx);
  // Een bericht bij een zaak houdt de persoon vast; hier staat er dus hoogstens een zonder zaak (KG9, AUD-039).
  await sql`delete from bericht where persoon = ${persoon} and melding is null`.execute(trx);
  await sql`delete from kennisgevingvoorkeur where persoon = ${persoon}`.execute(trx);
  await sql`delete from instemming_portaal where persoon = ${persoon}`.execute(trx);
  return personen.verwijder(persoon);
}

/** Een herkomst waar geen betrokkenheid en geen persoon meer naar verwijst, gaat mee. */
async function verwijderLozeHerkomst(trx: Trx, personen: Personenverwijderaar, herkomst: string): Promise<void> {
  const { rows } = await sql<{ koppelt: boolean }>`
    select exists (select 1 from betrokkenheid b where b.koppelherkomst = ${herkomst}) as koppelt`.execute(trx);
  if (rows[0]?.koppelt === false) await personen.verwijderHerkomstZonderPersoon(herkomst);
}

/**
 * Alles wat bij de zaak hoort weg, en elke persoon van de zaak waar daarna niets meer naar wijst. Geeft het aantal
 * verwijderde personen. Ook het herstel gebruikt dit, als de beheerrol, om een zaak met een verklaring opnieuw te
 * vernietigen (ADR-0041, optie 5A). `inGebruik` is alleen voor de test anders dan alle domeinen samen.
 */
export async function verwijderZaakMetPersonen(
  trx: Trx,
  melding: string,
  inGebruik: PersoonInGebruik = persoonInGebruik,
): Promise<{ readonly personen: number }> {
  const personenopslag = personenverwijderaarIn(trx);
  const { personen, herkomsten } = await verwijderRijenVanZaak(trx, melding);
  let weg = 0;
  for (const persoon of personen) {
    const vanPersoon = await verwijderPersoonZonderZaak(trx, personenopslag, persoon, inGebruik);
    if (vanPersoon === undefined) continue;
    weg += 1;
    herkomsten.push(...vanPersoon);
  }
  for (const herkomst of [...new Set(herkomsten)].sort()) {
    await verwijderLozeHerkomst(trx, personenopslag, herkomst);
  }
  return { personen: weg };
}

function opslagIn(trx: Trx, gemeente: GemeenteId): Vernietigopslag {
  return {
    categorieen: () => leesCategorieen(trx, 'wmo'),
    kandidaten: async () => {
      const { rows } = await sql<{ melding: string; bekendgemaakt_op: string }>`
        select z.melding, z.bekendgemaakt_op
        from (
          select m.id as melding, ${BEKENDGEMAAKT_OP} as bekendgemaakt_op
          from melding m
          where m.status = 'afgerond') z
        where z.bekendgemaakt_op is not null
        order by z.melding`.execute(trx);
      return rows.map((r) => ({ melding: r.melding, bekendgemaaktOp: kalenderdatum(r.bekendgemaakt_op) }));
    },
    zakenMetAkkoord: async () => {
      const { rows } = await sql<{ zaak: string }>`
        select o.zaak
        from vernietigingsoordeel o
        where o.oordeel = 'akkoord'
          and o.volgnummer = (select max(l.volgnummer) from vernietigingsoordeel l where l.zaak = o.zaak)
          and not exists (select 1 from vernietigingsverklaring v where v.zaak = o.zaak)
        order by o.zaak`.execute(trx);
      return rows.map((r) => r.zaak);
    },
    vergrendelMelding: async (id) => {
      const { rows } = await sql<{ team: string | null }>`
        select vergrendel_melding_voor_vernietigen(${id}) as team`.execute(trx);
      const team = rows[0]?.team;
      return team === null || team === undefined ? undefined : { team };
    },
    heeftVerklaring: async (zaak) =>
      (await trx.selectFrom('vernietigingsverklaring').select('zaak').where('zaak', '=', zaak).executeTakeFirst()) !==
      undefined,
    heeftTeamleider: async (team) =>
      (await trx
        .selectFrom('teamlid')
        .select('team')
        .where('team', '=', team)
        .where('rol', '=', 'teamleider')
        .limit(1)
        .executeTakeFirst()) !== undefined,
    zaak: (melding) => leesZaak(trx, gemeente, melding),
    oordelen: async (melding) =>
      (
        await trx
          .selectFrom('vernietigingsoordeel')
          .select(['volgnummer', 'oordeel', 'einddatum', 'door', 'tijdstip', 'laatste_wijziging'])
          .where('zaak', '=', melding)
          .orderBy('volgnummer')
          .execute()
      ).map((r) => {
        const tijdstip = new Date(r.tijdstip).toISOString();
        return {
          volgnummer: Number(r.volgnummer),
          // De check op de tabel laat alleen deze twee toe (migratie 0038).
          oordeel: r.oordeel as 'akkoord' | 'uitzondering',
          dag: kalenderdatum(datumInNederland(tijdstip)),
          tijdstip,
          door: r.door,
          laatsteWijziging: kalenderdatum(r.laatste_wijziging),
          einddatum: r.einddatum === null ? null : kalenderdatum(r.einddatum),
        };
      }),
    objectsleutels: async (melding) =>
      (
        await trx
          .selectFrom('document')
          .select('objectsleutel')
          .distinct()
          .where('melding', '=', melding)
          .orderBy('objectsleutel')
          .execute()
      ).map((r) => r.objectsleutel),
    stand: async () => {
      const { rows } = await sql<{ name: string }>`
        select name from kysely_migration order by name desc limit 1`.execute(trx);
      const stand = rows[0]?.name;
      if (stand === undefined) throw new Error('De database heeft geen stand: er is geen migratie uitgevoerd');
      return stand;
    },
    legVerklaringVast: async (v, objectsleutels) => {
      await trx
        .insertInto('vernietigingsverklaring')
        .values({
          zaak: v.zaak,
          categorie: v.categorie,
          omschrijving: v.omschrijving,
          bewaartermijn_jaren: v.bewaartermijnJaren,
          grondslag: v.grondslag,
          laatste_wijziging: v.laatsteWijziging,
          vroegste_dag: v.vroegsteDag,
          aanleiding: v.aanleiding,
          akkoord_door: v.akkoordDoor,
          akkoord_op: v.akkoordOp,
          vernietigd_op: v.vernietigdOp,
          systeem: v.systeem,
          versie: v.versie,
          wijze: v.wijze,
          aantal_documenten: v.aantalDocumenten,
        })
        .execute();
      if (objectsleutels.length > 0) {
        await trx
          .insertInto('te_vernietigen_object')
          .values(objectsleutels.map((objectsleutel) => ({ zaak: v.zaak, objectsleutel })))
          .execute();
      }
    },
    verwijderZaak: (melding) => verwijderZaakMetPersonen(trx, melding),
    // Als actor de databaserol, zoals het herstel (herstel.ts); nooit een naam.
    schrijfAudit: async (regel) => {
      await sql`
        insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
        values (${gemeente}, current_user, ${regel.actortype}, ${regel.handeling}, ${regel.objecttype}, ${regel.zaak},
          ${regel.doel})`.execute(trx);
    },
  };
}

/** Een vreemde sleutel die het verwijderen tegenhoudt: iemand legde intussen iets vast bij de zaak of de persoon. */
function isNogInGebruik(fout: unknown): boolean {
  return typeof fout === 'object' && fout !== null && (fout as { code?: unknown }).code === '23503';
}

export class VernietigOpslag implements Vernietigtransacties {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  /** Het commando geeft alleen de database van de ene gemeente mee; een andere is er dan niet. */
  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  /**
   * Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14), en een `23503` ook: een andere
   * transactie koppelde intussen iets aan de zaak of aan de persoon. De transactie is teruggedraaid, er is niets weg;
   * een volgende run toetst opnieuw. Bewust zonder `cause`: de fout van pg kan een waarde uit een rij noemen.
   */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Vernietigopslag) => Promise<T>): Promise<T> {
    try {
      return await this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente)));
    } catch (fout) {
      if (isLockTimeout(fout) || isNogInGebruik(fout)) throw new MeldingBezet();
      throw fout;
    }
  }
}
