import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { toetsTeamoverdracht } from '../../herverdeling/domain/ander-team.js';
import { zelfdeToewijzing } from '../domain/herverdelen.js';
import { isTeamleiderVanTeam } from '../domain/team.js';
import { InvoerMetReden, type OngeldigeInvoer, ToewijzingVeranderd } from './melding-herverdelen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { Medewerker } from './poorten.js';
import type { Verdeeltransacties } from './verdeelopslag.js';

// R-010 Een melding naar een ander team van de Wmo (docs/context/wmo-melding/regels.md; ADR-0027 en ADR-0035, aanvulling 2026-12-25;
// AUD-017). De teamleider van het team waar de melding ligt, kiest het team en geeft een reden. In één transactie met een lock op het
// eigen team: de melding krijgt het andere team en geen consulent, met een rij in de geschiedenis en één auditregel. De toegang volgt uit
// het team en de toewijzing (R-004, R-022): de oude consulent en teamleider kunnen er daarna niet meer bij. De teamleider van het andere
// team wijst haar toe; het systeem verdeelt haar niet, want er staat al een rij in de geschiedenis.
// Weigeringen, in deze volgorde, zoals bij herverdelen: geen teamleider van dit team, de melding of het team bestaat niet, of het team is
// van een ander domein: 404; de melding ligt niet meer bij wie de teamleider zag: 409; de invoer klopt niet: 422. Elke weigering
// schrijft een auditregel.

const DOEL: Doel = 'werk verdelen';
const HANDELING = 'aan ander team overdragen';

export interface Teamoverdrachtinvoer {
  /** Bij wie de melding lag toen de teamleider de lijst zag, of null (niemand). */
  readonly van: string | null;
  /** Het ID van het andere team. */
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface NaarAnderTeam {
  readonly melding: string;
  readonly team: string;
}

type Weigering = 'niet gevonden' | OngeldigeInvoer | ToewijzingVeranderd;
type Uitkomst = { readonly klaar: NaarAnderTeam } | { readonly weigering: Weigering };

export class MeldingAanAnderTeam {
  constructor(
    private readonly transacties: Verdeeltransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async draagOver(teamleider: Medewerker, id: string, invoer: Teamoverdrachtinvoer): Promise<NaarAnderTeam> {
    const tijdstip = this.nu();
    const audit = (handeling: string): AuditRegel => ({
      actor: teamleider.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: Weigering): Promise<Uitkomst> => {
            await opslag.schrijfAudit(audit(`${HANDELING} geweigerd`));
            return { weigering };
          };
          if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
            return weiger('niet gevonden');
          }
          const eerst = await opslag.haalMelding(id);
          if (eerst === undefined) return weiger('niet gevonden');
          await opslag.vergrendelTeam(eerst.team);
          const melding = (await opslag.haalMelding(id)) ?? eerst;
          if (!isTeamleiderVanTeam(await opslag.teamrollenVan(melding.team, teamleider.id))) {
            return weiger('niet gevonden');
          }
          if (melding.team !== eerst.team || !zelfdeToewijzing(invoer.van, melding.toegewezenAan)) {
            return weiger(new ToewijzingVeranderd());
          }

          const naar = invoer.naar?.trim() ?? '';
          if (naar === '') return weiger(new InvoerMetReden('team ontbreekt'));
          const team = await opslag.wmoTeam(naar);
          if (team === undefined) return weiger('niet gevonden');
          const toets = toetsTeamoverdracht(melding.team, team, invoer);
          if (!toets.geldig) return weiger(new InvoerMetReden(toets.fout));

          if (!(await opslag.naarTeam(id, { team: melding.team, consulent: melding.toegewezenAan }, naar))) {
            throw new Error('De melding veranderde tijdens het overdragen aan een ander team');
          }
          await opslag.voegToewijzingToe({
            melding: id,
            soort: 'ander team',
            consulent: null,
            vanTeam: melding.team,
            naarTeam: naar,
            reden: toets.reden,
            toelichting: toets.toelichting,
            tijdstip,
            actor: teamleider.id,
          });
          await opslag.schrijfAudit(audit(HANDELING));
          return { klaar: { melding: id, team: naar } };
        }),
      auditInNieuweTransactie(this.transacties, teamleider.gemeente, audit(`${HANDELING} bezet`)),
    );
    if ('klaar' in uitkomst) return uitkomst.klaar;
    if (uitkomst.weigering === 'niet gevonden') throw new MeldingNietGevonden();
    throw uitkomst.weigering;
  }
}
