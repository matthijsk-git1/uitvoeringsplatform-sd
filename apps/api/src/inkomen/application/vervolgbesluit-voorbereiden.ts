import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { BekendmakingVoorDeConsulent } from '../domain/bekendmaking.js';
import {
  type Besluitstand,
  type Besluittekst,
  GEEN_KEUZES,
  isIngesteld,
  isVervolgkern,
  type VastgesteldBesluit,
  type Vervolgkern,
} from '../domain/inkomensbesluit.js';
import type { Vervolg } from '../domain/vervolg.js';
import { type Vervolgbelet, vervolgbesluitfout, type Vervolgkeuze, vervolgkern } from '../domain/vervolgbesluit.js';
import { inwonerVan } from './voortgang.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { vergrendelToegekende } from './bijstand-vervolgen.js';
import { InkomensbesluitOnvolledig } from './bijstandsbesluit-voorbereiden.js';
import { BEOORDELEN, type EigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { BESLUIT, EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import { leesVervolgbesluit, type Vervolgbesluitoverzicht } from './vervolgbesluitstukken.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-068 en R-070 Een besluit na de toekenning voorbereiden en aanbieden, door de consulent van de aanvraag (docs/context/inkomen/regels.md; ADR-0047; V-I8,
// V-I18). Hoeveel er hoogstens terug kan, volgt uit de feiten. De consulent kiest het bedrag of ziet ervan af, en motiveert zijn weging. Een ander stelt het
// vast, in `bijstandsbesluiten.ts`. Bedrag en motivering staan nooit in de audit (R-072).

export interface VervolgbesluitVoorDeConsulent extends MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** De naam van de inwoner, want de consulent drukt de brief af. */
  readonly aan: string;
  /** Het nummer in de reeks bij de aanvraag. */
  readonly volgnummer: number;
  readonly stand: Besluitstand;
  /** 0 als er nog niets is opgeslagen. */
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  /** Waarom er nu geen besluit is voor te bereiden, of null. */
  readonly belet: Vervolgbelet | null;
  readonly vervolg: Vervolg | null;
  /** Wat de consulent koos; null als er nog niets is opgeslagen. */
  readonly kern: Vervolgkern | null;
  readonly motivering: string;
  /** Het laatste feit; het scherm stuurt dit terug bij het opslaan. */
  readonly feit: number;
  readonly veranderd: boolean;
  readonly inrichtingVeranderd: boolean;
  readonly ingesteld: boolean;
  readonly teruggestuurd: { readonly reden: string; readonly op: string } | null;
  /** De brief zoals ze met het opgeslagen concept wordt, of zoals ze is vastgesteld. */
  readonly tekst: Besluittekst | VastgesteldBesluit | null;
  /** De eerdere besluiten na de toekenning, op volgorde. */
  readonly eerder: readonly {
    readonly volgnummer: number;
    readonly tekst: VastgesteldBesluit;
    readonly bekendmaking: BekendmakingVoorDeConsulent;
  }[];
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const VERVOLGBESLUIT_VELDEN = [
  'zaakkop',
  'aanvraag',
  'zaaknummer',
  'aan',
  'volgnummer',
  'stand',
  'versie',
  'opgeslagenOp',
  'belet',
  'vervolg',
  'kern',
  'motivering',
  'feit',
  'veranderd',
  'inrichtingVeranderd',
  'ingesteld',
  'teruggestuurd',
  'tekst',
  'eerder',
] as const satisfies readonly (keyof VervolgbesluitVoorDeConsulent)[];

export interface VervolgbesluitOpTeSlaan extends Vervolgkeuze {
  /** Welk besluit het scherm toonde, in welke versie (0 als er nog geen was), en op welke feiten. */
  readonly volgnummer: number;
  readonly gezien: number;
  readonly feit: number;
  /** Meteen ter vaststelling aanbieden. */
  readonly aanbieden: boolean;
}

export class VervolgbesluitVoorbereiden {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<VervolgbesluitVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await toonVervolgbesluit(opslag, consulent.gemeente, aanvraag, dagInNederland(this.nu()));
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, BESLUIT));
      return gelezen;
    });
  }

  slaOp(
    consulent: Inkomensmedewerker,
    id: string,
    nieuw: VervolgbesluitOpTeSlaan,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    const handeling = nieuw.aanbieden ? 'aanbieden' : 'opslaan';
    const regel = (wat: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, wat, object, BEOORDELEN, BESLUIT);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelToegekende(opslag, consulent, id),
      async (opslag, { aanvraag }) => {
        const tijdstip = this.nu();
        const vandaag = dagInNederland(tijdstip);
        const nu = await leesVervolgbesluit(opslag, aanvraag, consulent.gemeente, vandaag);
        const weigering = waaromNiet(nu, nieuw);
        if (weigering !== null) return { weigering };
        if (nu.vervolg === null) throw new Error('Een besluit na een toekenning die er niet is');
        const { volgnummer } = nu;
        const vastgelegd = { aanvraag: id, volgnummer, versie: nieuw.gezien + 1, actor: consulent.id, tijdstip };
        await opslag.voegBesluitconceptToe({
          ...vastgelegd,
          kern: vervolgkern(nieuw.bedrag, nu.vervolg.hoogstens),
          keuzes: { ...GEEN_KEUZES, motivering: nieuw.motivering },
          rustOp: { beoordeling: 0, berekening: nu.berekening, feit: nu.feit },
        });
        if (nieuw.aanbieden) {
          await opslag.voegInkomensaanbiedingToe({ ...vastgelegd, ondertekening: nu.ondertekening });
        }
        await opslag.schrijfAudit(regel(handeling, `${id}/${volgnummer}`));
        return { klaar: await toonVervolgbesluit(opslag, consulent.gemeente, aanvraag, vandaag) };
      },
    );
  }
}

/** Waarom er nu niets wordt opgeslagen, of null. */
function waaromNiet(nu: Vervolgbesluitoverzicht, nieuw: VervolgbesluitOpTeSlaan): Error | null {
  if (nu.volgnummer !== nieuw.volgnummer) return new InkomensstandPastNiet('besluit veranderd');
  if (nu.besluit !== undefined) return new InkomensstandPastNiet('besluit vastgesteld');
  if (nu.belet !== null) return new InkomensstandPastNiet(nu.belet);
  if ((nu.concept?.versie ?? 0) !== nieuw.gezien) return new InkomensstandPastNiet('besluit veranderd');
  if (nu.feit !== nieuw.feit) return new InkomensstandPastNiet('onderbouwing veranderd');
  const fout = nu.vervolg && vervolgbesluitfout(nieuw, nu.vervolg.hoogstens);
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  if (!nieuw.aanbieden) return null;
  // De weging van de gevolgen staat altijd in de brief, ook als alles terug moet (B-073 art. 58 lid 8; B-007 art. 3:46).
  if (nieuw.motivering.trim() === '') return new InkomensbesluitOnvolledig(['motivering']);
  return isIngesteld(nu.ondertekening) ? null : new InkomensinvoerGeweigerd('gemeente niet ingesteld');
}

/** Alles over het besluit, zonder auditregel: die schrijft wie het vraagt. */
export async function toonVervolgbesluit(
  opslag: Inkomenswerkopslag,
  gemeente: GemeenteId,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<VervolgbesluitVoorDeConsulent> {
  const nu = await leesVervolgbesluit(opslag, aanvraag, gemeente, vandaag);
  const { concept, terugsturing } = nu;
  return {
    zaakkop: await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag),
    aanvraag: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    aan: (await inwonerVan(opslag, aanvraag)).naam,
    volgnummer: nu.volgnummer,
    stand: nu.stand,
    versie: concept?.versie ?? 0,
    opgeslagenOp: concept?.tijdstip ?? null,
    // Is dit besluit al vastgesteld, dan zegt `stand` wat er nog moet.
    belet: nu.besluit === undefined ? nu.belet : null,
    vervolg: nu.vervolg,
    kern: concept !== undefined && isVervolgkern(concept.kern) ? concept.kern : null,
    motivering: concept?.keuzes.motivering ?? '',
    feit: nu.feit,
    veranderd: nu.veranderd,
    inrichtingVeranderd: nu.inrichtingVeranderd,
    ingesteld: isIngesteld(nu.ondertekening),
    teruggestuurd: terugsturing ? { reden: terugsturing.reden, op: terugsturing.tijdstip } : null,
    tekst: nu.tekst,
    eerder: nu.reeks.flatMap(({ volgnummer, besluit, bekendmaking }) =>
      volgnummer === EERSTE_BESLUIT || bekendmaking === undefined ? [] : [{ volgnummer, tekst: besluit, bekendmaking }],
    ),
  };
}
