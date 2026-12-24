import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp } from '../../personen/application/brp.js';
import { KOPPELDOEL, koppelOpBsn, koppelregel, SYSTEEMACTOR } from '../../personen/application/koppel-op-bsn.js';
import { beslisKoppeling, type Bsn, type GegevensZonderBsn } from '../../personen/domain/koppelen.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Betrokkenheidsrol, Zaakopslag } from './zaakopslag.js';

// R-006 Koppelen van een persoon aan een melding (docs/context/wmo-melding/regels.md); ADR-0024 P4, ADR-0025. Met een BSN
// koppelt de module personen, voor elk domein hetzelfde (ADR-0042); zonder BSN staat hier, met een taak bij een mogelijke
// dubbel. Welke rol de persoon in de melding heeft, legt dit bestand vast.

/** Wat voor een persoon is ontvangen. Een BSN uit DigiD, of opgegeven door een melder namens (invoer). */
export type Ontvangen =
  | { readonly soort: 'bsn'; readonly bsn: Bsn; readonly herkomst: 'digid' | 'invoer' }
  | { readonly soort: 'zonder bsn'; readonly gegevens: GegevensZonderBsn };

export interface Koppeling {
  readonly persoon: string;
  readonly nieuw: boolean;
}

export class PersoonKoppelen {
  constructor(
    private readonly brp: Brp,
    private readonly nieuwId: () => string,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(SYSTEEMACTOR, KOPPELDOEL);
  }

  /** Koppelt binnen een lopende transactie een persoon met deze rol aan de melding. */
  async koppel(
    gemeente: GemeenteId,
    opslag: Zaakopslag,
    melding: string,
    rol: Betrokkenheidsrol,
    ontvangen: Ontvangen,
  ): Promise<Koppeling> {
    if (ontvangen.soort === 'bsn') {
      const { persoon, nieuw, grond, koppelherkomst } = await koppelOpBsn(
        { brp: this.brp, nieuwId: this.nieuwId },
        gemeente,
        opslag,
        ontvangen,
      );
      await opslag.voegBetrokkenheidToe({ melding, persoon, rol, koppelgrond: grond, koppelherkomst });
      return { persoon, nieuw };
    }

    const { gegevens } = ontvangen;
    const beslissing = beslisKoppeling(
      ontvangen,
      await opslag.personen.metAchternaamEnGeboortedatum(gegevens.achternaam, gegevens.geboortedatum),
    );
    const persoon = this.nieuwId();
    const invoer = this.nieuwId();
    await opslag.personen.voegHerkomstToe(invoer, 'invoer');
    await opslag.personen.voegToe({
      id: persoon,
      bsn: null,
      bsnHerkomst: null,
      voornamen: gegevens.voornamen,
      achternaam: gegevens.achternaam,
      geboortedatum: gegevens.geboortedatum,
      huisnummer: gegevens.huisnummer,
      postcode: gegevens.postcode,
      straat: null,
      woonplaats: null,
      gegevensHerkomst: invoer,
    });
    await opslag.schrijfAudit(koppelregel('persoon aanmaken', persoon));
    await opslag.voegBetrokkenheidToe({ melding, persoon, rol, koppelgrond: beslissing.grond, koppelherkomst: invoer });
    await opslag.schrijfAudit(koppelregel('koppelen', persoon));
    // Een mogelijke dubbel wordt een taak, nooit een koppeling (Q5). [Q] V7: of een taak een auditregel krijgt.
    const kandidaten = beslissing.uitkomst === 'nieuwe persoon zonder BSN' ? beslissing.mogelijkeDubbels : [];
    for (const kandidaat of kandidaten) {
      await opslag.voegTaakToe({ id: this.nieuwId(), soort: 'mogelijke dubbele persoon', melding, persoon, kandidaat });
    }
    return { persoon, nieuw: true };
  }
}
