import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from '../domain/centen.js';
import type { Feitwaarde } from '../domain/inkomensfeit.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import { isStuktaak, toelichtingsfout, type Vervolg, type Vervolgtaak } from '../domain/vervolg.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { hoogste } from './beoordeling-lezen.js';
import { FEIT, type Vastlegverzoek, voegFeitToe, voegRaadsbesluitToe } from './bijstand-beoordelen.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  werkOnderLock,
  type Werkuitkomst,
} from './eigen-aanvraag.js';
import { EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type {
  Inkomenswerkopslag,
  Inkomenswerktransacties,
  NakomendStuk,
  Stukafhandeling,
  Vastgelegd,
} from './inkomenswerkopslag.js';
import { leesVervolg, toekenningUit, type Vervolgfeit, vervolgfeiten } from './vervolg-lezen.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-070 Wat de gemeente na een toekenning hoort (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18, V-I26): een nieuw besluit van de Raad, geld dat de
// inwoner terugkreeg, of een ingetrokken toevoeging. De consulent van de aanvraag legt het vast. Het eerste besluit, zijn berekening en de betaling blijven zoals
// ze zijn; het systeem rekent alleen het verschil uit, en zegt wat er nog te doen is. Bedragen en vrije tekst staan nooit in de audit (R-072).

const AFHANDELING = 'inkomensafhandeling';
const STUKAFHANDELING = 'inkomensstukafhandeling';

export interface VervolgVoorDeConsulent extends MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Het hoogste volgnummer van alle feiten; het scherm stuurt het terug bij het vastleggen. */
  readonly gezien: number;
  /** Null zolang er geen toekenning is. Na een afwijzing volgt niets: de inwoner vraagt opnieuw aan (ADR-0047). */
  readonly vervolg: Vervolg | null;
  /** Op volgorde van vastleggen. */
  readonly feiten: readonly Vervolgfeit[];
  /** De stukken van na de toekenning, van de inwoner of per post (V-I34). */
  readonly stukken: readonly NakomendStuk[];
  readonly taken: readonly Vervolgtaak[];
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const VERVOLG_VELDEN = [
  'zaakkop',
  'aanvraag',
  'zaaknummer',
  'gezien',
  'vervolg',
  'feiten',
  'stukken',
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
  /** Het stuk waar dit in staat; daarmee is het beoordeeld. Leeg als het feit niet uit een nieuw stuk komt. */
  readonly uitStuk?: string | undefined;
}

export class BijstandVervolgen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<VervolgVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await toonVervolg(opslag, consulent, aanvraag, dagInNederland(this.nu()));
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
      const { uitStuk } = feit;
      if (uitStuk !== undefined && !(await wachtOpBeoordeling(opslag, id, uitStuk))) {
        return new InkomensstandPastNiet('stuk al beoordeeld');
      }
      const gedaan = await this.#voegToe(opslag, vastgelegd, feit);
      if (gedaan instanceof Error || uitStuk === undefined) return gedaan;
      await opslag.voegStukafhandelingToe(vastgelegd, uitStuk, { toelichting: null, feit: feit.gezien + 1 });
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'afhandelen', uitStuk, BEOORDELEN, STUKAFHANDELING));
      return gedaan;
    });
  }

  #voegToe(opslag: Inkomenswerkopslag, vastgelegd: Vastgelegd, feit: NieuwVervolgfeit): Promise<string | Error> {
    const { nieuw } = feit;
    if (nieuw.soort !== 'besluit van de Raad') return voegFeitToe(opslag, vastgelegd, feit, nieuw);
    const besluit = { ...nieuw.besluit, ontvangenDoorAdvocaat: null };
    const { eigenBijdrage } = nieuw;
    return voegRaadsbesluitToe(opslag, vastgelegd, { ...feit, besluit, eigenBijdrage }, besluit.datum);
  }

  /**
   * Een stuk van na de toekenning zonder nieuw feit; waarom, staat in de toelichting (V-I34). Dat kan altijd, ook als er iets terug te vorderen is: het besluit daarover
   * wacht juist op dit stuk.
   */
  handelStukAf(
    consulent: Inkomensmedewerker,
    id: string,
    stuk: string,
    toelichting: string,
  ): Promise<VervolgVoorDeConsulent> {
    return this.#werk(consulent, id, 'afhandelen', STUKAFHANDELING, async (opslag, _, vastgelegd) => {
      if (!(await wachtOpBeoordeling(opslag, id, stuk))) return new InkomensstandPastNiet('stuk al beoordeeld');
      const fout = toelichtingsfout(toelichting);
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      const afhandeling: Stukafhandeling = { toelichting: toelichting.trim(), feit: null };
      await opslag.voegStukafhandelingToe(vastgelegd, stuk, afhandeling);
      return stuk;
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
      if (!taken.some((t) => !isStuktaak(t) && t.feit === feit))
        return new InkomensstandPastNiet('niets af te handelen');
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
        return { klaar: await toonVervolg(opslag, consulent, aanvraag, dagInNederland(tijdstip)) };
      },
    );
  }
}

/** Is dit een stuk van na het besluit bij deze aanvraag, waar nog niemand iets mee deed? */
const wachtOpBeoordeling = async (opslag: Inkomenswerkopslag, aanvraag: string, stuk: string): Promise<boolean> =>
  (await opslag.nakomendeStukken(aanvraag)).some((s) => s.id === stuk && s.afgehandeld === null);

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

export async function toonVervolg(
  opslag: Inkomenswerkopslag,
  { gemeente }: Inkomensmedewerker,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<VervolgVoorDeConsulent> {
  const { id, zaaknummer } = aanvraag;
  const { vervolg, taken, stukken, bijBesluit } = await leesVervolg(opslag, id, vandaag);
  const gezien = hoogste(await opslag.feiten(id));
  const feiten = await vervolgfeiten(opslag, id, bijBesluit);
  const zaakkop = await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag);
  return { zaakkop, aanvraag: id, zaaknummer, gezien, vervolg, feiten, stukken, taken };
}
