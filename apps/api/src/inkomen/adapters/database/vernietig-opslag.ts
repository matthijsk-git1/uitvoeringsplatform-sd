import { sql, type Transaction } from 'kysely';
import {
  inVernietigtransactie,
  leesStand,
  schrijfBeheeraudit,
  schrijfVerklaring,
} from '../../../archief/adapters/database/verklaring-opslag.js';
import { ruimPersonenOp } from '../../../archief/adapters/database/persoon-opruimen.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { InkomensVernietigopslag, InkomensVernietigtransacties } from '../../application/vernietigen.js';
import { leesInkomenscategorieen } from './bewaring-opslag.js';
import { neemLock, vergrendelAanvraag } from './inkomens-opslag.js';
import { leesGeslotenZaken, leesVernietigingsoordelen } from './vernietigingslijst-opslag.js';

// Een dossier bijzondere bijstand vernietigen in de database van één gemeente (R-073; ADR-0041 en ADR-0050, aanvulling 2026-12-27; migratie 0114), als de rol
// vernietiger_<gemeente>. Die leest alleen nummers, dagen en de soort van een besluit, en wijzigt nergens iets: de draagkracht gaat via de functie
// `draagkracht_zonder_dossier`.
//
// De vreemde sleutels zijn `no action`: de volgorde gaat van de bladeren naar de aanvraag. Een tabel die ontbreekt, laat het verwijderen mislukken en de transactie
// terugdraaien. `inkomenssluiting.betaling` en `betaling_nagegaan` hebben geen sleutel naar de betaling; een integratietest zoekt daarom in elke tabel of er nog iets
// van het dossier staat. De auditregels, de oordelen en de verklaring blijven.

type Trx = Transaction<Schema>;

interface Gekoppeld {
  readonly persoon: string;
  readonly koppelherkomst: string;
}

/** Verwijdert alles van het dossier, en geeft de aanvrager en de partner die erbij stonden. De verklaring moet er al zijn: zonder haar blijft de draagkracht staan. */
async function verwijderRijen(trx: Trx, aanvraag: string): Promise<readonly Gekoppeld[]> {
  const betaling = sql`(select o.kenmerk from betaalopdracht o where o.aanvraag = ${aanvraag})`;
  const gevonden = sql`(select u.kenmerk from gevonden_betaling_uitkomst u where u.aanvraag = ${aanvraag})`;
  const bericht = sql`(select b.id from inkomensbericht b where b.aanvraag = ${aanvraag})`;
  // Een betaling die na een herstel is gevonden, noemt een naam en een rekeningnummer. Eerst welke het zijn, want de uitkomst gaat als eerste weg.
  const { rows: gevondenBetalingen } = await sql<{ kenmerk: string }>`
    delete from gevonden_betaling_uitkomst where kenmerk in ${gevonden} returning kenmerk`.execute(trx);

  const stappen = [
    ...gevondenBetalingen.map(({ kenmerk }) => sql`delete from gevonden_betaling where kenmerk = ${kenmerk}`),
    sql`delete from betaling_nagegaan where kenmerk in ${betaling}`,
    sql`delete from betaalvergelijking where kenmerk in ${betaling}`,
    sql`delete from betaalafhandeling where kenmerk in ${betaling}`,
    sql`delete from betaalbeslissing where kenmerk in ${betaling}`,
    sql`delete from betaalantwoord where kenmerk in ${betaling}`,
    sql`delete from betaalpoging where kenmerk in ${betaling}`,
    sql`delete from betaalvrijgave where kenmerk in ${betaling}`,
    sql`delete from betaalrekening where kenmerk in ${betaling}`,
    sql`delete from betaalopdracht where aanvraag = ${aanvraag}`,
    sql`delete from inkomenskennisgeving where bericht in ${bericht}`,
    sql`delete from inkomensbericht where aanvraag = ${aanvraag}`,
    sql`delete from inkomensbekendmaking_verbetering where aanvraag = ${aanvraag}`,
    sql`delete from inkomensbekendmaking where aanvraag = ${aanvraag}`,
    sql`delete from inkomensinstemming where aanvraag = ${aanvraag}`,
    sql`delete from inkomensrekening where aanvraag = ${aanvraag}`,
    sql`select draagkracht_zonder_dossier(${aanvraag})`,
    sql`delete from inkomensbesluit where aanvraag = ${aanvraag}`,
    sql`delete from inkomensterugsturing where aanvraag = ${aanvraag}`,
    sql`delete from inkomensaanbieding where aanvraag = ${aanvraag}`,
    sql`delete from inkomensbesluitconcept where aanvraag = ${aanvraag}`,
    sql`delete from inkomensberekening_andere_kosten where aanvraag = ${aanvraag}`,
    sql`delete from inkomensberekening_parameter where aanvraag = ${aanvraag}`,
    sql`delete from inkomensberekening_feit where aanvraag = ${aanvraag}`,
    sql`delete from inkomensberekening where aanvraag = ${aanvraag}`,
    sql`delete from inkomensontvangst where aanvraag = ${aanvraag}`,
    sql`delete from inkomensaanvulling where aanvraag = ${aanvraag}`,
    sql`delete from inkomensbeoordeling where aanvraag = ${aanvraag}`,
    sql`delete from inkomensmelding where aanvraag = ${aanvraag}`,
    sql`delete from inkomenssluiting where aanvraag = ${aanvraag}`,
    sql`delete from inkomensstukafhandeling where aanvraag = ${aanvraag}`,
    sql`delete from inkomensafhandeling where aanvraag = ${aanvraag}`,
    sql`delete from inkomensraadsbesluit where aanvraag = ${aanvraag}`,
    sql`delete from inkomensfeit where aanvraag = ${aanvraag}`,
    sql`delete from inkomensdocument where aanvraag = ${aanvraag}`,
    sql`delete from inkomensoppakking where aanvraag = ${aanvraag}`,
    sql`delete from inkomenstoewijzing where aanvraag = ${aanvraag}`,
  ];
  for (const stap of stappen) await stap.execute(trx);
  const { rows: partner } = await sql<Gekoppeld>`
    delete from inkomenspartner where aanvraag = ${aanvraag} returning persoon, koppelherkomst`.execute(trx);
  const { rows } = await sql<Gekoppeld>`
    delete from inkomensaanvraag where id = ${aanvraag} returning persoon, koppelherkomst`.execute(trx);
  if (rows.length === 0) throw new Error('De aanvraag was er niet meer bij het vernietigen');
  return [...rows, ...partner];
}

export async function verwijderDossierMetPersoon(trx: Trx, aanvraag: string): Promise<{ readonly personen: number }> {
  const gekoppeld = await verwijderRijen(trx, aanvraag);
  return ruimPersonenOp(
    trx,
    gekoppeld.map((g) => g.persoon),
    gekoppeld.map((g) => g.koppelherkomst),
  );
}

function opslagIn(trx: Trx, gemeente: GemeenteId): InkomensVernietigopslag {
  return {
    bewaarcategorieen: () => leesInkomenscategorieen(trx),
    geslotenZaken: () => leesGeslotenZaken(trx),
    geslotenZaak: async (id) => (await leesGeslotenZaken(trx, 'a.id', [id]))[0],
    vernietigingsoordelen: (aanvragen) => leesVernietigingsoordelen(trx, aanvragen),
    dossiersMetAkkoord: async () => {
      const { rows } = await sql<{ aanvraag: string }>`
        select o.aanvraag from inkomensvernietigingsoordeel o
        where o.oordeel = 'akkoord'
          and o.volgnummer = (select max(l.volgnummer) from inkomensvernietigingsoordeel l where l.aanvraag = o.aanvraag)
          and not exists (select 1 from vernietigingsverklaring v where v.zaak = o.aanvraag)`.execute(trx);
      return rows.map((r) => r.aanvraag);
    },
    vergrendelDossier: async (id) => {
      await vergrendelAanvraag(trx, id);
      const rij = await trx.selectFrom('inkomensaanvraag').select('team').where('id', '=', id).executeTakeFirst();
      // Na de aanvraag de betalingen, zoals bij een besluit (ADR-0049): een antwoord van het financiële systeem kan het dossier weer openen.
      const { rows } = await sql<{ kenmerk: string }>`
        select kenmerk from betaalopdracht where aanvraag = ${id} order by kenmerk collate "C"`.execute(trx);
      for (const { kenmerk } of rows) await neemLock(trx, `betaling:${kenmerk}`);
      return rij;
    },
    heeftTeamleider: async (team) =>
      (await trx
        .selectFrom('teamlid')
        .select('team')
        .where('team', '=', team)
        .where('rol', '=', 'inkomensteamleider')
        .limit(1)
        .executeTakeFirst()) !== undefined,
    akkoordgever: async (volgnummer) => {
      const { actor, tijdstip } = await trx
        .selectFrom('inkomensvernietigingsoordeel')
        .select(['actor', 'tijdstip'])
        .where('volgnummer', '=', String(volgnummer))
        .executeTakeFirstOrThrow();
      return { door: actor, tijdstip: tijdstip.toISOString() };
    },
    objectsleutels: async (id) =>
      (
        await trx
          .selectFrom('inkomensdocument')
          .select('objectsleutel')
          .distinct()
          .where('aanvraag', '=', id)
          .orderBy('objectsleutel')
          .execute()
      ).map((r) => r.objectsleutel),
    stand: () => leesStand(trx),
    legVerklaringVast: (verklaring, sleutels) => schrijfVerklaring(trx, verklaring, sleutels),
    verwijderDossier: (id) => verwijderDossierMetPersoon(trx, id),
    schrijfAudit: (regel) => schrijfBeheeraudit(trx, gemeente, regel),
  };
}

export class InkomensVernietigOpslag implements InkomensVernietigtransacties {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  /** Het commando geeft alleen de database van de ene gemeente mee; een andere is er dan niet. */
  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  binnen<T>(gemeente: GemeenteId, werk: (opslag: InkomensVernietigopslag) => Promise<T>): Promise<T> {
    return inVernietigtransactie(this.#databases.voor(gemeente), (trx) => werk(opslagIn(trx, gemeente)));
  }
}
