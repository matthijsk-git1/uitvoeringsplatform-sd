import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { STANDAARDTEAM } from '../../../database/migraties/0004-team.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { isDubbeleInzending } from '../../../inzending/dubbele-inzending.js';
import { InzendingBestaatAl } from '../../../inzending/inzending.js';
import { adresVanInzending, nieuweVoorkeurIn, voorkeurIn } from '../../../kennisgeving/adapters/database/gedeeld.js';
import { isDubbelBsn, personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { BsnBestaatAl } from '../../../personen/application/personenopslag.js';
import { ContactmomentTegelijkGeregistreerd, type Transacties, type Zaakopslag } from '../../application/zaakopslag.js';
import { toetsContactmoment } from '../../domain/contactmoment.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';

// Koppelen en melden in één transactie per gemeente (R-006, R-007). Alleen toevoegen; de app-rol
// mag personen en betrokkenheden ook niet wijzigen (migratie 0005). De personen via de adapter van de
// module personen, in dezelfde transactie (ADR-0025, aanvulling 2026-10-27).
// Een unieke sleutel (een persoon met hetzelfde BSN, `contactmomentmelding`, `inzending`) of een vreemde sleutel kan op een lock
// van een andere transactie wachten. Duurt dat langer dan `lock_timeout`, dan wordt `55P03` `MeldingBezet`
// (ADR-0033, aanvulling 2026-11-14; aanvulling 2026-12-05).

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Zaakopslag {
  return {
    personen: personenopslagIn(trx),
    ...voorkeurIn(trx),
    ...nieuweVoorkeurIn(trx),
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
      const { zaaknummer } = await trx
        .insertInto('melding')
        .values({
          id: m.id,
          meldingsdatum: m.meldingsdatum,
          ontvangen_op: m.ontvangenOp,
          team: m.team,
          hulpvraag: m.hulpvraag,
          toegewezen_aan: null,
          inzending: m.inzending ?? null,
        })
        .returning('zaaknummer')
        .executeTakeFirstOrThrow();
      return zaaknummer;
    },
    meldingBijInzending: async (inzending) => {
      const rij = await trx
        .selectFrom('melding as m')
        .innerJoin('betrokkenheid as b', (join) => join.onRef('b.melding', '=', 'm.id').on('b.rol', '=', 'cliënt'))
        .select((eb) => [
          'm.id',
          'm.zaaknummer',
          'm.meldingsdatum',
          'm.ontvangen_op',
          'm.hulpvraag',
          'b.persoon',
          // De instemming bij het melden kreeg het tijdstip van ontvangst (`MeldingIndienen`).
          eb
            .exists(
              eb
                .selectFrom('instemming_portaal as i')
                .select('i.id')
                .whereRef('i.persoon', '=', 'b.persoon')
                .whereRef('i.tijdstip', '=', 'm.ontvangen_op')
                .where('i.herkomst', '=', 'melden in het portaal'),
            )
            .as('ingestemd'),
        ])
        .where('m.inzending', '=', inzending)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const { id, zaaknummer, meldingsdatum, hulpvraag, persoon, ingestemd } = rij;
      const emailadres = rij.ontvangen_op ? await adresVanInzending(trx, persoon, rij.ontvangen_op) : undefined;
      const instemmingPortaal = Boolean(ingestemd);
      return { id, zaaknummer, cliënt: persoon, meldingsdatum, hulpvraag, instemmingPortaal, emailadres };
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
    magNamensEenAnder: async () =>
      (await trx.selectFrom('gemeente_instelling').select('melden_namens_ander').executeTakeFirst())
        ?.melden_namens_ander ?? false,
    // Zonder instelling het team van migratie 0004: een melding komt altijd ergens binnen.
    ontvangendTeam: async () =>
      (await trx.selectFrom('gemeente_instelling').select('wmo_team').executeTakeFirst())?.wmo_team ?? STANDAARDTEAM,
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
          // Uit de momentopname, voor de kennisgeving vanaf 2027-01-01 (migratie 0024; ADR-0031, optie b).
          onderzoek_tot: b.inhoud.onderzoek.einddatum,
          plan_tot: b.inhoud.persoonlijkPlan.totEnMet,
        })
        .execute();
    },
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

/**
 * De primaire sleutel van `contactmomentmelding` gaat af: een ander registreerde hetzelfde contactmoment tegelijk
 * (migratie 0015; ADR-0033). Alleen deze sleutel; elke andere `23505` blijft een fout in de code.
 */
function isDubbeleContactmomentmelding(fout: unknown): boolean {
  return (
    typeof fout === 'object' &&
    fout !== null &&
    (fout as { code?: unknown }).code === '23505' &&
    (fout as { constraint?: unknown }).constraint === 'contactmomentmelding_pkey'
  );
}

export class ZaakOpslag implements Transacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Zaakopslag) => Promise<T>): Promise<T> {
    try {
      return await vertaalLockTimeout(() =>
        this.#databases
          .voor(gemeente)
          .transaction()
          .execute((trx) => werk(opslagIn(trx, gemeente))),
      );
    } catch (fout) {
      // Geen databasefout doorgeven: het detail ervan kan de rij noemen, met het BSN (ADR-0024 P4).
      // Daarom bewust geen `cause`: die zou de oorspronkelijke fout, met detail, meenemen.
      if (isDubbelBsn(fout)) throw new BsnBestaatAl();
      if (isDubbeleInzending(fout, 'melding')) throw new InzendingBestaatAl();
      if (isDubbeleContactmomentmelding(fout)) throw new ContactmomentTegelijkGeregistreerd();
      if (typeof fout === 'object' && fout !== null && 'code' in fout && 'severity' in fout) {
        const { code, constraint } = fout as { code?: unknown; constraint?: unknown };
        // eslint-disable-next-line preserve-caught-error -- de oorzaak kan een BSN bevatten (zie hierboven)
        throw new Error(`Databasefout in de zaakopslag: ${String(code)} ${String(constraint ?? '')}`.trim());
      }
      throw fout;
    }
  }
}
