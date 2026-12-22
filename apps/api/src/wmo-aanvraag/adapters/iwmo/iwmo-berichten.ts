import { OngeldigBericht } from '../../../berichtenverkeer/application/berichtenformaat.js';
import type { Retourbericht } from '../../../berichtenverkeer/domain/retourbericht.js';
import type { Berichtenformaat } from '../../application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../../domain/toewijzingsbericht.js';
import { schrijfWmo301 } from './wmo301.js';
import { type Retour, leesWmo302, schrijfWmo302 } from './wmo302.js';
import { OngeldigTeken } from './xml.js';
import type { IwmoXsd } from './xsd.js';

/**
 * Het berichtformaat van de keten als iWmo 3.2 (ADR-0039): een WMO301 maken en een WMO302 lezen, elk getoetst tegen
 * de XSD. Geen bericht verlaat deze adapter zonder die toets.
 */
export class IwmoBerichten implements Berichtenformaat {
  constructor(private readonly xsd: IwmoXsd) {}

  maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
    return this.getoetst('toewijzingsbericht', 'WMO301', () => schrijfWmo301(bericht, this.xsd.versies.WMO301));
  }

  leesRetourbericht(inhoud: string): Retourbericht {
    const uitkomst = this.xsd.metGeldigDocument('WMO302', inhoud, leesWmo302);
    if (!uitkomst.geldig) throw new OngeldigBericht('retourbericht', uitkomst.fouten);
    return uitkomst.uitkomst;
  }

  /** Voor de nagebootste keten (ADR-0038): het retourbericht op een heenbericht, ook getoetst. */
  maakRetourbericht(retour: Retour): string {
    return this.getoetst('retourbericht', 'WMO302', () =>
      schrijfWmo302(retour, { heen: this.xsd.versies.WMO301, retour: this.xsd.versies.WMO302 }),
    );
  }

  private getoetst(
    soort: 'toewijzingsbericht' | 'retourbericht',
    xsd: 'WMO301' | 'WMO302',
    schrijf: () => string,
  ): string {
    let xml: string;
    try {
      xml = schrijf();
    } catch (e) {
      if (e instanceof OngeldigTeken)
        throw new OngeldigBericht(soort, [{ element: e.element, fout: 'een teken dat XML niet toelaat' }]);
      throw e;
    }
    const uitkomst = this.xsd.metGeldigDocument(xsd, xml, () => xml);
    if (!uitkomst.geldig) throw new OngeldigBericht(soort, uitkomst.fouten);
    return uitkomst.uitkomst;
  }
}
