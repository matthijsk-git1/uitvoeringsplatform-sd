import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { krijgtSlot, PER_RONDE, pogingUit, voorkeurIn } from '../../../kennisgeving/adapters/database/gedeeld.js';
import type {
  Kennisgevingopslag,
  Kennisgevingsbron,
  OpenBericht,
} from '../../../kennisgeving/application/kennisgever.js';
import { opnieuwAlsMisluktVoor } from '../../../kennisgeving/domain/kennisgeving.js';
import type { Gezagsbron } from '../../../personen/application/gezagsbron.js';
import { parseBsn } from '../../../personen/domain/koppelen.js';
import { JEUGDBERICHTSOORTEN } from '../../application/jeugdbericht.js';
import { magNogZien, tekstBij } from '../../application/jeugdkennisgeving.js';
import type { Bevoegdheidsvaststelling } from '../../application/jeugdopslag.js';
import { uitLijst, voegVaststellingToe } from './jeugd-opslag.js';

// De berichten van Jeugd voor de kennisgever (ADR-0031, aanvulling 2026-12-22, optie 2A; migratie 0050). Draait als de rol
// kennisgever_<gemeente>. Ze leest de berichten alleen via de view `jeugdbericht_voor_kennisgeving`: zonder inhoud, en met de
// BSN's van ouder en kind alleen zolang het bericht nog niet is afgehandeld. Een BSN gaat niet verder dan de gezagsbron.

/** Per bericht de laatste gezagstoets die nog niet vastligt. */
type OpenToetsen = Map<string, Bevoegdheidsvaststelling>;

const opslagIn = (
  trx: Transaction<Schema>,
  gemeente: GemeenteId,
  bron: Gezagsbron,
  nieuwId: () => string,
  openToetsen: OpenToetsen,
): Kennisgevingopslag => ({
  pogingen: async (bericht) =>
    (
      await trx
        .selectFrom('jeugdkennisgeving')
        .select(['uitkomst', 'tijdstip'])
        .where('bericht', '=', bericht)
        .orderBy('tijdstip')
        .execute()
    ).map(pogingUit),
  ...voorkeurIn(trx),
  magNog: async (bericht, nu) => {
    const rij = await trx
      .selectFrom('jeugdbericht_voor_kennisgeving')
      .select(['aanvraag', 'persoon', 'bsn_ouder', 'jeugdige', 'bsn_jeugdige', 'geboortedatum', 'geblokkeerd'])
      .where('id', '=', bericht)
      .executeTakeFirst();
    // `metSlot` keek al, maar een zaak kan daarna nog sluiten (R-096). Dan gaat er niets uit.
    if (rij === undefined) throw new Error('Een bericht van Jeugd zonder open kennisgeving');
    const mag = await magNogZien(
      bron,
      { voegVaststellingToe: async (v) => void openToetsen.set(bericht, v) },
      gemeente,
      {
        aanvraag: rij.aanvraag,
        ouder: rij.persoon,
        bsnOuder: parseBsn(rij.bsn_ouder),
        jeugdige: rij.jeugdige,
        bsnJeugdige: parseBsn(rij.bsn_jeugdige),
        geboortedatum: rij.geboortedatum,
        geblokkeerd: rij.geblokkeerd,
      },
      nu,
      nieuwId,
    );
    // Het antwoord van de bron kan even duren. Sloot de zaak in die tijd, dan gaat er niets uit en ligt er niets vast; de volgende ronde ziet het
    // bericht niet meer.
    if (!(await staatOpen(trx, bericht))) {
      openToetsen.delete(bericht);
      throw new Error('De zaak sloot tijdens de toets van het gezag');
    }
    return mag;
  },
  // De toets gaat samen met de poging de database in. Lukt dat na een verstuurde mail niet, dan komt de volgende ronde met dezelfde
  // poging terug, zonder nieuwe toets: dan ligt de toets hier nog (R-039).
  voegPogingToe: async (poging) => {
    const toets = openToetsen.get(poging.bericht);
    if (toets !== undefined) await voegVaststellingToe(trx, toets);
    await trx.insertInto('jeugdkennisgeving').values(poging).execute();
  },
  schrijfAudit: async (regel) => {
    await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
  },
});

const staatOpen = async (trx: Transaction<Schema>, bericht: string): Promise<boolean> =>
  (await trx.selectFrom('jeugdbericht_voor_kennisgeving').select('id').where('id', '=', bericht).executeTakeFirst()) !==
  undefined;

export class JeugdkennisgevingOpslag implements Kennisgevingsbron {
  readonly objecttype = 'jeugdbericht';
  readonly plek = 'het portaal';
  readonly #openToetsen: OpenToetsen = new Map();

  constructor(
    private readonly databases: GemeenteDatabases,
    /** Met een tijdslimiet (`kiesGezagsbron`): de vraag valt binnen de transactie met het slot. */
    private readonly bron: Gezagsbron,
    private readonly nieuwId: () => string,
  ) {}

  async openBerichten(gemeente: GemeenteId, nu: string): Promise<OpenBericht[]> {
    const rijen = await this.databases
      .voor(gemeente)
      .selectFrom('jeugdbericht_voor_kennisgeving as b')
      .select(['b.id', 'b.persoon', 'b.toegankelijk_op', 'b.soort', 'b.datum'])
      .where('b.toegankelijk_op', '<=', new Date(nu))
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('jeugdkennisgeving as v')
              .select(sql`1`.as('een'))
              .whereRef('v.bericht', '=', 'b.id')
              .where('v.tijdstip', '>', new Date(opnieuwAlsMisluktVoor(nu))),
          ),
        ),
      )
      .orderBy('b.toegankelijk_op')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => ({
      id: r.id,
      persoon: r.persoon,
      toegankelijkOp: new Date(r.toegankelijk_op).toISOString(),
      tekst: () => tekstBij(uitLijst(JEUGDBERICHTSOORTEN, r.soort), r.datum === null ? null : kalenderdatum(r.datum)),
    }));
  }

  async metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Kennisgevingopslag) => Promise<T>,
  ): Promise<T | undefined> {
    const uitkomst = await this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) =>
        // Na het slot nog een keer kijken: na een overlijden sluit de zaak, en dan gaat er niets meer uit (R-096). `magNog` leest dezelfde view.
        (await krijgtSlot(trx, bericht)) && (await staatOpen(trx, bericht))
          ? werk(opslagIn(trx, gemeente, this.bron, this.nieuwId, this.#openToetsen))
          : undefined,
      );
    // Pas na de commit: faalt die, dan is er niets vastgelegd.
    if (uitkomst !== undefined) this.#openToetsen.delete(bericht);
    return uitkomst;
  }
}
