import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { Meldingpoort } from '../../application/meldingpoort.js';
import { parseStatus } from '../../domain/status.js';
import { alsRetourtaak } from '../../domain/taak.js';
import { onderwerpenVan, versiesVan } from './verslag-opslag.js';

/**
 * De poort van wmo-melding voor de context wmo-aanvraag (ADR-0037, optie 1A), binnen de transactie van de aanroeper,
 * zoals `personenopslagIn` voor de personen. Alleen de adapter van wmo-aanvraag gebruikt dit.
 */
export function meldingpoortIn(trx: Transaction<Schema>): Meldingpoort {
  return {
    // ADR-0033: `for no key update`, zoals in de verslagopslag; een insert met een foreign key naar de melding (de
    // aanvraag) wacht er niet op.
    vergrendelMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'zaaknummer', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'])
        .where('id', '=', id)
        .forNoKeyUpdate()
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const eerste = await trx
        .selectFrom('verslagversie')
        .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
        .select((eb) => eb.fn.min('verslagversie.verstrekt_op').as('eerste'))
        .where('verslag.melding', '=', id)
        .executeTakeFirst();
      return {
        id: rij.id,
        zaaknummer: rij.zaaknummer,
        meldingsdatum: rij.meldingsdatum,
        toegewezenAan: rij.toegewezen_aan,
        status: parseStatus(rij.status),
        team: rij.team,
        eersteVerstrekking: eerste?.eerste ? new Date(eerste.eerste).toISOString() : null,
      };
    },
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
    voegInstemmingBijAanvragenToe: async (persoon, tijdstip) => {
      await trx
        .insertInto('instemming_portaal')
        .values({ persoon, tijdstip, herkomst: 'aanvragen in het portaal' })
        .execute();
    },
    voegLatereInstemmingToe: async (persoon, tijdstip) => {
      await trx
        .insertInto('instemming_portaal')
        .values({ persoon, tijdstip, herkomst: 'later in het portaal' })
        .execute();
    },
    voegAanvraagberichtToe: async (b) => {
      await trx
        .insertInto('bericht')
        .values({
          id: b.id,
          persoon: b.persoon,
          melding: b.melding,
          soort: b.soort,
          inhoud: JSON.stringify(b.inhoud),
          toegankelijk_op: b.toegankelijkOp,
          // Uit de momentopname, voor de kennisgeving vanaf 2027-01-01 (migraties 0030 en 0031).
          ...(b.soort === 'beschikking' ? { bezwaar_tot: b.bezwaarTot } : {}),
          ...(b.soort === 'ontvangstbevestiging aanvraag' ? { beslissing_tot: b.beslissingTot } : {}),
        })
        .execute();
    },
    heeftIntrekkingsbericht: async (melding) =>
      (await trx
        .selectFrom('bericht')
        .select('id')
        .where('melding', '=', melding)
        .where('soort', '=', 'aanvraag ingetrokken')
        .executeTakeFirst()) !== undefined,
    // R-004, R-030, R-048: de aanroeper nam de lock al (`vergrendelMelding`) en schrijft de auditregel van de handeling.
    rondAf: async (melding) => {
      await trx.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', melding).execute();
    },
    laatsteVerstrekteVersie: async (melding) => {
      const kop = await trx.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirst();
      if (kop === undefined) return undefined;
      const laatste = (await versiesVan(trx, kop.id)).at(-1);
      if (laatste === undefined) return undefined;
      return {
        verslag: kop.id,
        versie: laatste.versie,
        verstrektOp: laatste.verstrektOp,
        onderwerpen: await onderwerpenVan(trx, kop.id, laatste.versie),
      };
    },
    zaaknummers: async (meldingen) => {
      if (meldingen.length === 0) return new Map();
      const rijen = await trx.selectFrom('melding').select(['id', 'zaaknummer']).where('id', 'in', meldingen).execute();
      return new Map(rijen.map((r) => [r.id, r.zaaknummer]));
    },
    laatsteVerslagversies: async (meldingen) => {
      if (meldingen.length === 0) return new Map();
      const rijen = await trx
        .selectFrom('verslagversie')
        .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
        .select(['verslag.melding', (eb) => eb.fn.max('verslagversie.versie').as('versie')])
        .where('verslag.melding', 'in', meldingen)
        .groupBy('verslag.melding')
        .execute();
      return new Map(rijen.map((r) => [r.melding, r.versie]));
    },
    aantalOpenCorrectieverzoeken: async (melding) => {
      const { aantal } = await trx
        .selectFrom('correctieverzoek')
        .innerJoin('verslag', 'verslag.id', 'correctieverzoek.verslag')
        .leftJoin('correctieafhandeling', 'correctieafhandeling.correctieverzoek', 'correctieverzoek.id')
        .select((eb) => eb.fn.countAll<string>().as('aantal'))
        .where('verslag.melding', '=', melding)
        .where('correctieafhandeling.correctieverzoek', 'is', null)
        .executeTakeFirstOrThrow();
      return Number(aantal);
    },
    verslagauteurs: async (melding) => {
      const rijen = await trx
        .selectFrom('verslagversie')
        .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
        .select('verslagversie.verstrekt_door as auteur')
        .where('verslag.melding', '=', melding)
        .union(
          trx
            .selectFrom('verslagconcept')
            .innerJoin('verslag', 'verslag.id', 'verslagconcept.verslag')
            .select('verslagconcept.bijgewerkt_door as auteur')
            .where('verslag.melding', '=', melding),
        )
        .execute();
      return rijen.map((r) => r.auteur);
    },
    retourtaak: async (melding, taak) => {
      const rij = await trx
        .selectFrom('taak')
        .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
        .select(['taak.id', 'taak.uitgaand_bericht', 'taak.aanleiding', 'taakafhandeling.tijdstip'])
        .where('taak.melding', '=', melding)
        .where('taak.id', '=', taak)
        .where('taak.soort', '=', 'retourbericht')
        .executeTakeFirst();
      if (rij === undefined || rij.uitgaand_bericht === null) return undefined;
      return {
        id: rij.id,
        uitgaandBericht: rij.uitgaand_bericht,
        aanleiding: alsRetourtaak(rij.aanleiding, null)?.aanleiding ?? null,
        afgehandeld: rij.tijdstip !== null,
      };
    },
    // De primaire sleutel op `taak` is het tweede slot (ADR-0029).
    handelTaakAf: async (_melding, taak, door, tijdstip, reden) => {
      await trx
        .insertInto('taakafhandeling')
        .values({ taak, afgehandeld_door: door, tijdstip, reden: reden ?? null })
        .execute();
    },
  };
}
