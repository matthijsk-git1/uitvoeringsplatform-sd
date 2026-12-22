import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn, GegevensZonderBsn } from '../../personen/domain/koppelen.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { bevestigOntvangst, type Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner } from './actor-van-inwoner.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { BsnNietBevestigd, type PersoonKoppelen } from './persoon-koppelen.js';
import { metNieuwePoging, type Transacties } from './zaakopslag.js';

// R-007 Melden door een inwoner (docs/context/wmo-melding/regels.md); ADR-0024 P3, ADR-0025.

/** Wie in het portaal is ingelogd: intern ID, gemeente, rollen en het BSN uit de gesimuleerde DigiD. */
export interface Inwoner {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
  readonly bsn: Bsn;
}

/** Voor wie de melding is. Namens een ander: het BSN van de cliënt, of de gegevens zonder BSN. */
export type MeldingVoor =
  | { readonly voor: 'zichzelf' }
  | { readonly voor: 'ander'; readonly cliënt: { readonly bsn: Bsn } | { readonly gegevens: GegevensZonderBsn } };

export interface Meldinginvoer {
  readonly melding: MeldingVoor;
  /** Synthetische vrije tekst; kan gezondheidsgegevens bevatten (V13). Nooit loggen. */
  readonly hulpvraag: string;
  /**
   * De inwoner stemt uitdrukkelijk in met berichten via het portaal (B-007 art. 2:8; ADR-0028). Geldt
   * voor de inwoner zelf, nooit voor de cliënt namens wie hij meldt.
   */
  readonly instemmingPortaal?: boolean | undefined;
}

export interface Ingediend {
  readonly id: string;
  readonly domein: 'wmo';
  readonly status: 'nieuw';
  readonly meldingsdatum: Kalenderdatum;
  /** Wat de ontvangstbevestiging noemt (R-008). */
  readonly bevestiging: Ontvangstbevestiging;
}

/** Zonder de rol inwoner; de route weigert dan al met 403. */
export class GeenInwoner extends Error {
  constructor() {
    super('Geen inwoner');
    this.name = 'GeenInwoner';
  }
}

/** "Namens een ander" met het eigen BSN (RG12). [Q] Corrigeren of als zelfmelding behandelen is open; nu weigeren. */
export class NamensZichzelf extends Error {
  constructor() {
    super('Een melding namens een ander met het eigen BSN');
    this.name = 'NamensZichzelf';
  }
}

const DOEL: Doel = 'melden';

/**
 * Een inwoner doet een melding, voor zichzelf of namens een ander (R-007). In één transactie: de
 * melding, de koppeling van melder en cliënt door de systeemactor (R-006) en de auditregel met de
 * melder als actor. De meldingsdatum is de dag van ontvangst in Nederlandse tijd (R-001, B4).
 *
 * Kent de BRP een opgegeven BSN niet (`BsnNietBevestigd`, 422), dan gaat die transactie terug en schrijft een nieuwe
 * transactie één auditregel `melding indienen geweigerd` (#290 punt 1; ADR-0020: elke weigering met een auditregel,
 * zoals `auditInNieuweTransactie` bij `... bezet`). Actor is de inlog, zonder de persoon op te zoeken
 * (`actorVanInwoner`); het object is het ID dat geen melding werd, zoals bij het contactmoment. Het BSN komt er niet in.
 * Blijft een lock te lang bezet (`MeldingBezet`, 503), dan in dezelfde vorm één auditregel `melding indienen bezet`
 * (ADR-0033, aanvulling 2026-12-05).
 */
export class MeldingIndienen {
  constructor(
    private readonly transacties: Transacties,
    private readonly koppelen: PersoonKoppelen,
    private readonly nieuwId: () => string,
    /** Het tijdstip van ontvangst, ISO met tijdzone; de meldingsdatum volgt eruit (R-001, B4). */
    private readonly nu: () => string,
    /** [P] Een melding uit het portaal komt bij het standaardteam (ADR-0020). */
    private readonly team: string,
    /**
     * Na de transactie, in een eigen transactie: verdelen (R-009, ADR-0027). Mislukt dat, dan blijft de
     * melding staan; de aanroeper vangt en logt de fout zelf, zodat de inwoner de bevestiging krijgt.
     */
    private readonly naOntvangst: (gemeente: GemeenteId, melding: string) => Promise<void> = async () => {},
  ) {}

  async indienen(inwoner: Inwoner, invoer: Meldinginvoer): Promise<Ingediend> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) throw new GeenInwoner();
    const { melding } = invoer;
    if (melding.voor === 'ander' && 'bsn' in melding.cliënt && melding.cliënt.bsn === inwoner.bsn) {
      throw new NamensZichzelf();
    }
    const ontvangenOp = this.nu();
    const meldingsdatum = meldingsdatumUit(ontvangenOp);
    const { gemeente } = inwoner;

    let poging: string | undefined;
    const indienen = (): Promise<Ingediend> =>
      metNieuwePoging(this.transacties, gemeente, async (opslag): Promise<Ingediend> => {
        const id = this.nieuwId();
        poging = id;
        await opslag.voegMeldingToe({ id, meldingsdatum, ontvangenOp, team: this.team, hulpvraag: invoer.hulpvraag });
        const melder = await this.koppelen.koppel(
          gemeente,
          opslag,
          id,
          melding.voor === 'zichzelf' ? 'cliënt' : 'melder namens',
          { soort: 'bsn', bsn: inwoner.bsn, herkomst: 'digid' },
        );
        // Hoort bij de handeling melding indienen; geen eigen auditregel (ADR-0028).
        if (invoer.instemmingPortaal === true) await opslag.voegInstemmingToe(melder.persoon, ontvangenOp);
        const bevestiging = bevestigOntvangst(meldingsdatum);
        // De bevestiging als bericht in het portaal (R-021, ADR-0031): alleen voor zichzelf en met instemming
        // (B-007 art. 2:8), toegankelijk op het moment van ontvangst. [Q] Namens een ander: aan wie, en per post.
        // Een eigen ID, niet afgeleid van de melding: de link in de kennisgeving noemt het (ADR-0031, aanvulling
        // 2026-12-05; dreigingsmodel KG11).
        if (melding.voor === 'zichzelf' && (await opslag.heeftInstemming(melder.persoon))) {
          await opslag.voegBerichtToe({
            id: `B-${this.nieuwId()}`,
            persoon: melder.persoon,
            melding: id,
            soort: 'ontvangstbevestiging',
            inhoud: bevestiging,
            toegankelijkOp: ontvangenOp,
          });
        }
        if (melding.voor === 'ander') {
          const { cliënt } = melding;
          await this.koppelen.koppel(
            gemeente,
            opslag,
            id,
            'cliënt',
            'bsn' in cliënt
              ? { soort: 'bsn', bsn: cliënt.bsn, herkomst: 'invoer' }
              : { soort: 'zonder bsn', gegevens: cliënt.gegevens },
          );
        }
        await opslag.schrijfAudit({
          actor: melder.persoon,
          actortype: 'persoon',
          handeling: 'melding indienen',
          objecttype: 'melding',
          objectId: id,
          doel: DOEL,
        });
        return { id, domein: 'wmo', status: 'nieuw', meldingsdatum, bevestiging };
      });
    // Een weigering of `bezet`: één auditregel in een nieuwe transactie, op het ID dat geen melding werd.
    const weigering = (handeling: string) => async (): Promise<void> => {
      if (poging === undefined) return;
      const objectId = poging;
      await this.transacties.binnen(gemeente, (opslag) =>
        opslag.schrijfAudit({
          ...actorVanInwoner(inwoner, undefined),
          handeling,
          objecttype: 'melding',
          objectId,
          doel: DOEL,
        }),
      );
    };
    let ingediend: Ingediend;
    try {
      ingediend = await metAuditBijBezet(indienen, weigering('melding indienen bezet'));
    } catch (fout) {
      if (fout instanceof BsnNietBevestigd) await weigering('melding indienen geweigerd')();
      throw fout;
    }
    await this.naOntvangst(gemeente, ingediend.id);
    return ingediend;
  }
}
