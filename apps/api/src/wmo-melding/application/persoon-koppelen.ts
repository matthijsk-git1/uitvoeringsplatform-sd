import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp } from '../../personen/application/brp.js';
import { beslisKoppeling, type Bsn, type GegevensZonderBsn } from '../../personen/domain/koppelen.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Herkomstsoort } from '../../personen/application/personenopslag.js';
import type { Betrokkenheidsrol, Zaakopslag } from './zaakopslag.js';

// R-006 Koppelen van een persoon (docs/context/wmo-melding/regels.md); ADR-0024 P4, ADR-0025.
// De systeemactor koppelt, zonder gebruikerstoken (besluit K1). Auditregels met objecttype
// `persoon` (K3, K4); het BSN komt nooit in een auditregel, URL of log.

/** De vaste systeemactor (ADR-0025, 4): alleen `persoon koppelen`. */
export const SYSTEEMACTOR = { id: 'koppelen', rollen: ['systeem'] } as const;

const DOEL: Doel = 'persoon koppelen';

/** Wat voor een persoon is ontvangen. Een BSN uit DigiD, of opgegeven door een melder namens (invoer). */
export type Ontvangen =
  | { readonly soort: 'bsn'; readonly bsn: Bsn; readonly herkomst: 'digid' | 'invoer' }
  | { readonly soort: 'zonder bsn'; readonly gegevens: GegevensZonderBsn };

export interface Koppeling {
  readonly persoon: string;
  readonly nieuw: boolean;
}

/** Een opgegeven BSN dat de BRP niet kent: niet gebruiken alsof het geverifieerd is (RG10). [Q] Verdere route open. */
export class BsnNietBevestigd extends Error {
  constructor() {
    super('Het opgegeven BSN is niet bevestigd door de BRP');
    this.name = 'BsnNietBevestigd';
  }
}

export class PersoonKoppelen {
  constructor(
    private readonly brp: Brp,
    private readonly nieuwId: () => string,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(SYSTEEMACTOR, DOEL);
  }

  /** Koppelt binnen een lopende transactie een persoon met deze rol aan de melding. */
  async koppel(
    gemeente: GemeenteId,
    opslag: Zaakopslag,
    melding: string,
    rol: Betrokkenheidsrol,
    ontvangen: Ontvangen,
  ): Promise<Koppeling> {
    const audit = (handeling: string, persoon: string): AuditRegel => ({
      actor: SYSTEEMACTOR.id,
      actortype: 'systeem',
      handeling,
      objecttype: 'persoon',
      objectId: persoon,
      doel: DOEL,
    });
    const herkomst = async (soort: Herkomstsoort): Promise<string> => {
      const id = this.nieuwId();
      await opslag.personen.voegHerkomstToe(id, soort);
      return id;
    };

    if (ontvangen.soort === 'bsn') {
      const beslissing = beslisKoppeling(ontvangen, await opslag.personen.metBsn(ontvangen.bsn));
      if (beslissing.uitkomst === 'bestaande persoon') {
        const koppelherkomst = await herkomst(ontvangen.herkomst);
        await opslag.voegBetrokkenheidToe({
          melding,
          persoon: beslissing.persoon,
          rol,
          koppelgrond: beslissing.grond,
          koppelherkomst,
        });
        await opslag.schrijfAudit(audit('koppelen', beslissing.persoon));
        return { persoon: beslissing.persoon, nieuw: false };
      }

      const gegevens = await this.brp.bevraag(gemeente, ontvangen.bsn);
      if (gegevens === undefined) {
        // Een BSN uit DigiD dat de BRP niet kent, is een fout in de koppeling met de bronnen.
        if (ontvangen.herkomst === 'invoer') throw new BsnNietBevestigd();
        throw new Error('BSN uit DigiD onbekend bij de BRP');
      }
      const persoon = this.nieuwId();
      const koppelherkomst = await herkomst(ontvangen.herkomst);
      const brpHerkomst = await herkomst('brp');
      await opslag.schrijfAudit(audit('raadplegen', persoon));
      await opslag.personen.voegToe({
        id: persoon,
        bsn: ontvangen.bsn,
        // Opgegeven door een melder namens en bevestigd door de BRP: de BRP is de herkomst (P4).
        bsnHerkomst: ontvangen.herkomst === 'digid' ? koppelherkomst : brpHerkomst,
        // Veld voor veld: wat een adapter verder meegeeft, komt niet in de persoon.
        voornamen: gegevens.voornamen,
        achternaam: gegevens.achternaam,
        geboortedatum: gegevens.geboortedatum,
        straat: gegevens.straat,
        huisnummer: gegevens.huisnummer,
        postcode: gegevens.postcode,
        woonplaats: gegevens.woonplaats,
        gegevensHerkomst: brpHerkomst,
      });
      await opslag.schrijfAudit(audit('persoon aanmaken', persoon));
      await opslag.voegBetrokkenheidToe({ melding, persoon, rol, koppelgrond: beslissing.grond, koppelherkomst });
      await opslag.schrijfAudit(audit('koppelen', persoon));
      return { persoon, nieuw: true };
    }

    const { gegevens } = ontvangen;
    const beslissing = beslisKoppeling(
      ontvangen,
      await opslag.personen.metAchternaamEnGeboortedatum(gegevens.achternaam, gegevens.geboortedatum),
    );
    const persoon = this.nieuwId();
    const invoer = await herkomst('invoer');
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
    await opslag.schrijfAudit(audit('persoon aanmaken', persoon));
    await opslag.voegBetrokkenheidToe({ melding, persoon, rol, koppelgrond: beslissing.grond, koppelherkomst: invoer });
    await opslag.schrijfAudit(audit('koppelen', persoon));
    // Een mogelijke dubbel wordt een taak, nooit een koppeling (Q5). [Q] V7: of een taak een auditregel krijgt.
    const kandidaten = beslissing.uitkomst === 'nieuwe persoon zonder BSN' ? beslissing.mogelijkeDubbels : [];
    for (const kandidaat of kandidaten) {
      await opslag.voegTaakToe({ id: this.nieuwId(), soort: 'mogelijke dubbele persoon', melding, persoon, kandidaat });
    }
    return { persoon, nieuw: true };
  }
}
