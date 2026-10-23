import type { Kysely, Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { BestaandePersoon, Bsn } from '../../../personen/domain/koppelen.js';
import { BsnBestaatAl, type Transacties, type Zaakopslag } from '../../application/zaakopslag.js';
import { toetsContactmoment } from '../../domain/contactmoment.js';

// Koppelen en melden in één transactie per gemeente (R-006, R-007). Alleen toevoegen; de app-rol
// mag personen en betrokkenheden ook niet wijzigen (migratie 0005).

/** Een unieke index op het BSN die afgaat: een ander maakte deze persoon tegelijk aan (RG2). */
function isDubbelBsn(fout: unknown): boolean {
  return (
    typeof fout === 'object' &&
    fout !== null &&
    (fout as { code?: unknown }).code === '23505' &&
    (fout as { constraint?: unknown }).constraint === 'persoon_bsn_key'
  );
}

const bestaand = (rij: {
  id: string;
  bsn: string | null;
  achternaam: string | null;
  geboortedatum: string | null;
}): BestaandePersoon => ({
  id: rij.id,
  bsn: rij.bsn as Bsn | null,
  achternaam: rij.achternaam,
  geboortedatum: rij.geboortedatum,
});

function opslagIn(trx: Transaction<Schema> | Kysely<Schema>, gemeente: GemeenteId): Zaakopslag {
  const persoonVelden = ['id', 'bsn', 'achternaam', 'geboortedatum'] as const;
  return {
    personenMetBsn: async (bsn) =>
      (await trx.selectFrom('persoon').select(persoonVelden).where('bsn', '=', bsn).execute()).map(bestaand),
    personenMetAchternaamEnGeboortedatum: async (achternaam, geboortedatum) =>
      (
        await trx
          .selectFrom('persoon')
          .select(persoonVelden)
          .where('achternaam', '=', achternaam)
          .where('geboortedatum', '=', geboortedatum)
          .execute()
      ).map(bestaand),
    voegHerkomstToe: async (id, soort) => {
      await trx.insertInto('herkomst').values({ id, soort }).execute();
    },
    voegPersoonToe: async (p) => {
      await trx
        .insertInto('persoon')
        .values({
          id: p.id,
          bsn: p.bsn,
          bsn_herkomst: p.bsnHerkomst,
          voornamen: p.voornamen,
          achternaam: p.achternaam,
          geboortedatum: p.geboortedatum,
          straat: p.straat,
          huisnummer: p.huisnummer,
          postcode: p.postcode,
          woonplaats: p.woonplaats,
          gegevens_herkomst: p.gegevensHerkomst,
        })
        .execute();
    },
    voegBetrokkenheidToe: async (b) => {
      await trx
        .insertInto('betrokkenheid')
        .values({
          melding: b.melding,
          persoon: b.persoon,
          rol: b.rol,
          koppelgrond: b.koppelgrond,
          koppelherkomst: b.koppelherkomst,
        })
        .execute();
    },
    voegTaakToe: async (t) => {
      await trx
        .insertInto('taak')
        .values({ id: t.id, soort: t.soort, melding: t.melding, persoon: t.persoon, kandidaat: t.kandidaat })
        .execute();
    },
    voegMeldingToe: async (m) => {
      await trx
        .insertInto('melding')
        .values({
          id: m.id,
          meldingsdatum: m.meldingsdatum,
          ontvangen_op: m.ontvangenOp,
          team: m.team,
          hulpvraag: m.hulpvraag,
          toegewezen_aan: null,
        })
        .execute();
    },
    voegInstemmingToe: async (persoon, tijdstip) => {
      await trx
        .insertInto('instemming_portaal')
        .values({ persoon, tijdstip, herkomst: 'melden in het portaal' })
        .execute();
    },
    heeftInstemming: async (persoon) =>
      (await trx.selectFrom('instemming_portaal').select('id').where('persoon', '=', persoon).executeTakeFirst()) !==
      undefined,
    voegBerichtToe: async (b) => {
      await trx
        .insertInto('bericht')
        .values({
          id: b.id,
          persoon: b.persoon,
          melding: b.melding,
          soort: b.soort,
          inhoud: JSON.stringify(b.inhoud),
          toegankelijk_op: b.toegankelijkOp,
        })
        .execute();
    },
    bsnVan: async (persoon) =>
      ((await trx.selectFrom('persoon').select('bsn').where('id', '=', persoon).executeTakeFirst())?.bsn ??
        null) as Bsn | null,
    voegContactmomentToe: async (k) => {
      await trx
        .insertInto('contactmoment')
        .values({
          id: k.id,
          kanaal: k.kanaal,
          onderwerp: k.onderwerp,
          tijdstip: k.tijdstip,
          persoon: k.persoon,
          vastgelegd_door: k.vastgelegdDoor,
        })
        .execute();
    },
    contactmoment: async (id) => {
      const rij = await trx
        .selectFrom('contactmoment')
        .leftJoin('contactmomentmelding', 'contactmomentmelding.contactmoment', 'contactmoment.id')
        .selectAll('contactmoment')
        .select('contactmomentmelding.melding')
        .where('contactmoment.id', '=', id)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const getoetst = toetsContactmoment(rij);
      if (!getoetst.geldig) throw new Error('Onbekend kanaal of onderwerp van een contactmoment in de database');
      return {
        id: rij.id,
        kanaal: getoetst.kanaal,
        onderwerp: getoetst.onderwerp,
        tijdstip: new Date(rij.tijdstip).toISOString(),
        persoon: rij.persoon,
        vastgelegdDoor: rij.vastgelegd_door,
        melding: rij.melding,
      };
    },
    registreerAlsMelding: async (contactmoment, melding, door, tijdstip) => {
      await trx
        .insertInto('contactmomentmelding')
        .values({ contactmoment, melding, geregistreerd_door: door, tijdstip })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class ZaakOpslag implements Transacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Zaakopslag) => Promise<T>): Promise<T> {
    try {
      return await this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente)));
    } catch (fout) {
      // Geen databasefout doorgeven: het detail ervan kan de rij noemen, met het BSN (ADR-0024 P4).
      // Daarom bewust geen `cause`: die zou de oorspronkelijke fout, met detail, meenemen.
      if (isDubbelBsn(fout)) throw new BsnBestaatAl();
      if (typeof fout === 'object' && fout !== null && 'code' in fout && 'severity' in fout) {
        const { code, constraint } = fout as { code?: unknown; constraint?: unknown };
        // eslint-disable-next-line preserve-caught-error -- de oorzaak kan een BSN bevatten (zie hierboven)
        throw new Error(`Databasefout in de zaakopslag: ${String(code)} ${String(constraint ?? '')}`.trim());
      }
      throw fout;
    }
  }
}
