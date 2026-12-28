import type { AuditRegel } from '../../audit/audittrail.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import {
  legEersteVoorkeurVast,
  OngeldigEmailadres,
  opgegevenAdres,
  pastAdresBijInzending,
} from '../../kennisgeving/application/eerste-voorkeur.js';
import type { Brp } from '../../personen/application/brp.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { bevestigOntvangst, type Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';
import { jeugdvoorziening } from '../domain/voorziening.js';
import {
  type EerdereJeugdinzending,
  type Jeugdopslag,
  type Jeugdtransacties,
  metNieuwePogingBijBotsing,
} from './jeugdopslag.js';
import {
  auditregelVanOuder,
  eisOuder,
  type GetoetstKind,
  type KinderenToetsen,
  NietBeschikbaar,
  persoonMetBsn,
} from './kinderen-toetsen.js';
import type { Kindsleutels } from './kindsleutels.js';

// R-037 Jeugdhulp aanvragen (docs/context/jeugd/regels.md; ADR-0042, ADR-0043). De ouder kiest een kind met een sleutel; de
// bevoegdheid komt van de bron, op dit moment, en niet uit wat de ouder stuurt. In één transactie ontstaan de aanvraag bij
// het Jeugdteam, het kind als jeugdige, de ouder als aanvrager en de vaststelling. Mag het niet, dan ontstaat er niets
// behalve de auditregel, en de vaststelling als beiden al bekend zijn (V-J5).
// Kende de gemeente een van beiden al, bijvoorbeeld door de Wmo, dan is het dezelfde persoon; het antwoord is hetzelfde
// (JG-I8). Stemde de ouder in met het portaal, dan staat de ontvangstbevestiging ook als bericht klaar.
// Kwam er al een aanvraag binnen met dezelfde sleutel (RG13, ADR-0046), dan komt er geen tweede. De bevoegdheid wordt ook dan
// eerst opnieuw getoetst: wie niet meer mag, krijgt ook het antwoord van de eerste keer niet meer.
// Blijft een lock te lang bezet (ADR-0033), dan ontstaat er ook niets, en staat er `aanvragen bezet` in de audit.

const DOEL: Doel = 'jeugdhulp aanvragen';
const HANDELING = 'aanvragen';

export interface Aanvraaginvoer {
  /** De sleutel van het kind uit de lijst van deze ouder. */
  readonly kind: string;
  readonly voorziening: string;
  readonly hulpvraag: string;
  readonly instemmingPortaal: boolean;
  /** De sleutel waarmee het portaal hetzelfde verzoek nog een keer kan sturen (ADR-0046). */
  readonly inzending?: string | undefined;
  /** Voor een mail als er een bericht klaarstaat (R-021 van wmo-melding); alleen samen met `instemmingPortaal`. */
  readonly emailadres?: string | undefined;
}

export interface JeugdhulpAangevraagd {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly ontvangstbevestiging: Ontvangstbevestiging;
}

export type RedenNietAangevraagd = 'onbekende voorziening' | 'gemeente niet ingesteld';

const UITLEG: Readonly<Record<RedenNietAangevraagd, string>> = {
  'onbekende voorziening': 'Deze voorziening staat niet op de lijst van de gemeente',
  'gemeente niet ingesteld': 'In deze gemeente kunt u hier geen jeugdhulp aanvragen',
};

/** De ouder is bevoegd, maar de aanvraag kan zo niet. */
export class JeugdaanvraagGeweigerd extends Error {
  constructor(readonly reden: RedenNietAangevraagd) {
    super(UITLEG[reden]);
    this.name = 'JeugdaanvraagGeweigerd';
  }
}

type Uitkomst =
  | { readonly aangevraagd: JeugdhulpAangevraagd }
  /** Met `aanvraag` als de ouder die aanvraag zelf deed; dan is zij het object van de auditregel. */
  | { readonly weigering: Error; readonly aanvraag?: string };

export class JeugdhulpAanvragen {
  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly sleutels: Kindsleutels,
    private readonly brp: Brp,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async vraagAan(ouder: Inwoner, invoer: Aanvraaginvoer): Promise<JeugdhulpAangevraagd> {
    eisOuder(ouder, DOEL);
    const { gemeente } = ouder;
    const tijdstip = this.nu();
    const kind = (await this.toets.alleKinderen(ouder, tijdstip)).find(({ bsn }) =>
      this.sleutels.past(invoer.kind, gemeente, ouder.bsn, bsn),
    );
    // Het kind moet ook in de BRP van deze gemeente staan (R-037); anders verwijst het portaal naar de gemeente.
    if (kind === undefined || kind.bevoegdheid.uitkomst !== 'bevoegd' || kind.gegevens === undefined) {
      return this.#weiger(ouder, kind, tijdstip, new NietBeschikbaar());
    }
    const voorziening = jeugdvoorziening(invoer.voorziening);
    if (voorziening === undefined) {
      return this.#weiger(ouder, kind, tijdstip, new JeugdaanvraagGeweigerd('onbekende voorziening'));
    }
    const adres = opgegevenAdres(invoer.emailadres, invoer.instemmingPortaal);
    if (adres instanceof OngeldigEmailadres) return this.#weiger(ouder, kind, tijdstip, adres);
    const datumVanOntvangst = dagInNederland(tijdstip);
    const ontvangstbevestiging = bevestigOntvangst(datumVanOntvangst);

    const vraagAan = async (opslag: Jeugdopslag): Promise<Uitkomst> => {
      const eerder = invoer.inzending === undefined ? undefined : await opslag.aanvraagBijInzending(invoer.inzending);
      if (eerder !== undefined) return this.#herhaald(opslag, ouder, kind, invoer, adres, eerder, tijdstip);
      const team = await opslag.jeugdteam();
      if (team === undefined) return { weigering: new JeugdaanvraagGeweigerd('gemeente niet ingesteld') };
      const koppel = (bsn: typeof kind.bsn, herkomst: 'digid' | 'brp') =>
        koppelOpBsn({ brp: this.brp, nieuwId: this.nieuwId }, gemeente, opslag, { bsn, herkomst });
      const aanvrager = await koppel(ouder.bsn, 'digid');
      const jeugdige = await koppel(kind.bsn, 'brp');
      const aanvraag = `JA-${this.nieuwId()}`;
      const zaaknummer = await opslag.voegAanvraagToe({
        id: aanvraag,
        team,
        ontvangenOp: tijdstip,
        datumVanOntvangst,
        voorziening: voorziening.id,
        hulpvraag: invoer.hulpvraag,
        instemmingPortaalOp: invoer.instemmingPortaal ? tijdstip : null,
        inzending: invoer.inzending,
      });
      for (const [rol, wie] of [
        ['jeugdige', jeugdige],
        ['aanvrager', aanvrager],
      ] as const) {
        const { persoon, grond, koppelherkomst } = wie;
        await opslag.voegBetrokkenheidToe({ aanvraag, rol, persoon, grond, koppelherkomst });
      }
      // B-007 art. 2:8: alleen wie instemde, krijgt berichten in het portaal.
      if (invoer.instemmingPortaal) {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag,
          persoon: aanvrager.persoon,
          soort: 'ontvangstbevestiging',
          inhoud: ontvangstbevestiging,
          toegankelijkOp: tijdstip,
        });
      }
      await legEersteVoorkeurVast(opslag, ouder, aanvrager.persoon, adres, tijdstip);
      await this.toets.legVast(
        opslag,
        kind,
        { ouder: aanvrager.persoon, jeugdige: jeugdige.persoon },
        { aanvraag, handeling: HANDELING, tijdstip },
      );
      await opslag.schrijfAudit(
        auditregelVanOuder(ouder, aanvrager.persoon, {
          handeling: HANDELING,
          object: { objecttype: 'jeugdaanvraag', objectId: aanvraag },
          doel: DOEL,
          namens: jeugdige.persoon,
        }),
      );
      return { aangevraagd: { id: aanvraag, zaaknummer, ontvangstbevestiging } };
    };
    const uitkomst = await metAuditBijBezet(
      () => metNieuwePogingBijBotsing(this.transacties, gemeente, vraagAan),
      () => this.#legNietGeluktVast(ouder, kind, tijdstip, `${HANDELING} bezet`),
    );
    if ('weigering' in uitkomst) {
      return this.#weiger(ouder, kind, tijdstip, uitkomst.weigering, uitkomst.aanvraag);
    }
    return uitkomst.aangevraagd;
  }

  /**
   * Er is al een aanvraag met deze sleutel. Dezelfde ouder met dezelfde inhoud krijgt het antwoord van de eerste keer; de toets
   * van nu en de herhaling worden vastgelegd. Elk ander verzoek met die sleutel wordt geweigerd.
   */
  async #herhaald(
    opslag: Jeugdopslag,
    ouder: Inwoner,
    kind: GetoetstKind,
    invoer: Aanvraaginvoer,
    adres: string | undefined,
    eerder: EerdereJeugdinzending,
    tijdstip: string,
  ): Promise<Uitkomst> {
    const weigering = new InzendingAlOntvangen();
    const persoon = await persoonMetBsn(opslag, ouder.bsn);
    // De audit koppelt de aanvraag van een ander niet aan deze ouder.
    if (persoon !== eerder.aanvrager) return { weigering };
    const zelfde =
      (await persoonMetBsn(opslag, kind.bsn)) === eerder.jeugdige &&
      eerder.voorziening === invoer.voorziening &&
      eerder.hulpvraag === invoer.hulpvraag &&
      eerder.instemmingPortaal === invoer.instemmingPortaal &&
      (await pastAdresBijInzending(opslag, persoon, eerder.emailadres, adres));
    if (!zelfde) return { weigering, aanvraag: eerder.id };
    const { id, jeugdige } = eerder;
    await this.toets.legVast(
      opslag,
      kind,
      { ouder: persoon, jeugdige },
      { aanvraag: id, handeling: HANDELING, tijdstip },
    );
    await opslag.schrijfAudit(
      auditregelVanOuder(ouder, persoon, {
        handeling: `${HANDELING} herhaald`,
        object: { objecttype: 'jeugdaanvraag', objectId: id },
        doel: DOEL,
        namens: jeugdige,
      }),
    );
    const ontvangstbevestiging = bevestigOntvangst(eerder.datumVanOntvangst);
    return { aangevraagd: { id, zaaknummer: eerder.zaaknummer, ontvangstbevestiging } };
  }

  /** Legt de weigering vast en geeft haar door. Zonder aanvraag is de ouder zelf het object. */
  async #weiger(
    ouder: Inwoner,
    kind: GetoetstKind | undefined,
    tijdstip: string,
    weigering: Error,
    aanvraag?: string,
  ): Promise<never> {
    await this.#legNietGeluktVast(ouder, kind, tijdstip, `${HANDELING} geweigerd`, aanvraag);
    throw weigering;
  }

  /** In een eigen transactie: de vaststelling als beiden al bekend zijn (V-J5), en één auditregel. */
  async #legNietGeluktVast(
    ouder: Inwoner,
    kind: GetoetstKind | undefined,
    tijdstip: string,
    handeling: string,
    aanvraag?: string,
  ): Promise<void> {
    await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      const jeugdige = kind && (await persoonMetBsn(opslag, kind.bsn));
      if (kind !== undefined) {
        await this.toets.legVast(
          opslag,
          kind,
          { ouder: persoon, jeugdige },
          { aanvraag: null, handeling: HANDELING, tijdstip },
        );
      }
      const regel: AuditRegel = auditregelVanOuder(ouder, persoon, {
        handeling,
        ...(aanvraag !== undefined && { object: { objecttype: 'jeugdaanvraag', objectId: aanvraag } }),
        doel: DOEL,
        namens: jeugdige,
      });
      await opslag.schrijfAudit(regel);
    });
  }
}
