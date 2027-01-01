import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { krijgtOverdrachtstaak, overdrachtAanZelfde, teOverdragen, toetsReden } from '../domain/herverdelen.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { isTeamleiderVanTeam } from '../domain/team.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { InvoerMetReden, OngeldigeInvoer } from './melding-herverdelen.js';
import type { Medewerker } from './poorten.js';
import type { Verdeeltransacties } from './verdeelopslag.js';
import { type Zaakverwijzing, zaakverwijzingen } from '../../zaakverwijzing.js';

// R-010 Overdragen bij afwezigheid (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 5;
// ADR-0027). De teamleider draagt in één opdracht het werk van een consulent in het eigen team over aan
// een andere consulent in dat team, met een reden. Alles wat niet `afgerond` is, gaat over (4b). Alles
// of niets: per melding een toewijzing, een taak `overdracht` en een auditregel `overdragen`, in één
// transactie met een lock op het team (GC-047). Terugzetten gebeurt nooit vanzelf (4a, GC-048).
// Weigeringen [P]: geen teamleider van dit team of een nieuwe consulent buiten het team: 404; de
// invoer klopt niet, ook `van` gelijk aan `naar`: 422. Elke weigering schrijft `overdragen geweigerd`
// met objecttype `team`, want er is nog geen melding gekozen.

const DOEL: Doel = 'werk verdelen';

/** Geen teamleider van dit team, of de nieuwe consulent is geen consulent in het team: 404. */
export class TeamNietGevonden extends Error {
  constructor() {
    super('Team niet gevonden');
    this.name = 'TeamNietGevonden';
  }
}

export interface Overdrachtinvoer {
  readonly van?: string | undefined;
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface Overgedragen {
  readonly team: string;
  readonly consulent: string;
  /** De overgedragen meldingen, op volgorde van zaaknummer. */
  readonly meldingen: readonly Zaakverwijzing[];
}

type Uitkomst = { readonly overgedragen: Overgedragen } | { readonly weigering: 'niet gevonden' | OngeldigeInvoer };

export class WerkOverdragen {
  constructor(
    private readonly transacties: Verdeeltransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async draagOver(teamleider: Medewerker, team: string, invoer: Overdrachtinvoer): Promise<Overgedragen> {
    const tijdstip = this.nu();
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: teamleider.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });

    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout (team of melding) een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(
      this.transacties,
      teamleider.gemeente,
      regel('overdragen bezet', 'team', team),
    );
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: 'niet gevonden' | OngeldigeInvoer): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel('overdragen geweigerd', 'team', team));
            return { weigering };
          };
          if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
            return weiger('niet gevonden');
          }
          await opslag.vergrendelTeam(team);
          // R-022: teamleider van dit team.
          if (!isTeamleiderVanTeam(await opslag.teamrollenVan(team, teamleider.id))) return weiger('niet gevonden');

          const reden = toetsReden(invoer.reden, invoer.toelichting);
          if (!reden.geldig) return weiger(new InvoerMetReden(reden.fout));
          const van = invoer.van?.trim() ?? '';
          const naar = invoer.naar?.trim() ?? '';
          if (van === '') return weiger(new InvoerMetReden('vorige consulent ontbreekt'));
          if (naar === '') return weiger(new InvoerMetReden('consulent ontbreekt'));
          // R-010 (domein): overdragen aan dezelfde consulent verandert niets; zonder deze toets kwam er toch per
          // melding een toewijzing, een taak en een auditregel bij.
          if (overdrachtAanZelfde(van, naar)) {
            return weiger(new InvoerMetReden('nieuwe consulent is dezelfde als de vorige'));
          }
          if (!(await opslag.teamrollenVan(team, naar)).includes('consulent')) return weiger('niet gevonden');

          const meldingen = teOverdragen(await opslag.meldingenVan(team, van));
          for (const melding of [...meldingen].sort((a, b) => (a.id < b.id ? -1 : 1))) {
            const { id } = melding;
            // Alles of niets: is één melding intussen gewijzigd, dan draait de fout de hele opdracht terug.
            if (!(await opslag.herverdeel(id, van, naar)))
              throw new Error('Een toewijzing veranderde tijdens het overdragen');
            await opslag.voegToewijzingToe({
              melding: id,
              soort: 'overdragen',
              consulent: naar,
              reden: reden.reden,
              toelichting: reden.toelichting,
              tijdstip,
              actor: teamleider.id,
            });
            if (krijgtOverdrachtstaak(melding)) await opslag.voegTaakToe({ soort: 'overdracht', melding: id });
            await opslag.schrijfAudit(regel('overdragen', 'melding', id));
          }
          return { overgedragen: { team, consulent: naar, meldingen: zaakverwijzingen(meldingen) } };
        }),
      bezet,
    );

    if ('overgedragen' in uitkomst) return uitkomst.overgedragen;
    if (uitkomst.weigering === 'niet gevonden') throw new TeamNietGevonden();
    throw uitkomst.weigering;
  }
}
