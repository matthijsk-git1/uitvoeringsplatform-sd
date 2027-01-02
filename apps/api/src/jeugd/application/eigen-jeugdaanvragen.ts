import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { ACUTE_NOOD, VERTROUWENSPERSOON } from '../domain/ontvangstbevestiging.js';
import { naamVanVoorziening } from '../domain/voorziening.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import type {
  BesluitPerPostVerzonden,
  Jeugdaanvraag,
  Jeugdeinde,
  Jeugdopslag,
  Jeugdtransacties,
} from './jeugdopslag.js';
import {
  auditregelVanOuder,
  bekendKind,
  eisOuder,
  type KinderenToetsen,
  NietBeschikbaar,
  persoonMetBsn,
} from './kinderen-toetsen.js';

// R-037 tot en met R-040 De eigen aanvragen jeugdhulp van een ouder (docs/context/jeugd/regels.md). [P] Alleen de aanvrager ziet
// de aanvraag, en alleen zolang de bron nu zegt dat hij bevoegd is en er geen blokkade is. De andere ouder met gezag ziet haar
// hier niet, en de aanvrager ziet niets van wat er over de andere ouder is vastgelegd (JG-I3). Elke weigering is hetzelfde antwoord als een nummer dat niet bestaat, met een auditregel.

const DOEL: Doel = 'jeugd zaak volgen';
const OBJECTTYPE = 'jeugdaanvraag';

/** Een aanvraag in de lijst. */
export interface EigenJeugdaanvraag {
  readonly id: string;
  /** Hetzelfde nummer als de medewerker ziet (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly voornaam: string;
  readonly voorziening: string;
  /** JJJJ-MM-DD */
  readonly datumVanOntvangst: string;
  readonly beslissing: Beslissing;
  /**
   * Het besluit, als het is bekendgemaakt (R-043): de dagtekening, en het bericht waar het in staat of de dag waarop het per post
   * is verstuurd.
   */
  readonly besluit:
    | { readonly dagtekening: string; readonly bericht: string; readonly verzondenOp: null }
    | { readonly dagtekening: string; readonly bericht: null; readonly verzondenOp: string }
    | null;
  /** De ouder trok de aanvraag in (R-049): de dag, en het bericht met de bevestiging als dat er is. */
  readonly intrekking: { readonly ingetrokkenOp: string; readonly bericht: string | null } | null;
  /**
   * De gemeente stuurde de aanvraag door of sloot de zaak zonder besluit (R-095, R-096): de dag, en het bericht erover als dat er is. [P] Zonder bericht
   * staat hier niet waarom: bij een overlijden past geen uitleg in een lijst.
   */
  readonly einde: {
    readonly soort: Jeugdeinde['soort'];
    readonly op: Kalenderdatum;
    readonly bericht: string | null;
  } | null;
}

/** Een aanvraag met wat de ouder zelf schreef. */
export interface EigenJeugdaanvraagDetail extends EigenJeugdaanvraag {
  readonly hulpvraag: string;
  readonly instemmingPortaal: boolean;
  /** Kan de ouder nog alsnog instemmen? Tot het besluit is vastgesteld of de zaak zonder besluit eindigde. */
  readonly kanNogInstemmen: boolean;
  readonly vertrouwenspersoon: { readonly uitleg: string };
  readonly acuteNood: { readonly uitleg: string };
}

export const EIGEN_JEUGDAANVRAAG_VELDEN = [
  'id',
  'zaaknummer',
  'voornaam',
  'voorziening',
  'datumVanOntvangst',
  'beslissing',
  'besluit',
  'intrekking',
  'einde',
  'hulpvraag',
  'instemmingPortaal',
  'kanNogInstemmen',
  'vertrouwenspersoon',
  'acuteNood',
] as const satisfies readonly (keyof EigenJeugdaanvraagDetail)[];

function besluitBij(bericht: Jeugdbericht | undefined, perPost: BesluitPerPostVerzonden | undefined) {
  if (bericht?.soort === 'besluit') {
    return { dagtekening: bericht.inhoud.dagtekening, bericht: bericht.id, verzondenOp: null };
  }
  return perPost === undefined ? null : { ...perPost, bericht: null };
}

/** Het bericht hoort bij deze keer: een zaak kan vaker sluiten, en na een overlijden gaat er geen bericht uit. */
function eindeBij(einde: Jeugdeinde | undefined, aanvraag: string, berichten: readonly Jeugdbericht[]) {
  if (einde === undefined) return null;
  const soort = einde.soort === 'gesloten' ? 'zaak gesloten' : 'doorgestuurd';
  const bericht = berichten.find(
    (b) => b.aanvraag === aanvraag && b.soort === soort && Date.parse(b.toegankelijkOp) === Date.parse(einde.op),
  );
  return { soort: einde.soort, op: dagInNederland(einde.op), bericht: bericht?.id ?? null };
}

async function kort(
  opslag: Jeugdopslag,
  aanvraag: Jeugdaanvraag,
  berichten: readonly Jeugdbericht[],
  vandaag: Kalenderdatum,
): Promise<EigenJeugdaanvraag> {
  const vanSoort = (soort: Jeugdbericht['soort']) =>
    berichten.find((b) => b.aanvraag === aanvraag.id && b.soort === soort);
  const intrekking = await opslag.intrekking(aanvraag.id);
  return {
    id: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    voornaam: (await opslag.personen.voornamenVan(aanvraag.jeugdige)) ?? '',
    voorziening: naamVanVoorziening(aanvraag.voorziening),
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    beslissing: beslissingVoor({ ...aanvraag, weg: 'portaal' }, vandaag),
    besluit: besluitBij(vanSoort('besluit'), await opslag.besluitPerPost(aanvraag.id)),
    intrekking: intrekking ? { ...intrekking, bericht: vanSoort('aanvraag ingetrokken')?.id ?? null } : null,
    einde: eindeBij(await opslag.einde(aanvraag.id), aanvraag.id, berichten),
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
      for (const kind of new Set(aanvragen.map((a) => a.jeugdige))) {
        kinderen.push(await bekendKind(opslag, kind, persoon));
      }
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
      const berichten = gevonden.persoon === undefined ? [] : await opslag.berichtenVan(gevonden.persoon);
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
        if (mag) zichtbaar.push(await kort(opslag, aanvraag, berichten, kalenderdatum(dagInNederland(tijdstip))));
      }
      return zichtbaar;
    });
  }

  async inzien(ouder: Inwoner, id: string): Promise<EigenJeugdaanvraagDetail> {
    eisOuder(ouder, DOEL);
    const tijdstip = this.nu();
    const { persoon, jeugdige, aanvraag, legVast } = await this.toets.voorAanvraag(ouder, id, tijdstip);

    const gevonden = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      await legVast(opslag);
      await opslag.schrijfAudit(
        auditregelVanOuder(ouder, persoon, {
          handeling: aanvraag ? 'raadplegen' : 'raadplegen geweigerd',
          object: { objecttype: OBJECTTYPE, objectId: id },
          doel: DOEL,
          namens: jeugdige,
        }),
      );
      if (aanvraag === undefined) return undefined;
      const regel = await kort(
        opslag,
        aanvraag,
        await opslag.berichtenVan(aanvraag.aanvrager),
        kalenderdatum(dagInNederland(tijdstip)),
      );
      const staatVast = regel.intrekking !== null || regel.einde !== null || (await opslag.isVastgesteld(id));
      return { ...regel, kanNogInstemmen: aanvraag.instemmingPortaalOp === null && !staatVast };
    });
    if (aanvraag === undefined || gevonden === undefined) throw new NietBeschikbaar();
    return {
      ...gevonden,
      hulpvraag: aanvraag.hulpvraag,
      instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
      vertrouwenspersoon: { uitleg: VERTROUWENSPERSOON },
      acuteNood: { uitleg: ACUTE_NOOD },
    };
  }
}
