import type { Kysely, Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type {
  PortaalVerslagLezer,
  Verslagopslag,
  Verslagtransacties,
  VerstrekteVersie,
} from '../../application/verslagopslag.js';
import { toetsReactie } from '../../domain/reactie.js';
import { parseStatus } from '../../domain/status.js';
import { type Letter, LETTERS } from '../../domain/verslag.js';

// Het verslag in één transactie per gemeente (ADR-0028). Het concept wordt vervangen met een upsert per
// onderwerp: de app-rol mag het concept bijwerken, maar niets verwijderen.

function alsLetter(waarde: string): Letter {
  const letter = LETTERS.find((l) => l === waarde);
  if (letter === undefined) throw new Error(`Onbekend onderwerp in de database: ${JSON.stringify(waarde)}`);
  return letter;
}

const onderwerpUit = (o: {
  letter: string;
  inhoud: string | null;
  niet_van_toepassing_reden: string | null;
  herkomst: string | null;
}) => ({
  letter: alsLetter(o.letter),
  inhoud: o.inhoud,
  nietVanToepassingReden: o.niet_van_toepassing_reden,
  herkomst: o.herkomst,
});

async function versiesVan(db: Kysely<Schema> | Transaction<Schema>, verslag: string) {
  const rijen = await db
    .selectFrom('verslagversie')
    .select(['versie', 'verstrekt_op', 'verstrekt_aan'])
    .where('verslag', '=', verslag)
    .orderBy('versie')
    .execute();
  return rijen.map((r) => ({
    versie: r.versie,
    verstrektOp: new Date(r.verstrekt_op).toISOString(),
    verstrektAan: r.verstrekt_aan,
  }));
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Verslagopslag {
  return {
    haalMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'])
        .where('id', '=', id)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          meldingsdatum: rij.meldingsdatum,
          toegewezenAan: rij.toegewezen_aan,
          status: parseStatus(rij.status),
          team: rij.team,
        }
      );
    },
    verslagVan: async (melding) =>
      (await trx.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirst())?.id,
    maakVerslag: async (nieuwId, melding) => {
      await trx
        .insertInto('verslag')
        .values({ id: nieuwId, melding })
        .onConflict((oc) => oc.column('melding').doNothing())
        .execute();
      const rij = await trx.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirstOrThrow();
      return rij.id;
    },
    concept: async (verslag) => {
      const kop = await trx
        .selectFrom('verslagconcept')
        .select(['bijgewerkt', 'bijgewerkt_door'])
        .where('verslag', '=', verslag)
        .executeTakeFirst();
      if (kop === undefined) return undefined;
      const onderwerpen = await trx
        .selectFrom('conceptonderwerp')
        .select(['letter', 'inhoud', 'niet_van_toepassing_reden', 'herkomst'])
        .where('verslag', '=', verslag)
        .orderBy('letter')
        .execute();
      return {
        verslag,
        bijgewerkt: new Date(kop.bijgewerkt).toISOString(),
        bijgewerktDoor: kop.bijgewerkt_door,
        onderwerpen: onderwerpen.map(onderwerpUit),
      };
    },
    bewaarConcept: async (verslag, bijgewerkt, door, onderwerpen) => {
      await trx
        .insertInto('verslagconcept')
        .values({ verslag, bijgewerkt, bijgewerkt_door: door })
        .onConflict((oc) => oc.column('verslag').doUpdateSet({ bijgewerkt, bijgewerkt_door: door }))
        .execute();
      await trx
        .insertInto('conceptonderwerp')
        .values(
          onderwerpen.map((o) => ({
            verslag,
            letter: o.letter,
            inhoud: o.inhoud,
            niet_van_toepassing_reden: o.nietVanToepassingReden,
            herkomst: o.herkomst,
          })),
        )
        .onConflict((oc) =>
          oc.columns(['verslag', 'letter']).doUpdateSet((eb) => ({
            inhoud: eb.ref('excluded.inhoud'),
            niet_van_toepassing_reden: eb.ref('excluded.niet_van_toepassing_reden'),
            herkomst: eb.ref('excluded.herkomst'),
          })),
        )
        .execute();
    },
    versies: (verslag) => versiesVan(trx, verslag),
    cliëntVan: async (melding) =>
      (
        await trx
          .selectFrom('betrokkenheid')
          .select('persoon')
          .where('melding', '=', melding)
          .where('rol', '=', 'cliënt')
          .executeTakeFirst()
      )?.persoon,
    heeftInstemming: async (persoon) =>
      (await trx.selectFrom('instemming_portaal').select('id').where('persoon', '=', persoon).executeTakeFirst()) !==
      undefined,
    laatsteReactie: async (verslag, versie) => {
      const rij = await trx
        .selectFrom('reactie')
        .select(['tijdstip', 'over_verslag', 'over_oplossing', 'over_aanvraag'])
        .where('verslag', '=', verslag)
        .where('versie', '=', versie)
        .orderBy('tijdstip', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const getoetst = toetsReactie({
        verslag: rij.over_verslag,
        oplossing: rij.over_oplossing,
        aanvraag: rij.over_aanvraag,
      });
      if (!getoetst.geldig) throw new Error('Onbekende reactie in de database');
      return { ...getoetst.reactie, tijdstip: new Date(rij.tijdstip).toISOString() };
    },
    voegReactieToe: async (verslag, versie, persoon, reactie) => {
      await trx
        .insertInto('reactie')
        .values({
          verslag,
          versie,
          persoon,
          tijdstip: reactie.tijdstip,
          over_verslag: reactie.verslag,
          over_oplossing: reactie.oplossing,
          over_aanvraag: reactie.aanvraag,
        })
        .execute();
    },
    voegVersieToe: async (verslag, versie, door, onderwerpen) => {
      await trx
        .insertInto('verslagversie')
        .values({
          verslag,
          versie: versie.versie,
          verstrekt_op: versie.verstrektOp,
          verstrekt_aan: versie.verstrektAan,
          verstrekt_door: door,
        })
        .execute();
      await trx
        .insertInto('versieonderwerp')
        .values(
          onderwerpen.map((o) => ({
            verslag,
            versie: versie.versie,
            letter: o.letter,
            inhoud: o.inhoud,
            niet_van_toepassing_reden: o.nietVanToepassingReden,
            herkomst: o.herkomst,
          })),
        )
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class VerslagOpslag implements Verslagtransacties, PortaalVerslagLezer {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => werk(opslagIn(trx, gemeente)));
  }

  /** Het verslag bij de melding en de laatste verstrekte versie, voor het portaal (ADR-0028). */
  async laatsteVersie(gemeente: GemeenteId, melding: string) {
    const db = this.#databases.voor(gemeente);
    const kop = await db.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirst();
    if (kop === undefined) return undefined;
    const laatste = (await versiesVan(db, kop.id)).at(-1);
    if (laatste === undefined) return { verslag: kop.id, versie: undefined };
    const onderwerpen = await db
      .selectFrom('versieonderwerp')
      .select(['letter', 'inhoud', 'niet_van_toepassing_reden', 'herkomst'])
      .where('verslag', '=', kop.id)
      .where('versie', '=', laatste.versie)
      .orderBy('letter')
      .execute();
    const versie: VerstrekteVersie = { ...laatste, onderwerpen: onderwerpen.map(onderwerpUit) };
    return { verslag: kop.id, versie };
  }

  async laatsteReactieOp(gemeente: GemeenteId, verslag: string, versie: number) {
    return this.binnen(gemeente, (opslag) => opslag.laatsteReactie(verslag, versie));
  }
}
