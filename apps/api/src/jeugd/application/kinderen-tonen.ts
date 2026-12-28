import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import type { Jeugdtransacties } from './jeugdopslag.js';
import { auditregelVanOuder, eisOuder, type KinderenToetsen, persoonMetBsn } from './kinderen-toetsen.js';
import type { Kindsleutels } from './kindsleutels.js';

// R-037 De kinderen voor wie deze ouder nu mag aanvragen (docs/context/jeugd/regels.md). Alleen voornaam, leeftijd en een
// sleutel. Zwijgt de bron, dan een lege lijst: hetzelfde als geen kinderen (JG-I1).
// Per opvraging één auditregel met de ouder als object: de bron is dan bevraagd over het gezin. Voor elk kind dat al in de
// administratie staat, komt er een regel met `namens` bij, en de vaststelling (R-039).

const DOEL: Doel = 'jeugd zaak volgen';

export interface KindVoorDeOuder {
  readonly sleutel: string;
  readonly voornaam: string;
  readonly leeftijd: number;
}

export const KIND_VELDEN = ['sleutel', 'voornaam', 'leeftijd'] as const satisfies readonly (keyof KindVoorDeOuder)[];

export class KinderenTonen {
  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly sleutels: Kindsleutels,
    private readonly nu: () => string,
  ) {}

  async toon(ouder: Inwoner): Promise<KindVoorDeOuder[]> {
    eisOuder(ouder, DOEL);
    const { gemeente } = ouder;
    const tijdstip = this.nu();
    const kinderen = await this.toets.alleKinderen(ouder, tijdstip);

    await this.transacties.binnen(gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      await opslag.schrijfAudit(auditregelVanOuder(ouder, persoon, { handeling: 'kinderen raadplegen', doel: DOEL }));
      for (const kind of kinderen) {
        const jeugdige = await persoonMetBsn(opslag, kind.bsn);
        if (jeugdige === undefined) continue;
        const getoond = kind.bevoegdheid.uitkomst === 'bevoegd' && kind.gegevens !== undefined;
        await this.toets.legVast(
          opslag,
          kind,
          { ouder: persoon, jeugdige },
          { aanvraag: null, handeling: 'kinderen tonen', tijdstip },
        );
        await opslag.schrijfAudit(
          auditregelVanOuder(ouder, persoon, {
            handeling: getoond ? 'raadplegen' : 'raadplegen geweigerd',
            object: { objecttype: 'persoon', objectId: jeugdige },
            doel: DOEL,
            namens: jeugdige,
          }),
        );
      }
    });

    return kinderen.flatMap(({ bsn, bevoegdheid, gegevens }) =>
      bevoegdheid.uitkomst !== 'bevoegd' || gegevens === undefined
        ? []
        : [
            {
              sleutel: this.sleutels.sleutel(gemeente, ouder.bsn, bsn),
              voornaam: gegevens.voornamen,
              leeftijd: leeftijdOp(kalenderdatum(gegevens.geboortedatum), dagInNederland(tijdstip)),
            },
          ],
    );
  }
}
