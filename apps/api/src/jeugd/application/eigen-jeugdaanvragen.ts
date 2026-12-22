import type { Doel } from '../../autorisatie/domain/doel.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import { ACUTE_NOOD, VERTROUWENSPERSOON } from '../domain/ontvangstbevestiging.js';
import { JEUGDVOORZIENINGEN } from '../domain/voorziening.js';
import type { Jeugdaanvraag, Jeugdtransacties } from './jeugdopslag.js';
import {
  auditregelVanOuder,
  bekendKind,
  eisOuder,
  type KinderenToetsen,
  NietBeschikbaar,
  persoonMetBsn,
} from './kinderen-toetsen.js';

// R-037 tot en met R-039 De eigen aanvragen jeugdhulp van een ouder (docs/context/jeugd/regels.md). [P] In deze stap ziet
// alleen de aanvrager de aanvraag, en alleen zolang de bron nu zegt dat hij bevoegd is; wat de andere ouder met gezag ziet,
// komt bij R-040 in stap J5. Elke weigering is hetzelfde antwoord als een nummer dat niet bestaat, met een auditregel.

const DOEL: Doel = 'jeugd zaak volgen';
const OBJECTTYPE = 'jeugdaanvraag';

/** Een aanvraag in de lijst. */
export interface EigenJeugdaanvraag {
  readonly id: string;
  readonly voornaam: string;
  readonly voorziening: string;
  /** JJJJ-MM-DD */
  readonly datumVanOntvangst: string;
  readonly beslissing: { readonly einddatum: Kalenderdatum | null; readonly uitleg: string };
}

/** Een aanvraag met wat de ouder zelf schreef. */
export interface EigenJeugdaanvraagDetail extends EigenJeugdaanvraag {
  readonly hulpvraag: string;
  readonly instemmingPortaal: boolean;
  readonly vertrouwenspersoon: { readonly uitleg: string };
  readonly acuteNood: { readonly uitleg: string };
}

export const EIGEN_JEUGDAANVRAAG_VELDEN = [
  'id',
  'voornaam',
  'voorziening',
  'datumVanOntvangst',
  'beslissing',
  'hulpvraag',
  'instemmingPortaal',
  'vertrouwenspersoon',
  'acuteNood',
] as const satisfies readonly (keyof EigenJeugdaanvraagDetail)[];

const ONBEKENDE_TERMIJN = 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.';

function kort(aanvraag: Jeugdaanvraag, voornaam: string): EigenJeugdaanvraag {
  return {
    id: aanvraag.id,
    voornaam,
    voorziening: JEUGDVOORZIENINGEN.find((v) => v.id === aanvraag.voorziening)?.naam ?? aanvraag.voorziening,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    beslissing: binnenDeTabel(
      () => {
        const { einddatum, uitleg } = bepaalBeslistermijn(aanvraag.datumVanOntvangst);
        return { einddatum, uitleg };
      },
      () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN }),
    ),
  };
}

export class EigenJeugdaanvragen {
  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly nu: () => string,
  ) {}

  /** De aanvragen die deze ouder deed, voor zover hij nu bevoegd is. Een auditregel per aanvraag, ook als ze wegvalt. */
  async bekijk(ouder: Inwoner): Promise<EigenJeugdaanvraag[]> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    const gevonden = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      const aanvragen = persoon === undefined ? [] : await opslag.aanvragenVan(persoon);
      const kinderen = [];
      for (const kind of new Set(aanvragen.map((a) => a.jeugdige))) kinderen.push(await bekendKind(opslag, kind));
      return { persoon, aanvragen, kinderen };
    });
    if (gevonden.aanvragen.length === 0) return [];
    const getoetst = new Map(
      await Promise.all(
        gevonden.kinderen.map(
          async (kind) => [kind.persoon, await this.toets.voorKind(ouder, kind, tijdstip)] as const,
        ),
      ),
    );

    return this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const zichtbaar: EigenJeugdaanvraag[] = [];
      for (const [jeugdige, kind] of getoetst) {
        await this.toets.legVast(
          opslag,
          kind,
          { ouder: gevonden.persoon, jeugdige },
          { aanvraag: null, handeling: 'raadplegen', tijdstip },
        );
      }
      for (const aanvraag of gevonden.aanvragen) {
        const mag = getoetst.get(aanvraag.jeugdige)?.bevoegdheid.uitkomst === 'bevoegd';
        await opslag.schrijfAudit(
          auditregelVanOuder(ouder, gevonden.persoon, {
            handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
            object: { objecttype: OBJECTTYPE, objectId: aanvraag.id },
            doel: DOEL,
            namens: aanvraag.jeugdige,
          }),
        );
        if (mag) zichtbaar.push(kort(aanvraag, (await opslag.personen.voornamenVan(aanvraag.jeugdige)) ?? ''));
      }
      return zichtbaar;
    });
  }

  async inzien(ouder: Inwoner, id: string): Promise<EigenJeugdaanvraagDetail> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    const { persoon, aanvraag, kind } = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const gevonden = await opslag.aanvraag(id);
      return {
        persoon: await persoonMetBsn(opslag, ouder.bsn),
        aanvraag: gevonden,
        kind: gevonden && (await bekendKind(opslag, gevonden.jeugdige)),
      };
    });
    // Ook voor wie niet de aanvrager is: dan legt de toets vast wat de bron over deze ouder zei (V-J5).
    const getoetst = kind && (await this.toets.voorKind(ouder, kind, tijdstip));
    const mag =
      aanvraag !== undefined && aanvraag.aanvrager === persoon && getoetst?.bevoegdheid.uitkomst === 'bevoegd';

    const voornaam = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      if (getoetst !== undefined) {
        await this.toets.legVast(
          opslag,
          getoetst,
          { ouder: persoon, jeugdige: kind?.persoon },
          { aanvraag: id, handeling: 'raadplegen', tijdstip },
        );
      }
      await opslag.schrijfAudit(
        auditregelVanOuder(ouder, persoon, {
          handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
          object: { objecttype: OBJECTTYPE, objectId: id },
          doel: DOEL,
          namens: kind?.persoon,
        }),
      );
      return mag ? ((await opslag.personen.voornamenVan(aanvraag.jeugdige)) ?? '') : undefined;
    });
    if (!mag || voornaam === undefined) throw new NietBeschikbaar();
    return {
      ...kort(aanvraag, voornaam),
      hulpvraag: aanvraag.hulpvraag,
      instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
      vertrouwenspersoon: { uitleg: VERTROUWENSPERSOON },
      acuteNood: { uitleg: ACUTE_NOOD },
    };
  }
}
