import { controlesVandaag } from '../../../controle/adapters/database/controle-lezen.js';
import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import type { Signaalgrensrij } from '../../../signaalgrens/domain/signaalgrens.js';
import { type Kysely, type Selectable, sql } from 'kysely';
import { type AuditRegel, auditrij } from '../../../audit/audittrail.js';
import type { MeldingTabel, Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { OpenKennisgeving } from '../../../kennisgeving/domain/kennisgeving.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../../kalender/domain/kalenderdatum.js';
import { leesOndertekening } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import type { Ondertekening } from '../../../ondertekening/domain/ondertekening.js';
import type { AfgerondeZaak, AfgerondeZakenLezer } from '../../application/afgerond-bekijken.js';
import type { OpenKennisgevingenLezer } from '../../application/teamwerkvoorraad-bekijken.js';
import type {
  MeldingenSchrijver,
  MeldingInhoud,
  MeldingInhoudLezer,
  OpenTaak,
  OpenTakenLezer,
  StatusWijziging,
} from '../../application/poorten.js';
import { parseStatus, type Status } from '../../domain/status.js';
import { vorigeConsulent } from '../../domain/herverdelen.js';
import { type WaaromBijTeam, waaromBijTeam } from '../../domain/wijkteam.js';
import { parseWijkuitkomst } from '../../../wijk/domain/wijk.js';
import { alsRetourtaak, alsTaaksoort, TAAKSOORTEN, type Taaksoort } from '../../domain/taak.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { besluitenBijEenAnder } from '../../../wmo-aanvraag/adapters/database/aangeboden-lezen.js';
import { productenInPerioden, type ProductInPeriode } from '../../../wmo-aanvraag/adapters/database/producten-lezen.js';
import { type Aanvulling, DAGEN_OM_NIET_TE_BEHANDELEN } from '../../../afwijzen/domain/aanvulling.js';
import { aanvullingBij } from '../../../wmo-aanvraag/adapters/database/aanvulling-lezen.js';
import { uitstelBij } from '../../../wmo-aanvraag/adapters/database/uitstel-lezen.js';
import type { Uitstelperiode } from '../../../afwijzen/domain/uitstel.js';
import { vandaagInNederland } from '../../../klok.js';
import type { Toetsinstelling } from '../../../wmo-aanvraag/domain/conceptbeschikking.js';
import { wieIsCliënt } from './client-lezen.js';
import { heeftOpenTaak, nietVervallen } from './open-taak.js';
import { eindeVan, isDoorgestuurd, isGesloten, nietStilgelegd } from './zaakeinde.js';
import { toewijzingenVan } from './toewijzingen-lezen.js';

export interface MeldingRecord {
  id: string;
  /** Van de database (R-051). */
  zaaknummer: string;
  /** JJJJ-MM-DD */
  meldingsdatum: string;
  /** Intern ID van de consulent. */
  toegewezenAan: string | null;
  status: Status;
  /** Is de zaak gesloten zonder besluit (R-092 van wmo-aanvraag)? */
  gesloten?: boolean;
  /** Het team waar de melding ligt (ADR-0020). */
  team: string;
  /** ISO-tijdstip van de eerste verstrekking van het verslag, of null (R-013; voor de termijnstatus, besluit 9). */
  eersteVerstrekking: string | null;
  /** De aanvraagdatum JJJJ-MM-DD, of null zonder aanvraag (R-025; voor de lopende termijn, R-027). */
  aanvraagdatum: string | null;
  /** Uitstel van de beslistermijn (R-089 van wmo-aanvraag). Bij één melding altijd; in de lijsten alleen bij wat nog loopt. */
  uitstel?: readonly Uitstelperiode[];
  /** De vraag om aanvulling (R-090 van wmo-aanvraag). Bij één melding altijd; in de lijsten alleen bij wat nog loopt. */
  aanvulling?: Aanvulling | undefined;
  /** Heeft de melding een open taak? Voor de teamwerkvoorraad bij een afgeronde melding (ADR-0038, optie 6A). */
  openTaak?: boolean;
  /** Alleen bij `toegewezenAan`. */
  openTaken?: readonly Taaksoort[];
  /** Alleen in de lijsten. */
  besluitWachtOp?: 'toetser' | 'besluitvormer' | null;
}

type MeldingRij = Selectable<MeldingTabel> & {
  eerste_verstrekking: Date | string | null;
  aanvraagdatum: string | null;
  open_taak: unknown;
  gesloten: unknown;
};

const naarRecord = (rij: MeldingRij): MeldingRecord => ({
  id: rij.id,
  zaaknummer: rij.zaaknummer,
  meldingsdatum: rij.meldingsdatum,
  toegewezenAan: rij.toegewezen_aan,
  status: parseStatus(rij.status),
  gesloten: Boolean(rij.gesloten),
  team: rij.team,
  eersteVerstrekking: rij.eerste_verstrekking === null ? null : new Date(rij.eerste_verstrekking).toISOString(),
  aanvraagdatum: rij.aanvraagdatum,
  openTaak: Boolean(rij.open_taak),
});

/** De melding met het tijdstip van de eerste verstrekking van het verslag (R-013) en de aanvraagdatum, in één query. */
const meldingen = (db: Kysely<Schema>) =>
  db
    .selectFrom('melding')
    .selectAll('melding')
    .select((eb) =>
      eb
        .selectFrom('verslagversie')
        .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
        .whereRef('verslag.melding', '=', 'melding.id')
        .select((e) => e.fn.min('verslagversie.verstrekt_op').as('eerste'))
        .as('eerste_verstrekking'),
    )
    // Hoogstens één aanvraag per melding (uniek, migratie 0029). Alleen de datum; de aanvraag zelf is van de context
    // wmo-aanvraag (ADR-0037: één query met een join, geen lus).
    .select((eb) =>
      eb
        .selectFrom('aanvraag')
        .whereRef('aanvraag.melding', '=', 'melding.id')
        .select(sql<string>`to_char(aanvraag.aanvraagdatum, 'YYYY-MM-DD')`.as('datum'))
        .as('aanvraagdatum'),
    )
    // Een open taak telt, ook bij een afgeronde melding (ADR-0038, optie 6A).
    .select((eb) => [heeftOpenTaak(eb).as('open_taak'), isGesloten('melding.id').as('gesloten')]);

// AUD-020: alleen de toets van de hoogste aangeboden versie telt. Een tussentijds
// opgeslagen concept laat het werk open. De reden blijft achter de aparte raadpleging.
function teruggestuurd(db: Kysely<Schema>) {
  return (
    db
      .selectFrom('aanvraag as a')
      .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
      .innerJoin('toets as t', (j) =>
        j.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
      )
      .select(['a.melding', 'ab.volgnummer', 't.getoetst_op'])
      .where('t.uitkomst', '=', 'teruggestuurd')
      // Een doorgestuurde zaak vraagt niets meer (R-091 van wmo-aanvraag), en een gesloten zaak niet tot ze weer opengaat (R-092).
      .where((eb) => eb.and([eb.not(isDoorgestuurd(eb)), eb.not(isGesloten('a.melding'))]))
      // Na een intrekking valt er niets meer aan te passen (R-048 van wmo-aanvraag).
      .where((eb) =>
        eb.not(
          eb.exists(eb.selectFrom('aanvraagintrekking as i').select('i.aanvraag').whereRef('i.aanvraag', '=', 'a.id')),
        ),
      )
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('aanbieding as later')
              .select('later.volgnummer')
              .whereRef('later.aanvraag', '=', 'ab.aanvraag')
              .whereRef('later.volgnummer', '>', 'ab.volgnummer'),
          ),
        ),
      )
  );
}

// R-028 van wmo-aanvraag: de laatste aanbieding ging uit van een andere toets of ondertekening dan de gemeente nu heeft
// (`isOpHuidigeInrichting`), van een andere aanbieder of een ander product (`isOpHuidigAanbod`), of de hulp gaat in als het product al is
// gestopt (`isGestopt`). Welk product geldt, hangt af van de dag waarop de hulp ingaat (`geldendOp`; R-075). Een aanbieding zonder toets is van vóór migratie 0066, en een zonder aanbieder van vóór migratie 0118. Daarvan is niet
// bekend wat er gold, en dat deel telt dan niet mee. De toets en de ondertekening zijn die van vandaag (`controlesVandaag` en `leesOndertekening`).
interface Inrichtingstand extends Ondertekening {
  readonly toets: Toetsinstelling;
  readonly producten: readonly ProductInPeriode[];
  readonly vandaag: Kalenderdatum;
}
const inrichtingstand = async (db: Kysely<Schema>): Promise<Inrichtingstand> => ({
  ...(await leesOndertekening(db, 'wmo')),
  toets: (await controlesVandaag(db))('toets') ? 'altijd' : 'nooit',
  producten: await productenInPerioden(db),
  vandaag: vandaagInNederland(),
});

function opnieuwAanTeBieden(
  db: Kysely<Schema>,
  { toets, functie, mandaatbesluit, producten, vandaag }: Inrichtingstand,
) {
  // De perioden zijn al uitgerekend door het domein; de database zoekt alleen de goede erbij.
  const product = sql<ProductInPeriode>`jsonb_to_recordset(${JSON.stringify(producten)}::jsonb)`.as<'p'>(
    sql`p(voorziening text, aanbieder text, categorie text, code text, van date, tot_en_met date, laatste_dag date)`,
  );
  const ingang = sql<string>`coalesce(c.ingangsdatum, ${vandaag}::date)`;
  return (
    db
      .selectFrom('aanvraag as a')
      .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
      .innerJoin('conceptbeschikking as c', (j) =>
        j.onRef('c.aanvraag', '=', 'ab.aanvraag').onRef('c.volgnummer', '=', 'ab.volgnummer'),
      )
      .leftJoin(product, (j) =>
        j
          .onRef('p.voorziening', '=', 'a.voorziening')
          .on((eb) => eb.or([eb('p.van', 'is', null), eb('p.van', '<=', ingang)]))
          .on((eb) => eb.or([eb('p.tot_en_met', 'is', null), eb('p.tot_en_met', '>=', ingang)])),
      )
      .select(['a.melding', 'ab.volgnummer', 'ab.aangeboden_op'])
      .where((eb) =>
        eb.or([
          eb.and([
            eb('ab.toets', 'is not', null),
            eb.or([
              eb('ab.toets', 'is distinct from', toets),
              eb('ab.functie', 'is distinct from', functie),
              eb('ab.mandaatbesluit', 'is distinct from', mandaatbesluit),
            ]),
          ]),
          eb.and([
            eb('ab.aanbieder', 'is not', null),
            eb.or([
              eb('ab.aanbieder', 'is distinct from', eb.ref('p.aanbieder')),
              eb('ab.categorie', 'is distinct from', eb.ref('p.categorie')),
              eb('ab.code', 'is distinct from', eb.ref('p.code')),
            ]),
          ]),
          eb('c.ingangsdatum', '>', eb.ref('p.laatste_dag')),
          // R-090 van wmo-aanvraag: er kwam na het aanbieden een gevraagd stuk binnen (`isAangevuldNa`), of de vier weken om de aanvraag niet te
          // behandelen zijn voorbij (`nietBehandelenOp`).
          eb.exists(
            eb
              .selectFrom('aanvulontvangst as o')
              .select('o.aanvraag')
              .whereRef('o.aanvraag', '=', 'ab.aanvraag')
              .whereRef('o.tijdstip', '>', 'ab.aangeboden_op'),
          ),
          eb.and([
            eb('c.uitkomst', '=', 'niet behandelen'),
            eb.exists(
              eb
                .selectFrom('aanvulverzoek as v')
                .select('v.aanvraag')
                .whereRef('v.aanvraag', '=', 'ab.aanvraag')
                .where('v.uiterlijk', '<', plusDagen(vandaag, -DAGEN_OM_NIET_TE_BEHANDELEN)),
            ),
          ]),
        ]),
      )
      .where(({ not, exists, selectFrom }) =>
        not(
          exists(
            selectFrom('aanbieding as later')
              .select('later.volgnummer')
              .whereRef('later.aanvraag', '=', 'ab.aanvraag')
              .whereRef('later.volgnummer', '>', 'ab.volgnummer'),
          ),
        ),
      )
      .where(({ not, exists, selectFrom }) =>
        not(
          exists(
            selectFrom('toets as t')
              .select('t.aanvraag')
              .whereRef('t.aanvraag', '=', 'ab.aanvraag')
              .whereRef('t.volgnummer', '=', 'ab.volgnummer')
              .where('t.uitkomst', '=', 'teruggestuurd'),
          ),
        ),
      )
      .where(({ not, exists, selectFrom }) =>
        not(exists(selectFrom('beschikking as b').select('b.aanvraag').whereRef('b.aanvraag', '=', 'a.id'))),
      )
      .where(({ not, exists, selectFrom }) =>
        not(exists(selectFrom('aanvraagintrekking as w').select('w.aanvraag').whereRef('w.aanvraag', '=', 'a.id'))),
      )
      // Een doorgestuurde zaak vraagt niets meer (R-091 van wmo-aanvraag), en een gesloten zaak niet tot ze weer opengaat (R-092).
      .where((eb) => eb.and([eb.not(isDoorgestuurd(eb)), eb.not(isGesloten('a.melding'))]))
  );
}

function opnieuwAanbiedenTaak(rij: { melding: string; volgnummer: number }) {
  return { ...besluitTaak(rij), soort: 'besluit opnieuw aanbieden' as const };
}

// R-030: een vastgestelde beschikking die nog op de post moet. Afgeleid, zoals het teruggestuurde besluit.
function teVersturen(db: Kysely<Schema>) {
  return db
    .selectFrom('beschikking as b')
    .innerJoin('aanvraag as a', 'a.id', 'b.aanvraag')
    .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['a.melding', 'b.volgnummer', 'b.vastgesteld_op'])
    .where('b.kanaal', '=', 'post')
    .where('v.aanvraag', 'is', null);
}

function versturenTaak(rij: { melding: string; volgnummer: number }) {
  return { ...besluitTaak(rij), soort: 'besluit versturen' as const };
}

function besluitTaak(rij: { melding: string; volgnummer: number }) {
  return {
    id: `besluit-${rij.melding}-${rij.volgnummer}`,
    soort: 'besluit teruggestuurd' as const,
    correctieverzoek: null,
    retourbericht: null,
  };
}

/** Bij wie een aangeboden besluit nu ligt (R-004), het uitstel van de termijn en de vraag om aanvulling: in een paar queries voor de hele lijst, alleen voor wat een aanvraag heeft en nog loopt. */
async function metBesluit(db: Kysely<Schema>, rijen: readonly MeldingRij[]): Promise<MeldingRecord[]> {
  const lopend = rijen
    .filter((rij) => rij.aanvraagdatum !== null && rij.status !== 'afgerond' && !rij.gesloten)
    .map((rij) => rij.id);
  const bijEenAnder = await besluitenBijEenAnder(db, lopend);
  const uitstel = await uitstelBij(db, lopend);
  const aanvulling = await aanvullingBij(db, lopend);
  return rijen.map((rij) => ({
    ...naarRecord(rij),
    besluitWachtOp: bijEenAnder.get(rij.id) ?? null,
    uitstel: uitstel.get(rij.id) ?? [],
    aanvulling: aanvulling.get(rij.id),
  }));
}

/** Opslag van meldingen; elke aanroep is gebonden aan één gemeente (ADR-0012). */
export class MeldingOpslag
  implements MeldingenSchrijver, MeldingInhoudLezer, OpenTakenLezer, OpenKennisgevingenLezer, AfgerondeZakenLezer
{
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  signaalgrenzen(gemeente: GemeenteId): Promise<Signaalgrensrij[]> {
    return leesSignaalgrenzen(this.#databases.voor(gemeente));
  }

  /** Zonder status wordt een melding nieuw (R-004). */
  async opslaan(
    gemeente: GemeenteId,
    melding: Omit<
      MeldingRecord,
      'zaaknummer' | 'status' | 'eersteVerstrekking' | 'aanvraagdatum' | 'uitstel' | 'aanvulling'
    > & {
      status?: Status;
    },
  ): Promise<void> {
    await this.#databases
      .voor(gemeente)
      .insertInto('melding')
      .values({
        id: melding.id,
        meldingsdatum: melding.meldingsdatum,
        toegewezen_aan: melding.toegewezenAan,
        status: melding.status,
        team: melding.team,
      })
      .execute();
  }

  async haal(gemeente: GemeenteId, id: string): Promise<MeldingRecord | undefined> {
    const db = this.#databases.voor(gemeente);
    const rij = await meldingen(db).where('melding.id', '=', id).executeTakeFirst();
    if (rij === undefined) return undefined;
    if (rij.aanvraagdatum === null) return { ...naarRecord(rij), uitstel: [], aanvulling: undefined };
    const uitstel = (await uitstelBij(db, [id])).get(id) ?? [];
    return { ...naarRecord(rij), uitstel, aanvulling: (await aanvullingBij(db, [id])).get(id) };
  }

  /**
   * Van wie de zaak is, hulpvraag, document- en verslagmomenten, eerste verstrekking en de taken; de use case leest dit pas na de
   * toegangscontrole. De eigenaar van een taak leidt de use case af (ADR-0029).
   */
  async inhoud(gemeente: GemeenteId, id: string): Promise<MeldingInhoud> {
    const db = this.#databases.voor(gemeente);
    const melding = await db.selectFrom('melding').select('hulpvraag').where('id', '=', id).executeTakeFirst();
    // Alleen de twee tijdstippen voor het zaakverloop. De documentenlijst heeft een eigen raadpleging.
    const tijden = await db
      .selectFrom('document')
      .leftJoin('documentvrijgave', 'documentvrijgave.document', 'document.id')
      .select(['document.toegevoegd_op', 'documentvrijgave.tijdstip'])
      .where('document.melding', '=', id)
      .execute();
    const eerste = await db
      .selectFrom('verslagversie')
      .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
      .select((eb) => [
        eb.fn.min('verslagversie.verstrekt_op').as('eerste'),
        eb.fn.max('verslagversie.verstrekt_op').as('laatste'),
      ])
      .where('verslag.melding', '=', id)
      .executeTakeFirst();
    // Eén verslag per melding. Lees alleen wat nodig is om per versie en peildatum de laatste reactie te kiezen.
    const reacties = await db
      .selectFrom('reactie')
      .innerJoin('verslag', 'verslag.id', 'reactie.verslag')
      .select(['reactie.versie', 'reactie.tijdstip'])
      .where('verslag.melding', '=', id)
      .execute();
    const correcties = await db
      .selectFrom('correctieverzoek as v')
      .innerJoin('verslag', 'verslag.id', 'v.verslag')
      .leftJoin('correctieafhandeling as a', 'a.correctieverzoek', 'v.id')
      .select(['v.ingediend_op', 'a.tijdstip'])
      .where('verslag.melding', '=', id)
      .execute();
    const terug = await teruggestuurd(db).where('a.melding', '=', id).executeTakeFirst();
    const opnieuw = await opnieuwAanTeBieden(db, await inrichtingstand(db))
      .where('a.melding', '=', id)
      .executeTakeFirst();
    const versturen = await teVersturen(db).where('a.melding', '=', id).executeTakeFirst();
    const taken = await db
      .selectFrom('taak')
      .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
      .leftJoin('retourbericht', 'retourbericht.bericht', 'taak.uitgaand_bericht')
      .select([
        'taak.id',
        'taak.soort',
        'taak.correctieverzoek',
        'taak.aanleiding',
        'retourbericht.retourcodes',
        'taakafhandeling.afgehandeld_door',
        'taakafhandeling.tijdstip',
      ])
      .where('taak.melding', '=', id)
      .where('taak.soort', 'in', TAAKSOORTEN)
      // Wat er openstond toen de zaak dichtging, staat er pas weer na het heropenen.
      .where((eb) => eb.or([eb('taakafhandeling.taak', 'is not', null), nietStilgelegd(eb)]))
      .orderBy('taak.aangemaakt')
      .orderBy('taak.id')
      .execute();
    return {
      cliënt: await wieIsCliënt(db, id),
      toewijzingen: (await toewijzingenVan(db, [id])).get(id) ?? [],
      reactietijden: reacties.map((r) => ({ versie: r.versie, tijdstip: new Date(r.tijdstip).toISOString() })),
      correctietijden: correcties.map((v) => ({
        ingediendOp: new Date(v.ingediend_op).toISOString(),
        afgehandeldOp: v.tijdstip === null ? null : new Date(v.tijdstip).toISOString(),
      })),
      documenttijden: tijden.map((t) => ({
        toegevoegdOp: new Date(t.toegevoegd_op).toISOString(),
        vrijgegevenOp: t.tijdstip === null ? null : new Date(t.tijdstip).toISOString(),
      })),
      hulpvraag: melding?.hulpvraag ?? null,
      eersteVerstrekking: eerste?.eerste ? new Date(eerste.eerste).toISOString() : null,
      laatsteVerstrekking: eerste?.laatste ? new Date(eerste.laatste).toISOString() : null,
      einde: await eindeVan(db, id),
      taken: [
        ...(terug ? [{ ...besluitTaak(terug), afgehandeld: null }] : []),
        ...(opnieuw ? [{ ...opnieuwAanbiedenTaak(opnieuw), afgehandeld: null }] : []),
        ...(versturen ? [{ ...versturenTaak(versturen), afgehandeld: null }] : []),
        ...taken.map((t) => ({
          id: t.id,
          soort: alsTaaksoort(t.soort),
          correctieverzoek: t.correctieverzoek,
          retourbericht: alsRetourtaak(t.aanleiding, t.retourcodes),
          afgehandeld:
            t.afgehandeld_door === null || t.tijdstip === null
              ? null
              : { door: t.afgehandeld_door, tijdstip: new Date(t.tijdstip).toISOString() },
        })),
      ],
    };
  }

  /**
   * De open taken van de meldingen die nu aan deze consulent zijn toegewezen (W7): geen rij in `taakafhandeling`, en van de
   * overdrachten alleen de laatste, met van wie de melding kwam (R-010, AUD-067). Alleen
   * de bekende soorten; niets van persoon of kandidaat (besluit 4).
   */
  async openTakenVan(gemeente: GemeenteId, consulentId: string): Promise<OpenTaak[]> {
    const db = this.#databases.voor(gemeente);
    const terug = await teruggestuurd(db)
      .innerJoin('melding', 'melding.id', 'a.melding')
      .select('melding.zaaknummer')
      .where('melding.toegewezen_aan', '=', consulentId)
      .execute();
    const opnieuw = await opnieuwAanTeBieden(db, await inrichtingstand(db))
      .innerJoin('melding', 'melding.id', 'a.melding')
      .select('melding.zaaknummer')
      .where('melding.toegewezen_aan', '=', consulentId)
      .execute();
    const versturen = await teVersturen(db)
      .innerJoin('melding', 'melding.id', 'a.melding')
      .select('melding.zaaknummer')
      .where('melding.toegewezen_aan', '=', consulentId)
      .orderBy('b.vastgesteld_op')
      .execute();
    const rijen = await db
      .selectFrom('taak')
      .innerJoin('melding', 'melding.id', 'taak.melding')
      .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
      .leftJoin('retourbericht', 'retourbericht.bericht', 'taak.uitgaand_bericht')
      .select([
        'taak.id',
        'taak.soort',
        'taak.melding',
        'melding.zaaknummer',
        'taak.correctieverzoek',
        'taak.aanleiding',
        'retourbericht.retourcodes',
        'taak.aangemaakt',
      ])
      .where('melding.toegewezen_aan', '=', consulentId)
      .where('taakafhandeling.taak', 'is', null)
      .where('taak.soort', 'in', TAAKSOORTEN)
      .where(nietVervallen)
      .where(nietStilgelegd)
      .orderBy('taak.aangemaakt')
      .orderBy('taak.id')
      .execute();
    const toewijzingen = await toewijzingenVan(
      db,
      rijen.filter((t) => t.soort === 'overdracht').map((t) => t.melding),
    );
    return [
      ...terug.map((t) => ({
        ...besluitTaak(t),
        melding: t.melding,
        zaaknummer: t.zaaknummer,
        sinds: new Date(t.getoetst_op).toISOString(),
      })),
      // Wanneer de instelling veranderde, weet de app-rol niet (ADR-0051): de dag van aanbieden.
      ...opnieuw.map((t) => ({
        ...opnieuwAanbiedenTaak(t),
        melding: t.melding,
        zaaknummer: t.zaaknummer,
        sinds: new Date(t.aangeboden_op).toISOString(),
      })),
      ...versturen.flatMap((t) =>
        // De check in migratie 0059 laat per post geen beschikking zonder tijdstip toe.
        t.vastgesteld_op === null
          ? []
          : [
              {
                ...versturenTaak(t),
                melding: t.melding,
                zaaknummer: t.zaaknummer,
                sinds: new Date(t.vastgesteld_op).toISOString(),
              },
            ],
      ),
      ...rijen.map((t) => ({
        id: t.id,
        soort: alsTaaksoort(t.soort),
        melding: t.melding,
        zaaknummer: t.zaaknummer,
        correctieverzoek: t.correctieverzoek,
        retourbericht: alsRetourtaak(t.aanleiding, t.retourcodes),
        vorigeConsulent: vorigeConsulent(toewijzingen.get(t.melding) ?? [], consulentId),
        sinds: new Date(t.aangemaakt).toISOString(),
      })),
    ];
  }

  /** De meldingen die aan deze consulent zijn toegewezen, in de database van de eigen gemeente. */
  async toegewezenAan(gemeente: GemeenteId, consulentId: string): Promise<MeldingRecord[]> {
    const db = this.#databases.voor(gemeente);
    const rijen = await meldingen(db).where('melding.toegewezen_aan', '=', consulentId).execute();
    const taken = await this.openTakenVan(gemeente, consulentId);
    return (await metBesluit(db, rijen)).map((melding) => ({
      ...melding,
      openTaken: taken.filter((taak) => taak.melding === melding.id).map((taak) => taak.soort),
    }));
  }

  /**
   * De afgeronde meldingen van deze consulent, afgerond op of na `vanaf` (R-004): bekendgemaakt, via het portaal op de dagtekening en per
   * post op de dag van verzending (R-030), of ingetrokken, doorgestuurd of gesloten op de dag van vastleggen (R-048, R-091 en R-092 van
   * wmo-aanvraag).
   */
  async afgerondeVan(gemeente: GemeenteId, consulentId: string, vanaf: Kalenderdatum): Promise<AfgerondeZaak[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('melding as m')
      .leftJoin('aanvraag as a', 'a.melding', 'm.id')
      .leftJoin('beschikking as b', 'b.aanvraag', 'a.id')
      .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'a.id')
      .leftJoin('aanvraagintrekking as i', 'i.aanvraag', 'a.id')
      .leftJoin('doorsturing as d', 'd.melding', 'm.id')
      .leftJoin('gesloten_melding as g', 'g.melding', 'm.id')
      .select(['m.id', 'm.zaaknummer', 'm.meldingsdatum', 'b.dagtekening', 'b.kanaal', 'v.verzonden_op'])
      .select(['i.tijdstip as ingetrokken', 'd.tijdstip as doorgestuurd', 'g.gesloten_op as gesloten'])
      .where('m.toegewezen_aan', '=', consulentId)
      .where((eb) => eb.or([eb('m.status', '=', 'afgerond'), eb('g.melding', 'is not', null)]))
      .where((eb) =>
        eb.or([
          eb.and([eb('b.kanaal', '=', 'portaal'), eb('b.dagtekening', '>=', vanaf)]),
          eb('v.verzonden_op', '>=', vanaf),
          ...(['i.tijdstip', 'd.tijdstip', 'g.gesloten_op'] as const).map((op) =>
            eb(op, '>=', new Date(`${vanaf}T00:00:00Z`)),
          ),
        ]),
      )
      .execute();
    return rijen.flatMap((rij) => {
      const vastgelegd = (
        [
          ['zaak gesloten', rij.gesloten],
          ['doorgestuurd', rij.doorgestuurd],
          ['aanvraag ingetrokken', rij.ingetrokken],
        ] as const
      ).find(([, op]) => op !== null);
      const bekendgemaaktOp = rij.kanaal === 'post' ? rij.verzonden_op : rij.dagtekening;
      const tijdstip = vastgelegd?.[1] ?? null;
      const afgerondOp = tijdstip === null ? bekendgemaaktOp : dagInNederland(new Date(tijdstip).toISOString());
      if (afgerondOp === null) return [];
      return [
        {
          id: rij.id,
          zaaknummer: rij.zaaknummer,
          meldingsdatum: kalenderdatum(rij.meldingsdatum),
          afgerondOp: kalenderdatum(afgerondOp),
          wijze: vastgelegd?.[0] ?? 'besluit bekendgemaakt',
        },
      ];
    });
  }

  /** De meldingen die bij een van deze teams liggen, in de database van de eigen gemeente (ADR-0020). */
  async bijTeams(
    gemeente: GemeenteId,
    teams: readonly string[],
  ): Promise<(MeldingRecord & { readonly waaromBijTeam: WaaromBijTeam | null })[]> {
    if (teams.length === 0) return [];
    const db = this.#databases.voor(gemeente);
    const rijen = await meldingen(db)
      // Een teamleider bracht haar ooit naar een ander team (R-010): dan zegt de wijk niet meer waarom ze hier ligt (R-082).
      .select((eb) =>
        eb
          .exists(
            eb
              .selectFrom('toewijzing')
              .select('toewijzing.id')
              .whereRef('toewijzing.melding', '=', 'melding.id')
              .where('toewijzing.soort', '=', 'ander team'),
          )
          .as('verplaatst'),
      )
      .where('melding.team', 'in', teams)
      .execute();
    const records = await metBesluit(db, rijen);
    return records.map((record, i) => {
      const { wijkuitkomst = null, wijkteam = null, verplaatst } = rijen[i] ?? {};
      return {
        ...record,
        waaromBijTeam: waaromBijTeam({
          wijkuitkomst: wijkuitkomst === null ? null : parseWijkuitkomst(wijkuitkomst),
          doorWijk: wijkteam !== null,
          verplaatst: Boolean(verplaatst),
        }),
      };
    });
  }

  /** Van een poging leest de app-rol alleen bericht en uitkomst (migratie 0074; R-021, AUD-045). */
  async openKennisgevingen(gemeente: GemeenteId, teams: readonly string[]): Promise<OpenKennisgeving[]> {
    if (teams.length === 0) return [];
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('bericht as b')
      .innerJoin('melding as m', 'm.id', 'b.melding')
      .select(['m.id', 'm.zaaknummer', 'b.toegankelijk_op'])
      .where('m.team', 'in', teams)
      // Na een overlijden gaat er geen mail meer uit (R-092 van wmo-aanvraag): daar is niets te melden.
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('gesloten_melding as g')
              .select('g.melding')
              .whereRef('g.melding', '=', 'm.id')
              .where('g.reden', '=', 'overleden'),
          ),
        ),
      )
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('kennisgevingverzending as v')
              .select('v.bericht')
              .whereRef('v.bericht', '=', 'b.id')
              .where('v.uitkomst', '<>', 'mislukt'),
          ),
        ),
      )
      .execute();
    return rijen.map((r) => ({
      zaak: r.id,
      zaaknummer: r.zaaknummer,
      toegankelijkOp: r.toegankelijk_op.toISOString(),
    }));
  }

  /**
   * Status en auditregel in één transactie; alleen als status en toewijzing nog kloppen. De update wacht op een
   * rij-lock op de melding; een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14).
   */
  async wijzigStatus(gemeente: GemeenteId, wijziging: StatusWijziging, audit: AuditRegel): Promise<boolean> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute(async (trx) => {
          const uitkomst = await trx
            .updateTable('melding')
            .set({ status: wijziging.naar })
            .where('id', '=', wijziging.id)
            .where('status', '=', wijziging.van)
            .where('toegewezen_aan', '=', wijziging.toegewezenAan)
            .executeTakeFirst();
          if (uitkomst.numUpdatedRows !== 1n) return false;
          await trx.insertInto('audit').values(auditrij(gemeente, audit)).execute();
          return true;
        }),
    );
  }
}
