import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import type { GevondenSporen, Raadplegingenbron } from '../../raadplegingen/application/raadplegingen-bekijken.js';
import type { Jeugdtransacties } from './jeugdopslag.js';
import { auditregelVanOuder, bekendKind, eisOuder, type KinderenToetsen, persoonMetBsn } from './kinderen-toetsen.js';

// De bron van Jeugd voor "Wie zag mijn gegevens" (R-037 en R-039 in docs/context/jeugd/regels.md; R-024 van wmo-melding; ADR-0036 en ADR-0043). Een
// ouder ziet alleen de regels bij de aanvragen die hij zelf deed, en alleen zolang de bron nu zegt dat hij bevoegd is: een verse toets per kind, buiten een
// transactie. Mag het niet of zwijgt de bron, dan ontbreken de regels zonder fout, want een fout zou iets over het gezag zeggen. De reden staat in de audit.

const DOEL: Doel = 'jeugd zaak volgen';

export class Jeugdraadplegingen implements Raadplegingenbron {
  readonly domein = 'jeugd';

  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly nu: () => string,
  ) {}

  async lees(ouder: Inwoner): Promise<GevondenSporen | undefined> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    // De eigen persoon opzoeken om te weten wiens regels het zijn, is geen raadpleging (ADR-0025).
    const gevonden = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      if (persoon === undefined) return undefined;
      const aanvragen = await opslag.aanvragenVan(persoon);
      const kinderen = [];
      for (const kind of new Set(aanvragen.map((a) => a.jeugdige))) {
        kinderen.push(await bekendKind(opslag, kind, persoon));
      }
      return { persoon, aanvragen, kinderen };
    });
    if (gevonden === undefined) return undefined;
    const { persoon, aanvragen, kinderen } = gevonden;
    if (aanvragen.length === 0) return { persoon, sporen: [] };
    const getoetst = await Promise.all(
      kinderen.map(async (kind) => ({ kind, uitkomst: await this.toets.voorKind(ouder, kind, tijdstip) })),
    );

    return this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const voornamen = new Map<string, string>();
      for (const { kind, uitkomst } of getoetst) {
        const jeugdige = kind.persoon;
        await this.toets.legVast(
          opslag,
          uitkomst,
          { ouder: persoon, jeugdige },
          { aanvraag: null, handeling: 'raadplegen', tijdstip },
        );
        const mag = uitkomst.bevoegdheid.uitkomst === 'bevoegd';
        await opslag.schrijfAudit(
          auditregelVanOuder(ouder, persoon, {
            handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
            object: { objecttype: 'jeugdraadplegingen', objectId: persoon },
            doel: DOEL,
            namens: jeugdige,
          }),
        );
        if (mag) voornamen.set(jeugdige, (await opslag.personen.voornamenVan(jeugdige)) ?? '');
      }
      const zichtbaar = new Map(
        aanvragen.flatMap(({ id, jeugdige, datumVanOntvangst: datum }) => {
          const voornaam = voornamen.get(jeugdige);
          return voornaam === undefined ? [] : [[id, { id, datum, voornaam }] as const];
        }),
      );
      const sporen = zichtbaar.size === 0 ? [] : await opslag.sporenBij([...zichtbaar.keys()]);
      return {
        persoon,
        sporen: sporen.flatMap(({ aanvraag, ...spoor }) => {
          const jeugdaanvraag = zichtbaar.get(aanvraag);
          return jeugdaanvraag === undefined ? [] : [{ ...spoor, melding: null, rolInZaak: null, jeugdaanvraag }];
        }),
      };
    });
  }
}
