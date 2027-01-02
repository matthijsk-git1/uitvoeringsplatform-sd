import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { databasefoutZonderInhoud, vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { MEDIATYPEN } from '../../../documentinhoud/domain/inhoud.js';
import { isDubbeleInzending } from '../../../inzending/dubbele-inzending.js';
import { InzendingBestaatAl } from '../../../inzending/inzending.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { isDubbelBsn, personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { BsnBestaatAl } from '../../../personen/application/personenopslag.js';
import {
  type Berichtinhoud,
  datumVoorDeMail,
  type Inkomensbericht,
  INKOMENSBERICHTSOORTEN,
  type NieuwInkomensbericht,
} from '../../application/inkomensbericht.js';
import type {
  Inkomensaanvraag,
  Inkomensdocument,
  Inkomensopslag,
  Inkomenstransacties,
  Vastlegging,
} from '../../application/inkomensopslag.js';
import type { NakomendStuk, Stukafhandeling } from '../../application/inkomenswerkopslag.js';
import { type Centen, centen } from '../../domain/centen.js';
import { INKOMENSDOCUMENTSOORTEN } from '../../domain/document.js';
import {
  FEITHERKOMSTEN,
  type Feitwaarde,
  type Inkomensfeit,
  INTREKKINGSREDENEN,
  TERUGBETALERS,
  TOESTEMMINGEN,
  type VastgelegdFeit,
} from '../../domain/inkomensfeit.js';
import { AANVRAAGWEGEN } from '../../domain/papieren-aanvraag.js';
import { leesRekeningnummer } from '../../domain/rekeningnummer.js';
import { LEEFVORMEN, REDENEN_BUITEN_DE_ROUTE } from '../../domain/route.js';
import { leesDraagkrachtperioden } from './draagkracht-opslag.js';
import { leesAanvullingen } from './aanvulling-opslag.js';
import { heeftBesluit, leesBekendgemaakteBesluiten } from './bekendmaking-opslag.js';
import { leesParameters } from './parameters.js';
import { leesSporen } from './raadplegingen-opslag.js';
import { uitLijst } from './uit-lijst.js';

// De tabellen van Inkomen (migraties 0089 tot en met 0091, 0095 en 0099; ADR-0047, ADR-0050) in één transactie per gemeente, met de rol inkomen_<gemeente>. Alleen lezen en
// toevoegen. De personen gaan via hun eigen poort.

const bedragUit = (waarde: number | null): Centen => {
  if (waarde === null) throw new Error('Bij een feit van Inkomen ontbreekt een bedrag');
  return centen(waarde);
};

export async function neemLock(trx: Transaction<Schema>, sleutel: string): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${sleutel}, 0))`.execute(trx);
}

export const vergrendelAanvraag = (trx: Transaction<Schema>, aanvraag: string): Promise<void> =>
  neemLock(trx, `inkomensaanvraag:${aanvraag}`);

export const aanvragenVanInkomen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('inkomensaanvraag as a')
    .leftJoin('inkomensinstemming as later', 'later.aanvraag', 'a.id')
    .leftJoin('inkomenspartner as met', 'met.aanvraag', 'a.id')
    .select([
      'a.id',
      'a.zaaknummer',
      'a.team',
      'a.ontvangen_op',
      'a.datum_van_ontvangst',
      'a.persoon',
      'a.buiten_de_route',
      'a.instemming_portaal_op',
      'a.weg',
      'a.kantoor',
      'a.kantoor_wil_betaling',
      'later.tijdstip as later_ingestemd_op',
      'met.persoon as partner',
    ]);

type Aanvraagrij = Awaited<ReturnType<ReturnType<typeof aanvragenVanInkomen>['execute']>>[number];

export const aanvraagUit = (rij: Aanvraagrij): Inkomensaanvraag => ({
  id: rij.id,
  zaaknummer: rij.zaaknummer,
  team: rij.team,
  ontvangenOp: rij.ontvangen_op.toISOString(),
  datumVanOntvangst: kalenderdatum(rij.datum_van_ontvangst),
  persoon: rij.persoon,
  partner: rij.partner,
  buitenDeRoute: rij.buiten_de_route.map((reden) => uitLijst(REDENEN_BUITEN_DE_ROUTE, reden)),
  instemmingPortaalOp: (rij.instemming_portaal_op ?? rij.later_ingestemd_op)?.toISOString() ?? null,
  weg: uitLijst(AANVRAAGWEGEN, rij.weg),
  kantoor: rij.kantoor === null ? null : { naam: rij.kantoor, wilBetaling: rij.kantoor_wil_betaling === true },
});

const documenten = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('inkomensdocument')
    .select([
      'id',
      'aanvraag',
      'soort',
      'mediatype',
      'grootte',
      'sha256',
      'objectsleutel',
      'objectversie',
      'herkomst',
      'toegevoegd_door',
      'toegevoegd_op',
    ]);

type Documentrij = Awaited<ReturnType<ReturnType<typeof documenten>['execute']>>[number];

const HERKOMSTEN = ['inwoner', 'medewerker'] as const;

const documentUit = (rij: Documentrij): Inkomensdocument => ({
  id: rij.id,
  aanvraag: rij.aanvraag,
  soort: uitLijst(INKOMENSDOCUMENTSOORTEN, rij.soort),
  mediatype: uitLijst(MEDIATYPEN, rij.mediatype),
  grootte: rij.grootte,
  sha256: rij.sha256,
  objectsleutel: rij.objectsleutel,
  objectversie: rij.objectversie,
  door: rij.toegevoegd_door,
  herkomst: uitLijst(HERKOMSTEN, rij.herkomst),
  toegevoegdOp: rij.toegevoegd_op.toISOString(),
});

export async function leesDocumenten(trx: Transaction<Schema>, aanvraag: string): Promise<readonly Inkomensdocument[]> {
  const rijen = documenten(trx).where('aanvraag', '=', aanvraag).orderBy('toegevoegd_op').orderBy('id');
  return (await rijen.execute()).map(documentUit);
}

/** Op tijdstip: toevoegen, besluiten en afhandelen gaan allemaal onder de lock op de aanvraag. */
export async function leesNakomendeStukken(
  trx: Transaction<Schema>,
  aanvraag: string,
): Promise<readonly NakomendStuk[]> {
  const rijen = await trx
    .selectFrom('inkomensdocument as d')
    .innerJoin('inkomensbesluit as b', (join) => join.onRef('b.aanvraag', '=', 'd.aanvraag').on('b.volgnummer', '=', 1))
    .leftJoin('inkomensstukafhandeling as a', (join) =>
      join.onRef('a.aanvraag', '=', 'd.aanvraag').onRef('a.document', '=', 'd.id'),
    )
    .select(['d.id', 'd.soort', 'd.herkomst', 'd.toegevoegd_op', 'a.toelichting', 'a.feit', 'a.tijdstip'])
    .where('d.aanvraag', '=', aanvraag)
    .whereRef('d.toegevoegd_op', '>', 'b.vastgesteld_op')
    .orderBy('d.toegevoegd_op')
    .orderBy('d.id')
    .execute();
  return rijen.map((r) => ({
    id: r.id,
    soort: uitLijst(INKOMENSDOCUMENTSOORTEN, r.soort),
    herkomst: uitLijst(HERKOMSTEN, r.herkomst),
    toegevoegdOp: r.toegevoegd_op.toISOString(),
    afgehandeld: r.tijdstip && { ...afhandelingUit(r), tijdstip: r.tijdstip.toISOString() },
  }));
}

/** De database bewaakt dat precies een van de twee is gevuld (migratie 0116). */
function afhandelingUit({ toelichting, feit }: { toelichting: string | null; feit: number | null }): Stukafhandeling {
  if (feit !== null) return { toelichting: null, feit };
  if (toelichting === null) throw new Error('Een stuk is afgehandeld zonder feit en zonder toelichting');
  return { toelichting, feit };
}

export async function schrijfDocument(
  trx: Transaction<Schema>,
  d: Inkomensdocument & { readonly inzending?: string | undefined },
): Promise<void> {
  await trx
    .insertInto('inkomensdocument')
    .values({
      id: d.id,
      aanvraag: d.aanvraag,
      soort: d.soort,
      mediatype: d.mediatype,
      grootte: d.grootte,
      sha256: d.sha256,
      objectsleutel: d.objectsleutel,
      objectversie: d.objectversie,
      herkomst: d.herkomst,
      toegevoegd_door: d.door,
      toegevoegd_op: d.toegevoegdOp,
      inzending: d.inzending ?? null,
    })
    .execute();
}

const berichten = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('inkomensbericht as b')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'b.aanvraag')
    .select(['b.id', 'b.aanvraag', 'a.persoon', 'b.soort', 'b.inhoud', 'b.toegankelijk_op']);

const berichtUit = (rij: Awaited<ReturnType<ReturnType<typeof berichten>['execute']>>[number]): Inkomensbericht => ({
  id: rij.id,
  aanvraag: rij.aanvraag,
  persoon: rij.persoon,
  // Soort en inhoud precies zoals `schrijfBericht` ze schreef; de rol van Inkomen kan ze niet wijzigen.
  ...({ soort: uitLijst(INKOMENSBERICHTSOORTEN, rij.soort), inhoud: rij.inhoud } as Berichtinhoud),
  toegankelijkOp: rij.toegankelijk_op.toISOString(),
});

export async function schrijfBericht(trx: Transaction<Schema>, b: NieuwInkomensbericht): Promise<void> {
  await trx
    .insertInto('inkomensbericht')
    .values({
      id: b.id,
      aanvraag: b.aanvraag,
      soort: b.soort,
      besluit: b.soort === 'besluit' ? b.inhoud.volgnummer : null,
      inhoud: JSON.stringify(b.inhoud),
      datum: datumVoorDeMail(b),
      toegankelijk_op: b.toegankelijkOp,
    })
    .execute();
}

/** De kolommen die per soort feit verschillen. */
const kolommenVan = (waarde: Feitwaarde) => ({
  soort: waarde.soort,
  bedrag: 'bedrag' in waarde ? waarde.bedrag : null,
  getoonde_grens: waarde.soort === 'vermogen' ? waarde.getoondeGrens : null,
  leefvorm: waarde.soort === 'leefvorm' ? waarde.leefvorm : null,
  over_drie_maanden: waarde.soort === 'inkomen' && waarde.overDrieMaanden === true,
  betaald_door: waarde.soort === 'teruggave' ? waarde.betaaldDoor : null,
  stuk: waarde.soort === 'teruggave' ? waarde.stuk : null,
  intrekkingsreden: waarde.soort === 'toevoeging ingetrokken' ? waarde.reden : null,
  toestemming: waarde.soort === 'toestemming partner' ? waarde.toestemming : null,
});

function waardeUit(rij: {
  soort: string;
  bedrag: number | null;
  getoonde_grens: number | null;
  leefvorm: string | null;
  over_drie_maanden: boolean;
  betaald_door: string | null;
  stuk: string | null;
  intrekkingsreden: string | null;
  toestemming: string | null;
}): Feitwaarde {
  switch (rij.soort) {
    case 'eigen bijdrage':
      return { soort: rij.soort, bedrag: bedragUit(rij.bedrag) };
    case 'inkomen':
      return {
        soort: rij.soort,
        bedrag: bedragUit(rij.bedrag),
        ...(rij.over_drie_maanden && { overDrieMaanden: true }),
      };
    case 'vermogen':
      return {
        soort: rij.soort,
        getoondeGrens: bedragUit(rij.getoonde_grens),
        bedrag: rij.bedrag === null ? null : centen(rij.bedrag),
      };
    case 'leefvorm':
      return { soort: rij.soort, leefvorm: uitLijst(LEEFVORMEN, rij.leefvorm) };
    case 'teruggave':
      return {
        soort: rij.soort,
        bedrag: bedragUit(rij.bedrag),
        betaaldDoor: uitLijst(TERUGBETALERS, rij.betaald_door),
        stuk: rij.stuk ?? '',
      };
    case 'toevoeging ingetrokken':
      return { soort: rij.soort, reden: uitLijst(INTREKKINGSREDENEN, rij.intrekkingsreden) };
    case 'toestemming partner':
      return { soort: rij.soort, toestemming: uitLijst(TOESTEMMINGEN, rij.toestemming) };
    default:
      throw new Error('Onbekende soort feit in een tabel van Inkomen');
  }
}

export async function schrijfFeiten(
  trx: Transaction<Schema>,
  v: Vastlegging,
  feiten: readonly Inkomensfeit[],
): Promise<void> {
  await trx
    .insertInto('inkomensfeit')
    .values(
      feiten.map((feit) => ({
        aanvraag: v.aanvraag,
        volgnummer: feit.volgnummer,
        ...kolommenVan(feit),
        geldt_vanaf: feit.geldtVanaf,
        bekend_op: feit.bekendOp,
        vervangt: feit.vervangt,
        herkomst: v.herkomst,
        vastgelegd_door: v.door,
        vastgelegd_op: v.op,
      })),
    )
    .execute();
}

/** Op volgorde van vastleggen, met van wie elk feit komt. */
export async function leesFeiten(trx: Transaction<Schema>, aanvraag: string): Promise<readonly VastgelegdFeit[]> {
  const rijen = await trx
    .selectFrom('inkomensfeit')
    .selectAll()
    .where('aanvraag', '=', aanvraag)
    .orderBy('volgnummer')
    .execute();
  return rijen.map((rij) => ({
    ...waardeUit(rij),
    volgnummer: rij.volgnummer,
    geldtVanaf: kalenderdatum(rij.geldt_vanaf),
    bekendOp: kalenderdatum(rij.bekend_op),
    vervangt: rij.vervangt,
    herkomst: uitLijst(FEITHERKOMSTEN, rij.herkomst),
    vastgelegdOp: rij.vastgelegd_op.toISOString(),
  }));
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Inkomensopslag {
  return {
    personen: personenopslagIn(trx),
    // Alleen een team van Inkomen telt (R-072); de database bewaakt dat ook (migratie 0087).
    inkomensteam: async () =>
      (
        await trx
          .selectFrom('gemeente_instelling as i')
          .innerJoin('team as t', 't.id', 'i.inkomensteam')
          .select('t.id')
          .where('t.domein', '=', 'inkomen')
          .executeTakeFirst()
      )?.id,
    rollenBijInkomen: async (medewerker) =>
      (
        await trx
          .selectFrom('teamlid as l')
          .innerJoin('team as t', 't.id', 'l.team')
          .select('l.rol')
          .distinct()
          .where('l.medewerker', '=', medewerker)
          .where('t.domein', '=', 'inkomen')
          .execute()
      ).map((rij) => rij.rol),
    parameters: () => leesParameters(trx),
    draagkrachtperioden: (personen) => leesDraagkrachtperioden(trx, personen),
    voegAanvraagToe: async (a) => {
      const { zaaknummer } = await trx
        .insertInto('inkomensaanvraag')
        .values({
          id: a.id,
          team: a.team,
          weg: a.weg,
          kostensoort: 'eigen bijdrage rechtsbijstand',
          ontvangen_op: a.ontvangenOp,
          datum_van_ontvangst: a.datumVanOntvangst,
          persoon: a.persoon,
          koppelgrond: a.grond,
          koppelherkomst: a.koppelherkomst,
          buiten_de_route: [...a.buitenDeRoute],
          instemming_portaal_op: a.instemmingPortaalOp,
          inzending: a.inzending ?? null,
          ingevoerd_door: a.ingevoerdDoor,
          kantoor: a.kantoor?.naam ?? null,
          kantoor_wil_betaling: a.kantoor?.wilBetaling ?? null,
        })
        .returning('zaaknummer')
        .executeTakeFirstOrThrow();
      if (a.partner !== null) {
        const { persoon, grond, koppelherkomst } = a.partner;
        await trx
          .insertInto('inkomenspartner')
          .values({ aanvraag: a.id, persoon, koppelgrond: grond, koppelherkomst })
          .execute();
      }
      return zaaknummer;
    },
    voegFeitenToe: (v, feiten) => schrijfFeiten(trx, v, feiten),
    voegRekeningnummerToe: async (v, volgnummer, rekeningnummer) => {
      await trx
        .insertInto('inkomensrekening')
        .values({
          aanvraag: v.aanvraag,
          volgnummer,
          rekeningnummer,
          herkomst: v.herkomst,
          vastgelegd_door: v.door,
          vastgelegd_op: v.op,
        })
        .execute();
    },
    aanvraagBijInzending: async (inzending) => {
      const rij = await aanvragenVanInkomen(trx).where('a.inzending', '=', inzending).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    aanvraag: async (id) => {
      const rij = await aanvragenVanInkomen(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    aanvragenVan: async (persoon) =>
      (
        await aanvragenVanInkomen(trx)
          .where('a.persoon', '=', persoon)
          .orderBy('a.ontvangen_op', 'desc')
          .orderBy('a.id')
          .execute()
      ).map(aanvraagUit),
    vergrendelAanvraag: (aanvraag) => vergrendelAanvraag(trx, aanvraag),
    voegInstemmingToe: async (aanvraag, tijdstip) => {
      await trx.insertInto('inkomensinstemming').values({ aanvraag, tijdstip }).execute();
    },
    heeftBesluit: (aanvraag) => heeftBesluit(trx, aanvraag),
    bekendgemaakteBesluiten: (aanvragen) => leesBekendgemaakteBesluiten(trx, aanvragen),
    feiten: (aanvraag) => leesFeiten(trx, aanvraag),
    rekeningnummers: async (aanvraag) =>
      (
        await trx
          .selectFrom('inkomensrekening')
          .select('rekeningnummer')
          .where('aanvraag', '=', aanvraag)
          .orderBy('volgnummer')
          .execute()
      ).map((rij) => {
        const nummer = leesRekeningnummer(rij.rekeningnummer);
        if (nummer === null) throw new Error('Een rekeningnummer in de database klopt niet');
        return nummer;
      }),
    voegDocumentToe: (document) => schrijfDocument(trx, document),
    documenten: (aanvraag) => leesDocumenten(trx, aanvraag),
    documentBijInzending: async (inzending) => {
      const rij = await documenten(trx).where('inzending', '=', inzending).executeTakeFirst();
      return rij && documentUit(rij);
    },
    aanvullingen: (aanvragen) => leesAanvullingen(trx, aanvragen),
    voegBerichtToe: (bericht) => schrijfBericht(trx, bericht),
    bericht: async (id) => {
      const rij = await berichten(trx).where('b.id', '=', id).executeTakeFirst();
      return rij && berichtUit(rij);
    },
    berichtenVan: async (persoon) =>
      (
        await berichten(trx)
          .where('a.persoon', '=', persoon)
          .orderBy('b.toegankelijk_op', 'desc')
          .orderBy('b.id')
          .execute()
      ).map(berichtUit),
    sporenVan: (persoon) => leesSporen(trx, gemeente, persoon),
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

/**
 * Geen databasefout doorgeven: het detail kan de rij noemen, met een BSN, een bedrag of een rekeningnummer (R-072). Daarom ook geen `cause`.
 * Een lock die te lang wacht wordt `MeldingBezet`, een dubbel BSN `BsnBestaatAl`, een dubbele sleutel `InzendingBestaatAl`.
 */
export async function zonderDatabasefout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await vertaalLockTimeout(werk);
  } catch (fout) {
    if (isDubbelBsn(fout)) throw new BsnBestaatAl();
    if (isDubbeleInzending(fout, 'inkomensaanvraag') || isDubbeleInzending(fout, 'inkomensdocument'))
      throw new InzendingBestaatAl();
    const veilig = databasefoutZonderInhoud(fout, 'opslag van Inkomen');
    if (veilig !== null) throw veilig;
    throw fout;
  }
}

/** Geef de verbindingen van de rol inkomen_<gemeente> mee; de app-rol heeft geen recht op deze tabellen. */
export class InkomensOpslag implements Inkomenstransacties {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomensopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
