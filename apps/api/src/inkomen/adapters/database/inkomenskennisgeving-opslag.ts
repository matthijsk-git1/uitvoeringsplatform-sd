import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { krijgtSlot, PER_RONDE, pogingUit, voorkeurIn } from '../../../kennisgeving/adapters/database/gedeeld.js';
import type {
  Kennisgevingopslag,
  Kennisgevingsbron,
  OpenBericht,
} from '../../../kennisgeving/application/kennisgever.js';
import { opnieuwAlsMisluktVoor } from '../../../kennisgeving/domain/kennisgeving.js';
import { INKOMENSBERICHTSOORTEN } from '../../application/inkomensbericht.js';
import { tekstBij } from '../../application/inkomenskennisgeving.js';
import { uitLijst } from './inkomens-opslag.js';

// De berichten van Inkomen voor de kennisgever (R-060; ADR-0031; ADR-0050; migratie 0091). Draait als de rol kennisgever_<gemeente>. Ze leest de
// berichten alleen via de view `inkomensbericht_voor_kennisgeving`: zonder inhoud, en alleen zolang het bericht nog niet is afgehandeld.

const opslagIn = (trx: Transaction<Schema>, gemeente: GemeenteId): Kennisgevingopslag => ({
  pogingen: async (bericht) =>
    (
      await trx
        .selectFrom('inkomenskennisgeving')
        .select(['uitkomst', 'tijdstip'])
        .where('bericht', '=', bericht)
        .orderBy('tijdstip')
        .execute()
    ).map(pogingUit),
  ...voorkeurIn(trx),
  voegPogingToe: async (poging) => {
    await trx.insertInto('inkomenskennisgeving').values(poging).execute();
  },
  schrijfAudit: async (regel) => {
    await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
  },
});

export class InkomenskennisgevingOpslag implements Kennisgevingsbron {
  readonly objecttype = 'inkomensbericht';
  readonly plek = 'het portaal';

  constructor(private readonly databases: Pick<GemeenteDatabases, 'voor'>) {}

  async openBerichten(gemeente: GemeenteId, nu: string): Promise<OpenBericht[]> {
    const rijen = await this.databases
      .voor(gemeente)
      .selectFrom('inkomensbericht_voor_kennisgeving as b')
      .select(['b.id', 'b.persoon', 'b.toegankelijk_op', 'b.soort', 'b.datum'])
      .where('b.toegankelijk_op', '<=', new Date(nu))
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('inkomenskennisgeving as k')
              .select(sql`1`.as('een'))
              .whereRef('k.bericht', '=', 'b.id')
              .where('k.tijdstip', '>', new Date(opnieuwAlsMisluktVoor(nu))),
          ),
        ),
      )
      .orderBy('b.toegankelijk_op')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => ({
      id: r.id,
      persoon: r.persoon,
      toegankelijkOp: r.toegankelijk_op.toISOString(),
      tekst: () => tekstBij(uitLijst(INKOMENSBERICHTSOORTEN, r.soort), kalenderdatum(r.datum)),
    }));
  }

  metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Kennisgevingopslag) => Promise<T>,
  ): Promise<T | undefined> {
    return this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => ((await krijgtSlot(trx, bericht)) ? werk(opslagIn(trx, gemeente)) : undefined));
  }
}
