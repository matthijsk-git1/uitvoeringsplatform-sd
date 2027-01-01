import type { AuditRegel } from '../../audit/audittrail.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { type Intrekweg, toetsIntrekking } from '../../intrekking/domain/intrekking.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { naamVan } from '../../personen/domain/naam.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import {
  bevestigIntrekking,
  INTREKKINGSBEVESTIGING_VELDEN,
  type Intrekkingsbevestiging,
} from '../domain/intrekking.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import { StandVeranderd } from './dossier.js';
import { regelVanConsulent, VOORBEREIDEN } from './werk-aan-beschikking.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045). De cliënt laat weten dat hij niet verder wil; de
// consulent aan wie de melding is toegewezen, legt de dag en de manier vast, tot het besluit is vastgesteld [P]. In dezelfde
// transactie gaat de melding naar `afgerond`. Er komt geen besluit, dus geen toewijzing voor de aanbieder en geen bezwaar.
// De bevestiging is een bericht in het portaal voor wie daarmee instemde (B-007 art. 2:8), en anders een brief die de consulent
// afdrukt. Eerst de lock op de melding (ADR-0033): die neemt het vaststellen ook, dus er is nooit een besluit én een intrekking.

const INTREKKEN = 'aanvraag intrekken';
const OPENEN = 'brief openen';

export interface Intrekinvoer {
  readonly dag?: string | undefined;
  readonly weg?: string | undefined;
}

export interface Ingetrokken {
  readonly aanvraag: string;
  readonly melding: string;
  readonly ingetrokkenOp: string;
  readonly weg: Intrekweg;
  /** Hoe de bevestiging de cliënt bereikt: `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

/** Vaste velden van het antwoord; een test bewaakt ze. */
export const INGETROKKEN_VELDEN = [
  'aanvraag',
  'melding',
  'ingetrokkenOp',
  'weg',
  'kanaal',
] as const satisfies readonly (keyof Ingetrokken)[];

/** De bevestiging om af te drukken. Zonder adres, zoals de brief met een besluit: [Q] in R-030. */
export interface Intrekkingsbrief extends Intrekkingsbevestiging {
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  /** De naam van de cliënt. */
  readonly aan: string;
}

export const INTREKKINGSBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...INTREKKINGSBEVESTIGING_VELDEN,
] as const satisfies readonly (keyof Intrekkingsbrief)[];

type Resultaat<T> = { readonly klaar: T } | { readonly weigering: Error };

export class AanvraagIntrekken {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht aan de cliënt. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer, en niet terug te draaien. 409 met de reden na het vaststellen of een eerdere intrekking; 422 op de invoer. */
  trekIn(medewerker: Medewerker, melding: string, invoer: Intrekinvoer): Promise<Ingetrokken> {
    const tijdstip = this.nu();
    return this.#bijAanvraag(medewerker, melding, INTREKKEN, async (opslag, aanvraag, cliënt) => {
      if ((await opslag.intrekking(aanvraag.id)) !== undefined) return { weigering: new StandVeranderd('ingetrokken') };
      const einde = await opslag.eindeVan(melding);
      if (einde !== null) {
        return { weigering: new StandVeranderd(einde.soort === 'gesloten' ? 'zaak gesloten' : 'doorgestuurd') };
      }
      const vaststelling = await opslag.vaststelling(aanvraag.id);
      if (vaststelling !== undefined) {
        const reden = vaststelling.bekendgemaaktOp === null ? 'al vastgesteld' : 'al bekendgemaakt';
        return { weigering: new StandVeranderd(reden) };
      }
      const vandaag = dagInNederland(tijdstip);
      const toets = toetsIntrekking(invoer, { aanvraagdatum: aanvraag.aanvraagdatum, vandaag });
      if (!toets.geldig) return { weigering: new AanvraagGeweigerd(toets.fout) };
      const { ingetrokkenOp, weg } = toets.intrekking;

      await opslag.voegIntrekkingToe(melding, aanvraag.id, { ingetrokkenOp, weg, door: medewerker.id, op: tijdstip });
      const kanaal = (await opslag.heeftInstemming(cliënt)) ? 'portaal' : 'post';
      if (kanaal === 'portaal') {
        await opslag.voegAanvraagberichtToe({
          id: this.nieuwId(),
          persoon: cliënt,
          melding,
          soort: 'aanvraag ingetrokken',
          inhoud: bevestigIntrekking(toets.intrekking, aanvraag, vandaag),
          toegankelijkOp: tijdstip,
        });
      }
      await opslag.rondAf(melding);
      return { klaar: { aanvraag: aanvraag.id, melding, ingetrokkenOp, weg, kanaal } };
    });
  }

  /** De brief voor wie geen bericht in het portaal kreeg; zo vaak als nodig. */
  openBrief(medewerker: Medewerker, melding: string): Promise<Intrekkingsbrief> {
    return this.#bijAanvraag(medewerker, melding, OPENEN, async (opslag, aanvraag, cliënt, zaaknummer) => {
      const intrekking = await opslag.intrekking(aanvraag.id);
      if (intrekking === undefined || (await opslag.heeftIntrekkingsbericht(melding))) {
        return { weigering: new StandVeranderd('niet in deze stand') };
      }
      const bevestiging = bevestigIntrekking(intrekking, aanvraag, dagInNederland(intrekking.op));
      return { klaar: { ...bevestiging, zaaknummer, aan: naamVan(await opslag.wieIs(cliënt)) } };
    });
  }

  /**
   * Eerst de lock op de melding, dan de toegang, dan de aanvraag en het werk, met in dezelfde transactie precies één auditregel,
   * ook van een weigering. Het object is de aanvraag; zonder toegang of zonder aanvraag de melding.
   */
  async #bijAanvraag<T>(
    medewerker: Medewerker,
    melding: string,
    handeling: string,
    werk: (
      opslag: Beschikkingopslag,
      aanvraag: OpgeslagenAanvraag,
      cliënt: string,
      zaaknummer: string,
    ) => Promise<Resultaat<T>>,
  ): Promise<T> {
    const regel = regelVanConsulent(medewerker);
    const { gemeente } = medewerker;
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Resultaat<T>> => {
          const gegevens = await opslag.vergrendelMelding(melding);
          const toegang = magBehandelen(medewerker, gegevens, VOORBEREIDEN);
          const aanvraag = toegang ? await opslag.aanvraagBij(melding) : undefined;
          const op = (h: string): AuditRegel =>
            aanvraag === undefined ? regel(h, 'melding', melding) : regel(h, 'aanvraag', aanvraag.id);

          const gedaan = await (async (): Promise<Resultaat<T>> => {
            if (gegevens === undefined || !toegang) return { weigering: new MeldingNietGevonden() };
            if (aanvraag === undefined) return { weigering: new AanvraagGeweigerd('geen aanvraag') };
            const cliënt = await opslag.cliëntVan(melding);
            if (cliënt === undefined) return { weigering: new AanvraagGeweigerd('geen cliënt bij de melding') };
            return werk(opslag, aanvraag, cliënt, gegevens.zaaknummer);
          })();
          await opslag.schrijfAudit(op('klaar' in gedaan ? handeling : `${handeling} geweigerd`));
          return gedaan;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${handeling} bezet`, 'melding', melding)),
    );
    if ('klaar' in uitkomst) return uitkomst.klaar;
    throw uitkomst.weigering;
  }
}
