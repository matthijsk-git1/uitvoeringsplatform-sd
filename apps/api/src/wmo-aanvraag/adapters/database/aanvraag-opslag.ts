import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { meldingpoortIn } from '../../../wmo-melding/adapters/database/meldingpoort.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { OpgeslagenAanvraag } from '../../application/aanvraagopslag.js';
import type {
  Beschikkingopslag,
  Beschikkingtransacties,
  VastgelegdeIntrekking,
  Vaststelling,
} from '../../application/beschikkingopslag.js';
import { WEGEN_BIJ_REGISTREREN, type Weg } from '../../domain/aanvraag.js';
import type { Bekendmakingskanaal, Beschikkingtekst } from '../../domain/beschikking.js';
import {
  eenheidUitOpslag,
  frequentieUitOpslag,
  TOETSINSTELLINGEN,
  type Besluitinrichting,
  type Toetsinstelling,
  type Toetsuitkomst,
} from '../../domain/conceptbeschikking.js';
import { INTREKWEGEN, type Intrekweg } from '../../../intrekking/domain/intrekking.js';
import { vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import { standVan } from '../../../berichtenverkeer/domain/verzending.js';

// De aanvraag, de conceptbeschikking en de toets in één transactie per gemeente (R-025, R-028, R-029; ADR-0037). De
// app-rol voegt alleen toe (migraties 0029, 0054, 0059 en 0061); de stand wordt afgeleid in de applicatielaag. De
// melding, de cliënt, de instemming en het bericht gaan via de poort van wmo-melding, in dezelfde transactie; deze
// adapter raakt de tabellen van de melding niet zelf aan. Bij het bekendmaken ook de toewijzing voor de aanbieder en
// het bericht in de uitgaande wachtrij (R-031; ADR-0038, optie 2A en 3A; migratie 0032).

function alsWeg(waarde: string): Weg {
  const weg = waarde === 'portaal' ? waarde : WEGEN_BIJ_REGISTREREN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende weg van een aanvraag in de database');
  return weg;
}

const tijdstip = (waarde: Date | null): string | null => (waarde === null ? null : new Date(waarde).toISOString());

/** Zonder toets is het een aanbieding van vóór migratie 0066. */
function inrichtingUit(r: {
  toets: string | null;
  functie: string | null;
  mandaatbesluit: string | null;
}): Besluitinrichting | null {
  if (r.toets === null) return null;
  return { toets: alsToetsinstelling(r.toets), functie: r.functie, mandaatbesluit: r.mandaatbesluit };
}

function alsToetsinstelling(waarde: string): Toetsinstelling {
  const toets = TOETSINSTELLINGEN.find((t) => t === waarde);
  if (toets === undefined) throw new Error('Onbekende instelling van de toets in de database');
  return toets;
}

function alsUitkomst(waarde: string): Toetsuitkomst {
  if (waarde !== 'goedgekeurd' && waarde !== 'teruggestuurd') throw new Error('Onbekende uitkomst van een toets');
  return waarde;
}

const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

interface AanvraagRij {
  id: string;
  melding: string;
  aanvraagdatum: string;
  weg: string;
  ontvangen_op: Date | null;
  geregistreerd_op: Date | null;
  geregistreerd_door: string | null;
  voorziening_id: string;
  voorziening_naam: string;
}

const aanvraagUit = (rij: AanvraagRij): OpgeslagenAanvraag => ({
  id: rij.id,
  melding: rij.melding,
  voorziening: { id: rij.voorziening_id, naam: rij.voorziening_naam },
  aanvraagdatum: kalenderdatum(rij.aanvraagdatum),
  weg: alsWeg(rij.weg),
  ontvangenOp: tijdstip(rij.ontvangen_op),
  geregistreerdOp: tijdstip(rij.geregistreerd_op),
  geregistreerdDoor: rij.geregistreerd_door,
});

const aanvragen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('aanvraag as a')
    .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
    .select([
      'a.id',
      'a.melding',
      'a.aanvraagdatum',
      'a.weg',
      'a.ontvangen_op',
      'a.geregistreerd_op',
      'a.geregistreerd_door',
      'v.id as voorziening_id',
      'v.naam as voorziening_naam',
    ]);

function alsKanaal(waarde: string): Bekendmakingskanaal {
  if (waarde !== 'portaal' && waarde !== 'post') throw new Error('Onbekend kanaal van een beschikking in de database');
  return waarde;
}

/** Per post maakt de verzending bekend (migratie 0059), via het portaal de dagtekening. */
async function vaststelling(trx: Transaction<Schema>, aanvraag: string): Promise<Vaststelling | undefined> {
  const rij = await trx
    .selectFrom('beschikking as b')
    .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['b.dagtekening', 'b.kanaal', 'v.verzonden_op'])
    .where('b.aanvraag', '=', aanvraag)
    .executeTakeFirst();
  if (rij === undefined) return undefined;
  const kanaal = alsKanaal(rij.kanaal);
  return {
    dagtekening: kalenderdatum(rij.dagtekening),
    kanaal,
    bekendgemaaktOp: datumOfNull(kanaal === 'post' ? rij.verzonden_op : rij.dagtekening),
  };
}

function alsIntrekweg(waarde: string): Intrekweg {
  const weg = INTREKWEGEN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende manier van intrekken in de database');
  return weg;
}

async function intrekking(trx: Transaction<Schema>, aanvraag: string): Promise<VastgelegdeIntrekking | undefined> {
  const rij = await trx
    .selectFrom('aanvraagintrekking')
    .select(['ingetrokken_op', 'weg', 'actor', 'tijdstip'])
    .where('aanvraag', '=', aanvraag)
    .executeTakeFirst();
  return (
    rij && {
      ingetrokkenOp: kalenderdatum(rij.ingetrokken_op),
      weg: alsIntrekweg(rij.weg),
      door: rij.actor,
      op: new Date(rij.tijdstip).toISOString(),
    }
  );
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Beschikkingopslag {
  return {
    ...meldingpoortIn(trx),
    voorziening: (id) => trx.selectFrom('voorziening').select(['id', 'naam']).where('id', '=', id).executeTakeFirst(),
    aanvraagBij: async (melding) => {
      const rij = await aanvragen(trx).where('a.melding', '=', melding).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    aanvraag: async (id) => {
      const rij = await aanvragen(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && aanvraagUit(rij);
    },
    voorzieningen: () => trx.selectFrom('voorziening').select(['id', 'naam']).orderBy('naam').orderBy('id').execute(),
    instelling: async () => {
      const rij = await trx
        .selectFrom('gemeente_instelling')
        .select(['toets', 'functie', 'mandaatbesluit', 'gemeentecode', 'voorbereider_mag_vaststellen'])
        .executeTakeFirst();
      return (
        rij && {
          toets: alsToetsinstelling(rij.toets),
          functie: rij.functie,
          mandaatbesluit: rij.mandaatbesluit,
          gemeentecode: rij.gemeentecode,
          voorbereiderMagVaststellen: rij.voorbereider_mag_vaststellen,
        }
      );
    },
    conceptversies: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('conceptbeschikking')
        .select([
          'volgnummer',
          'motivering',
          'ingangsdatum',
          'einddatum',
          'omvang_volume',
          'omvang_eenheid',
          'omvang_frequentie',
          'reden_niet_via_berichtenverkeer',
          'opgeslagen_door',
          'opgeslagen_op',
        ])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        motivering: r.motivering,
        ingangsdatum: datumOfNull(r.ingangsdatum),
        einddatum: datumOfNull(r.einddatum),
        omvang: {
          volume: r.omvang_volume,
          eenheid: eenheidUitOpslag(r.omvang_eenheid),
          frequentie: frequentieUitOpslag(r.omvang_frequentie),
        },
        redenNietViaBerichtenverkeer: r.reden_niet_via_berichtenverkeer,
        opgeslagenDoor: r.opgeslagen_door,
        opgeslagenOp: new Date(r.opgeslagen_op).toISOString(),
      }));
    },
    besluitverloop: async (melding) => {
      const rijen = await trx
        .selectFrom('aanvraag as a')
        .leftJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
        .leftJoin('toets as t', (join) =>
          join.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
        )
        .select(['a.id', 'a.aanvraagdatum', 'ab.aangeboden_op', 't.getoetst_op', 't.uitkomst'])
        .where('a.melding', '=', melding)
        .orderBy('ab.volgnummer')
        .execute();
      const eerste = rijen[0];
      if (!eerste) return undefined;
      return {
        aanvraag: eerste.id,
        aanvraagdatum: kalenderdatum(eerste.aanvraagdatum),
        aanbiedingen: rijen.flatMap((r) =>
          r.aangeboden_op === null
            ? []
            : [
                {
                  op: new Date(r.aangeboden_op).toISOString(),
                  toets:
                    r.getoetst_op === null || r.uitkomst === null
                      ? null
                      : {
                          op: new Date(r.getoetst_op).toISOString(),
                          uitkomst: alsUitkomst(r.uitkomst),
                        },
                },
              ],
        ),
        vaststelling: (await vaststelling(trx, eerste.id)) ?? null,
        intrekking: (await intrekking(trx, eerste.id)) ?? null,
      };
    },
    aanbiedingen: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('aanbieding')
        .select([
          'volgnummer',
          'verslagversie',
          'toets',
          'functie',
          'mandaatbesluit',
          'aangeboden_door',
          'aangeboden_op',
        ])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        verslagversie: r.verslagversie,
        inrichting: inrichtingUit(r),
        door: r.aangeboden_door,
        op: new Date(r.aangeboden_op).toISOString(),
      }));
    },
    toetsen: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('toets')
        .select(['volgnummer', 'uitkomst', 'reden', 'getoetst_door', 'getoetst_op'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        uitkomst: alsUitkomst(r.uitkomst),
        reden: r.reden,
        door: r.getoetst_door,
        op: new Date(r.getoetst_op).toISOString(),
      }));
    },
    vaststelling: (aanvraag) => vaststelling(trx, aanvraag),
    intrekking: (aanvraag) => intrekking(trx, aanvraag),
    vastgesteldeTekst: async (aanvraag) =>
      // Een momentopname die deze code zelf schreef en die niemand verandert.
      (await trx.selectFrom('beschikking').select('inhoud').where('aanvraag', '=', aanvraag).executeTakeFirst())
        ?.inhoud as Beschikkingtekst | undefined,
    wieIs: (persoon) => personenopslagIn(trx).wieIs(persoon),
    // De lijst Besluiten (PL6): de aanvragen waarvan de laatste versie van het concept is aangeboden en die nog niet
    // zijn vastgesteld of ingetrokken, met de uitkomst van de toets op die aanbieding. Eén query, zonder inhoud.
    aangebodenAanvragen: async () => {
      const rijen = await trx
        .selectFrom('aanvraag as a')
        .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
        .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
        .innerJoin('conceptbeschikking as cb', (join) =>
          join.onRef('cb.aanvraag', '=', 'ab.aanvraag').onRef('cb.volgnummer', '=', 'ab.volgnummer'),
        )
        .leftJoin('toets as t', (join) =>
          join.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
        )
        .leftJoin('voorziening_product as p', 'p.voorziening', 'a.voorziening')
        .leftJoin('aanbieder as l', 'l.id', 'p.aanbieder')
        .select(['a.id', 'a.melding', 'a.aanvraagdatum', 'v.naam', 't.uitkomst', 'ab.verslagversie'])
        .select(['cb.ingangsdatum', 'p.laatste_dag as product_stopt', 'l.laatste_dag as aanbieder_stopt'])
        .select(['ab.toets', 'ab.functie', 'ab.mandaatbesluit'])
        .where('ab.volgnummer', '=', (eb) =>
          eb
            .selectFrom('conceptbeschikking as c')
            .select((e) => e.fn.max('c.volgnummer').as('laatste'))
            .whereRef('c.aanvraag', '=', 'a.id'),
        )
        .where((eb) =>
          eb.not(eb.exists(eb.selectFrom('beschikking as b').select('b.aanvraag').whereRef('b.aanvraag', '=', 'a.id'))),
        )
        .where((eb) =>
          eb.not(
            eb.exists(
              eb.selectFrom('aanvraagintrekking as i').select('i.aanvraag').whereRef('i.aanvraag', '=', 'a.id'),
            ),
          ),
        )
        .orderBy('a.id')
        .execute();
      return rijen.map((r) => ({
        aanvraag: r.id,
        melding: r.melding,
        voorziening: r.naam,
        aanvraagdatum: kalenderdatum(r.aanvraagdatum),
        uitkomst: r.uitkomst === null ? null : alsUitkomst(r.uitkomst),
        verslagversie: r.verslagversie,
        inrichting: inrichtingUit(r),
        ingangsdatum: datumOfNull(r.ingangsdatum),
        laatsteDag: vroegsteLaatsteDag(datumOfNull(r.product_stopt), datumOfNull(r.aanbieder_stopt)),
      }));
    },
    voegConceptversieToe: async (_melding, aanvraag, v) => {
      await trx
        .insertInto('conceptbeschikking')
        .values({
          aanvraag,
          volgnummer: v.volgnummer,
          motivering: v.motivering,
          ingangsdatum: v.ingangsdatum,
          einddatum: v.einddatum,
          omvang_volume: v.omvang.volume,
          omvang_eenheid: v.omvang.eenheid,
          omvang_frequentie: v.omvang.frequentie,
          niet_via_berichtenverkeer: v.redenNietViaBerichtenverkeer !== null,
          reden_niet_via_berichtenverkeer: v.redenNietViaBerichtenverkeer,
          opgeslagen_door: v.opgeslagenDoor,
          opgeslagen_op: v.opgeslagenOp,
        })
        .execute();
    },
    voegAanbiedingToe: async (_melding, aanvraag, a) => {
      await trx
        .insertInto('aanbieding')
        .values({
          aanvraag,
          volgnummer: a.volgnummer,
          verslagversie: a.verslagversie,
          toets: a.inrichting.toets,
          functie: a.inrichting.functie,
          mandaatbesluit: a.inrichting.mandaatbesluit,
          aangeboden_door: a.door,
          aangeboden_op: a.op,
        })
        .execute();
    },
    voegToetsToe: async (_melding, aanvraag, t) => {
      await trx
        .insertInto('toets')
        .values({
          aanvraag,
          volgnummer: t.volgnummer,
          uitkomst: t.uitkomst,
          reden: t.reden,
          getoetst_door: t.door,
          getoetst_op: t.op,
        })
        .execute();
    },
    voegBeschikkingToe: async (_melding, aanvraag, b) => {
      await trx
        .insertInto('beschikking')
        .values({
          aanvraag,
          volgnummer: b.volgnummer,
          inhoud: JSON.stringify(b.inhoud),
          sjabloonversie: b.sjabloonversie,
          toets: b.toets,
          kanaal: b.kanaal,
          dagtekening: b.dagtekening,
          vastgesteld_op: b.vastgesteldOp,
          bekendgemaakt_op: b.bekendgemaaktOp,
          vastgesteld_door: b.vastgesteldDoor,
          programmaversie: b.programmaversie,
          rol: b.rol,
        })
        .execute();
    },
    voegVerzendingToe: async (_melding, aanvraag, v) => {
      await trx
        .insertInto('beschikking_verzending')
        .values({ aanvraag, verzonden_op: v.verzondenOp, actor: v.door, tijdstip: v.op })
        .execute();
    },
    voegIntrekkingToe: async (_melding, aanvraag, i) => {
      await trx
        .insertInto('aanvraagintrekking')
        .values({ aanvraag, ingetrokken_op: i.ingetrokkenOp, weg: i.weg, actor: i.door, tijdstip: i.op })
        .execute();
    },
    productBij: async (voorziening) => {
      const rij = await trx
        .selectFrom('voorziening_product as p')
        .innerJoin('aanbieder as a', 'a.id', 'p.aanbieder')
        .select(['p.aanbieder', 'a.agb_code', 'p.categorie', 'p.code'])
        .select(['p.laatste_dag as product_stopt', 'a.laatste_dag as aanbieder_stopt'])
        .where('p.voorziening', '=', voorziening)
        .executeTakeFirst();
      return (
        rij && {
          aanbieder: rij.aanbieder,
          agbCode: rij.agb_code,
          categorie: rij.categorie,
          code: rij.code,
          laatsteDag: vroegsteLaatsteDag(datumOfNull(rij.product_stopt), datumOfNull(rij.aanbieder_stopt)),
        }
      );
    },
    // De tabel `persoon` is van de module personen: via haar poort (ADR-0025, aanvulling 2026-10-27).
    bsnVan: async (persoon) => (await personenopslagIn(trx).bsnVan(persoon)) ?? undefined,
    // De reeksen van migratie 0032: een nummer dat is uitgegeven, komt niet terug, ook niet als de transactie mislukt.
    volgendToewijzingsnummer: async () => {
      const { rows } = await sql<{ nummer: string }>`select nextval('toewijzingsnummer_reeks') as nummer`.execute(trx);
      return Number(rows[0]?.nummer);
    },
    volgendeBerichtidentificatie: async () => {
      const { rows } = await sql<{
        nummer: string;
      }>`select nextval('berichtidentificatie_reeks') as nummer`.execute(trx);
      return String(rows[0]?.nummer);
    },
    voegToewijzingToe: async (t) => {
      await trx
        .insertInto('toewijzing_aanbieder')
        .values({
          id: t.id,
          aanvraag: t.aanvraag,
          melding: t.melding,
          toewijzingsnummer: t.toewijzingsnummer,
          aanbieder: t.aanbieder,
          categorie: t.categorie,
          code: t.code,
          toegewezen_op: t.toegewezenOp,
          ingangsdatum: t.ingangsdatum,
          einddatum: t.einddatum,
          omvang_volume: t.omvang.volume,
          omvang_eenheid: t.omvang.eenheid,
          omvang_frequentie: t.omvang.frequentie,
          niet_via_berichtenverkeer: t.redenNietViaBerichtenverkeer !== null,
          reden_niet_via_berichtenverkeer: t.redenNietViaBerichtenverkeer,
        })
        .execute();
    },
    // De app-rol schrijft de XML en leest haar niet terug (ADR-0038, optie 3A): geen `returning`.
    voegUitgaandBerichtToe: async (_melding, b) => {
      await trx
        .insertInto('uitgaand_bericht')
        .values({
          id: b.id,
          toewijzing: b.toewijzing,
          soort: b.soort,
          identificatie: b.identificatie,
          dagtekening: b.dagtekening,
          aanleiding: b.aanleiding,
          inhoud: b.inhoud,
          gemaakt_op: b.gemaaktOp,
        })
        .execute();
    },
    toewijzingBij: async (melding) => {
      const t = await trx
        .selectFrom('toewijzing_aanbieder')
        .selectAll()
        .where('melding', '=', melding)
        .executeTakeFirst();
      if (t === undefined) return undefined;
      const eenheid = eenheidUitOpslag(t.omvang_eenheid);
      const frequentie = frequentieUitOpslag(t.omvang_frequentie);
      // De checks van migratie 0032 laten alleen een eenheid en een frequentie uit de lijsten toe.
      if (eenheid === null || frequentie === null)
        throw new Error('Onbekende omvang van een toewijzing in de database');
      return {
        id: t.id,
        aanvraag: t.aanvraag,
        melding: t.melding,
        toewijzingsnummer: t.toewijzingsnummer,
        aanbieder: t.aanbieder,
        categorie: t.categorie,
        code: t.code,
        toegewezenOp: new Date(t.toegewezen_op).toISOString(),
        ingangsdatum: kalenderdatum(t.ingangsdatum),
        einddatum: kalenderdatum(t.einddatum),
        omvang: { volume: t.omvang_volume, eenheid, frequentie },
        redenNietViaBerichtenverkeer: t.niet_via_berichtenverkeer ? t.reden_niet_via_berichtenverkeer : null,
      };
    },
    agbCodeVan: async (aanbieder) =>
      (await trx.selectFrom('aanbieder').select('agb_code').where('id', '=', aanbieder).executeTakeFirst())?.agb_code,
    // De app-rol leest van een bericht alleen de kop, nooit de XML (migratie 0032).
    berichtenVan: async (toewijzing) => {
      const rijen = await trx
        .selectFrom('uitgaand_bericht as b')
        .leftJoin('retourbericht as r', 'r.bericht', 'b.id')
        .select(['b.id', 'r.uitkomst'])
        .where('b.toewijzing', '=', toewijzing)
        .orderBy('b.gemaakt_op')
        .orderBy('b.id')
        .execute();
      return rijen.map((r) => ({
        id: r.id,
        retour: r.uitkomst === 'goedgekeurd' || r.uitkomst === 'afgekeurd' ? r.uitkomst : null,
      }));
    },
    naamVanAanbieder: async (aanbieder) =>
      (await trx.selectFrom('aanbieder').select('naam').where('id', '=', aanbieder).executeTakeFirst())?.naam,
    // De stand is afgeleid (ADR-0038, optie 2A): uit de pogingen en het retourbericht. Geen XML en geen identificatie.
    berichtstandenVan: async (toewijzing) => {
      const rijen = await trx
        .selectFrom('uitgaand_bericht as b')
        .leftJoin('retourbericht as r', 'r.bericht', 'b.id')
        .select((eb) => [
          'b.aanleiding',
          'b.gemaakt_op',
          'r.uitkomst',
          'r.retourcodes',
          eb
            .exists(
              eb
                .selectFrom('verzendpoging as p')
                .select('p.bericht')
                .whereRef('p.bericht', '=', 'b.id')
                .where('p.uitkomst', '=', 'aangenomen'),
            )
            .as('aangenomen'),
          eb
            .selectFrom('verzendpoging as p')
            .select(({ fn }) => fn.max('p.tijdstip').as('op'))
            .whereRef('p.bericht', '=', 'b.id')
            .where('p.uitkomst', '=', 'onbekend')
            .as('onbekend_op'),
        ])
        .where('b.toewijzing', '=', toewijzing)
        .orderBy('b.gemaakt_op')
        .orderBy('b.id')
        .execute();
      return rijen.map((r) => ({
        aanleiding: r.aanleiding === 'opnieuw versturen' ? r.aanleiding : 'bekendmaking',
        gemaaktOp: new Date(r.gemaakt_op).toISOString(),
        stand: standVan(
          r.aangenomen ? [{ uitkomst: 'aangenomen', tijdstip: '' }] : [],
          r.uitkomst === 'goedgekeurd' || r.uitkomst === 'afgekeurd' ? { uitkomst: r.uitkomst } : undefined,
        ),
        retourcodes: r.retourcodes ?? [],
        uitkomstOnbekendOp: r.onbekend_op === null ? null : new Date(r.onbekend_op).toISOString(),
      }));
    },
    voegAanvraagToe: async (a) => {
      await trx
        .insertInto('aanvraag')
        .values({
          id: a.id,
          melding: a.melding,
          voorziening: a.voorziening.id,
          aanvraagdatum: a.aanvraagdatum,
          weg: a.weg,
          ontvangen_op: a.ontvangenOp,
          geregistreerd_op: a.geregistreerdOp,
          geregistreerd_door: a.geregistreerdDoor,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class AanvraagOpslag implements Beschikkingtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
