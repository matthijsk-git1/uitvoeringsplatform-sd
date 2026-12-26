import type { Transaction } from 'kysely';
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
import { datumVoorDeMail, type Inkomensbericht, INKOMENSBERICHTSOORTEN } from '../../application/inkomensbericht.js';
import type {
  Inkomensaanvraag,
  Inkomensdocument,
  Inkomensopslag,
  Inkomenstransacties,
  Vastlegging,
} from '../../application/inkomensopslag.js';
import { type Centen, centen } from '../../domain/centen.js';
import { INKOMENSDOCUMENTSOORTEN } from '../../domain/document.js';
import type { Feitwaarde, Inkomensfeit, VastgelegdFeit } from '../../domain/inkomensfeit.js';
import { leesRekeningnummer } from '../../domain/rekeningnummer.js';
import { LEEFVORMEN, REDENEN_BUITEN_DE_ROUTE } from '../../domain/route.js';
import { leesParameters } from './parameters.js';

// De tabellen van Inkomen (migraties 0089 tot en met 0091; ADR-0047, ADR-0050) in één transactie per gemeente, met de rol inkomen_<gemeente>. Alleen lezen en
// toevoegen. De personen gaan via hun eigen poort.

/** De waarde uit de vaste lijst; de database bewaakt dezelfde lijst met een check. */
export function uitLijst<T extends string>(lijst: readonly T[], waarde: string | null): T {
  const gevonden = lijst.find((w) => w === waarde);
  if (gevonden === undefined) throw new Error('Onbekende waarde in een tabel van Inkomen');
  return gevonden;
}

const bedragUit = (waarde: number | null): Centen => {
  if (waarde === null) throw new Error('Bij een feit van Inkomen ontbreekt een bedrag');
  return centen(waarde);
};

export const aanvragenVanInkomen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('inkomensaanvraag as a')
    .select([
      'a.id',
      'a.zaaknummer',
      'a.team',
      'a.ontvangen_op',
      'a.datum_van_ontvangst',
      'a.persoon',
      'a.buiten_de_route',
      'a.instemming_portaal_op',
    ]);

type Aanvraagrij = Awaited<ReturnType<ReturnType<typeof aanvragenVanInkomen>['execute']>>[number];

export const aanvraagUit = (rij: Aanvraagrij): Inkomensaanvraag => ({
  id: rij.id,
  zaaknummer: rij.zaaknummer,
  team: rij.team,
  ontvangenOp: rij.ontvangen_op.toISOString(),
  datumVanOntvangst: kalenderdatum(rij.datum_van_ontvangst),
  persoon: rij.persoon,
  buitenDeRoute: rij.buiten_de_route.map((reden) => uitLijst(REDENEN_BUITEN_DE_ROUTE, reden)),
  instemmingPortaalOp: rij.instemming_portaal_op?.toISOString() ?? null,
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
  herkomst: uitLijst(['inwoner'], rij.herkomst),
  toegevoegdOp: rij.toegevoegd_op.toISOString(),
});

export async function leesDocumenten(trx: Transaction<Schema>, aanvraag: string): Promise<readonly Inkomensdocument[]> {
  const rijen = documenten(trx).where('aanvraag', '=', aanvraag).orderBy('toegevoegd_op').orderBy('id');
  return (await rijen.execute()).map(documentUit);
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
  soort: uitLijst(INKOMENSBERICHTSOORTEN, rij.soort),
  // Precies wat `voegBerichtToe` schreef; de rol van Inkomen kan het niet wijzigen.
  inhoud: rij.inhoud as Inkomensbericht['inhoud'],
  toegankelijkOp: rij.toegankelijk_op.toISOString(),
});

/** De kolommen die per soort feit verschillen. */
const kolommenVan = (waarde: Feitwaarde) => ({
  soort: waarde.soort,
  bedrag: waarde.soort === 'leefvorm' ? null : waarde.bedrag,
  getoonde_grens: waarde.soort === 'vermogen' ? waarde.getoondeGrens : null,
  leefvorm: waarde.soort === 'leefvorm' ? waarde.leefvorm : null,
  over_drie_maanden: waarde.soort === 'inkomen' && waarde.overDrieMaanden === true,
});

function waardeUit(rij: {
  soort: string;
  bedrag: number | null;
  getoonde_grens: number | null;
  leefvorm: string | null;
  over_drie_maanden: boolean;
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
    herkomst: uitLijst(['inwoner', 'medewerker'], rij.herkomst),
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
    parameters: () => leesParameters(trx),
    voegAanvraagToe: async (a) => {
      const { zaaknummer } = await trx
        .insertInto('inkomensaanvraag')
        .values({
          id: a.id,
          team: a.team,
          weg: 'portaal',
          kostensoort: 'eigen bijdrage rechtsbijstand',
          ontvangen_op: a.ontvangenOp,
          datum_van_ontvangst: a.datumVanOntvangst,
          persoon: a.persoon,
          koppelgrond: a.grond,
          koppelherkomst: a.koppelherkomst,
          buiten_de_route: [...a.buitenDeRoute],
          instemming_portaal_op: a.instemmingPortaalOp,
          inzending: a.inzending ?? null,
        })
        .returning('zaaknummer')
        .executeTakeFirstOrThrow();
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
    voegDocumentToe: async (d) => {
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
    },
    documenten: (aanvraag) => leesDocumenten(trx, aanvraag),
    documentBijInzending: async (inzending) => {
      const rij = await documenten(trx).where('inzending', '=', inzending).executeTakeFirst();
      return rij && documentUit(rij);
    },
    voegBerichtToe: async (b) => {
      await trx
        .insertInto('inkomensbericht')
        .values({
          id: b.id,
          aanvraag: b.aanvraag,
          soort: b.soort,
          inhoud: JSON.stringify(b.inhoud),
          datum: datumVoorDeMail(b),
          toegankelijk_op: b.toegankelijkOp,
        })
        .execute();
    },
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
