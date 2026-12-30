import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Verzendopslag, Verzendtransacties } from '../../application/ketenverzender.js';
import { retourtakenBij, voegRetourtaakToe } from '../../../wmo-melding/adapters/database/retourtaak-opslag.js';
import { opnieuwAlsTransportfoutVoor, UITKOMSTEN_POGING } from '../../../berichtenverkeer/domain/verzending.js';
import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';

// De uitgaande wachtrij voor de verzender (R-033, R-032; ADR-0038, optie 2A en 4A; migratie 0032). Draait als de rol
// ketenverzender_<gemeente>: de wachtrij en de toewijzing lezen, een poging, een retourbericht en een auditregel
// toevoegen, en een taak `retourbericht` via de opslag van wmo-melding (ADR-0037; migratie 0034 en 0064). Wijzigen kan alleen een poging die nog geen uitkomst heeft, één keer
// (migratie 0072). Twee verzenders tegelijk: elk bericht pas na een eigen slot; wie het slot niet krijgt, slaat het bericht over. De unieke index op de poging `aangenomen` en de sleutel van het retourbericht vangen de rest.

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
    retourtakenBij: (bericht) => retourtakenBij(trx, bericht),
    voegRetourtaakToe: (taak) => voegRetourtaakToe(trx, taak),
    voegPogingToe: async (poging) => {
      await trx.insertInto('verzendpoging').values(poging).execute();
    },
    legUitkomstVast: async (bericht, volgnummer, uitkomst) => {
      const { numUpdatedRows } = await trx
        .updateTable('verzendpoging')
        .set({ uitkomst })
        .where('bericht', '=', bericht)
        .where('volgnummer', '=', volgnummer)
        .where('uitkomst', '=', 'onbekend')
        .executeTakeFirstOrThrow();
      if (numUpdatedRows !== 1n) throw new Error('Geen verzendpoging zonder uitkomst om vast te leggen');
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

/** De naam van het slot op één bericht (KB-T1). */
export const slotOpBericht = (bericht: string): string => `uitgaand bericht:${bericht}`;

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
    wacht = false,
  ): Promise<T | undefined> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        return (await neemSlot(trx, slotOpBericht(bericht), wacht)) ? werk(opslagIn(trx, gemeente)) : undefined;
      });
  }
}
