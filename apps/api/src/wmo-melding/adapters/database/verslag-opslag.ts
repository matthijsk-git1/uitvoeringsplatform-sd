import type { Kysely, Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type {
  GegevenAfhandeling,
  OpgeslagenCorrectieverzoek,
  PortaalVerslagLezer,
  Verslagopslag,
  Verslagtransacties,
  VerstrekteVersie,
} from '../../application/verslagopslag.js';
import type { MeldingGegevens } from '../../application/poorten.js';
import { toetsReactie } from '../../domain/reactie.js';
import { parseStatus } from '../../domain/status.js';
import { type Letter, LETTERS } from '../../domain/verslag.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { cliëntVan, wieIsCliënt } from './client-lezen.js';
import { termijnfeitenVan } from './termijnfeiten-lezen.js';
import { eindeVan } from './zaakeinde.js';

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

export async function versiesVan(db: Kysely<Schema> | Transaction<Schema>, verslag: string) {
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

export async function onderwerpenVan(db: Kysely<Schema> | Transaction<Schema>, verslag: string, versie: number) {
  const rijen = await db
    .selectFrom('versieonderwerp')
    .select(['letter', 'inhoud', 'niet_van_toepassing_reden', 'herkomst'])
    .where('verslag', '=', verslag)
    .where('versie', '=', versie)
    .orderBy('letter')
    .execute();
  return rijen.map(onderwerpUit);
}

function afhandelingUit(r: {
  uitkomst: string | null;
  nieuwe_versie: number | null;
  uitleg: string | null;
  afgehandeld_door: string | null;
  tijdstip: Date | string | null;
}): GegevenAfhandeling | null {
  if (r.uitkomst === null || r.afgehandeld_door === null || r.tijdstip === null) return null;
  const wie = { door: r.afgehandeld_door, tijdstip: new Date(r.tijdstip).toISOString() };
  if (r.uitkomst === 'verwerkt' && r.nieuwe_versie !== null) {
    return { uitkomst: 'verwerkt', nieuweVersie: r.nieuwe_versie, uitleg: null, ...wie };
  }
  if (r.uitkomst === 'niet overgenomen' && r.uitleg !== null) {
    return { uitkomst: 'niet overgenomen', nieuweVersie: null, uitleg: r.uitleg, ...wie };
  }
  throw new Error('Onbekende afhandeling van een correctieverzoek in de database');
}

/** De correctieverzoeken met hun afhandeling; `waar` kiest op verslag, op ID of op de sleutel van de inzending. */
async function correctieverzoekenWaar(
  db: Kysely<Schema> | Transaction<Schema>,
  waar: { readonly verslag: string } | { readonly id: string } | { readonly inzending: string },
): Promise<OpgeslagenCorrectieverzoek[]> {
  let vraag = db
    .selectFrom('correctieverzoek as v')
    .leftJoin('correctieafhandeling as a', 'a.correctieverzoek', 'v.id')
    .select([
      'v.id',
      'v.verslag',
      'v.versie',
      'v.persoon',
      'v.tekst',
      'v.ingediend_op',
      'a.uitkomst',
      'a.nieuwe_versie',
      'a.uitleg',
      'a.afgehandeld_door',
      'a.tijdstip',
    ]);
  if ('id' in waar) vraag = vraag.where('v.id', '=', waar.id);
  else if ('inzending' in waar) vraag = vraag.where('v.inzending', '=', waar.inzending);
  else vraag = vraag.where('v.verslag', '=', waar.verslag);
  const rijen = await vraag.orderBy('v.ingediend_op').orderBy('v.id').execute();
  return rijen.map((r) => ({
    id: r.id,
    verslag: r.verslag,
    versie: r.versie,
    persoon: r.persoon,
    tekst: r.tekst,
    ingediendOp: new Date(r.ingediend_op).toISOString(),
    afhandeling: afhandelingUit(r),
  }));
}

const MELDING = ['id', 'zaaknummer', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'] as const;

async function meldingUit(vraag: {
  executeTakeFirst(): Promise<
    | {
        id: string;
        zaaknummer: string;
        meldingsdatum: string;
        toegewezen_aan: string | null;
        status: string;
        team: string;
      }
    | undefined
  >;
}): Promise<MeldingGegevens | undefined> {
  const rij = await vraag.executeTakeFirst();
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
}

/** Pas na de melding gelezen, dus na de lock: daarvóór kan een ander de zaak net sluiten. */
async function metGesloten(
  trx: Transaction<Schema>,
  melding: Promise<MeldingGegevens | undefined>,
): Promise<MeldingGegevens | undefined> {
  const gevonden = await melding;
  return gevonden && { ...gevonden, gesloten: (await eindeVan(trx, gevonden.id))?.soort === 'gesloten' };
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Verslagopslag {
  return {
    haalMelding: (id) => metGesloten(trx, meldingUit(trx.selectFrom('melding').select(MELDING).where('id', '=', id))),
    wieIsCliënt: (melding) => wieIsCliënt(trx, melding),
    termijnfeiten: (melding) => termijnfeitenVan(trx, melding),
    // ADR-0033: `for no key update`, niet `for update`; dat zou een insert met een foreign key naar de
    // melding (een taak, een verslag) laten wachten. De app-rol heeft UPDATE op `melding` (migratie 0007).
    vergrendelMelding: (id) =>
      metGesloten(trx, meldingUit(trx.selectFrom('melding').select(MELDING).where('id', '=', id).forNoKeyUpdate())),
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
        .select(['conceptversie', 'bijgewerkt', 'bijgewerkt_door'])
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
        conceptversie: kop.conceptversie,
        bijgewerkt: new Date(kop.bijgewerkt).toISOString(),
        bijgewerktDoor: kop.bijgewerkt_door,
        onderwerpen: onderwerpen.map(onderwerpUit),
      };
    },
    bewaarConcept: async (verslag, bijgewerkt, door, onderwerpen) => {
      await trx
        .insertInto('verslagconcept')
        .values({ verslag, bijgewerkt, bijgewerkt_door: door })
        .onConflict((oc) =>
          oc.column('verslag').doUpdateSet((eb) => ({
            conceptversie: eb('verslagconcept.conceptversie', '+', 1),
            bijgewerkt,
            bijgewerkt_door: door,
          })),
        )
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
    cliëntVan: (melding) => cliëntVan(trx, melding),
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
    voegVerslagberichtToe: async (b) => {
      // R-021, ADR-0031 en ADR-0028 (aanvullingen 2026-12-06): een verwijzing naar de versie, nooit de onderwerpen.
      await trx
        .insertInto('bericht')
        .values({
          id: b.id,
          persoon: b.persoon,
          melding: b.melding,
          soort: 'verslag',
          inhoud: JSON.stringify({ verslag: b.verslag, versie: b.versie, verstrektOp: b.toegankelijkOp }),
          toegankelijk_op: b.toegankelijkOp,
          verslag: b.verslag,
          versie: b.versie,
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
    onderwerpenVan: (verslag, versie) => onderwerpenVan(trx, verslag, versie),
    correctieverzoeken: (verslag) => correctieverzoekenWaar(trx, { verslag }),
    correctieverzoek: async (id) => (await correctieverzoekenWaar(trx, { id }))[0],
    correctieverzoekBijInzending: async (inzending) => (await correctieverzoekenWaar(trx, { inzending }))[0],
    voegCorrectieverzoekToe: async (v) => {
      await trx
        .insertInto('correctieverzoek')
        .values({
          id: v.id,
          verslag: v.verslag,
          versie: v.versie,
          persoon: v.persoon,
          tekst: v.tekst,
          ingediend_op: v.ingediendOp,
          inzending: v.inzending ?? null,
        })
        .execute();
    },
    voegCorrectietaakToe: async (melding, correctieverzoek) => {
      await trx.insertInto('taak').values({ soort: 'correctieverzoek', melding, correctieverzoek }).execute();
    },
    handelCorrectieverzoekAf: async (correctieverzoek, verslag, a) => {
      await trx
        .insertInto('correctieafhandeling')
        .values({
          correctieverzoek,
          verslag,
          uitkomst: a.uitkomst,
          nieuwe_versie: a.nieuweVersie,
          uitleg: a.uitleg,
          afgehandeld_door: a.door,
          tijdstip: a.tijdstip,
        })
        .execute();
      const taak = await trx
        .selectFrom('taak')
        .select('id')
        .where('correctieverzoek', '=', correctieverzoek)
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('taakafhandeling')
        .values({ taak: taak.id, afgehandeld_door: a.door, tijdstip: a.tijdstip })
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

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }

  /** Het verslag bij de melding en de laatste verstrekte versie, voor het portaal (ADR-0028). */
  async laatsteVersie(gemeente: GemeenteId, melding: string) {
    const db = this.#databases.voor(gemeente);
    const kop = await db.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirst();
    if (kop === undefined) return undefined;
    const laatste = (await versiesVan(db, kop.id)).at(-1);
    if (laatste === undefined) return { verslag: kop.id, versie: undefined };
    const versie: VerstrekteVersie = { ...laatste, onderwerpen: await onderwerpenVan(db, kop.id, laatste.versie) };
    return { verslag: kop.id, versie };
  }

  async laatsteReactieOp(gemeente: GemeenteId, verslag: string, versie: number) {
    return this.binnen(gemeente, (opslag) => opslag.laatsteReactie(verslag, versie));
  }

  async correctieverzoekenVan(gemeente: GemeenteId, verslag: string) {
    return correctieverzoekenWaar(this.#databases.voor(gemeente), { verslag });
  }
}
