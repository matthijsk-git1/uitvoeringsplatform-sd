import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { Bsn } from '../../../personen/domain/koppelen.js';
import type { OpgeslagenMelding, OpgeslagenZaak, PortaalLezer } from '../../application/eigen-zaak-inzien.js';
import { eindeVan, isGesloten } from './zaakeinde.js';
import type { Betrokkenheidsrol } from '../../application/zaakopslag.js';

/** Wat het portaal leest, in de database van één gemeente (R-007). */
export class PortaalOpslag implements PortaalLezer {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async persoonMetBsn(gemeente: GemeenteId, bsn: Bsn): Promise<string | undefined> {
    // Via de module personen (ADR-0025, aanvulling 2026-10-27); het BSN is uniek, dus hoogstens één.
    return (await personenopslagIn(this.#databases.voor(gemeente)).metBsn(bsn))[0]?.id;
  }

  async rollenBij(gemeente: GemeenteId, melding: string, persoon: string): Promise<Betrokkenheidsrol[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('betrokkenheid')
      .select('rol')
      .where('melding', '=', melding)
      .where('persoon', '=', persoon)
      .execute();
    return rijen
      .map((r) => r.rol)
      .filter((rol): rol is Betrokkenheidsrol => rol === 'cliënt' || rol === 'melder namens');
  }

  async zaak(gemeente: GemeenteId, melding: string): Promise<OpgeslagenZaak | undefined> {
    const db = this.#databases.voor(gemeente);
    const rij = await db
      .selectFrom('melding')
      .select(['id', 'zaaknummer', 'meldingsdatum', 'status', 'hulpvraag'])
      .select(isGesloten('melding.id').as('gesloten'))
      .where('id', '=', melding)
      .executeTakeFirst();
    if (!rij) return undefined;
    const eerste = await db
      .selectFrom('verslagversie')
      .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
      .select((eb) => eb.fn.min('verslagversie.verstrekt_op').as('eerste'))
      .where('verslag.melding', '=', melding)
      .executeTakeFirst();
    // Het persoonlijk plan van de inwoner zelf (R-020): een document met soort en herkomst.
    const plannen = await db
      .selectFrom('document')
      .select('toegevoegd_op')
      .where('melding', '=', melding)
      .where('soort', '=', 'persoonlijk plan')
      .where('herkomst', '=', 'inwoner')
      .orderBy('toegevoegd_op')
      .execute();
    const { gesloten, ...rest } = rij;
    return {
      ...rest,
      status: gesloten ? 'gesloten' : rij.status,
      einde: await eindeVan(db, melding),
      eersteVerstrekking: eerste?.eerste ? new Date(eerste.eerste).toISOString() : null,
      persoonlijkePlannen: plannen.map((p) => new Date(p.toegevoegd_op).toISOString()),
    };
  }

  async meldingenAlsCliënt(gemeente: GemeenteId, persoon: string): Promise<OpgeslagenMelding[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('melding')
      .innerJoin('betrokkenheid', 'betrokkenheid.melding', 'melding.id')
      .select(['melding.id', 'melding.zaaknummer', 'melding.meldingsdatum', 'melding.status'])
      .select(isGesloten('melding.id').as('gesloten'))
      .where('betrokkenheid.persoon', '=', persoon)
      .where('betrokkenheid.rol', '=', 'cliënt')
      .orderBy('melding.meldingsdatum', 'desc')
      .orderBy('melding.id')
      .execute();
    return rijen.map(({ gesloten, ...rij }) => ({ ...rij, status: gesloten ? 'gesloten' : rij.status }));
  }
}
