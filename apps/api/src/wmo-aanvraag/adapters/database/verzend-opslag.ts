import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Verzendopslag, Verzendtransacties } from '../../application/ketenverzender.js';
import { AANLEIDINGEN_RETOURTAAK } from '../../../wmo-melding/domain/taak.js';
import { opnieuwAlsTransportfoutVoor, UITKOMSTEN_POGING } from '../../../berichtenverkeer/domain/verzending.js';

// De uitgaande wachtrij voor de verzender (R-033, R-032; ADR-0038, optie 2A en 4A; migratie 0032). Draait als de rol
// ketenverzender_<gemeente>: de wachtrij en de toewijzing lezen, een poging, een retourbericht en een auditregel
// toevoegen, en een taak `retourbericht` (migratie 0034 en 0064). Twee verzenders tegelijk: elk bericht pas na pg_try_advisory_xact_lock; wie het slot niet krijgt, slaat
// het bericht over. De unieke index op de poging `aangenomen` en de sleutel van het retourbericht vangen de rest.

/** [P] Hoogstens zoveel berichten per gemeente per ronde, per soort werk; de rest volgt in de volgende ronde. */
export const PER_RONDE = 100;

const tijd = (waarde: Date | string): string => new Date(waarde).toISOString();
/** Een `date` komt als tekst of als Date (middernacht UTC) uit de driver; altijd JJJJ-MM-DD terug. */
const dag = (waarde: Date | string): string =>
  typeof waarde === 'string' ? waarde.slice(0, 10) : waarde.toISOString().slice(0, 10);

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Verzendopslag {
  return {
    bericht: async (id) => {
      const rij = await trx
        .selectFrom('uitgaand_bericht')
        .select(['id', 'identificatie', 'dagtekening'])
        .where('id', '=', id)
        .executeTakeFirst();
      return rij && { id: rij.id, identificatie: rij.identificatie, dagtekening: dag(rij.dagtekening) };
    },
    inhoud: async (id) =>
      (await trx.selectFrom('uitgaand_bericht').select('inhoud').where('id', '=', id).executeTakeFirst())?.inhoud,
    pogingen: async (bericht) =>
      (
        await trx
          .selectFrom('verzendpoging')
          .select(['uitkomst', 'tijdstip'])
          .where('bericht', '=', bericht)
          .orderBy('volgnummer')
          .execute()
      ).map((r) => {
        const uitkomst = UITKOMSTEN_POGING.find((u) => u === r.uitkomst);
        if (uitkomst === undefined) throw new Error('Onbekende uitkomst van een verzendpoging in de database');
        return { uitkomst, tijdstip: tijd(r.tijdstip) };
      }),
    heeftRetourbericht: async (bericht) =>
      (await trx.selectFrom('retourbericht').select('bericht').where('bericht', '=', bericht).executeTakeFirst()) !==
      undefined,
    meldingBij: async (bericht) =>
      (
        await trx
          .selectFrom('uitgaand_bericht as b')
          .innerJoin('toewijzing_aanbieder as t', 't.id', 'b.toewijzing')
          .select('t.melding')
          .where('b.id', '=', bericht)
          .executeTakeFirst()
      )?.melding,
    retourtakenBij: async (bericht) =>
      (
        await trx
          .selectFrom('taak')
          .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
          .select(['taak.aanleiding', 'taakafhandeling.taak as afhandeling'])
          .where('taak.uitgaand_bericht', '=', bericht)
          .execute()
      ).map((r) => {
        const aanleiding = AANLEIDINGEN_RETOURTAAK.find((a) => a === r.aanleiding);
        if (aanleiding === undefined) throw new Error('Onbekende aanleiding van een taak in de database');
        return { aanleiding, afgehandeld: r.afhandeling !== null };
      }),
    voegRetourtaakToe: async (taak) => {
      await trx
        .insertInto('taak')
        .values({
          soort: 'retourbericht',
          melding: taak.melding,
          persoon: null,
          kandidaat: null,
          correctieverzoek: null,
          uitgaand_bericht: taak.bericht,
          aanleiding: taak.aanleiding,
        })
        .execute();
    },
    voegPogingToe: async (poging) => {
      await trx.insertInto('verzendpoging').values(poging).execute();
    },
    voegRetourberichtToe: async (retour) => {
      await trx
        .insertInto('retourbericht')
        .values({
          bericht: retour.bericht,
          uitkomst: retour.uitkomst,
          retourcodes: [...retour.retourcodes],
          identificatie_retour: retour.identificatieRetour,
          dagtekening_retour: retour.dagtekeningRetour,
          ontvangen_op: retour.ontvangenOp,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class VerzendOpslag implements Verzendtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async teVersturen(gemeente: GemeenteId, nu: string, opnieuwNaSeconden: number): Promise<string[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('uitgaand_bericht as b')
      .select('b.id')
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('verzendpoging as p')
              .select(sql`1`.as('een'))
              .whereRef('p.bericht', '=', 'b.id')
              .where((p) =>
                p.or([
                  p('p.uitkomst', '=', 'aangenomen'),
                  p('p.tijdstip', '>', new Date(opnieuwAlsTransportfoutVoor(nu, opnieuwNaSeconden))),
                ]),
              ),
          ),
        ),
      )
      .orderBy('b.gemaakt_op')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => r.id);
  }

  async wachtendOpRetour(gemeente: GemeenteId): Promise<string[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('uitgaand_bericht as b')
      .innerJoin('verzendpoging as p', (join) =>
        join.onRef('p.bericht', '=', 'b.id').on('p.uitkomst', '=', 'aangenomen'),
      )
      .select('b.id')
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('retourbericht as r')
              .select(sql`1`.as('een'))
              .whereRef('r.bericht', '=', 'b.id'),
          ),
        ),
      )
      // [A] De oudste aanname eerst. Een bericht dat nooit antwoord krijgt blijft vooraan staan: met PER_RONDE of meer
      // zulke berichten vraagt elke ronde dezelfde na en komen nieuwere niet aan de beurt. In de PoC komt dat niet
      // voor; vóór een echte keten moet de verzender rouleren ([Q] in ADR-0038, aanvulling C5).
      .orderBy('p.tijdstip')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => r.id);
  }

  async metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Verzendopslag) => Promise<T>,
  ): Promise<T | undefined> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        const { rows } = await sql<{ slot: boolean }>`
          select pg_try_advisory_xact_lock(hashtextextended(${`uitgaand bericht:${bericht}`}, 0)) as slot`.execute(trx);
        return rows[0]?.slot ? werk(opslagIn(trx, gemeente)) : undefined;
      });
  }
}
