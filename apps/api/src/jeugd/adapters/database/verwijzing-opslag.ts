import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { Verwijzingsopslag } from '../../application/verwijzingsopslag.js';
import { BRONANTWOORDEN } from '../../domain/bevoegdheid.js';
import { EENHEDEN, FREQUENTIES } from '../../domain/besluit.js';
import { GEZAGSHANDELINGEN, GEZAGSVASTSTELLINGEN } from '../../domain/gezagsdragers.js';
import { REDENEN_ZONDER_ZAAK, VERWIJZERTYPES } from '../../domain/verzoek.js';
import { uitLijst } from './jeugd-opslag.js';

// Wat er bij een zaak na een verwijzing is vastgelegd (R-111, R-113, R-114; migratie 0138), als de app-rol.

export function verwijzingsopslagIn(trx: Transaction<Schema>): Verwijzingsopslag {
  return {
    personen: personenopslagIn(trx),
    verwijzing: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdverzoek as v')
        .innerJoin('aanbieder as a', 'a.id', 'v.aanbieder')
        .selectAll('v')
        .select('a.naam')
        .where('v.aanvraag', '=', aanvraag)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const { omvang_volume: volume, omvang_eenheid: eenheid, omvang_frequentie: frequentie } = rij;
      return {
        aanbieder: rij.aanbieder,
        naamAanbieder: rij.naam,
        gezagsdragerBekend: rij.gezagsdrager_bekend,
        referentie: rij.referentie,
        categorie: rij.categorie,
        code: rij.code,
        ingangsdatum: kalenderdatum(rij.ingangsdatum),
        einddatum: rij.einddatum === null ? null : kalenderdatum(rij.einddatum),
        omvang:
          volume === null || eenheid === null || frequentie === null
            ? null
            : { volume, eenheid: uitLijst(EENHEDEN, eenheid), frequentie: uitLijst(FREQUENTIES, frequentie) },
        budget: rij.budget,
        verwijzer: {
          type: uitLijst(VERWIJZERTYPES, rij.verwijzer_type),
          naam: rij.verwijzer_naam,
          code: rij.verwijzer_code,
        },
        commentaar: rij.commentaar,
      };
    },
    looptAl: async (jeugdige, aanvraag, { categorie, code, ingangsdatum, einddatum }) => {
      if (categorie === null) return false;
      const rij = await trx
        .selectFrom('jeugdaanbiedertoewijzing as t')
        .innerJoin('jeugdbetrokkenheid as j', (join) =>
          join.onRef('j.aanvraag', '=', 't.aanvraag').on('j.rol', '=', 'jeugdige'),
        )
        .select('t.id')
        .where('j.persoon', '=', jeugdige)
        .where('t.aanvraag', '<>', aanvraag)
        .where('t.categorie', '=', categorie)
        .where('t.einddatum', '>=', ingangsdatum)
        .$if(code !== null, (q) => q.where('t.code', '=', code ?? ''))
        .$if(einddatum !== null, (q) => q.where('t.ingangsdatum', '<=', einddatum ?? ingangsdatum))
        .limit(1)
        .executeTakeFirst();
      return rij !== undefined;
    },
    laatsteVerwijzingstoets: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdverwijzingstoets')
        .selectAll()
        .where('aanvraag', '=', aanvraag)
        .orderBy('versie', 'desc')
        .limit(1)
        .executeTakeFirst();
      return (
        rij && {
          aanvraag: rij.aanvraag,
          versie: rij.versie,
          toets: {
            verwijzing: rij.verwijzing,
            verwijzingToelichting: rij.verwijzing_toelichting,
            contract: rij.contract,
            contractToelichting: rij.contract_toelichting,
            woonplaatsToelichting: rij.woonplaats_toelichting,
          },
        }
      );
    },
    voegVerwijzingstoetsToe: async ({ aanvraag, versie, toets: t }) => {
      await trx
        .insertInto('jeugdverwijzingstoets')
        .values({
          aanvraag,
          versie,
          verwijzing: t.verwijzing,
          verwijzing_toelichting: t.verwijzingToelichting,
          contract: t.contract,
          contract_toelichting: t.contractToelichting,
          woonplaats_toelichting: t.woonplaatsToelichting,
        })
        .execute();
    },
    gezagsvragen: async (aanvraag) => {
      const vragen = await trx
        .selectFrom('jeugdgezagsvraag')
        .select(['id', 'handeling', 'antwoord', 'in_onderzoek', 'uitkomst', 'tijdstip'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('nummer')
        .execute();
      const dragers = await trx
        .selectFrom('jeugdgezagsdrager as d')
        .innerJoin('jeugdgezagsvraag as v', 'v.id', 'd.vraag')
        .select(['d.vraag', 'd.ouder'])
        .where('v.aanvraag', '=', aanvraag)
        .orderBy('d.ouder')
        .execute();
      return vragen.map((v) => ({
        id: v.id,
        handeling: uitLijst(GEZAGSHANDELINGEN, v.handeling),
        antwoord: uitLijst(BRONANTWOORDEN, v.antwoord),
        inOnderzoek: v.in_onderzoek,
        uitkomst: uitLijst(GEZAGSVASTSTELLINGEN, v.uitkomst),
        ouders: dragers.filter((d) => d.vraag === v.id).map((d) => d.ouder),
        tijdstip: v.tijdstip.toISOString(),
      }));
    },
    voegGezagsvraagToe: async ({ ouders, inOnderzoek, ...vraag }) => {
      await trx
        .insertInto('jeugdgezagsvraag')
        .values({ ...vraag, in_onderzoek: inOnderzoek })
        .execute();
      if (ouders.length > 0) {
        await trx
          .insertInto('jeugdgezagsdrager')
          .values(ouders.map((ouder) => ({ vraag: vraag.id, ouder })))
          .execute();
      }
    },
    briefopeningen: async (aanvraag) =>
      (
        await trx
          .selectFrom('jeugdbriefopening')
          .select(['ouder', 'tijdstip'])
          .where('aanvraag', '=', aanvraag)
          .orderBy('tijdstip')
          .execute()
      ).map((o) => ({ ouder: o.ouder, tijdstip: o.tijdstip.toISOString() })),
    voegBriefopeningToe: async (opening) => {
      await trx.insertInto('jeugdbriefopening').values(opening).execute();
    },
    verzoekenZonderZaak: async (vanaf) =>
      (
        await trx
          .selectFrom('jeugdverzoek as v')
          .innerJoin('jeugdontvangenbericht as b', 'b.id', 'v.bericht')
          .innerJoin('aanbieder as a', 'a.id', 'v.aanbieder')
          .select(['v.bericht', 'b.ontvangen_op', 'a.naam', 'v.referentie', 'v.reden_zonder_zaak'])
          .where('v.reden_zonder_zaak', 'is not', null)
          .where(sql<boolean>`(b.ontvangen_op at time zone 'Europe/Amsterdam')::date >= ${vanaf}::date`)
          .orderBy('b.ontvangen_op', 'desc')
          .orderBy('v.bericht')
          .orderBy('v.volgnummer')
          .execute()
      ).map((r) => ({
        bericht: r.bericht,
        ontvangenOp: r.ontvangen_op.toISOString(),
        naamAanbieder: r.naam,
        referentie: r.referentie,
        reden: uitLijst(REDENEN_ZONDER_ZAAK, r.reden_zonder_zaak),
      })),
  };
}
