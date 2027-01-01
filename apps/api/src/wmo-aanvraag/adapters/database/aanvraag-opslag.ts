import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { meldingpoortIn } from '../../../wmo-melding/adapters/database/meldingpoort.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
import type { OpgeslagenAanvraag } from '../../application/aanvraagopslag.js';
import type {
  Beschikkingopslag,
  Beschikkingtransacties,
  VastgelegdeIntrekking,
  VastgelegdReactieverzoek,
  Vaststelling,
} from '../../application/beschikkingopslag.js';
import { WEGEN_BIJ_REGISTREREN, type Weg } from '../../domain/aanvraag.js';
import type { Afwijzing } from '../../domain/afwijzing.js';
import type { Afwijzingsgrond } from '../../../afwijzen/domain/gronden.js';
import { AFWIJZINGSGRONDEN } from '../../../afwijzen/domain/gronden.js';
import { REACTIEWEGEN } from '../../../afwijzen/domain/reactieverzoek.js';
import type { Bekendmakingskanaal, Beschikkingtekst } from '../../domain/beschikking.js';
import { eenheidUitOpslag, frequentieUitOpslag } from '../../domain/conceptbeschikking.js';
import { INTREKWEGEN, type Intrekweg } from '../../../intrekking/domain/intrekking.js';
import { voorHulpOp, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import { standVan } from '../../../berichtenverkeer/domain/verzending.js';
import {
  aangebodenAanvragen,
  alsUitkomst,
  datumOfNull,
  gemeenteinstelling,
  aanbodUit,
  alsBesluit,
  inrichtingUit,
} from './aangeboden-lezen.js';
import { leesProductperioden } from './producten-lezen.js';
import { aanvullingVan } from './aanvulling-lezen.js';
import { uitstelVan } from './uitstel-lezen.js';

// De aanvraag, de conceptbeschikking en de toets in één transactie per gemeente (R-025, R-028, R-029; ADR-0037). De
// app-rol voegt alleen toe (migraties 0029, 0054, 0059, 0061, 0129 en 0130); de stand wordt afgeleid in de applicatielaag. De
// melding, de cliënt, de instemming en het bericht gaan via de poort van wmo-melding, in dezelfde transactie; deze
// adapter raakt de tabellen van de melding niet zelf aan. Bij het bekendmaken ook de toewijzing voor de aanbieder en
// het bericht in de uitgaande wachtrij (R-031; ADR-0038, optie 2A en 3A; migratie 0032).

function alsWeg(waarde: string): Weg {
  const weg = waarde === 'portaal' ? waarde : WEGEN_BIJ_REGISTREREN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende weg van een aanvraag in de database');
  return weg;
}

const tijdstip = (waarde: Date | null): string | null => (waarde === null ? null : new Date(waarde).toISOString());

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

function alsGrond(waarde: string): Afwijzingsgrond {
  const grond = AFWIJZINGSGRONDEN.find((g) => g === waarde);
  if (grond === undefined) throw new Error('Onbekende grond van een afwijzing in de database');
  return grond;
}

/** De check van migratie 0129 houdt de kolommen bij de uitkomst. */
function afwijzingUit(rij: {
  uitkomst: string;
  afwijzingsgronden: string[] | null;
  gevraagd: string | null;
  gevraagd_op: string[] | null;
  steunt_op_afwijkende_gegevens: boolean | null;
  opvang: boolean | null;
}): Afwijzing | null {
  if (rij.uitkomst !== 'afwijzing') return null;
  return {
    gronden: (rij.afwijzingsgronden ?? []).map(alsGrond),
    gevraagd: rij.gevraagd,
    gevraagdOp: (rij.gevraagd_op ?? []).map(kalenderdatum),
    steuntOpAfwijkendeGegevens: rij.steunt_op_afwijkende_gegevens,
    opvang: rij.opvang === true,
  };
}

async function reactieverzoeken(trx: Transaction<Schema>, aanvraag: string): Promise<VastgelegdReactieverzoek[]> {
  const rijen = await trx
    .selectFrom('reactieverzoek as v')
    .leftJoin('reactie_op_verzoek as r', (join) =>
      join.onRef('r.aanvraag', '=', 'v.aanvraag').onRef('r.volgnummer', '=', 'v.volgnummer'),
    )
    .select(['v.volgnummer', 'v.afwijking', 'v.gevraagd_op', 'v.uiterlijk', 'v.kanaal', 'v.actor', 'v.tijdstip'])
    .select(['r.gereageerd_op', 'r.weg', 'r.inhoud', 'r.actor as reactie_actor', 'r.tijdstip as reactie_tijdstip'])
    .where('v.aanvraag', '=', aanvraag)
    .orderBy('v.volgnummer')
    .execute();
  return rijen.map((r) => {
    const weg = REACTIEWEGEN.find((w) => w === r.weg);
    return {
      volgnummer: r.volgnummer,
      afwijking: r.afwijking,
      gevraagdOp: kalenderdatum(r.gevraagd_op),
      uiterlijk: kalenderdatum(r.uiterlijk),
      kanaal: alsKanaal(r.kanaal),
      door: r.actor,
      op: new Date(r.tijdstip).toISOString(),
      reactie:
        r.gereageerd_op === null || r.inhoud === null || r.reactie_actor === null || r.reactie_tijdstip === null
          ? null
          : {
              gereageerdOp: kalenderdatum(r.gereageerd_op),
              weg: weg ?? onbekendeWeg(),
              inhoud: r.inhoud,
              door: r.reactie_actor,
              op: new Date(r.reactie_tijdstip).toISOString(),
            },
    };
  });
}

function onbekendeWeg(): never {
  throw new Error('Onbekende manier van reageren in de database');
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
    signaalgrenzen: () => leesSignaalgrenzen(trx),
    voorzieningen: () => trx.selectFrom('voorziening').select(['id', 'naam']).orderBy('naam').orderBy('id').execute(),
    instelling: () => gemeenteinstelling(trx),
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
          'uitkomst',
          'afwijzingsgronden',
          'gevraagd',
          'steunt_op_afwijkende_gegevens',
          'opvang',
          'opgeslagen_door',
          'opgeslagen_op',
        ])
        .select(sql<string[] | null>`gevraagd_op::text[]`.as('gevraagd_op'))
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((r) => ({
        volgnummer: r.volgnummer,
        uitkomst: alsBesluit(r.uitkomst),
        afwijzing: afwijzingUit(r),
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
          'aanbieder',
          'categorie',
          'code',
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
        aanbod: aanbodUit(r),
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
    reactieverzoeken: (aanvraag) => reactieverzoeken(trx, aanvraag),
    uitstel: (aanvraag) => uitstelVan(trx, aanvraag),
    aanvulling: (aanvraag) => aanvullingVan(trx, aanvraag),
    vastgesteldeTekst: async (aanvraag) =>
      // Een momentopname die deze code zelf schreef en die niemand verandert.
      (await trx.selectFrom('beschikking').select('inhoud').where('aanvraag', '=', aanvraag).executeTakeFirst())
        ?.inhoud as Beschikkingtekst | undefined,
    wieIs: (persoon) => personenopslagIn(trx).wieIs(persoon),
    aangebodenAanvragen: () => aangebodenAanvragen(trx),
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
          uitkomst: v.uitkomst,
          afwijzingsgronden: v.afwijzing === null ? null : [...v.afwijzing.gronden],
          gevraagd: v.afwijzing?.gevraagd ?? null,
          gevraagd_op: v.afwijzing === null ? null : [...v.afwijzing.gevraagdOp],
          steunt_op_afwijkende_gegevens: v.afwijzing?.steuntOpAfwijkendeGegevens ?? null,
          opvang: v.afwijzing?.opvang ?? null,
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
          aanbieder: a.aanbod?.aanbieder ?? null,
          categorie: a.aanbod?.categorie ?? null,
          code: a.aanbod?.code ?? null,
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
          uitkomst: b.inhoud.uitkomst === 'toekenning in natura' ? 'toekenning' : b.inhoud.uitkomst,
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
    voegReactieverzoekToe: async (_melding, aanvraag, v) => {
      await trx
        .insertInto('reactieverzoek')
        .values({
          aanvraag,
          volgnummer: v.volgnummer,
          afwijking: v.afwijking,
          gevraagd_op: v.gevraagdOp,
          uiterlijk: v.uiterlijk,
          kanaal: v.kanaal,
          actor: v.door,
          tijdstip: v.op,
        })
        .execute();
    },
    voegReactieToe: async (_melding, aanvraag, volgnummer, r) => {
      await trx
        .insertInto('reactie_op_verzoek')
        .values({
          aanvraag,
          volgnummer,
          gereageerd_op: r.gereageerdOp,
          weg: r.weg,
          inhoud: r.inhoud,
          actor: r.door,
          tijdstip: r.op,
        })
        .execute();
    },
    voegAanvulverzoekToe: async (_melding, aanvraag, v) => {
      await trx
        .insertInto('aanvulverzoek')
        .values({
          aanvraag,
          stukken: [...v.stukken],
          gevraagd_op: v.gevraagdOp,
          uiterlijk: v.uiterlijk,
          kanaal: v.kanaal,
          actor: v.door,
          tijdstip: v.op,
        })
        .execute();
    },
    voegOntvangstToe: async (_melding, aanvraag, o) => {
      await trx
        .insertInto('aanvulontvangst')
        .values({ aanvraag, stuk: o.stuk, ontvangen_op: o.ontvangenOp, weg: o.weg, actor: o.door, tijdstip: o.op })
        .execute();
    },
    voegUitstelToe: async (_melding, aanvraag, u) => {
      await trx
        .insertInto('beslisuitstel')
        .values({
          aanvraag,
          volgnummer: u.volgnummer,
          ingestemd_op: u.ingestemdOp,
          weg: u.weg,
          eerste_dag: u.eersteDag,
          laatste_dag: u.laatsteDag,
          actor: u.door,
          tijdstip: u.op,
        })
        .execute();
    },
    productBij: async (voorziening, ingangsdatum) => {
      const perioden = (await leesProductperioden(trx, voorziening)).get(voorziening) ?? [];
      const gevonden = voorHulpOp(perioden, ingangsdatum ?? vandaagInNederland());
      if (gevonden === undefined) return undefined;
      const { product, eersteDag } = gevonden;
      const aanbieder = await trx
        .selectFrom('aanbieder')
        .select(['agb_code', 'laatste_dag'])
        .where('id', '=', product.aanbieder)
        .executeTakeFirstOrThrow();
      return {
        aanbieder: product.aanbieder,
        agbCode: aanbieder.agb_code,
        categorie: product.categorie,
        code: product.code,
        eersteDag,
        laatsteDag: vroegsteLaatsteDag(product.laatsteDag, datumOfNull(aanbieder.laatste_dag)),
      };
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
