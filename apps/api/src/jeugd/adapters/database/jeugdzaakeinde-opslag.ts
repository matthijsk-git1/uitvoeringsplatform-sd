import { sql, type Transaction } from 'kysely';
import { MeldingBezet } from '../../../bezet/melding-bezet.js';
import type { Schema } from '../../../database/schema.js';
import { SOORTEN_ONTVANGER } from '../../../zaakeinde/domain/doorsturen.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { BEKENDMAKINGSKANALEN } from '../../domain/besluit.js';
import { JEUGDSLUITREDENEN } from '../../domain/zaakeinde.js';
import type { Jeugdeinde } from '../../application/jeugdopslag.js';
import type { Jeugdsluithandeling, Jeugdzaakeindeopslag } from '../../application/jeugdzaakeinde-opslag.js';
import { sleutelVanJeugdaanvraag, uitLijst } from './jeugd-opslag.js';

// R-095 en R-096 Doorsturen, sluiten zonder besluit en heropenen (migratie 0136). Lezen en toevoegen; er verandert niets. Of een dossier nu dicht is,
// zegt alleen de view `gesloten_jeugddossier`.

export const jeugdzaakeindeopslagIn = (trx: Transaction<Schema>): Jeugdzaakeindeopslag => ({
  doorsturing: async (aanvraag) => {
    const rij = await trx
      .selectFrom('jeugddoorsturing')
      .selectAll()
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirst();
    return (
      rij && {
        soort: uitLijst(SOORTEN_ONTVANGER, rij.soort),
        naar: rij.naar,
        doorgestuurdOp: kalenderdatum(rij.doorgestuurd_op),
        reden: rij.reden,
        kanaal: rij.kanaal === null ? null : uitLijst(BEKENDMAKINGSKANALEN, rij.kanaal),
        door: rij.actor,
        op: rij.tijdstip.toISOString(),
      }
    );
  },
  voegDoorsturingToe: async (aanvraag, d) => {
    await trx
      .insertInto('jeugddoorsturing')
      .values({
        aanvraag,
        soort: d.soort,
        naar: d.naar,
        doorgestuurd_op: d.doorgestuurdOp,
        reden: d.reden,
        kanaal: d.kanaal,
        actor: d.door,
        tijdstip: d.op,
      })
      .execute();
  },
  sluithandelingen: async (aanvraag) => {
    const rijen = await trx
      .selectFrom('jeugdzaaksluiting')
      .selectAll()
      .where('aanvraag', '=', aanvraag)
      .orderBy('volgnummer')
      .execute();
    return rijen.map((rij): Jeugdsluithandeling => {
      const vast = { volgnummer: rij.volgnummer, door: rij.actor, op: rij.tijdstip.toISOString() };
      if (rij.handeling === 'heropend') return { ...vast, handeling: 'heropend' };
      return {
        ...vast,
        handeling: 'gesloten',
        reden: uitLijst(JEUGDSLUITREDENEN, rij.reden),
        // De check van migratie 0136 houdt deze twee bij elkaar.
        andereZaak:
          rij.andere_zaak === null ? null : { zaaknummer: rij.andere_zaak, zelfdeOuder: rij.zelfde_ouder === true },
        kanaal: rij.kanaal === null ? null : uitLijst(BEKENDMAKINGSKANALEN, rij.kanaal),
      };
    });
  },
  voegSluithandelingToe: async (aanvraag, h) => {
    const gesloten = h.handeling === 'gesloten' ? h : null;
    await trx
      .insertInto('jeugdzaaksluiting')
      .values({
        aanvraag,
        volgnummer: h.volgnummer,
        handeling: h.handeling,
        reden: gesloten?.reden ?? null,
        andere_zaak: gesloten?.andereZaak?.zaaknummer ?? null,
        zelfde_ouder: gesloten?.andereZaak?.zelfdeOuder ?? null,
        kanaal: gesloten?.kanaal ?? null,
        actor: h.door,
        tijdstip: h.op,
      })
      .execute();
  },
  aanvraagMetZaaknummer: async (zaaknummer) =>
    (await trx.selectFrom('jeugdaanvraag').select('id').where('zaaknummer', '=', zaaknummer).executeTakeFirst())?.id,
  vergrendelOokAanvraag: async (aanvraag) => {
    const { rows } = await sql<{ gelukt: boolean }>`
      select pg_try_advisory_xact_lock(hashtextextended(${sleutelVanJeugdaanvraag(aanvraag)}, 0)) as gelukt`.execute(
      trx,
    );
    if (rows[0]?.gelukt !== true) throw new MeldingBezet();
  },
  naamVanMedewerker: async (id) =>
    (await trx.selectFrom('medewerker').select('weergavenaam').where('id', '=', id).executeTakeFirst())?.weergavenaam ??
    null,
});

/** Hoe de zaak zonder besluit eindigde, zolang dat zo is; intrekken heeft een eigen tabel (R-049). */
export async function jeugdeindeVan(trx: Transaction<Schema>, aanvraag: string): Promise<Jeugdeinde | undefined> {
  const doorsturing = await trx
    .selectFrom('jeugddoorsturing')
    .select('tijdstip')
    .where('aanvraag', '=', aanvraag)
    .executeTakeFirst();
  if (doorsturing !== undefined) return { soort: 'doorgestuurd', op: doorsturing.tijdstip.toISOString() };
  const sluiting = await trx
    .selectFrom('gesloten_jeugddossier')
    .select('gesloten_op')
    .where('aanvraag', '=', aanvraag)
    // Na een besluit of een intrekking heeft de sluiting geen reden.
    .where('reden', 'is not', null)
    .executeTakeFirst();
  return sluiting && { soort: 'gesloten', op: sluiting.gesloten_op.toISOString() };
}
