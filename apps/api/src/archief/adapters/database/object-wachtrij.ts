import { sql } from 'kysely';
import type { Doel } from '../../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { HANDELING_OBJECTEN, type Objectwachtrij, type WachtendeZaak } from '../../application/objecten-opruimen.js';
import type { VernietigendDomein } from '../../domain/vernietigen.js';
import { schrijfBeheeraudit } from './verklaring-opslag.js';

// De lijst van objecten die nog weg moeten (R-036; ADR-0041, optie 4A; migratie 0038), als de rol
// vernietiger_<gemeente>: lezen, een rij schrappen, en op de verklaring alleen het tijdstip "objecten verwijderd"
// zetten. Alleen de database van de eigen gemeente; de zaak en de sleutel zijn altijd parameters.

/** Per domein een eigen bucket, en dus een eigen ronde (ADR-0050, optie 3A): waar de documenten staan, en hoe de auditregel heet. */
const PER_DOMEIN = {
  wmo: {
    documenten: sql.table('document'),
    objecttype: 'melding',
    doel: 'bewaartermijn bewaken',
  },
  inkomen: {
    documenten: sql.table('inkomensdocument'),
    objecttype: 'inkomensaanvraag',
    doel: 'bewaartermijn inkomen bewaken',
  },
} as const satisfies Readonly<
  Record<VernietigendDomein, { readonly documenten: unknown; readonly objecttype: string; readonly doel: Doel }>
>;

export class ObjectWachtrij implements Objectwachtrij {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;
  readonly #domein: VernietigendDomein;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>, domein: VernietigendDomein) {
    this.#databases = databases;
    this.#domein = domein;
  }

  async wachtend(gemeente: GemeenteId): Promise<WachtendeZaak[]> {
    const { rows } = await sql<{ zaak: string; objectsleutels: string[] }>`
      select v.zaak,
        coalesce(array_agg(o.objectsleutel order by o.objectsleutel) filter (where o.objectsleutel is not null),
          '{}') as objectsleutels
      from vernietigingsverklaring v
      left join te_vernietigen_object o on o.zaak = v.zaak
      where v.domein = ${this.#domein} and v.objecten_verwijderd_op is null
      group by v.zaak
      order by v.zaak`.execute(this.#databases.voor(gemeente));
    return rows.map((r) => ({ zaak: r.zaak, objectsleutels: r.objectsleutels }));
  }

  async nogInGebruik(gemeente: GemeenteId, objectsleutel: string): Promise<boolean> {
    const { rows } = await sql`
      select 1 from ${PER_DOMEIN[this.#domein].documenten} where objectsleutel = ${objectsleutel} limit 1`.execute(
      this.#databases.voor(gemeente),
    );
    return rows.length > 0;
  }

  async schrap(gemeente: GemeenteId, zaak: string, objectsleutel: string): Promise<void> {
    await sql`
      delete from te_vernietigen_object where zaak = ${zaak} and objectsleutel = ${objectsleutel}`.execute(
      this.#databases.voor(gemeente),
    );
  }

  async rondAf(gemeente: GemeenteId, zaak: string, tijdstip: string): Promise<boolean> {
    const { objecttype, doel } = PER_DOMEIN[this.#domein];
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        // Alleen als er niets meer wacht en het tijdstip er nog niet staat: twee runs tegelijk ronden één keer af.
        const { numAffectedRows } = await sql`
          update vernietigingsverklaring set objecten_verwijderd_op = ${tijdstip}::timestamptz
          where zaak = ${zaak} and domein = ${this.#domein} and objecten_verwijderd_op is null
            and not exists (select 1 from te_vernietigen_object o where o.zaak = ${zaak})`.execute(trx);
        if (numAffectedRows !== 1n) return false;
        const regel = { handeling: HANDELING_OBJECTEN, actortype: 'beheer', objecttype, objectId: zaak, doel } as const;
        await schrijfBeheeraudit(trx, gemeente, regel);
        return true;
      });
  }
}
