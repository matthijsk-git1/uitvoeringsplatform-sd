import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Doorstuurinvoer, type Doorsturing, toetsDoorsturing } from '../../zaakeinde/domain/doorsturen.js';
import type { Bekendmakingskanaal } from '../domain/besluit.js';
import { bevestigJeugddoorsturing, redenNietDoorsturen } from '../domain/zaakeinde.js';
import { leesBesluit, redenNietMeerTeWijzigen } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanAanvraagVanOuder } from './eigen-aanvraag.js';
import { type Toets, vraagGezag } from './gezag-vragen.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { kanaalNaToets, overDeAanvraag } from './werk-aan-zaakeinde.js';

// R-095 Een aanvraag jeugdhulp doorsturen (docs/context/jeugd/regels.md; ADR-0055). De consulent legt vast dat hij haar doorstuurde (B-007 art. 2:3
// lid 1); het sturen zelf gebeurt buiten het systeem. De volgorde is die van intrekken (R-049): eerst toetsen wat zonder de bron kan, dan het gezag
// vragen buiten een transactie, en daarna in één transactie onder de lock nog een keer alles, de doorsturing, het bericht en het sluiten van het
// dossier. Anders dan bij intrekken houdt een ouder die niet bevoegd is het niet tegen: de gemeente stuurt dan door en laat niets weten.

const DOORSTUREN = 'doorsturen';

export interface JeugdaanvraagDoorgestuurd {
  readonly id: string;
  readonly doorgestuurdOp: string;
  /** Hoe de ouder het hoort; null als er niets uitgaat. */
  readonly kanaal: Bekendmakingskanaal | null;
}

/** Vaste velden van het antwoord; een test bewaakt ze. */
export const JEUGDAANVRAAG_DOORGESTUURD_VELDEN = [
  'id',
  'doorgestuurdOp',
  'kanaal',
] as const satisfies readonly (keyof JeugdaanvraagDoorgestuurd)[];

export class JeugdaanvraagDoorsturen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer, en niet terug te draaien. 409 als er een besluit is aangeboden of de zaak al eindigde; 422 op de invoer en de woonplaats. */
  async stuurDoor(consulent: Jeugdmedewerker, id: string, invoer: Doorstuurinvoer): Promise<JeugdaanvraagDoorgestuurd> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);

    const kan: Toets<Doorsturing> = async (opslag, aanvraag) => {
      const { stand } = await leesBesluit(opslag, aanvraag, vandaag);
      const vast = stand === 'wacht op vaststellen' ? 'besluit aangeboden' : redenNietMeerTeWijzigen(stand);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      const toets = toetsDoorsturing(invoer, { ontvangenOp: aanvraag.datumVanOntvangst, vandaag });
      if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      const reden = redenNietDoorsturen(toets.doorsturing.soort, (await opslag.laatsteWoonplaats(id))?.uitkomst);
      return reden === null ? { klaar: toets.doorsturing } : { weigering: new JeugdinvoerGeweigerd(reden) };
    };
    const aanvrager = await vraagGezag(
      this.transacties,
      this.toets,
      consulent,
      id,
      { handeling: DOORSTUREN, tijdstip },
      kan,
    );

    return werkAanAanvraagVanOuder(this.transacties, consulent, id, DOORSTUREN, async (opslag, aanvraag) => {
      const mag = await kan(opslag, aanvraag);
      if ('weigering' in mag) return mag;
      const doorsturing = mag.klaar;
      const over = await overDeAanvraag(opslag, aanvraag, vandaag);
      const gehoord = await kanaalNaToets(opslag, aanvraag, aanvrager, over.zaak);
      if ('weigering' in gehoord) return gehoord;
      const { kanaal } = gehoord;

      await opslag.voegDoorsturingToe(id, { ...doorsturing, kanaal, door: consulent.id, op: tijdstip });
      if (kanaal === 'portaal') {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          persoon: aanvraag.aanvrager,
          soort: 'doorgestuurd',
          inhoud: bevestigJeugddoorsturing(doorsturing, over, vandaag),
          toegankelijkOp: tijdstip,
        });
      }
      // Zonder besluit is er geen toewijzing, en dus ook geen antwoord van een aanbieder.
      await opslag.voegSluitingToe({ aanvraag: id, actor: consulent.id, tijdstip, retourenGezien: 0 });
      return { klaar: { id, doorgestuurdOp: doorsturing.doorgestuurdOp, kanaal } };
    });
  }
}
