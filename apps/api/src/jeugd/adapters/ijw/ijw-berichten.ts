import type { Retour } from '../../../berichtenverkeer/adapters/istandaard/bericht-302.js';
import { Standaardberichten } from '../../../berichtenverkeer/adapters/istandaard/standaardberichten.js';
import { OngeldigBericht } from '../../../berichtenverkeer/application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../../../berichtenverkeer/domain/toewijzingsbericht.js';
import type { Berichtkenmerk, Verzoekbericht } from '../../domain/verzoek.js';
import { leesKenmerk, leesVerzoek, schrijfVerzoek, type VerzoekVanAanbieder } from './verzoek-315.js';
import type { Berichtsoort } from './xsd.js';

/**
 * Het berichtformaat van de keten als iJw 3.2 (ADR-0044): een JW301 maken en een JW302 lezen; en een JW315 van een aanbieder lezen en met
 * een JW316 beantwoorden (ADR-0058). De XSD laat een toewijzing zonder gezagsdrager toe, terwijl B-061 OP002 hem vraagt, behalve als de
 * aanbieder hem al kent (OP002x1); daarom toetst deze adapter dat zelf (R-044, R-114). Een contactgegeven zit in het type van de relatie.
 */
export class IjwBerichten extends Standaardberichten<Berichtsoort> {
  override maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
    if (!bericht.relaties?.length && bericht.gezagsdragerBekend !== true) {
      throw new OngeldigBericht('toewijzingsbericht', [{ element: 'Relatie', fout: 'mist de gezagsdrager' }]);
    }
    return super.maakToewijzingsbericht(bericht);
  }

  /** Null als het geen geldige JW315 is. */
  leesVerzoekbericht(inhoud: string): Verzoekbericht | null {
    const gelezen = this.xsd.metGeldigDocument('JW315', inhoud, (xml) => {
      try {
        return leesVerzoek(this.xsd.standaard, xml);
      } catch {
        // Een datum van vóór het jaar 1 of na het jaar 9999: de XSD laat haar toe, de kalender niet.
        return null;
      }
    });
    return gelezen.geldig ? gelezen.uitkomst : null;
  }

  /** Van wie een bericht is, ook als het verder niet klopt; undefined als dat niet te lezen is. */
  kenmerkVan(inhoud: string): Berichtkenmerk | undefined {
    const gelezen = this.xsd.metDocument(inhoud, (xml) => leesKenmerk(this.xsd.standaard, xml));
    return gelezen.geldig ? gelezen.uitkomst : undefined;
  }

  /** De JW316 op een JW315, getoetst; zonder codes is het verzoek in goede orde ontvangen. */
  maakAntwoordOpVerzoek(retour: Retour): string {
    return this.schrijfAntwoord('JW315', 'JW316', retour);
  }

  /** Voor de nagebootste aanbieder: een JW315, getoetst. */
  maakVerzoekbericht(verzoek: VerzoekVanAanbieder): string {
    return this.getoetst('verzoek', 'JW315', () => schrijfVerzoek(this.xsd.standaard, verzoek, this.xsd.versies.JW315));
  }

  /** De gemeente stuurt ook het antwoord op een verzoek. */
  override neemtAan(inhoud: string): boolean {
    return super.neemtAan(inhoud) || this.xsd.metGeldigDocument('JW316', inhoud, () => true).geldig;
  }
}
