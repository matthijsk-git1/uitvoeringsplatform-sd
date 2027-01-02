import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import {
  type Besluitstand,
  type Jeugdafwijzing,
  type JeugdNietBehandelen,
  type Jeugdtoekenning,
  redenVoorBevoegdheid,
  toetsVerzenddag,
  VASTGESTELD_BESLUIT_VELDEN,
  VASTGESTELD_NIET_BEHANDELEN_VELDEN,
  VASTGESTELDE_AFWIJZING_VELDEN,
  type VastgesteldJeugdbesluit,
} from '../domain/besluit.js';
import { alleBrievenGeopendOp, gezagsdragersVan } from '../domain/gezagsdragers.js';
import { JEUGDBESLUIT, leesBesluit } from './besluitstukken.js';
import {
  BEOORDELEN,
  alleenVanEenOuder,
  type EigenAanvraag,
  GEEN_AANVRAAG_VAN_EEN_OUDER,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  teBehandelen,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { isVanEenOuder, type Jeugdwerkopslag, type Jeugdwerktransacties } from './jeugdwerkopslag.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import type { Toewijzingsberichten } from './toewijzingsberichten.js';

// R-043 Een besluit per post, voor de ouder die niet instemde met berichten via het portaal of van wie het kind twaalf is (docs/context/jeugd/regels.md; ADR-0031,
// aanvulling 2026-12-23). De jeugdbesluitvormer stelde vast; de consulent met de zaak drukt de brief af en legt vast op welke
// dag hij is verstuurd. Pas die dag maakt het besluit bekend (B-007 art. 3:41 lid 1): dan loopt de termijn voor bezwaar en
// krijgt de aanbieder zijn bericht (R-044). Het systeem verstuurt zelf niets.
// Openen vraagt opnieuw wie het gezag heeft (R-039), zoals vlak voor een mail: een brief aan wie het gezag niet meer heeft,
// is niet terug te halen. In de brief staat geen adres (JG-I5): een adres kan geheim zijn.

const OPENEN = 'brief openen';
const VERZENDEN = 'verzending vastleggen';

/** De vastgestelde tekst om af te drukken. Zonder laatste dag voor bezwaar: die volgt pas uit de dag van verzending. */
export type Besluitbrief = VastgesteldJeugdbesluit & Briefkop;

interface Briefkop {
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** De naam van de aanvrager. */
  readonly aan: string;
}

export const BRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...VASTGESTELD_BESLUIT_VELDEN,
] as const satisfies readonly (keyof (Jeugdtoekenning & Briefkop))[];

export const AFWIJZINGSBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...VASTGESTELDE_AFWIJZING_VELDEN,
] as const satisfies readonly (keyof (Jeugdafwijzing & Briefkop))[];

/** De brief bij niet behandelen (R-094). */
export const NIET_BEHANDELEN_BRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...VASTGESTELD_NIET_BEHANDELEN_VELDEN,
] as const satisfies readonly (keyof (JeugdNietBehandelen & Briefkop))[];

export interface JeugdbesluitVerzonden {
  readonly id: string;
  readonly verzondenOp: string;
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: string;
}

/** Het vastgestelde besluit dat nog verstuurd moet worden, of waarom dat er niet is. */
export async function teVersturen(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<{ readonly besluit: VastgesteldJeugdbesluit } | { readonly weigering: Error }> {
  const { stukken, stand } = await leesBesluit(opslag, aanvraag, vandaag);
  const { vastgesteld } = stukken;
  if (stand !== 'vastgesteld, nog te versturen' || vastgesteld === undefined) {
    return { weigering: new JeugdstandPastNiet(waaromNiets(stand)) };
  }
  return { besluit: vastgesteld };
}

const waaromNiets = (stand: Besluitstand) => (stand === 'bekendgemaakt' ? 'al bekendgemaakt' : 'nog niet vastgesteld');

const dagVan = (tijdstip: string): Kalenderdatum => kalenderdatum(dagInNederland(tijdstip));

async function geopendVoorDeAanvrager(opslag: Jeugdwerkopslag, aanvraag: string): Promise<Kalenderdatum[]> {
  const toetsen = await opslag.toetsenBijHandelingen(aanvraag);
  return toetsen.filter((t) => t.handeling === OPENEN && t.uitkomst === 'bevoegd').map((t) => dagVan(t.tijdstip));
}

/** R-114: één dag van versturen voor alle brieven, dus pas als de brief aan elke ouder met gezag is geopend. */
async function geopendVoorElkeOuder(opslag: Jeugdwerkopslag, aanvraag: string): Promise<Kalenderdatum[]> {
  const ouders = gezagsdragersVan(await opslag.gezagsvragen(aanvraag));
  const openingen = await opslag.briefopeningen(aanvraag);
  const klaar = alleBrievenGeopendOp(
    ouders,
    openingen.map(({ ouder, tijdstip }) => ({ ouder, dag: dagVan(tijdstip) })),
  );
  return klaar === null ? [] : [klaar];
}

export class BesluitPerPost {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    private readonly berichten: Pick<Toewijzingsberichten, 'wijsToe'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De brief om af te drukken; zo vaak als nodig, tot het besluit is verstuurd. */
  async openBrief(consulent: Jeugdmedewerker, id: string): Promise<Besluitbrief> {
    const { gemeente } = consulent;
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));

    // Eerst zonder de bron: wat al niet kan, vraagt geen gezag op.
    const vooraf = await this.transacties.binnen(gemeente, async (opslag) => {
      const mag = await teBehandelen(opslag, consulent, id, OPENEN);
      const ligt =
        'weigering' in mag
          ? mag
          : isVanEenOuder(mag.aanvraag)
            ? await teVersturen(opslag, mag.aanvraag, vandaag)
            : { weigering: new JeugdstandPastNiet(GEEN_AANVRAAG_VAN_EEN_OUDER) };
      if (!('weigering' in ligt)) return undefined;
      const handeling = `${OPENEN} geweigerd`;
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, JEUGDBESLUIT));
      return ligt.weigering;
    });
    if (vooraf !== undefined) throw vooraf;
    const aanvrager = await this.toets.vanDeAanvrager(gemeente, id, OPENEN, tijdstip);
    if (aanvrager === undefined) throw new Error('Een vastgesteld besluit zonder aanvraag');

    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      OPENEN,
      alleenVanEenOuder(async (opslag, aanvraag) => {
        const ligt = await teVersturen(opslag, aanvraag, vandaag);
        if ('weigering' in ligt) return ligt;
        const paar = { ouder: aanvraag.aanvrager, jeugdige: aanvraag.jeugdige };
        await opslag.vergrendelBlokkade(paar);
        // Een blokkade die er net bij kwam, gaat voor wat de bron zei (V-J6). Ook in wat er wordt vastgelegd: alleen "bevoegd" telt
        // straks als een geopende brief.
        const geblokkeerd = (await opslag.laatsteBlokkade(paar))?.blokkade;
        const uitkomst = geblokkeerd ? 'niet bevoegd' : aanvrager.bevoegdheid.uitkomst;
        await aanvrager.legVast(opslag, uitkomst);
        const reden = redenVoorBevoegdheid(uitkomst);
        if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
        return {
          klaar: { zaaknummer: aanvraag.zaaknummer, aan: naamVan(await opslag.wieIs(paar.ouder)), ...ligt.besluit },
        };
      }),
      JEUGDBESLUIT,
    );
  }

  /** Eén keer: de dag waarop de brief op de post ging. Die dag is de dag van bekendmaken. */
  legVerzendingVast(consulent: Jeugdmedewerker, id: string, dag: string): Promise<JeugdbesluitVerzonden> {
    const { gemeente } = consulent;
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      VERZENDEN,
      async (opslag, aanvraag) => {
        const ligt = await teVersturen(opslag, aanvraag, vandaag);
        if ('weigering' in ligt) return ligt;
        const toets = toetsVerzenddag(dag, {
          dagtekening: ligt.besluit.dagtekening,
          briefGeopendOp: isVanEenOuder(aanvraag)
            ? await geopendVoorDeAanvrager(opslag, id)
            : await geopendVoorElkeOuder(opslag, id),
          vandaag,
        });
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        await opslag.voegVerzendingToe({ aanvraag: id, verzondenOp: toets.dag, actor: consulent.id, tijdstip });
        const { bekendmaking, laatste, aanbiedingen } = await opslag.besluitstukken(id);
        if (bekendmaking === undefined || laatste === undefined) {
          throw new Error('Een verstuurd besluit is niet bekendgemaakt');
        }
        // Een afwijzing (R-093) en niet behandelen (R-094) hebben geen aanbieder.
        if (bekendmaking.uitkomst !== undefined) {
          return { klaar: { id, verzondenOp: toets.dag, bezwaarTot: bekendmaking.bezwaarTot } };
        }
        // Het product van het vaststellen: een wijziging van daarna raakt het besluit niet meer (GC-262).
        const aanbod = aanbiedingen.at(-1)?.aanbod ?? null;
        await this.berichten.wijsToe(opslag, gemeente, aanvraag, laatste.inhoud, aanbod, tijdstip);
        return { klaar: { id, verzondenOp: toets.dag, bezwaarTot: bekendmaking.bezwaarTot } };
      },
      JEUGDBESLUIT,
    );
  }
}
