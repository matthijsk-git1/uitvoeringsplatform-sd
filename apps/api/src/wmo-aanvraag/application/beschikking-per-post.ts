import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { toetsVerzenddag } from '../../kalender/domain/verzenddag.js';
import type { Brp } from '../../personen/application/brp.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import {
  AFWIJZINGSTEKST_VELDEN,
  BESCHIKKINGTEKST_VELDEN,
  type Beschikkingtekst,
  bepaalBezwaartermijn,
  NIET_BEHANDELEN_TEKST_VELDEN,
} from '../domain/beschikking.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { BeschikkingGeweigerd, type Dossier, opTijd, StandVeranderd, termijnVan } from './dossier.js';
import { ToewijzingBijBekendmaken } from './toewijzing-bij-bekendmaken.js';
import { werkAanBeschikking } from './werk-aan-beschikking.js';

// R-030 Een beschikking per post, voor de cliënt die niet instemde met berichten via het portaal
// (docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-23). De besluitvormer stelde vast; de consulent van de
// melding drukt de brief af en legt vast op welke dag hij is verstuurd. Pas die dag maakt de beschikking bekend (B-007
// art. 3:41 lid 1): dan loopt de termijn voor bezwaar, is de melding afgerond (R-004) en krijgt de aanbieder zijn
// toewijzing (R-031). Het systeem verstuurt zelf niets. In de brief staat geen adres: [Q] in R-030.

const OPENEN = 'brief openen';
const VERZENDEN = 'verzending vastleggen';

/** De vastgestelde tekst om af te drukken. Zonder laatste dag voor bezwaar: die volgt pas uit de dag van verzending. */
export type Beschikkingbrief = Beschikkingtekst & {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  /** De naam van de cliënt. */
  readonly aan: string;
};

const KOP = ['aanvraag', 'zaaknummer', 'aan'] as const satisfies readonly (keyof Beschikkingbrief)[];
export const BRIEF_VELDEN = [...KOP, ...BESCHIKKINGTEKST_VELDEN] as const;
/** De brief met een afwijzing (R-088). */
export const AFWIJZINGSBRIEF_VELDEN = [...KOP, ...AFWIJZINGSTEKST_VELDEN] as const;
/** De brief bij niet behandelen (R-090). */
export const NIET_BEHANDELEN_BRIEF_VELDEN = [...KOP, ...NIET_BEHANDELEN_TEKST_VELDEN] as const;

export interface BeschikkingVerzonden {
  readonly aanvraag: string;
  readonly melding: string;
  readonly verzondenOp: string;
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: string;
  /** Het einde van de beslistermijn (R-026) en of de brief daarbinnen op de post ging; null als dat niet te bepalen is. */
  readonly uitersteDatum: string | null;
  readonly binnenBeslistermijn: boolean | null;
}

export const VERZONDEN_VELDEN = [
  'aanvraag',
  'melding',
  'verzondenOp',
  'bezwaarTot',
  'uitersteDatum',
  'binnenBeslistermijn',
] as const satisfies readonly (keyof BeschikkingVerzonden)[];

function nietTeVersturen({ stand }: Dossier): StandVeranderd | undefined {
  if (stand === 'vastgesteld, nog te versturen') return undefined;
  return new StandVeranderd(stand === 'bekendgemaakt' ? 'al bekendgemaakt' : 'nog niet vastgesteld');
}

export class BeschikkingPerPost {
  readonly #toewijzing: ToewijzingBijBekendmaken;

  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    nieuwId: () => string,
    brp: Brp,
    formaat: Berichtenformaat,
  ) {
    this.#toewijzing = new ToewijzingBijBekendmaken(nieuwId, brp, formaat);
  }

  /** De brief om af te drukken; zo vaak als nodig, tot de beschikking is verstuurd. */
  openBrief(medewerker: Medewerker, melding: string): Promise<Beschikkingbrief> {
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      OPENEN,
      dagInNederland(this.nu()),
      async (opslag, dossier) => {
        const weigering = nietTeVersturen(dossier);
        if (weigering !== undefined) return { weigering };
        const { id } = dossier.aanvraag;
        const tekst = await opslag.vastgesteldeTekst(id);
        const cliënt = await opslag.cliëntVan(melding);
        if (tekst === undefined || cliënt === undefined) throw new Error('Een vastgestelde beschikking zonder cliënt');
        const { zaaknummer } = dossier;
        return { klaar: { ...tekst, aanvraag: id, zaaknummer, aan: naamVan(await opslag.wieIs(cliënt)) } };
      },
    );
  }

  /** Eén keer: de dag waarop de brief op de post ging. Die dag is de dag van bekendmaken. */
  legVerzendingVast(medewerker: Medewerker, melding: string, dag: string): Promise<BeschikkingVerzonden> {
    const tijdstip = this.nu();
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      VERZENDEN,
      dagInNederland(tijdstip),
      async (opslag, dossier) => {
        const weigering = nietTeVersturen(dossier);
        const cliënt = await opslag.cliëntVan(melding);
        if (weigering !== undefined) return { weigering };
        if (dossier.vaststelling === undefined || cliënt === undefined) {
          throw new Error('Een vastgestelde beschikking zonder cliënt');
        }
        const { dagtekening } = dossier.vaststelling;
        const verzenddag = toetsVerzenddag(dag, { dagtekening, vandaag: dagInNederland(tijdstip) });
        if (!verzenddag.geldig) return { weigering: new BeschikkingGeweigerd(verzenddag.fout) };
        const toewijzing = await this.#toewijzing.toets(opslag, medewerker.gemeente, dossier, cliënt, tijdstip);
        if ('weigering' in toewijzing) return toewijzing;

        const { id: aanvraag } = dossier.aanvraag;
        const verzondenOp = verzenddag.dag;
        // Buiten de feestdagentabel een fout, geen gok, en er verandert niets (ADR-0015).
        const bezwaarTot = bepaalBezwaartermijn(verzondenOp).laatsteDag;
        await opslag.voegVerzendingToe(melding, aanvraag, { verzondenOp, door: medewerker.id, op: tijdstip });
        await opslag.rondAf(melding);
        await this.#toewijzing.wijsToe(opslag, dossier, toewijzing.kan, tijdstip);
        const termijn = termijnVan(dossier);
        const uitersteDatum = termijn.einddatum;
        const binnenBeslistermijn = opTijd(verzondenOp, termijn);
        return { klaar: { aanvraag, melding, verzondenOp, bezwaarTot, uitersteDatum, binnenBeslistermijn } };
      },
    );
  }
}
