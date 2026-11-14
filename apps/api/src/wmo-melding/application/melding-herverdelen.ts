import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../domain/doel.js';
import { toetsReden } from '../domain/herverdelen.js';
import { toetsDoel } from '../domain/rol-doel.js';
import { isTeamleiderVanTeam } from '../domain/team.js';
import { auditInNieuweTransactie, metAuditBijBezet } from './melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { Medewerker } from './poorten.js';
import type { Verdeeltransacties } from './verdeelopslag.js';

// R-010 Herverdelen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 4, 9 en 11;
// ADR-0027). De teamleider van het team waar de melding ligt, wijst hem toe aan een andere consulent
// in dat team, met een reden. In één transactie met een lock op het team: de toewijzing, de
// geschiedenis met reden, een taak `overdracht` voor de nieuwe consulent en één auditregel.
// Weigeringen (ADR-0020, punt 9):
// - geen teamleider van dit team, de melding bestaat niet, of de nieuwe consulent is geen consulent in
//   het team: 404, zodat het antwoord niets verraadt (GC-046);
// - de invoer klopt niet (reden, toelichting, geen consulent, of de consulent die de melding al heeft): 422
//   (GC-045).
// Elke weigering schrijft `herverdelen geweigerd` en verder niets (GC-045, GC-046).

const DOEL: Doel = 'werk verdelen';

/** Een invoerfout: 422, zonder gegevens van de melding of de persoon (punt 9). */
export class OngeldigeInvoer extends Error {
  constructor(readonly fout: string) {
    super(`Ongeldige invoer: ${fout}`);
    this.name = 'OngeldigeInvoer';
  }
}

export interface Herverdeelinvoer {
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface Herverdeeld {
  readonly melding: string;
  readonly consulent: string;
}

type Uitkomst = { readonly herverdeeld: Herverdeeld } | { readonly weigering: 'niet gevonden' | OngeldigeInvoer };

export class MeldingHerverdelen {
  constructor(
    private readonly transacties: Verdeeltransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async herverdeel(teamleider: Medewerker, id: string, invoer: Herverdeelinvoer): Promise<Herverdeeld> {
    const tijdstip = this.nu();
    const audit = (handeling: string): AuditRegel => ({
      actor: teamleider.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });

    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout (team of melding) een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(this.transacties, teamleider.gemeente, audit('herverdelen bezet'));
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: 'niet gevonden' | OngeldigeInvoer): Promise<Uitkomst> => {
            await opslag.schrijfAudit(audit('herverdelen geweigerd'));
            return { weigering };
          };
          if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
            return weiger('niet gevonden');
          }
          const eerst = await opslag.haalMelding(id);
          if (eerst === undefined) return weiger('niet gevonden');
          await opslag.vergrendelTeam(eerst.team);
          const melding = (await opslag.haalMelding(id)) ?? eerst;
          // R-022: teamleider van het team waar de melding ligt.
          if (!isTeamleiderVanTeam(await opslag.teamrollenVan(melding.team, teamleider.id))) {
            return weiger('niet gevonden');
          }

          const reden = toetsReden(invoer.reden, invoer.toelichting);
          if (!reden.geldig) return weiger(new OngeldigeInvoer(reden.fout));
          const naar = invoer.naar?.trim() ?? '';
          if (naar === '') return weiger(new OngeldigeInvoer('consulent ontbreekt'));
          // [P] Herverdelen naar wie de melding al heeft verandert niets; dat is een invoerfout, zoals overdragen
          // met `van` gelijk aan `naar` (R-010, besluit eigenaar 2026-11-13; T4, W5). De toewijzing is hier
          // betrouwbaar: gelezen na de lock op het team. Een melding zonder toewijzing valt hier niet onder.
          if (melding.toegewezenAan === naar) {
            return weiger(new OngeldigeInvoer('nieuwe consulent is dezelfde als de huidige'));
          }
          // T3: alleen een consulent in het team waar de melding ligt. Een afwezige mag (ADR-0027).
          if (!(await opslag.teamrollenVan(melding.team, naar)).includes('consulent')) return weiger('niet gevonden');

          if (!(await opslag.herverdeel(id, melding.toegewezenAan, naar))) {
            throw new Error('De toewijzing veranderde tijdens het herverdelen');
          }
          await opslag.voegToewijzingToe({
            melding: id,
            soort: 'herverdelen',
            consulent: naar,
            reden: reden.reden,
            toelichting: reden.toelichting,
            tijdstip,
            actor: teamleider.id,
          });
          await opslag.voegTaakToe({ soort: 'overdracht', melding: id });
          await opslag.schrijfAudit(audit('herverdelen'));
          return { herverdeeld: { melding: id, consulent: naar } };
        }),
      bezet,
    );

    if ('herverdeeld' in uitkomst) return uitkomst.herverdeeld;
    if (uitkomst.weigering === 'niet gevonden') throw new MeldingNietGevonden();
    throw uitkomst.weigering;
  }
}
