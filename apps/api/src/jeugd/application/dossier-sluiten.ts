import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Dossierpunt } from '../domain/dossier.js';
import { JeugdstandPastNiet, werkAanEigenAanvraag } from './eigen-aanvraag.js';
import { aantalRetouren } from './jeugddossier.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { zaakdeelVan } from './jeugdzaken-behandelen.js';

// R-046 De jeugdconsulent sluit het dossier (docs/context/jeugd/regels.md): een eigen handeling, die pas kan als er niets meer openstaat.
// Opnieuw openen bestaat niet [P].

/** Er staat nog iets open: 409 met precies wat (V-J20). */
export class DossierNietTeSluiten extends JeugdstandPastNiet {
  constructor(readonly openstaand: readonly Dossierpunt[]) {
    super('er staat nog iets open');
    this.name = 'DossierNietTeSluiten';
  }
}

export class DossierSluiten {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  sluit(consulent: Jeugdmedewerker, id: string): Promise<{ readonly id: string; readonly stand: 'gesloten' }> {
    return werkAanEigenAanvraag(this.transacties, consulent, id, 'dossier sluiten', async (opslag, aanvraag) => {
      const tijdstip = this.nu();
      // Eerst tellen, dan toetsen: komt er daartussen een antwoord binnen, dan is dat een taak te veel en nooit een te weinig.
      const retourenGezien = aantalRetouren(await opslag.aanbiedertoewijzing(id));
      const { openstaand } = (await zaakdeelVan(opslag, aanvraag, dagInNederland(tijdstip))).dossier;
      if (openstaand.length > 0) return { weigering: new DossierNietTeSluiten(openstaand) };
      await opslag.voegSluitingToe({ aanvraag: id, actor: consulent.id, tijdstip, retourenGezien });
      return { klaar: { id, stand: 'gesloten' as const } };
    });
  }
}
