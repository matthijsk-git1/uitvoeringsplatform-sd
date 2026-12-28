import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Inhoudfout } from '../../documentinhoud/domain/inhoud.js';
import type { Teamoverdrachtfout } from '../../herverdeling/domain/ander-team.js';
import type { Afwezigheidfout } from '../domain/afwezigheid.js';
import type { Documentfout } from '../domain/document.js';
import {
  type Consulentfout,
  naarHuidigeConsulent,
  toetsRedenBijToewijzing,
  type Toewijsredenfout,
  zelfdeToewijzing,
} from '../domain/herverdelen.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { isTeamleiderVanTeam } from '../domain/team.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { Medewerker } from './poorten.js';
import type { Verdeeltransacties } from './verdeelopslag.js';

// R-010 Herverdelen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 4, 9 en 11;
// ADR-0027). De teamleider van het team waar de melding ligt, wijst hem toe aan een andere consulent
// in dat team, met een reden als ze al een consulent had (AUD-067). In één transactie met een lock op het team: de toewijzing, de
// geschiedenis met reden, een taak `overdracht` voor de nieuwe consulent en één auditregel.
// Weigeringen (ADR-0020, punt 9):
// - geen teamleider van dit team, de melding bestaat niet, of de nieuwe consulent is geen consulent in
//   het team: 404, zodat het antwoord niets verraadt (GC-046);
// - de melding ligt niet meer bij wie het verzoek noemt (`van`, zoals de teamleider de lijst zag): 409 met de reden
//   `toewijzing veranderd` (besluit 11; ADR-0027, aanvulling 2026-12-06; V-HV1). Na de 404 en vóór de 422, zodat een
//   verzoek op een verouderde lijst altijd deze reden krijgt;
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

/**
 * De invoerfouten van een document toevoegen (R-018), herverdelen en overdragen, ook aan een ander team (R-010), en afwezigheid
 * vastleggen (R-009), als vaste waarden (ADR-0028, aanvulling 2026-12-04; #255). Productkeuze, geen wettelijke eis: spoor 4, stap 1 van
 * docs/ontwerp/plan-achterstand-in-sporen.md, met akkoord van Matthijs op 2026-12-03.
 */
export type Invoerreden =
  Documentfout | Inhoudfout | Toewijsredenfout | Consulentfout | Teamoverdrachtfout | Afwezigheidfout;

/**
 * Een invoerfout (422) waarvan de API de fout ook als veld `reden` geeft, naast de zin in `message`. Zo hoeft de
 * werkplek de zin niet te ontleden. `message` blijft `Ongeldige invoer: <reden>`.
 */
export class InvoerMetReden extends OngeldigeInvoer {
  constructor(readonly reden: Invoerreden) {
    super(reden);
    this.name = 'InvoerMetReden';
  }
}

/** De melding ligt intussen bij een ander dan het verzoek noemde: 409, er is niets gewijzigd (besluit 11). */
export class ToewijzingVeranderd extends Error {
  readonly reden = 'toewijzing veranderd';

  constructor() {
    super('De melding is intussen aan een ander toegewezen');
    this.name = 'ToewijzingVeranderd';
  }
}

export interface Herverdeelinvoer {
  /** Bij wie de melding lag toen de teamleider de lijst zag, of null (niemand). Verplicht (besluit 11). */
  readonly van: string | null;
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface Herverdeeld {
  readonly melding: string;
  readonly consulent: string;
}

type Weigering = 'niet gevonden' | OngeldigeInvoer | ToewijzingVeranderd;
type Uitkomst = { readonly herverdeeld: Herverdeeld } | { readonly weigering: Weigering };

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
          const weiger = async (weigering: Weigering): Promise<Uitkomst> => {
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
          // Besluit 11: de toewijzing zoals de teamleider haar zag, vergeleken met die na de lock op het team. Ging de melding
          // intussen naar een ander team (AUD-017), dan geldt die lock niet voor dat team.
          if (melding.team !== eerst.team || !zelfdeToewijzing(invoer.van, melding.toegewezenAan)) {
            return weiger(new ToewijzingVeranderd());
          }

          const reden = toetsRedenBijToewijzing(melding.toegewezenAan, invoer.reden, invoer.toelichting);
          if (!reden.geldig) return weiger(new InvoerMetReden(reden.fout));
          const naar = invoer.naar?.trim() ?? '';
          if (naar === '') return weiger(new InvoerMetReden('consulent ontbreekt'));
          // R-010 (domein): naar wie de melding al heeft is een invoerfout. De toewijzing is hier betrouwbaar:
          // gelezen na de lock op het team.
          if (naarHuidigeConsulent(melding.toegewezenAan, naar)) {
            return weiger(new InvoerMetReden('nieuwe consulent is dezelfde als de huidige'));
          }
          // T3: alleen een consulent in het team waar de melding ligt. Een afwezige mag (ADR-0027).
          if (!(await opslag.teamrollenVan(melding.team, naar)).includes('consulent')) return weiger('niet gevonden');

          // Eerst de geschiedenis: de database toetst de reden aan wie de melding dan nog heeft (migratie 0081).
          await opslag.voegToewijzingToe({
            melding: id,
            soort: 'herverdelen',
            consulent: naar,
            reden: reden.reden,
            toelichting: reden.toelichting,
            tijdstip,
            actor: teamleider.id,
          });
          if (!(await opslag.herverdeel(id, melding.toegewezenAan, naar))) {
            throw new Error('De toewijzing veranderde tijdens het herverdelen');
          }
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
