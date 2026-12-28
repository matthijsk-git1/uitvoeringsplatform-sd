import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn, GegevensZonderBsn } from '../../personen/domain/koppelen.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import {
  legEersteVoorkeurVast,
  OngeldigEmailadres,
  opgegevenAdres,
  pastAdresBijInzending,
} from '../../kennisgeving/application/eerste-voorkeur.js';
import { kalenderdatum, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { bevestigOntvangst, type Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { type PersoonKoppelen } from './persoon-koppelen.js';
import { BsnNietBevestigd } from '../../personen/application/koppel-op-bsn.js';
import { type EerdereInzending, metNieuwePoging, type Transacties, type Zaakopslag } from './zaakopslag.js';

// R-007 Melden door een inwoner (docs/context/wmo-melding/regels.md); ADR-0024 P3, ADR-0025.

/**
 * Voor wie de melding is. Namens een ander: het BSN van de cliënt, of de gegevens zonder BSN. Voor zichzelf: `inzending` is de
 * sleutel waarmee het portaal hetzelfde verzoek nog een keer kan sturen (ADR-0046), en `emailadres` het adres voor een mail als
 * er een bericht klaarstaat (R-021), alleen samen met `instemmingPortaal`.
 */
export type MeldingVoor =
  | {
      readonly voor: 'zichzelf';
      readonly inzending?: string | undefined;
      readonly emailadres?: string | undefined;
    }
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
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly domein: 'wmo';
  readonly status: 'nieuw';
  readonly meldingsdatum: Kalenderdatum;
  /** Wat de ontvangstbevestiging noemt (R-008). */
  readonly bevestiging: Ontvangstbevestiging;
}

/** "Namens een ander" met het eigen BSN (RG12). [Q] Corrigeren of als zelfmelding behandelen is open; nu weigeren. */
export class NamensZichzelf extends Error {
  constructor() {
    super('Een melding namens een ander met het eigen BSN');
    this.name = 'NamensZichzelf';
  }
}

/** De gemeente zette melden namens een ander niet aan (R-007). */
export class NamensEenAnderUit extends Error {
  readonly reden = 'melden namens een ander kan niet in deze gemeente';
  constructor() {
    super('Melden namens een ander staat in deze gemeente uit');
    this.name = 'NamensEenAnderUit';
  }
}

const DOEL: Doel = 'melden';

const alsIngediend = (id: string, zaaknummer: string, meldingsdatum: Kalenderdatum): Ingediend => ({
  id,
  zaaknummer,
  domein: 'wmo',
  status: 'nieuw',
  meldingsdatum,
  bevestiging: bevestigOntvangst(meldingsdatum),
});

/** `nieuw`: er is nu een melding bij. `herhaald`: dit is het antwoord van de eerste keer. */
type Uitkomst =
  { readonly soort: 'nieuw' | 'herhaald'; readonly ingediend: Ingediend } | { readonly soort: 'geweigerd' };

/**
 * Een inwoner doet een melding, voor zichzelf of namens een ander (R-007). In één transactie: de
 * melding, de koppeling van melder en cliënt door de systeemactor (R-006) en de auditregel met de
 * melder als actor. De meldingsdatum is de dag van ontvangst in Nederlandse tijd (R-001, B4).
 *
 * Kent de BRP een opgegeven BSN niet (`BsnNietBevestigd`, 422), dan gaat die transactie terug en schrijft een nieuwe
 * transactie één auditregel `melding indienen geweigerd` (#290 punt 1; ADR-0020: elke weigering met een auditregel,
 * zoals `auditInNieuweTransactie` bij `... bezet`). Actor is de inlog, zonder de persoon op te zoeken
 * (`actorVanInwoner`); het object is het ID dat geen melding werd, zoals bij het contactmoment. Het BSN komt er niet in.
 * Hetzelfde geldt voor een melding namens een ander in een gemeente die dat niet aanzette (`NamensEenAnderUit`, 422) en voor een
 * e-mailadres zonder geldige vorm (`OngeldigEmailadres`, 422).
 * Blijft een lock te lang bezet (`MeldingBezet`, 503), dan in dezelfde vorm één auditregel `melding indienen bezet`
 * (ADR-0033, aanvulling 2026-12-05).
 *
 * Kwam er al een melding binnen met dezelfde sleutel (RG13, ADR-0046), dan komt er geen tweede: dezelfde inwoner met dezelfde
 * inhoud krijgt het antwoord van de eerste keer, en elk ander verzoek met die sleutel wordt geweigerd (`InzendingAlOntvangen`,
 * 409).
 */
export class MeldingIndienen {
  constructor(
    private readonly transacties: Transacties,
    private readonly koppelen: PersoonKoppelen,
    private readonly nieuwId: () => string,
    /** Het tijdstip van ontvangst, ISO met tijdzone; de meldingsdatum volgt eruit (R-001, B4). */
    private readonly nu: () => string,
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
    const inzending = melding.voor === 'zichzelf' ? melding.inzending : undefined;
    const adres =
      melding.voor === 'zichzelf' ? opgegevenAdres(melding.emailadres, invoer.instemmingPortaal === true) : undefined;
    const indienen = (): Promise<Uitkomst> =>
      metNieuwePoging(this.transacties, gemeente, async (opslag): Promise<Uitkomst> => {
        const id = this.nieuwId();
        poging = id;
        // Vóór het zoeken in de BRP: het antwoord verraadt dan niet of de gemeente of de BRP het BSN kent.
        if (melding.voor === 'ander' && !(await opslag.magNamensEenAnder())) throw new NamensEenAnderUit();
        if (adres instanceof OngeldigEmailadres) throw adres;
        const eerder = inzending === undefined ? undefined : await opslag.meldingBijInzending(inzending);
        if (eerder !== undefined) return this.#herhaald(opslag, inwoner, invoer, adres, eerder, id);
        const zaaknummer = await opslag.voegMeldingToe({
          id,
          meldingsdatum,
          ontvangenOp,
          team: await opslag.ontvangendTeam(),
          hulpvraag: invoer.hulpvraag,
          inzending,
        });
        const melder = await this.koppelen.koppel(
          gemeente,
          opslag,
          id,
          melding.voor === 'zichzelf' ? 'cliënt' : 'melder namens',
          { soort: 'bsn', bsn: inwoner.bsn, herkomst: 'digid' },
        );
        // Hoort bij de handeling melding indienen; geen eigen auditregel (ADR-0028).
        if (invoer.instemmingPortaal === true) await opslag.voegInstemmingToe(melder.persoon, ontvangenOp);
        await legEersteVoorkeurVast(opslag, inwoner, melder.persoon, adres, ontvangenOp);
        const ingediend = alsIngediend(id, zaaknummer, meldingsdatum);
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
            inhoud: ingediend.bevestiging,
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
        return { soort: 'nieuw', ingediend };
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
    let uitkomst: Uitkomst;
    try {
      uitkomst = await metAuditBijBezet(indienen, weigering('melding indienen bezet'));
    } catch (fout) {
      if (fout instanceof BsnNietBevestigd || fout instanceof NamensEenAnderUit || fout instanceof OngeldigEmailadres) {
        await weigering('melding indienen geweigerd')();
      }
      throw fout;
    }
    if (uitkomst.soort === 'geweigerd') throw new InzendingAlOntvangen();
    if (uitkomst.soort === 'nieuw') await this.naOntvangst(gemeente, uitkomst.ingediend.id);
    return uitkomst.ingediend;
  }

  /**
   * Er is al een melding met deze sleutel. Alleen een auditregel: bij de eigen melding op die melding, en bij de sleutel van een
   * ander op `poging`, zodat de audit de melding van die ander niet aan deze inwoner koppelt.
   */
  async #herhaald(
    opslag: Zaakopslag,
    inwoner: Inwoner,
    invoer: Meldinginvoer,
    adres: string | undefined,
    eerder: EerdereInzending,
    poging: string,
  ): Promise<Uitkomst> {
    const persoon = (await opslag.personen.metBsn(inwoner.bsn))[0]?.id;
    const eigen = persoon === eerder.cliënt;
    const zelfde =
      eigen &&
      eerder.hulpvraag === invoer.hulpvraag &&
      eerder.instemmingPortaal === (invoer.instemmingPortaal === true) &&
      (await pastAdresBijInzending(opslag, eerder.cliënt, eerder.emailadres, adres));
    await opslag.schrijfAudit({
      ...actorVanInwoner(inwoner, persoon),
      handeling: zelfde ? 'melding indienen herhaald' : 'melding indienen geweigerd',
      objecttype: 'melding',
      objectId: eigen ? eerder.id : poging,
      doel: DOEL,
    });
    return zelfde
      ? {
          soort: 'herhaald',
          ingediend: alsIngediend(eerder.id, eerder.zaaknummer, kalenderdatum(eerder.meldingsdatum)),
        }
      : { soort: 'geweigerd' };
  }
}
