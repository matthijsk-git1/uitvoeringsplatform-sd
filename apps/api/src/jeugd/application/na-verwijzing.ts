import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { Besluitinhoud } from '../domain/besluit.js';
import {
  gezagHoudtTegen,
  gezagsdragersVan,
  type Gezagsvaststelling,
  type Gezagsvraagrij,
  laatsteAntwoord,
  type RedenGezag,
} from '../domain/gezagsdragers.js';
import { buitenDezeRonde, type GevraagdProduct, type RedenBuitenDezeRonde, type Verwijzer } from '../domain/verzoek.js';
import { afwijkingVan, type Verwijzing } from '../domain/verwijzing.js';
import {
  LEGE_VERWIJZINGSTOETS,
  onbeantwoord,
  type RedenVerwijzingstoets,
  toetsHoudtTegen,
  type Toetsvraag,
  type Verwijzingstoets,
} from '../domain/verwijzingstoets.js';
import { geblokkeerdeOuders } from './gezagsdragers-vragen.js';
import type { Jeugdwerkopslag, Jeugdzaak } from './jeugdwerkopslag.js';

// R-111, R-113 en R-114 Wat er alleen bij een zaak na een verwijzing is vastgelegd, en wat daaruit volgt (docs/context/jeugd/regels.md; ADR-0058).

/** Een ouder met gezag volgens het laatste antwoord van de bron. */
export interface GezagsdragerOpDeZaak {
  /** Intern ID. */
  readonly id: string;
  readonly naam: string;
  /** Geldt er een blokkade voor deze ouder en dit kind (R-039)? */
  readonly geblokkeerd: boolean;
  /** ISO-tijdstip waarop de brief aan deze ouder het laatst is geopend, of null. */
  readonly briefGeopendOp: string | null;
}

export interface StandNaVerwijzing {
  readonly verwijzing: Verwijzing;
  readonly toets: Verwijzingstoets;
  /** Vragen zonder antwoord (R-113). */
  readonly onbeantwoord: readonly Toetsvraag[];
  readonly toetsHoudtTegen: RedenVerwijzingstoets | null;
  readonly buitenDezeRonde: RedenBuitenDezeRonde | null;
  /** Het laatste antwoord van de bron; undefined zolang er geen is. */
  readonly gezag: Gezagsvraagrij | undefined;
  readonly gezagHoudtTegen: RedenGezag | null;
  readonly gezagsdragers: readonly GezagsdragerOpDeZaak[];
  /** Voor de taken (R-084): sinds wanneer het gezag niet vaststaat, en sinds wanneer een ouder geblokkeerd is. */
  readonly gezagOnzekerOp: string | null;
  readonly geblokkeerdSinds: string | null;
}

/** Null als een ouder de aanvraag deed. */
export async function standNaVerwijzing(
  opslag: Jeugdwerkopslag,
  aanvraag: Pick<Jeugdzaak, 'id' | 'weg' | 'jeugdige' | 'datumVanOntvangst'>,
  geboren: Kalenderdatum | null,
): Promise<StandNaVerwijzing | null> {
  if (aanvraag.weg !== 'verwijzing') return null;
  const verwijzing = await verwijzingBij(opslag, aanvraag.id);
  const toets = (await opslag.laatsteVerwijzingstoets(aanvraag.id))?.toets ?? LEGE_VERWIJZINGSTOETS;
  const vragen = await opslag.gezagsvragen(aanvraag.id);
  const gezag = laatsteAntwoord(vragen);
  const ouders = gezagsdragersVan(vragen);
  const blokkades = await geblokkeerdeOuders(opslag, ouders, aanvraag.jeugdige, false);
  const openingen = await opslag.briefopeningen(aanvraag.id);
  const gezagsdragers: GezagsdragerOpDeZaak[] = [];
  for (const ouder of ouders) {
    gezagsdragers.push({
      id: ouder,
      naam: naamVan(await opslag.wieIs(ouder)),
      geblokkeerd: blokkades.some((b) => b.ouder === ouder),
      briefGeopendOp: openingen.findLast((o) => o.ouder === ouder)?.tijdstip ?? null,
    });
  }
  return {
    verwijzing,
    toets,
    onbeantwoord: onbeantwoord(toets, (await opslag.laatsteWoonplaats(aanvraag.id))?.uitkomst),
    toetsHoudtTegen: toetsHoudtTegen(toets),
    buitenDezeRonde: geboren && buitenDezeRonde(verwijzing.verwijzer.type, geboren, aanvraag.datumVanOntvangst),
    gezag,
    gezagHoudtTegen: gezagHoudtTegen(gezag, blokkades.length > 0),
    gezagsdragers,
    gezagOnzekerOp: gezag?.uitkomst === 'niet vastgesteld' ? gezag.tijdstip : null,
    geblokkeerdSinds: blokkades.map((b) => b.sinds).sort()[0] ?? null,
  };
}

export async function verwijzingBij(opslag: Jeugdwerkopslag, aanvraag: string): Promise<Verwijzing> {
  const verwijzing = await opslag.verwijzing(aanvraag);
  if (verwijzing === undefined) throw new Error('Een zaak na een verwijzing zonder verzoek van de aanbieder');
  return verwijzing;
}

/** Wat de aanbieder vroeg, zonder zijn commentaar en zonder wie er verwees. */
export type GevraagdInHetKort = Pick<
  GevraagdProduct,
  'referentie' | 'categorie' | 'code' | 'ingangsdatum' | 'einddatum' | 'omvang' | 'budget'
>;

const inHetKort = (v: Verwijzing): GevraagdInHetKort => ({
  referentie: v.referentie,
  categorie: v.categorie,
  code: v.code,
  ingangsdatum: v.ingangsdatum,
  einddatum: v.einddatum,
  omvang: v.omvang,
  budget: v.budget,
});

export interface GezagVoorDeConsulent {
  readonly uitkomst: Gezagsvaststelling;
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Het deel van de zaak dat er alleen na een verwijzing is; voor de consulent met de zaak (R-111). */
export interface VerwijzingVoorDeConsulent {
  readonly aanbieder: string;
  readonly verwijzer: Verwijzer;
  readonly gevraagd: GevraagdInHetKort;
  readonly commentaar: string | null;
  readonly gezagsdragerBekend: boolean | null;
  readonly buitenDezeRonde: RedenBuitenDezeRonde | null;
  /** De vragen van R-113 zonder antwoord. */
  readonly onbeantwoord: readonly Toetsvraag[];
  /** Waarom er na de toets niet kan worden toegekend, of null. */
  readonly toetsHoudtTegen: RedenVerwijzingstoets | null;
  readonly gezag: GezagVoorDeConsulent | null;
  readonly gezagHoudtTegen: RedenGezag | null;
  readonly gezagsdragers: readonly GezagsdragerOpDeZaak[];
}

/** Vaste velden, ook genest (ADR-0024 P6). Nooit een BSN of een adres. */
export const VERWIJZING_VELDEN = [
  'aanbieder',
  'verwijzer',
  'gevraagd',
  'commentaar',
  'gezagsdragerBekend',
  'buitenDezeRonde',
  'onbeantwoord',
  'toetsHoudtTegen',
  'gezag',
  'gezagHoudtTegen',
  'gezagsdragers',
] as const satisfies readonly (keyof VerwijzingVoorDeConsulent)[];

export const verwijzingVoorDeConsulent = (stand: StandNaVerwijzing): VerwijzingVoorDeConsulent => ({
  aanbieder: stand.verwijzing.naamAanbieder,
  verwijzer: stand.verwijzing.verwijzer,
  gevraagd: inHetKort(stand.verwijzing),
  commentaar: stand.verwijzing.commentaar,
  gezagsdragerBekend: stand.verwijzing.gezagsdragerBekend,
  buitenDezeRonde: stand.buitenDezeRonde,
  onbeantwoord: stand.onbeantwoord,
  toetsHoudtTegen: stand.toetsHoudtTegen,
  gezag: stand.gezag ? { uitkomst: stand.gezag.uitkomst, op: stand.gezag.tijdstip } : null,
  gezagHoudtTegen: stand.gezagHoudtTegen,
  gezagsdragers: stand.gezagsdragers,
});

/** Wat de consulent bij het besluit nodig heeft. */
export interface VerwijzingBijHetBesluit extends Pick<
  VerwijzingVoorDeConsulent,
  'gevraagd' | 'onbeantwoord' | 'toetsHoudtTegen' | 'gezagHoudtTegen' | 'buitenDezeRonde' | 'gezagsdragers'
> {
  /** Uit wie hij de gezagsdrager voor de toewijzing kiest; leeg als de aanbieder die al kent of als er maar één is. */
  readonly teKiezenGezagsdragers: readonly Pick<GezagsdragerOpDeZaak, 'id' | 'naam'>[];
}

export const BESLUIT_NA_VERWIJZING_VELDEN = [
  'gevraagd',
  'onbeantwoord',
  'toetsHoudtTegen',
  'gezagHoudtTegen',
  'buitenDezeRonde',
  'gezagsdragers',
  'teKiezenGezagsdragers',
] as const satisfies readonly (keyof VerwijzingBijHetBesluit)[];

export const verwijzingBijHetBesluit = (stand: StandNaVerwijzing): VerwijzingBijHetBesluit => ({
  gevraagd: inHetKort(stand.verwijzing),
  onbeantwoord: stand.onbeantwoord,
  toetsHoudtTegen: stand.toetsHoudtTegen,
  gezagHoudtTegen: stand.gezagHoudtTegen,
  buitenDezeRonde: stand.buitenDezeRonde,
  gezagsdragers: stand.gezagsdragers,
  teKiezenGezagsdragers:
    stand.verwijzing.gezagsdragerBekend === true || stand.gezagsdragers.length < 2
      ? []
      : stand.gezagsdragers.map(({ id, naam }) => ({ id, naam })),
});

/**
 * Wat de jeugdbesluitvormer ziet: wat er is gevraagd, wat de consulent antwoordde en wie de brief krijgt. Niet het commentaar van de aanbieder en niet de naam van de
 * arts: die heeft hij niet nodig.
 */
export interface VerwijzingTerVaststelling {
  readonly verwijzer: Verwijzer['type'];
  readonly gevraagd: GevraagdInHetKort;
  /** Wat de aanbieder vroeg, als het concept daarvan afwijkt; anders null. */
  readonly afwijking: string | null;
  readonly toets: Verwijzingstoets;
  readonly gezagsdragers: readonly string[];
}

export const VERWIJZING_TER_VASTSTELLING_VELDEN = [
  'verwijzer',
  'gevraagd',
  'afwijking',
  'toets',
  'gezagsdragers',
] as const satisfies readonly (keyof VerwijzingTerVaststelling)[];

export const verwijzingTerVaststelling = (
  { verwijzing, toets, gezagsdragers }: StandNaVerwijzing,
  inhoud: Besluitinhoud,
  aanbod: Aanbod | null,
): VerwijzingTerVaststelling => ({
  verwijzer: verwijzing.verwijzer.type,
  gevraagd: inHetKort(verwijzing),
  afwijking: afwijkingVan(verwijzing, inhoud, aanbod),
  toets,
  gezagsdragers: gezagsdragers.map((g) => g.naam),
});
