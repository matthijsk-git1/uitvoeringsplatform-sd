import type { Doel } from '../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import type { Jeugdbericht, Jeugdberichtsoort } from './jeugdbericht.js';
import type { Jeugdtransacties } from './jeugdopslag.js';
import {
  auditregelVanOuder,
  bekendKind,
  eisOuder,
  type KinderenToetsen,
  NietBeschikbaar,
  persoonMetBsn,
} from './kinderen-toetsen.js';

// R-043 De berichten van een ouder over een aanvraag jeugdhulp (docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-22).
// Bij elke opening beslist de bron opnieuw (R-039). Is de ouder niet meer bevoegd, dan staat het bericht niet in de lijst en
// geeft een oude link hetzelfde antwoord als een bericht dat niet bestaat (V-J15).

const DOEL: Doel = 'jeugd zaak volgen';
const OBJECTTYPE = 'jeugdbericht';

/** In de lijst staat geen inhoud, en niet over welk kind het gaat. */
export interface JeugdberichtInDeLijst {
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Jeugdberichtsoort;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

export const JEUGDBERICHT_IN_DE_LIJST_VELDEN = [
  'id',
  'aanvraag',
  'soort',
  'toegankelijkOp',
] as const satisfies readonly (keyof JeugdberichtInDeLijst)[];

/** Het bericht zoals het is ontstaan, zonder het interne ID van de ouder. */
export interface JeugdberichtVoorDeOuder extends JeugdberichtInDeLijst {
  readonly inhoud: Jeugdbericht['inhoud'];
}

const kort = ({ id, aanvraag, soort, toegankelijkOp }: Jeugdbericht): JeugdberichtInDeLijst => ({
  id,
  aanvraag,
  soort,
  toegankelijkOp,
});

export class Jeugdberichten {
  readonly domein = 'jeugd';

  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Bestaat dit bericht hier? Alleen om te weten welk domein antwoordt; geen raadpleging. */
  kent(gemeente: GemeenteId, id: string): Promise<boolean> {
    return this.transacties.binnen(gemeente, async (opslag) => (await opslag.bericht(id)) !== undefined);
  }

  /** De berichten over kinderen voor wie deze ouder nu mag handelen; een auditregel per bericht, ook als het wegvalt. */
  async lijst(ouder: Inwoner): Promise<JeugdberichtInDeLijst[]> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    const { gemeente } = ouder;
    const gevonden = await this.transacties.binnen(gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      const berichten = persoon === undefined ? [] : await opslag.berichtenVan(persoon);
      const kindVan = new Map<string, string>();
      for (const { aanvraag } of berichten) {
        const jeugdige = (await opslag.aanvraag(aanvraag))?.jeugdige;
        if (jeugdige !== undefined) kindVan.set(aanvraag, jeugdige);
      }
      const kinderen = [];
      for (const jeugdige of new Set(kindVan.values())) kinderen.push(await bekendKind(opslag, jeugdige, persoon));
      return { persoon, berichten, kindVan, kinderen };
    });
    if (gevonden.berichten.length === 0) return [];
    const getoetst = new Map(
      await Promise.all(
        gevonden.kinderen.map(
          async (kind) => [kind.persoon, await this.toets.voorKind(ouder, kind, tijdstip)] as const,
        ),
      ),
    );
    return this.transacties.binnen(gemeente, async (opslag) => {
      for (const [jeugdige, kind] of getoetst) {
        const wie = { ouder: gevonden.persoon, jeugdige };
        await this.toets.legVast(opslag, kind, wie, { aanvraag: null, handeling: 'raadplegen', tijdstip });
      }
      const zichtbaar: JeugdberichtInDeLijst[] = [];
      for (const bericht of gevonden.berichten) {
        const jeugdige = gevonden.kindVan.get(bericht.aanvraag);
        const mag = jeugdige !== undefined && getoetst.get(jeugdige)?.bevoegdheid.uitkomst === 'bevoegd';
        await opslag.schrijfAudit(
          auditregelVanOuder(ouder, gevonden.persoon, {
            handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
            object: { objecttype: OBJECTTYPE, objectId: bericht.id },
            doel: DOEL,
            namens: jeugdige,
          }),
        );
        if (mag) zichtbaar.push(kort(bericht));
      }
      return zichtbaar;
    });
  }

  async inzien(ouder: Inwoner, id: string): Promise<JeugdberichtVoorDeOuder> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    const bericht = await this.transacties.binnen(ouder.gemeente, (opslag) => opslag.bericht(id));
    // Zonder bericht is er geen aanvraag om op te toetsen: `voorAanvraag` geeft dan alleen wie de ouder is.
    const toegang = await this.toets.voorAanvraag(ouder, bericht?.aanvraag ?? '', tijdstip);
    const mag = bericht !== undefined && toegang.aanvraag !== undefined && bericht.persoon === toegang.persoon;
    await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      await toegang.legVast(opslag);
      await opslag.schrijfAudit(
        auditregelVanOuder(ouder, toegang.persoon, {
          handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
          object: { objecttype: OBJECTTYPE, objectId: id },
          doel: DOEL,
          namens: toegang.jeugdige,
        }),
      );
    });
    if (!mag) throw new NietBeschikbaar();
    return { ...kort(bericht), inhoud: bericht.inhoud };
  }
}
