import type { Selectable, Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { DocumentTabel, Schema } from '../../../database/schema.js';
import { MEDIATYPEN } from '../../../documentinhoud/domain/inhoud.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Documentopslag, Documenttransacties, OpgeslagenDocument } from '../../application/documentopslag.js';
import type { Betrokkenheidsrol } from '../../application/zaakopslag.js';
import { DOCUMENTSOORTEN, HERKOMSTEN } from '../../domain/document.js';
import { parseStatus } from '../../domain/status.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { wieIsCliënt } from './client-lezen.js';
import { termijnfeitenVan } from './termijnfeiten-lezen.js';
import { eindeVan } from './zaakeinde.js';

// Documenten in één transactie per gemeente (R-018; ADR-0030). De app-rol voegt alleen toe; de inhoud
// staat in de objectopslag.

function kies<T extends string>(lijst: readonly T[], waarde: string, wat: string): T {
  const gevonden = lijst.find((w) => w === waarde);
  if (gevonden === undefined) throw new Error(`Onbekende ${wat} in de database`);
  return gevonden;
}

type Rij = Selectable<DocumentTabel> & { vrijgegeven_door: string | null; vrijgave_tijdstip: Date | string | null };

const documentUit = (r: Rij): OpgeslagenDocument => ({
  id: r.id,
  melding: r.melding,
  soort: kies(DOCUMENTSOORTEN, r.soort, 'documentsoort'),
  herkomst: kies(HERKOMSTEN, r.herkomst, 'herkomst'),
  onderwerp: r.onderwerp,
  mediatype: kies(MEDIATYPEN, r.mediatype, 'mediatype'),
  grootte: r.grootte,
  sha256: r.sha256,
  objectsleutel: r.objectsleutel,
  objectversie: r.objectversie,
  toegevoegdDoor: r.toegevoegd_door,
  toegevoegdOp: new Date(r.toegevoegd_op).toISOString(),
  vrijgegeven:
    r.vrijgegeven_door === null || r.vrijgave_tijdstip === null
      ? null
      : { door: r.vrijgegeven_door, tijdstip: new Date(r.vrijgave_tijdstip).toISOString() },
});

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Documentopslag {
  const metVrijgave = () =>
    trx
      .selectFrom('document')
      .leftJoin('documentvrijgave', 'documentvrijgave.document', 'document.id')
      .selectAll('document')
      .select(['documentvrijgave.vrijgegeven_door', 'documentvrijgave.tijdstip as vrijgave_tijdstip']);
  return {
    // `for no key update`, niet `for update`: dat zou ook een insert met een foreign key naar de melding
    // laten wachten. De app-rol heeft het UPDATE-recht op melding dat de lock vraagt (ADR-0033).
    vergrendelMelding: async (id) => {
      await trx.selectFrom('melding').select('id').where('id', '=', id).forNoKeyUpdate().execute();
    },
    haalMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'zaaknummer', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'])
        .where('id', '=', id)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          zaaknummer: rij.zaaknummer,
          meldingsdatum: rij.meldingsdatum,
          toegewezenAan: rij.toegewezen_aan,
          status: parseStatus(rij.status),
          team: rij.team,
        }
      );
    },
    wieIsCliënt: (melding) => wieIsCliënt(trx, melding),
    termijnfeiten: (melding) => termijnfeitenVan(trx, melding),
    rollenBij: async (melding, persoon) =>
      (
        await trx
          .selectFrom('betrokkenheid')
          .select('rol')
          .where('melding', '=', melding)
          .where('persoon', '=', persoon)
          .execute()
      )
        .map((r) => r.rol)
        .filter((rol): rol is Betrokkenheidsrol => rol === 'cliënt' || rol === 'melder namens'),
    eindeVan: (melding) => eindeVan(trx, melding),
    documenten: async (melding) =>
      (
        await metVrijgave()
          .where('document.melding', '=', melding)
          .orderBy('document.toegevoegd_op')
          .orderBy('document.id')
          .execute()
      ).map(documentUit),
    document: async (id) => {
      const rij = await metVrijgave().where('document.id', '=', id).executeTakeFirst();
      return rij && documentUit(rij);
    },
    documentBijInzending: async (inzending) => {
      const rij = await metVrijgave().where('document.inzending', '=', inzending).executeTakeFirst();
      return rij && documentUit(rij);
    },
    voegDocumentToe: async (d) => {
      await trx
        .insertInto('document')
        .values({
          id: d.id,
          melding: d.melding,
          soort: d.soort,
          herkomst: d.herkomst,
          onderwerp: d.onderwerp,
          mediatype: d.mediatype,
          grootte: d.grootte,
          sha256: d.sha256,
          objectsleutel: d.objectsleutel,
          objectversie: d.objectversie,
          toegevoegd_door: d.toegevoegdDoor,
          toegevoegd_op: d.toegevoegdOp,
          inzending: d.inzending ?? null,
        })
        .execute();
    },
    geefVrij: async (document, door, tijdstip) => {
      await trx.insertInto('documentvrijgave').values({ document, vrijgegeven_door: door, tijdstip }).execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class DocumentOpslag implements Documenttransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Documentopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
