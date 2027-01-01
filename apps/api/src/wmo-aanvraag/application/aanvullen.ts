import {
  type Aanvulstand,
  standVanDeAanvulling,
  toetsAanvulverzoek,
  toetsOntvangst,
} from '../../afwijzen/domain/aanvulling.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import { AANVULVRAAG_VELDEN, type Aanvulvraag, stelAanvulvraagOp } from '../domain/aanvulvraag.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { BeschikkingGeweigerd, nietMeerTeWijzigen, StandVeranderd } from './dossier.js';
import { ligtBijEenAnder } from './reactie-en-uitstel.js';
import { werkAanBeschikking } from './werk-aan-beschikking.js';

// R-090 Om aanvulling vragen (docs/context/wmo-aanvraag/regels.md; ADR-0055). De consulent van de melding vraagt de cliënt één keer om wat er ontbreekt
// (B-007 art. 4:5), en legt per stuk vast wanneer en hoe het binnenkwam. Zolang de gemeente wacht, staat de beslistermijn stil (art. 4:15). De vraag is een
// bericht in het portaal voor wie daarmee instemde (art. 2:8), en anders een brief die de consulent afdrukt. De audit noemt de handeling, nooit wat er
// ontbreekt.

const VRAGEN = 'aanvulling vragen';
const OPENEN = 'brief openen';
const VASTLEGGEN = 'aanvulling vastleggen';

export interface AanvullingGevraagd {
  readonly aanvraag: string;
  readonly melding: string;
  readonly uiterlijk: Kalenderdatum;
  /** `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

export const AANVULLING_GEVRAAGD_VELDEN = [
  'aanvraag',
  'melding',
  'uiterlijk',
  'kanaal',
] as const satisfies readonly (keyof AanvullingGevraagd)[];

/** De vraag om af te drukken. Zonder adres, zoals de brief met een besluit: [Q] in R-030. */
export interface Aanvulbrief extends Aanvulvraag {
  readonly zaaknummer: string;
  /** De naam van de cliënt. */
  readonly aan: string;
}

export const AANVULBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...AANVULVRAAG_VELDEN,
] as const satisfies readonly (keyof Aanvulbrief)[];

export interface StukVastgelegd {
  readonly aanvraag: string;
  readonly melding: string;
  readonly ontvangenOp: Kalenderdatum;
  /** Hoe de vraag er nu voor staat. */
  readonly stand: Aanvulstand;
}

export class AanvraagAanvullen {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht aan de cliënt. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer per aanvraag (409), en niet als het besluit al bij een ander ligt. */
  vraag(
    medewerker: Medewerker,
    melding: string,
    invoer: { readonly stukken?: readonly string[] | undefined; readonly uiterlijk?: string | undefined },
  ): Promise<AanvullingGevraagd> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanBeschikking(this.transacties, medewerker, melding, VRAGEN, vandaag, async (opslag, dossier) => {
      const vast = nietMeerTeWijzigen(dossier);
      if (vast !== undefined) return { weigering: vast };
      if (ligtBijEenAnder(dossier)) return { weigering: new StandVeranderd('al aangeboden') };
      if (dossier.aanvulling !== undefined) return { weigering: new StandVeranderd('aanvulling al gevraagd') };
      const toets = toetsAanvulverzoek(invoer, vandaag);
      if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
      const cliënt = await opslag.cliëntVan(melding);
      if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };

      const { aanvraag } = dossier;
      const { uiterlijk } = toets.verzoek;
      const kanaal = (await opslag.heeftInstemming(cliënt)) ? 'portaal' : 'post';
      await opslag.voegAanvulverzoekToe(melding, aanvraag.id, {
        ...toets.verzoek,
        kanaal,
        door: medewerker.id,
        op: tijdstip,
      });
      if (kanaal === 'portaal') {
        await opslag.voegAanvraagberichtToe({
          id: this.nieuwId(),
          persoon: cliënt,
          melding,
          soort: 'aanvulling gevraagd',
          inhoud: stelAanvulvraagOp(toets.verzoek, aanvraag),
          toegankelijkOp: tijdstip,
          reactieTot: uiterlijk,
        });
      }
      return { klaar: { aanvraag: aanvraag.id, melding, uiterlijk, kanaal } };
    });
  }

  /** De brief met de vraag, voor wie geen bericht in het portaal kreeg; zo vaak als nodig. */
  openBrief(medewerker: Medewerker, melding: string): Promise<Aanvulbrief> {
    const vandaag = dagInNederland(this.nu());
    return werkAanBeschikking(this.transacties, medewerker, melding, OPENEN, vandaag, async (opslag, dossier) => {
      const vast = nietMeerTeWijzigen(dossier);
      if (vast !== undefined) return { weigering: vast };
      const verzoek = dossier.aanvulling?.verzoek;
      if (verzoek === undefined || verzoek.kanaal !== 'post') {
        return { weigering: new StandVeranderd('niet in deze stand') };
      }
      const cliënt = await opslag.cliëntVan(melding);
      if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };
      const { zaaknummer, aanvraag } = dossier;
      return {
        klaar: { ...stelAanvulvraagOp(verzoek, aanvraag), zaaknummer, aan: naamVan(await opslag.wieIs(cliënt)) },
      };
    });
  }

  /**
   * Dat een gevraagd stuk er is, één keer per stuk, ook na de laatste dag. Het kan tot het besluit vaststaat, ook als het bij een ander ligt: dan vervalt de
   * aanbieding, want wie toetst of vaststelt zag het stuk niet.
   */
  legStukVast(
    medewerker: Medewerker,
    melding: string,
    invoer: {
      /** Het hoeveelste stuk uit de vraag: 1 is het eerste. */
      readonly stuk: number;
      readonly dag?: string | undefined;
      readonly weg?: string | undefined;
    },
  ): Promise<StukVastgelegd> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanBeschikking(this.transacties, medewerker, melding, VASTLEGGEN, vandaag, async (opslag, dossier) => {
      const vast = nietMeerTeWijzigen(dossier);
      if (vast !== undefined) return { weigering: vast };
      const { aanvulling } = dossier;
      if (aanvulling === undefined) return { weigering: new StandVeranderd('geen aanvulling gevraagd') };
      const toets = toetsOntvangst(invoer, aanvulling, vandaag);
      if (!toets.geldig) {
        return {
          weigering:
            toets.fout === 'stuk is er al' ? new StandVeranderd(toets.fout) : new BeschikkingGeweigerd(toets.fout),
        };
      }
      const { ontvangst } = toets;
      const { id: aanvraag } = dossier.aanvraag;
      await opslag.voegOntvangstToe(melding, aanvraag, { ...ontvangst, door: medewerker.id, op: tijdstip });
      const { stand } = standVanDeAanvulling(
        { verzoek: aanvulling.verzoek, ontvangen: [...aanvulling.ontvangen, ontvangst] },
        vandaag,
      );
      return { klaar: { aanvraag, melding, ontvangenOp: ontvangst.ontvangenOp, stand } };
    });
  }
}
