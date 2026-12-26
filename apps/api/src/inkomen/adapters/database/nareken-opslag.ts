import { auditrij } from '../../../audit/audittrail.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Narekenopslag, Narekentransactie } from '../../application/berekeningen-narekenen.js';
import { leesBerekening } from './berekening-opslag.js';
import { zonderDatabasefout } from './inkomens-opslag.js';

// De bewaarde berekeningen op volgorde, voor het narekenen (R-067, ADR-0048), met de rol inkomen_<gemeente>. Er is nooit iets te wijzigen: de rol mag
// aan deze tabellen alleen toevoegen.

export class NarekenOpslag implements Narekenopslag {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (transactie: Narekentransactie) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) =>
          werk({
            volgende: async (na, aantal) => {
              const sleutels = await trx
                .selectFrom('inkomensberekening as b')
                .innerJoin('inkomensaanvraag as a', 'a.id', 'b.aanvraag')
                .select(['b.aanvraag', 'b.volgnummer', 'a.datum_van_ontvangst'])
                .$if(na !== undefined, (qb) =>
                  qb.where((eb) =>
                    eb(
                      eb.refTuple('b.aanvraag', 'b.volgnummer'),
                      '>',
                      eb.tuple(na?.aanvraag ?? '', na?.volgnummer ?? 0),
                    ),
                  ),
                )
                .orderBy('b.aanvraag')
                .orderBy('b.volgnummer')
                .limit(aantal)
                .execute();
              const gelezen = [];
              for (const { aanvraag, volgnummer, datum_van_ontvangst } of sleutels) {
                const bewaard = await leesBerekening(trx, aanvraag, volgnummer);
                if (bewaard === undefined) throw new Error('Een berekening is weg terwijl ze werd gelezen');
                gelezen.push({
                  aanvraag,
                  volgnummer,
                  berekening: bewaard.berekening,
                  aangevraagdOp: kalenderdatum(datum_van_ontvangst),
                });
              }
              return gelezen;
            },
            schrijfAudit: async (regel) => {
              await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
            },
          }),
        ),
    );
  }
}
