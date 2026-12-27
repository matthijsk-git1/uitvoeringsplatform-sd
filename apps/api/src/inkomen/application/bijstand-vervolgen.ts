import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Feitwaarde, VastgelegdFeit } from '../domain/inkomensfeit.js';
import { type Centen, centen, som } from '../domain/centen.js';
import { isVervolgkern } from '../domain/inkomensbesluit.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import { toelichtingsfout, type Vervolg, vervolgOp, type Vervolgtaak, vervolgtaken } from '../domain/vervolg.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  FEIT,
  hoogste,
  InkomensinvoerGeweigerd,
  InkomensstandPastNiet,
  type Vastlegverzoek,
  voegFeitToe,
  voegRaadsbesluitToe,
} from './bijstand-beoordelen.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  type Werkuitkomst,
  werkOnderLock,
} from './eigen-aanvraag.js';
import { EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type {
  Afhandeling,
  BesluitInDeReeks,
  Besluitstukken,
  Inkomenswerkopslag,
  Inkomenswerktransacties,
  Vastgelegd,
} from './inkomenswerkopslag.js';

// R-070 Wat de gemeente na een toekenning hoort (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18, V-I26): een nieuw besluit van de Raad, geld dat de
// inwoner terugkreeg, of een ingetrokken toevoeging. De consulent van de aanvraag legt het vast. Het eerste besluit, zijn berekening en de betaling blijven zoals
// ze zijn; het systeem rekent alleen het verschil uit, en zegt wat er nog te doen is. Bedragen en vrije tekst staan nooit in de audit (R-072).

const AFHANDELING = 'inkomensafhandeling';

/** Een feit van na het besluit. */
export type Vervolgfeit = VastgelegdFeit & {
  /** Alleen bij een eigen bijdrage: wat er verder in het besluit van de Raad staat. */
  readonly raadsbesluit: Raadsbesluit | null;
  /** Een later feit corrigeerde dit. */
  readonly gecorrigeerd: boolean;
  readonly afgehandeld: Afhandeling | null;
};

export interface VervolgVoorDeConsulent {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Het hoogste volgnummer van alle feiten; het scherm stuurt het terug bij het vastleggen. */
  readonly gezien: number;
  /** Null zolang er geen toekenning is. Na een afwijzing volgt niets: de inwoner vraagt opnieuw aan (ADR-0047). */
  readonly vervolg: Vervolg | null;
  /** Op volgorde van vastleggen. */
  readonly feiten: readonly Vervolgfeit[];
  readonly taken: readonly Vervolgtaak[];
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const VERVOLG_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'gezien',
  'vervolg',
  'feiten',
  'taken',
] as const satisfies readonly (keyof VervolgVoorDeConsulent)[];

export type NieuwVervolg =
  /** Het geldt vanaf de datum op het besluit. */
  | {
      readonly soort: 'besluit van de Raad';
      readonly eigenBijdrage: Centen;
      readonly besluit: Omit<Raadsbesluit, 'ontvangenDoorAdvocaat'>;
    }
  | (Extract<Feitwaarde, { readonly soort: 'teruggave' | 'toevoeging ingetrokken' }> & {
      /** De dag waarop de inwoner het geld kreeg, of vanaf wanneer de toevoeging is ingetrokken. */
      readonly geldtVanaf: Kalenderdatum;
    });

export interface NieuwVervolgfeit extends Vastlegverzoek {
  readonly nieuw: NieuwVervolg;
}

export class BijstandVervolgen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<VervolgVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await toonVervolg(opslag, aanvraag, dagInNederland(this.nu()));
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, FEIT));
      return gelezen;
    });
  }

  /** Een feit van na de toekenning. Een correctie wijst een ander feit van na de toekenning aan: waar het besluit op rust, verandert niet meer. */
  legVast(consulent: Inkomensmedewerker, id: string, feit: NieuwVervolgfeit): Promise<VervolgVoorDeConsulent> {
    return this.#werk(consulent, id, 'vastleggen', FEIT, async (opslag, bijBesluit, vastgelegd) => {
      if (feit.vervangt !== null && feit.vervangt <= bijBesluit) {
        return new InkomensinvoerGeweigerd('feit hoort bij het besluit');
      }
      const { nieuw } = feit;
      if (nieuw.soort !== 'besluit van de Raad') return voegFeitToe(opslag, vastgelegd, feit, nieuw);
      const besluit = { ...nieuw.besluit, ontvangenDoorAdvocaat: null };
      const { eigenBijdrage } = nieuw;
      return voegRaadsbesluitToe(opslag, vastgelegd, { ...feit, besluit, eigenBijdrage }, besluit.datum);
    });
  }

  /**
   * De taak bij dit feit is klaar; wat de consulent deed, staat in de toelichting. Dat kan alleen als er niets terug te vorderen is: anders loopt het via een
   * besluit, met een tweede persoon, ook als de gemeente ervan afziet (akkoord van Matthijs op 2026-12-26).
   */
  handelAf(
    consulent: Inkomensmedewerker,
    id: string,
    feit: number,
    toelichting: string,
  ): Promise<VervolgVoorDeConsulent> {
    return this.#werk(consulent, id, 'afhandelen', AFHANDELING, async (opslag, _, vastgelegd) => {
      const { taken } = await leesVervolg(opslag, id, dagInNederland(vastgelegd.tijdstip));
      if (taken.some((t) => t.soort === 'terugvordering beoordelen')) {
        return new InkomensstandPastNiet('eerst een besluit');
      }
      if (!taken.some((t) => t.feit === feit)) return new InkomensstandPastNiet('niets af te handelen');
      const fout = toelichtingsfout(toelichting);
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      await opslag.voegAfhandelingToe(vastgelegd, feit, toelichting.trim());
      return `${id}/${feit}`;
    });
  }

  /** Onder de lock, bij een toekenning van een aanvraag die van deze consulent is. Het werk geeft het object voor de auditregel, of waarom het niet kan. */
  #werk(
    consulent: Inkomensmedewerker,
    id: string,
    handeling: string,
    objecttype: `inkomen${string}`,
    werk: (opslag: Inkomenswerkopslag, bijBesluit: number, vastgelegd: Vastgelegd) => Promise<string | Error>,
  ): Promise<VervolgVoorDeConsulent> {
    const regel = (wat: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, wat, object, BEOORDELEN, objecttype);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelToegekende(opslag, consulent, id),
      async (opslag, { aanvraag, bijBesluit }) => {
        const tijdstip = this.nu();
        const object = await werk(opslag, bijBesluit, { aanvraag: id, actor: consulent.id, tijdstip });
        if (object instanceof Error) return { weigering: object };
        await opslag.schrijfAudit(regel(handeling, object));
        return { klaar: await toonVervolg(opslag, aanvraag, dagInNederland(tijdstip)) };
      },
    );
  }
}

/** Neemt de lock, en geeft de aanvraag als ze van deze consulent is en er bijstand is toegekend. */
export async function vergrendelToegekende(
  opslag: Inkomenswerkopslag,
  consulent: Inkomensmedewerker,
  id: string,
): Promise<Werkuitkomst<{ readonly aanvraag: EigenAanvraag; readonly bijBesluit: number }>> {
  await opslag.vergrendelAanvraag(id);
  const aanvraag = await eigenAanvraag(opslag, consulent, id);
  if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
  if (!aanvraag.toewijzing.opgepakt) return { weigering: new InkomensstandPastNiet('nog niet opgepakt') };
  const toegekend = toekenningUit(await opslag.besluitstukken(id, EERSTE_BESLUIT));
  if (toegekend === null) return { weigering: new InkomensstandPastNiet('geen toekenning') };
  return { klaar: { aanvraag, bijBesluit: toegekend.feit } };
}

/** Het bedrag van een vastgestelde toekenning, en het laatste feit waar ze op rust; anders null. */
function toekenningUit({ besluit, concept }: Pick<Besluitstukken, 'besluit' | 'concept'>) {
  if (besluit?.kern.soort !== 'toekenning' || concept === undefined) return null;
  return { bedrag: besluit.kern.bedrag, feit: concept.rustOp.feit };
}

export interface Vervolgstand {
  readonly vervolg: Vervolg | null;
  readonly taken: readonly Vervolgtaak[];
  /** Het laatste feit waar het eerste besluit op rust; null zonder toekenning. */
  readonly bijBesluit: number | null;
  /** Elk vastgesteld besluit, op volgorde. */
  readonly reeks: readonly BesluitInDeReeks[];
}

/** Wat er na een toekenning veranderde, en wat er dus te doen is. */
export async function leesVervolg(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  vandaag: Kalenderdatum,
): Promise<Vervolgstand> {
  const reeks = await opslag.vastgesteldeBesluiten(aanvraag);
  const toegekend = toekenningUit(await opslag.besluitstukken(aanvraag, EERSTE_BESLUIT));
  if (toegekend === null) return { vervolg: null, taken: [], bijBesluit: null, reeks };
  const { feit } = toegekend;
  // Na het besluit komt er geen berekening meer bij: dit is die van het besluit.
  const berekening = (await opslag.laatsteBerekening(aanvraag))?.berekening;
  if (berekening === undefined) throw new Error('Een toekenning zonder berekening');
  const feiten = await opslag.feiten(aanvraag);
  const eerder = reeks.map((b) => b.besluit.kern).filter(isVervolgkern);
  const vervolg = vervolgOp(
    { ...toegekend, berekening },
    feiten,
    eerder.map((kern) => kern.hoogstens),
    vandaag,
  );
  const gevorderd = eerder.map((kern) => (kern.soort === 'terugvordering' ? kern.bedrag : centen(0)));
  const afgehandeld = new Set((await opslag.afhandelingen(aanvraag)).keys());
  const taken = vervolgtaken(feiten, feit, vervolg, afgehandeld, vandaag, som(gevorderd));
  return { vervolg, taken, bijBesluit: feit, reeks };
}

async function toonVervolg(
  opslag: Inkomenswerkopslag,
  { id, zaaknummer }: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<VervolgVoorDeConsulent> {
  const { vervolg, taken, bijBesluit } = await leesVervolg(opslag, id, vandaag);
  const gezien = hoogste(await opslag.feiten(id));
  return { aanvraag: id, zaaknummer, gezien, vervolg, feiten: await vervolgfeiten(opslag, id, bijBesluit), taken };
}

/** De feiten van na het eerste besluit, op volgorde van vastleggen. */
export async function vervolgfeiten(
  opslag: Inkomenswerkopslag,
  id: string,
  bijBesluit: number | null,
): Promise<readonly Vervolgfeit[]> {
  if (bijBesluit === null) return [];
  const feiten = await opslag.feiten(id);
  const besluiten = await opslag.raadsbesluiten(id);
  const afhandelingen = await opslag.afhandelingen(id);
  const gecorrigeerd = new Set(feiten.map((f) => f.vervangt));
  return feiten
    .filter((f) => f.volgnummer > bijBesluit)
    .map((f) => ({
      ...f,
      raadsbesluit: besluiten.get(f.volgnummer) ?? null,
      gecorrigeerd: gecorrigeerd.has(f.volgnummer),
      afgehandeld: afhandelingen.get(f.volgnummer) ?? null,
    }));
}
