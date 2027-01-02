import { sql } from 'kysely';
import { controlesVandaag } from '../../../controle/adapters/database/controle-lezen.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Signaalgrensrij } from '../../../signaalgrens/domain/signaalgrens.js';
import type { AfgerondeZaken, StappenLezer, Zaakmomenten } from '../../application/stappen-bekijken.js';
import { TAAKSOORTEN } from '../../domain/taak.js';
import { leesAfgerondeZaken } from './afgeronde-zaken-lezen.js';
import type { MeldingOpslag } from './melding-opslag.js';
import { nietVervallen } from './open-taak.js';
import { isGesloten, nietStilgelegd } from './zaakeinde.js';

const iso = (tijdstip: Date | string | null) => (tijdstip === null ? null : new Date(tijdstip).toISOString());

/** De momenten waaruit volgt in welke stap een melding ligt (R-083), alleen lezen; elke aanroep is gebonden aan één gemeente (ADR-0012). */
export class StappenOpslag implements StappenLezer {
  readonly #databases: GemeenteDatabases;
  readonly #meldingen: MeldingOpslag;

  constructor(databases: GemeenteDatabases, meldingen: MeldingOpslag) {
    this.#databases = databases;
    this.#meldingen = meldingen;
  }

  signaalgrenzen(gemeente: GemeenteId): Promise<Signaalgrensrij[]> {
    return this.#meldingen.signaalgrenzen(gemeente);
  }

  async toetst(gemeente: GemeenteId): Promise<boolean> {
    return (await controlesVandaag(this.#databases.voor(gemeente)))('toets');
  }

  async teamnamen(gemeente: GemeenteId, teams: readonly string[]) {
    if (teams.length === 0) return [];
    return this.#databases.voor(gemeente).selectFrom('team').select(['id', 'naam']).where('id', 'in', teams).execute();
  }

  async afgerond(gemeente: GemeenteId, teams: readonly string[], vanaf: Kalenderdatum): Promise<AfgerondeZaken> {
    if (teams.length === 0) return { besluiten: [], antwoorden: [] };
    return leesAfgerondeZaken(this.#databases.voor(gemeente), teams, vanaf);
  }

  async bijTeams(gemeente: GemeenteId, teams: readonly string[]): Promise<Zaakmomenten[]> {
    if (teams.length === 0) return [];
    const momenten = new Map((await this.#momenten(gemeente, teams)).map(({ id, ...rij }) => [id, rij]));
    return (await this.#meldingen.bijTeams(gemeente, teams)).flatMap((melding) => {
      const rij = momenten.get(melding.id);
      if (rij === undefined) return [];
      return [
        {
          melding,
          momenten: {
            eersteConsulent: iso(rij.eerste_consulent),
            zonderConsulentSinds: iso(rij.zonder_consulent),
            laatsteVerstrekking: iso(rij.laatste_verstrekking),
            aanbieding: iso(rij.aanbieding),
            teVersturenSinds: iso(rij.te_versturen),
            openTaakSinds: iso(rij.open_taak),
            wachtOpAanbiederSinds: iso(rij.wacht_op_aanbieder),
          },
        },
      ];
    });
  }

  /** Eén rij per melding waar nog iets op wacht. Een afgeronde of gesloten zaak zonder open taak en zonder onbeantwoord bericht blijft weg. */
  #momenten(gemeente: GemeenteId, teams: readonly string[]) {
    return this.#databases
      .voor(gemeente)
      .with('momenten', (db) =>
        db
          .selectFrom('melding')
          .where('melding.team', 'in', teams)
          .select(['melding.id', 'melding.status'])
          .select(isGesloten('melding.id').as('gesloten'))
          .select((eb) => [
            eb
              .selectFrom('toewijzing as t')
              .select((e) => e.fn.min('t.tijdstip').as('eerste'))
              .whereRef('t.melding', '=', 'melding.id')
              .where('t.consulent', 'is not', null)
              .as('eerste_consulent'),
            // De eerste keer zonder consulent na de laatste met een: verder verplaatsen telt niet opnieuw.
            eb
              .selectFrom('toewijzing as t')
              .select((e) => e.fn.min('t.tijdstip').as('sinds'))
              .whereRef('t.melding', '=', 'melding.id')
              .where('t.consulent', 'is', null)
              .where(({ not, exists, selectFrom }) =>
                not(
                  exists(
                    selectFrom('toewijzing as later')
                      .select('later.id')
                      .whereRef('later.melding', '=', 't.melding')
                      .where('later.consulent', 'is not', null)
                      .where(sql<boolean>`(later.tijdstip, later.id) > (t.tijdstip, t.id)`),
                  ),
                ),
              )
              .as('zonder_consulent'),
            eb
              .selectFrom('verslagversie as vv')
              .innerJoin('verslag as v', 'v.id', 'vv.verslag')
              .select((e) => e.fn.max('vv.verstrekt_op').as('laatste'))
              .whereRef('v.melding', '=', 'melding.id')
              .as('laatste_verstrekking'),
            eb
              .selectFrom('aanvraag as a')
              .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
              .leftJoin('toets as t', (j) =>
                j.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
              )
              .select((e) => e.fn.coalesce('t.getoetst_op', 'ab.aangeboden_op').as('op'))
              .whereRef('a.melding', '=', 'melding.id')
              .orderBy('ab.volgnummer', 'desc')
              .limit(1)
              .as('aanbieding'),
            eb
              .selectFrom('beschikking as b')
              .innerJoin('aanvraag as a', 'a.id', 'b.aanvraag')
              .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'b.aanvraag')
              .select('b.vastgesteld_op')
              .whereRef('a.melding', '=', 'melding.id')
              .where('b.kanaal', '=', 'post')
              .where('v.aanvraag', 'is', null)
              .as('te_versturen'),
            eb
              .selectFrom('taak')
              .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
              .select((e) => e.fn.min('taak.aangemaakt').as('sinds'))
              .whereRef('taak.melding', '=', 'melding.id')
              .where('taakafhandeling.taak', 'is', null)
              .where('taak.soort', 'in', TAAKSOORTEN)
              .where(nietVervallen)
              .where(nietStilgelegd)
              .as('open_taak'),
            // Het laatste bericht aan de aanbieder, zolang er geen retourbericht is en er geen taak over kwam (R-032 en R-033 van wmo-aanvraag).
            eb
              .selectFrom('uitgaand_bericht as u')
              .innerJoin('toewijzing_aanbieder as ta', 'ta.id', 'u.toewijzing')
              // Via de aanvraag: daar staat een index op, op de melding bij de toewijzing niet.
              .innerJoin('aanvraag as a', 'a.id', 'ta.aanvraag')
              .select((e) => e.fn.min('u.gemaakt_op').as('sinds'))
              .whereRef('a.melding', '=', 'melding.id')
              .where(({ not, exists, selectFrom }) =>
                not(
                  exists(
                    selectFrom('uitgaand_bericht as later')
                      .select('later.id')
                      .whereRef('later.toewijzing', '=', 'u.toewijzing')
                      .whereRef('later.gemaakt_op', '>', 'u.gemaakt_op'),
                  ),
                ),
              )
              .where(({ not, exists, selectFrom }) =>
                not(exists(selectFrom('retourbericht as r').select('r.bericht').whereRef('r.bericht', '=', 'u.id'))),
              )
              .where(({ not, exists, selectFrom }) =>
                not(exists(selectFrom('taak as rt').select('rt.id').whereRef('rt.uitgaand_bericht', '=', 'u.id'))),
              )
              .as('wacht_op_aanbieder'),
          ]),
      )
      .selectFrom('momenten')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb.and([eb('status', '<>', 'afgerond'), eb('gesloten', '=', false)]),
          eb('open_taak', 'is not', null),
          eb('wacht_op_aanbieder', 'is not', null),
        ]),
      )
      .execute();
  }
}
