import { sql, type Transaction } from 'kysely';
import type { Uitstelperiode } from '../../../afwijzen/domain/uitstel.js';
import { auditrij } from '../../../audit/audittrail.js';
import { databasefoutZonderInhoud, vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import type { Schema } from '../../../database/schema.js';
import { MEDIATYPEN } from '../../../documentinhoud/domain/inhoud.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { isDubbeleInzending } from '../../../inzending/dubbele-inzending.js';
import { InzendingBestaatAl } from '../../../inzending/inzending.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { adresVanInzending, nieuweVoorkeurIn, voorkeurIn } from '../../../kennisgeving/adapters/database/gedeeld.js';
import { isDubbelBsn, personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { BsnBestaatAl } from '../../../personen/application/personenopslag.js';
import { datumVoorDeMail, type Jeugdbericht, JEUGDBERICHTSOORTEN } from '../../application/jeugdbericht.js';
import type {
  Bevoegdheidsvaststelling,
  Jeugdaanvraag,
  Jeugdopslag,
  Jeugdtransacties,
} from '../../application/jeugdopslag.js';
import type { Jeugddocument } from '../../application/jeugddocument.js';
import { JEUGDDOCUMENTSOORTEN } from '../../domain/document.js';
import { voorzieningVanZaak } from '../../domain/voorziening.js';
import { aanvullingUit, type AanvullingRij, laatsteAanvulling } from './aanvulling-opslag.js';
import { jeugdeindeVan } from './jeugdzaakeinde-opslag.js';
import { leesSporen } from './raadplegingen-opslag.js';

// De tabellen van Jeugd (migratie 0045; ADR-0042, optie 1A) in één transactie per gemeente. De app-rol leest en voegt toe.
// Deze adapter noemt geen tabel van de Wmo (`domeingrenzen.test.ts`); de personen gaan via hun eigen poort.

interface AanvraagRij {
  id: string;
  zaaknummer: string;
  team: string;
  ontvangen_op: Date;
  datum_van_ontvangst: string;
  voorziening: string;
  instemming_portaal_op: Date | null;
  jeugdige: string;
  /** Als JSON uit de database, of null zonder uitstel. */
  uitstel: Record<keyof Uitstelperiode, string>[] | null;
  aanvulling: AanvullingRij | null;
}

/** Wat een zaak altijd heeft, ook zonder ouder die aanvroeg (R-111). */
export function zaakUit(rij: AanvraagRij): Omit<Jeugdaanvraag, 'hulpvraag' | 'aanvrager'> {
  const voorziening = voorzieningVanZaak(rij.voorziening);
  if (voorziening === undefined) throw new Error('Onbekende voorziening van een aanvraag jeugdhulp in de database');
  return {
    id: rij.id,
    zaaknummer: rij.zaaknummer,
    team: rij.team,
    ontvangenOp: rij.ontvangen_op.toISOString(),
    datumVanOntvangst: kalenderdatum(rij.datum_van_ontvangst),
    voorziening: voorziening.id,
    instemmingPortaalOp: rij.instemming_portaal_op?.toISOString() ?? null,
    jeugdige: rij.jeugdige,
    uitstel: (rij.uitstel ?? []).map((u) => ({
      ingestemdOp: kalenderdatum(u.ingestemdOp),
      eersteDag: kalenderdatum(u.eersteDag),
      laatsteDag: kalenderdatum(u.laatsteDag),
    })),
    aanvulling: aanvullingUit(rij.aanvulling),
  };
}

export const zakenVanJeugd = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('jeugdaanvraag as a')
    .innerJoin('jeugdbetrokkenheid as j', (join) => join.onRef('j.aanvraag', '=', 'a.id').on('j.rol', '=', 'jeugdige'))
    .leftJoin('jeugdinstemming as i', 'i.aanvraag', 'a.id')
    .select((eb) => [
      'a.id',
      'a.zaaknummer',
      'a.team',
      'a.ontvangen_op',
      'a.datum_van_ontvangst',
      'a.voorziening',
      // Bij het aanvragen gegeven, of later alsnog (R-037).
      eb.fn.coalesce('a.instemming_portaal_op', 'i.tijdstip').as('instemming_portaal_op'),
      'j.persoon as jeugdige',
      // Het uitstel telt in elke beslistermijn (R-094), dus het hoort bij de aanvraag zelf.
      sql<AanvraagRij['uitstel']>`(
        select json_agg(json_build_object(
          'ingestemdOp', u.ingestemd_op, 'eersteDag', u.eerste_dag, 'laatsteDag', u.laatste_dag) order by u.volgnummer)
        from jeugdbeslisuitstel u where u.aanvraag = a.id)`.as('uitstel'),
      laatsteAanvulling.as('aanvulling'),
    ]);

/** Alleen wat een ouder aanvroeg: een zaak na een verwijzing bestaat niet voor de routes van de ouder (R-111). */
const aanvragenVanOuders = (trx: Transaction<Schema>) =>
  zakenVanJeugd(trx)
    .innerJoin('jeugdbetrokkenheid as o', (join) => join.onRef('o.aanvraag', '=', 'a.id').on('o.rol', '=', 'aanvrager'))
    .select(['o.persoon as aanvrager', sql<string>`a.hulpvraag`.as('hulpvraag')])
    .where('a.weg', '=', 'portaal');

const aanvraagUit = (rij: AanvraagRij & Pick<Jeugdaanvraag, 'aanvrager' | 'hulpvraag'>): Jeugdaanvraag => ({
  ...zaakUit(rij),
  aanvrager: rij.aanvrager,
  hulpvraag: rij.hulpvraag,
});

/** Waar de lock op een aanvraag op zit. */
export const sleutelVanJeugdaanvraag = (aanvraag: string) => `jeugdaanvraag:${aanvraag}`;

/** De lock van elke schrijvende handeling op een aanvraag. De app-rol wijzigt hier niets, dus geen rij-lock. */
export async function vergrendelJeugdaanvraag(trx: Transaction<Schema>, aanvraag: string): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${sleutelVanJeugdaanvraag(aanvraag)}, 0))`.execute(trx);
}

/** De lock op een ouder en een kind, van wie een blokkade vastlegt en van wie daarop beslist. */
export async function vergrendelJeugdblokkade(
  trx: Transaction<Schema>,
  { ouder, jeugdige }: { readonly ouder: string; readonly jeugdige: string },
): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`jeugdblokkade:${ouder}:${jeugdige}`}, 0))`.execute(trx);
}

/** De laatste vastlegging over een blokkade; opgeheven telt als geen blokkade. */
export const blokkadeVan = (trx: Transaction<Schema>, ouder: string, jeugdige: string) =>
  trx
    .selectFrom('jeugdblokkade')
    .select(['nummer', 'soort', 'reden', 'tijdstip'])
    .where('ouder', '=', ouder)
    .where('jeugdige', '=', jeugdige)
    .orderBy('nummer', 'desc')
    .limit(1)
    .executeTakeFirst();

/** De documenten met hun vrijgave, in volgorde van toevoegen (migratie 0048). */
export const documentenVanJeugd = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('jeugddocument as d')
    .leftJoin('jeugddocumentvrijgave as v', 'v.document', 'd.id')
    .select([
      'd.id',
      'd.aanvraag',
      'd.soort',
      'd.mediatype',
      'd.grootte',
      'd.sha256',
      'd.objectsleutel',
      'd.objectversie',
      'd.tijdstip',
      'v.tijdstip as vrijgegeven',
    ])
    .orderBy('d.tijdstip')
    .orderBy('d.id');

export const documentUit = ({
  tijdstip,
  vrijgegeven,
  ...rij
}: Awaited<ReturnType<ReturnType<typeof documentenVanJeugd>['execute']>>[number]): Jeugddocument => ({
  ...rij,
  soort: uitLijst(JEUGDDOCUMENTSOORTEN, rij.soort),
  mediatype: uitLijst(MEDIATYPEN, rij.mediatype),
  toegevoegdOp: tijdstip.toISOString(),
  vrijgegevenOp: vrijgegeven?.toISOString() ?? null,
});

/** De waarde uit de vaste lijst; de database bewaakt dezelfde lijst met een check. */
export function uitLijst<T extends string>(lijst: readonly T[], waarde: string | null): T {
  const gevonden = lijst.find((w) => w === waarde);
  if (gevonden === undefined) throw new Error('Onbekende waarde in een tabel van Jeugd');
  return gevonden;
}

export async function voegVaststellingToe(trx: Transaction<Schema>, v: Bevoegdheidsvaststelling): Promise<void> {
  await trx
    .insertInto('jeugdbevoegdheid')
    .values({
      id: v.id,
      ouder: v.ouder,
      jeugdige: v.jeugdige,
      aanvraag: v.aanvraag,
      handeling: v.handeling,
      bron: v.bron,
      antwoord: v.antwoord,
      in_onderzoek: v.inOnderzoek,
      uitkomst: v.uitkomst,
      tijdstip: v.tijdstip,
    })
    .execute();
}

export async function voegBerichtToe(trx: Transaction<Schema>, b: Jeugdbericht): Promise<void> {
  await trx
    .insertInto('jeugdbericht')
    .values({
      id: b.id,
      aanvraag: b.aanvraag,
      persoon: b.persoon,
      soort: b.soort,
      inhoud: JSON.stringify(b.inhoud),
      datum: datumVoorDeMail(b),
      toegankelijk_op: b.toegankelijkOp,
    })
    .execute();
}

const berichten = (trx: Transaction<Schema>) =>
  trx.selectFrom('jeugdbericht').select(['id', 'aanvraag', 'persoon', 'soort', 'inhoud', 'toegankelijk_op']);

const berichtUit = (rij: Awaited<ReturnType<ReturnType<typeof berichten>['execute']>>[number]): Jeugdbericht =>
  ({
    id: rij.id,
    aanvraag: rij.aanvraag,
    persoon: rij.persoon,
    soort: uitLijst(JEUGDBERICHTSOORTEN, rij.soort),
    inhoud: rij.inhoud,
    toegankelijkOp: rij.toegankelijk_op.toISOString(),
    // De inhoud is precies wat `voegBerichtToe` schreef; de app-rol kan haar niet wijzigen.
  }) as Jeugdbericht;

export function jeugdopslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Jeugdopslag {
  return {
    personen: personenopslagIn(trx),
    ...voorkeurIn(trx),
    ...nieuweVoorkeurIn(trx),
    // Alleen een team van Jeugd telt (R-041): wijst de instelling naar een Wmo-team, dan is er geen Jeugdteam.
    jeugdteam: async () =>
      (
        await trx
          .selectFrom('gemeente_instelling as i')
          .innerJoin('team as t', 't.id', 'i.jeugdteam')
          .select('t.id')
          .where('t.domein', '=', 'jeugd')
          .executeTakeFirst()
      )?.id,
    voegAanvraagToe: async (a) => {
      const { zaaknummer } = await trx
        .insertInto('jeugdaanvraag')
        .values({
          id: a.id,
          team: a.team,
          weg: 'portaal',
          ontvangen_op: a.ontvangenOp,
          datum_van_ontvangst: a.datumVanOntvangst,
          voorziening: a.voorziening,
          hulpvraag: a.hulpvraag,
          instemming_portaal_op: a.instemmingPortaalOp,
          inzending: a.inzending ?? null,
        })
        .returning('zaaknummer')
        .executeTakeFirstOrThrow();
      return zaaknummer;
    },
    aanvraagBijInzending: async (inzending) => {
      const rij = await aanvragenVanOuders(trx)
        .select('a.instemming_portaal_op as bij_het_aanvragen')
        .where('a.inzending', '=', inzending)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const emailadres = await adresVanInzending(trx, rij.aanvrager, rij.ontvangen_op);
      return { ...aanvraagUit(rij), instemmingPortaal: rij.bij_het_aanvragen !== null, emailadres };
    },
    voegBetrokkenheidToe: async (b) => {
      await trx
        .insertInto('jeugdbetrokkenheid')
        .values({
          aanvraag: b.aanvraag,
          rol: b.rol,
          persoon: b.persoon,
          koppelgrond: b.grond,
          koppelherkomst: b.koppelherkomst,
        })
        .execute();
    },
    voegVaststellingToe: (v) => voegVaststellingToe(trx, v),
    isGeblokkeerd: async (ouder, jeugdige) => (await blokkadeVan(trx, ouder, jeugdige))?.soort === 'geblokkeerd',
    aanvraag: async (id) => {
      const rij = await aanvragenVanOuders(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    aanvragenVan: async (aanvrager) =>
      (
        await aanvragenVanOuders(trx)
          .where('o.persoon', '=', aanvrager)
          .orderBy('a.ontvangen_op', 'desc')
          .orderBy('a.id')
          .execute()
      ).map(aanvraagUit),
    documenten: async (aanvraag) =>
      (await documentenVanJeugd(trx).where('d.aanvraag', '=', aanvraag).execute()).map(documentUit),
    berichtenVan: async (persoon) =>
      (
        await berichten(trx).where('persoon', '=', persoon).orderBy('toegankelijk_op', 'desc').orderBy('id').execute()
      ).map(berichtUit),
    bericht: async (id) => {
      const rij = await berichten(trx).where('id', '=', id).executeTakeFirst();
      return rij && berichtUit(rij);
    },
    besluitPerPost: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdbesluit as b')
        .innerJoin('jeugdbesluit_verzending as v', 'v.aanvraag', 'b.aanvraag')
        .select(['b.dagtekening', 'v.verzonden_op'])
        .where('b.aanvraag', '=', aanvraag)
        .executeTakeFirst();
      return rij && { dagtekening: rij.dagtekening, verzondenOp: rij.verzonden_op };
    },
    vergrendelAanvraag: (aanvraag) => vergrendelJeugdaanvraag(trx, aanvraag),
    vergrendelBlokkade: (wie) => vergrendelJeugdblokkade(trx, wie),
    isVastgesteld: async (aanvraag) =>
      (await trx.selectFrom('jeugdbesluit').select('aanvraag').where('aanvraag', '=', aanvraag).executeTakeFirst()) !==
      undefined,
    intrekking: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdintrekking')
        .select('ingetrokken_op')
        .where('aanvraag', '=', aanvraag)
        .executeTakeFirst();
      return rij && { ingetrokkenOp: rij.ingetrokken_op };
    },
    einde: (aanvraag) => jeugdeindeVan(trx, aanvraag),
    voegInstemmingToe: async (instemming) => {
      await trx.insertInto('jeugdinstemming').values(instemming).execute();
    },
    voegBerichtToe: (b) => voegBerichtToe(trx, b),
    sporenBij: (aanvragen) => leesSporen(trx, gemeente, aanvragen),
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

/**
 * Geen databasefout doorgeven: het detail kan de rij noemen, met een BSN of de hulpvraag (JG-I9). Daarom ook geen `cause`.
 * Een lock die te lang wacht wordt `MeldingBezet`, een dubbel BSN `BsnBestaatAl`, een dubbele sleutel `InzendingBestaatAl`.
 */
export async function zonderDatabasefout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await vertaalLockTimeout(werk);
  } catch (fout) {
    if (isDubbelBsn(fout)) throw new BsnBestaatAl();
    if (isDubbeleInzending(fout, 'jeugdaanvraag')) throw new InzendingBestaatAl();
    const veilig = databasefoutZonderInhoud(fout, 'opslag van Jeugd');
    if (veilig !== null) throw veilig;
    throw fout;
  }
}

export class JeugdOpslag implements Jeugdtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(jeugdopslagIn(trx, gemeente))),
    );
  }
}
