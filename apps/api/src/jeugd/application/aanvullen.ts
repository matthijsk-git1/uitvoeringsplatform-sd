import {
  type Aanvulstand,
  type Aanvulverzoek,
  standVanDeAanvulling,
  toetsAanvulverzoek,
  toetsOntvangst,
} from '../../afwijzen/domain/aanvulling.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import {
  geldendeAanvulling,
  type Jeugdaanvulvraag,
  JEUGDAANVULVRAAG_VELDEN,
  magOmAanvullingVragen,
  redenGeenAanvulbrief,
  stelJeugdaanvulvraagOp,
} from '../domain/aanvulvraag.js';
import { type Bekendmakingskanaal, kanaalVoor, redenVoorBevoegdheid } from '../domain/besluit.js';
import { leesBesluit, redenNietMeerTeWijzigen, waaromVast } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanAanvraagVanOuder } from './eigen-aanvraag.js';
import { gezagOnderSlot, type Toets, vraagGezag } from './gezag-vragen.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { zaakdeelVan } from './jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { overAanvraag } from './reactie-en-uitstel.js';

// R-094 Om aanvulling vragen (docs/context/jeugd/regels.md; ADR-0055). De jeugdconsulent met de zaak vraagt de ouder die aanvroeg één keer om wat er
// ontbreekt (B-007 art. 4:5), en legt per stuk vast wanneer en hoe het binnenkwam. Zolang de gemeente wacht, staat de beslistermijn stil (art. 4:15).
// In de vraag staan gegevens over het kind. Daarom gaat er alleen iets uit als die ouder nu het gezag heeft (R-039), bij het vragen en bij elke keer
// dat de brief opengaat. Een brief telt pas vanaf de eerste keer dat dat lukte. De audit noemt de handeling, nooit wat er ontbreekt.

const VRAGEN = 'aanvulling vragen';
const OPENEN = 'aanvulbrief openen';
const VASTLEGGEN = 'aanvulling vastleggen';

export interface JeugdaanvullingGevraagd {
  readonly id: string;
  readonly uiterlijk: Kalenderdatum;
  /** `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

export const JEUGDAANVULLING_GEVRAAGD_VELDEN = [
  'id',
  'uiterlijk',
  'kanaal',
] as const satisfies readonly (keyof JeugdaanvullingGevraagd)[];

/** De vraag om af te drukken. Zonder adres, zoals de brief met een besluit (JG-I5). */
export interface Jeugdaanvulbrief extends Jeugdaanvulvraag {
  readonly zaaknummer: string;
  /** De naam van de ouder die aanvroeg. */
  readonly aan: string;
}

export const JEUGDAANVULBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...JEUGDAANVULVRAAG_VELDEN,
] as const satisfies readonly (keyof Jeugdaanvulbrief)[];

export interface JeugdstukVastgelegd {
  readonly id: string;
  readonly ontvangenOp: Kalenderdatum;
  /** Hoe de vraag er nu voor staat. */
  readonly stand: Aanvulstand;
}

export const JEUGDSTUK_VASTGELEGD_VELDEN = [
  'id',
  'ontvangenOp',
  'stand',
] as const satisfies readonly (keyof JeugdstukVastgelegd)[];

export class JeugdaanvraagAanvullen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer per aanvraag (409), en niet als het besluit bij een ander ligt. 422 op de invoer en op het gezag. */
  async vraag(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly stukken?: readonly string[] | undefined; readonly uiterlijk?: string | undefined },
  ): Promise<JeugdaanvullingGevraagd> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    const kan: Toets<Aanvulverzoek> = async (opslag, aanvraag) => {
      const { stand } = await leesBesluit(opslag, aanvraag, vandaag);
      const vast = redenNietMeerTeWijzigen(stand);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      if (stand === 'wacht op vaststellen') return { weigering: new JeugdstandPastNiet('al aangeboden') };
      if (!magOmAanvullingVragen(aanvraag.aanvulling, vandaag)) {
        return { weigering: new JeugdstandPastNiet('aanvulling al gevraagd') };
      }
      const toets = toetsAanvulverzoek(invoer, vandaag);
      return toets.geldig ? { klaar: toets.verzoek } : { weigering: new JeugdinvoerGeweigerd(toets.fout) };
    };
    const wat = { handeling: VRAGEN, tijdstip } as const;
    const aanvrager = await vraagGezag(this.transacties, this.toets, consulent, id, wat, kan);

    return werkAanAanvraagVanOuder(this.transacties, consulent, id, VRAGEN, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
      if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };

      const verzoek = mag.klaar;
      // Wordt het kind twaalf terwijl de gemeente wacht, dan kan de ouder het bericht niet meer openen (R-039).
      const geboren = (await opslag.wieIs(aanvraag.jeugdige))?.geboortedatum;
      const kanaal = kanaalVoor({
        instemming: aanvraag.instemmingPortaalOp !== null,
        leeftijd: geboren ? leeftijdOp(kalenderdatum(geboren), verzoek.uiterlijk) : null,
      });
      await opslag.voegAanvulverzoekToe({
        ...verzoek,
        aanvraag: id,
        volgnummer: (aanvraag.aanvulling?.verzoek.volgnummer ?? 0) + 1,
        kanaal,
        actor: consulent.id,
        tijdstip,
      });
      if (kanaal === 'portaal') {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          persoon: aanvraag.aanvrager,
          soort: 'aanvulling gevraagd',
          inhoud: stelJeugdaanvulvraagOp(verzoek, overAanvraag(await zaakdeelVan(opslag, aanvraag, vandaag))),
          toegankelijkOp: tijdstip,
        });
      }
      return { klaar: { id, uiterlijk: verzoek.uiterlijk, kanaal } };
    });
  }

  /**
   * De brief met de vraag, voor wie geen bericht in het portaal kreeg; zo vaak als nodig tot de laatste dag. De eerste keer begint het wachten: die dag
   * staat ook op de brief.
   */
  async openBrief(consulent: Jeugdmedewerker, id: string): Promise<Jeugdaanvulbrief> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    const kan: Toets<Aanvulverzoek> = async (opslag, { aanvulling }) => {
      const reden = (await waaromVast(opslag, id)) ?? redenGeenAanvulbrief(aanvulling, vandaag);
      if (reden !== null || aanvulling === null) {
        return { weigering: new JeugdstandPastNiet(reden ?? 'geen aanvulling gevraagd') };
      }
      return { klaar: geldendeAanvulling(aanvulling)?.verzoek ?? { ...aanvulling.verzoek, gevraagdOp: vandaag } };
    };
    const wat = { handeling: OPENEN, tijdstip } as const;
    const aanvrager = await vraagGezag(this.transacties, this.toets, consulent, id, wat, kan);

    return werkAanAanvraagVanOuder(this.transacties, consulent, id, OPENEN, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
      if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
      const zaak = await zaakdeelVan(opslag, aanvraag, vandaag);
      return {
        klaar: {
          zaaknummer: aanvraag.zaaknummer,
          aan: naamVan(await opslag.wieIs(aanvraag.aanvrager)),
          ...stelJeugdaanvulvraagOp(mag.klaar, overAanvraag(zaak)),
        },
      };
    });
  }

  /**
   * Dat een gevraagd stuk er is, één keer per stuk, ook na de laatste dag. Het kan tot het besluit vaststaat, ook als dat bij de jeugdbesluitvormer ligt:
   * dan vervalt de aanbieding, want die zag het stuk niet. Het gezag doet er niet toe: er gaat niets naar de ouder [P].
   */
  legStukVast(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: {
      /** Het hoeveelste stuk uit de vraag: 1 is het eerste. */
      readonly stuk: number;
      readonly dag?: string | undefined;
      readonly weg?: string | undefined;
    },
  ): Promise<JeugdstukVastgelegd> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, VASTLEGGEN, async (opslag, aanvraag) => {
      const vast = await waaromVast(opslag, id);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      if (aanvraag.aanvulling === null) return { weigering: new JeugdstandPastNiet('geen aanvulling gevraagd') };
      const aanvulling = geldendeAanvulling(aanvraag.aanvulling);
      if (aanvulling === undefined) return { weigering: new JeugdstandPastNiet('aanvulbrief nog niet geopend') };
      const toets = toetsOntvangst(invoer, aanvulling, vandaag);
      if (!toets.geldig) {
        const Weigering = toets.fout === 'stuk is er al' ? JeugdstandPastNiet : JeugdinvoerGeweigerd;
        return { weigering: new Weigering(toets.fout) };
      }
      const { ontvangst } = toets;
      const { verzoek, ontvangen } = aanvulling;
      const { volgnummer } = verzoek;
      await opslag.voegOntvangstToe({ ...ontvangst, aanvraag: id, volgnummer, actor: consulent.id, tijdstip });
      const { stand } = standVanDeAanvulling({ verzoek, ontvangen: [...ontvangen, ontvangst] }, vandaag);
      return { klaar: { id, ontvangenOp: ontvangst.ontvangenOp, stand } };
    });
  }
}
