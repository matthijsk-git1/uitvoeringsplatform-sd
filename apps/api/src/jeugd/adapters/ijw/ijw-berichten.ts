import { Standaardberichten } from '../../../berichtenverkeer/adapters/istandaard/standaardberichten.js';
import { OngeldigBericht } from '../../../berichtenverkeer/application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../../../berichtenverkeer/domain/toewijzingsbericht.js';
import type { Berichtsoort } from './xsd.js';

/**
 * Het berichtformaat van de keten als iJw 3.2 (ADR-0044): een JW301 maken en een JW302 lezen. De XSD laat een toewijzing zonder
 * gezagsdrager toe, terwijl B-061 OP002 hem vraagt; daarom toetst deze adapter dat zelf (R-044). Een contactgegeven zit in het
 * type van de relatie.
 */
export class IjwBerichten extends Standaardberichten<Berichtsoort> {
  override maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
    if (!bericht.relaties?.length) {
      throw new OngeldigBericht('toewijzingsbericht', [{ element: 'Relatie', fout: 'mist de gezagsdrager' }]);
    }
    return super.maakToewijzingsbericht(bericht);
  }
}
