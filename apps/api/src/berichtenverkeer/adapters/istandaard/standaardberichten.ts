import { OngeldigBericht, type Retourlezer } from '../../application/berichtenformaat.js';
import type { Retourbericht } from '../../domain/retourbericht.js';
import type { Toewijzingsbericht } from '../../domain/toewijzingsbericht.js';
import { type Berichtheader, leesHeader, schrijfToewijzing } from './bericht-301.js';
import { leesRetour, type Retour, schrijfRetour } from './bericht-302.js';
import { OngeldigTeken } from './xml.js';
import type { BerichtenXsd } from './xsd.js';

/**
 * Het berichtformaat van de keten als iStandaard (ADR-0039; ADR-0044): een toewijzingsbericht maken en een retourbericht
 * lezen, elk getoetst tegen de XSD. Geen bericht verlaat deze adapter zonder die toets.
 */
export class Standaardberichten<S extends string = string> implements Retourlezer {
  constructor(protected readonly xsd: BerichtenXsd<S>) {}

  maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
    const { standaard } = this.xsd;
    return this.getoetst('toewijzingsbericht', standaard.heen, () =>
      schrijfToewijzing(standaard, bericht, this.xsd.versies[standaard.heen]),
    );
  }

  leesRetourbericht(inhoud: string): Retourbericht {
    const { standaard } = this.xsd;
    const uitkomst = this.xsd.metGeldigDocument(standaard.retour, inhoud, (xml) => leesRetour(standaard, xml));
    if (!uitkomst.geldig) throw new OngeldigBericht('retourbericht', uitkomst.fouten);
    return uitkomst.uitkomst;
  }

  /** Voor de nagebootste keten (ADR-0038): het retourbericht op een heenbericht, ook getoetst. */
  maakRetourbericht(retour: Retour): string {
    const { heen, retour: terug } = this.xsd.standaard;
    return this.schrijfAntwoord(heen, terug, retour);
  }

  /** Een retourbericht van de soort `terug` op een bericht van de soort `heen`, getoetst. */
  protected schrijfAntwoord(heen: S, terug: S, retour: Retour): string {
    const { standaard, versies } = this.xsd;
    return this.getoetst('retourbericht', terug, () =>
      schrijfRetour(standaard, terug, retour, { heen: versies[heen], retour: versies[terug] }),
    );
  }

  /** Voor de nagebootste keten: is dit een geldig bericht dat de gemeente mag aanbieden? */
  neemtAan(inhoud: string): boolean {
    return this.headerVanToewijzing(inhoud) !== undefined;
  }

  /** Voor de nagebootste keten: de header van een geldig toewijzingsbericht, of undefined als het niet geldig is. */
  headerVanToewijzing(inhoud: string): Berichtheader | undefined {
    const { standaard } = this.xsd;
    const gelezen = this.xsd.metGeldigDocument(standaard.heen, inhoud, (xml) =>
      leesHeader(standaard, standaard.heen, xml),
    );
    return gelezen.geldig ? gelezen.uitkomst : undefined;
  }

  protected getoetst(wat: OngeldigBericht['soort'], soort: S, schrijf: () => string): string {
    let xml: string;
    try {
      xml = schrijf();
    } catch (e) {
      if (e instanceof OngeldigTeken)
        throw new OngeldigBericht(wat, [{ element: e.element, fout: 'een teken dat XML niet toelaat' }]);
      throw e;
    }
    const uitkomst = this.xsd.metGeldigDocument(soort, xml, () => xml);
    if (!uitkomst.geldig) throw new OngeldigBericht(wat, uitkomst.fouten);
    return uitkomst.uitkomst;
  }
}
