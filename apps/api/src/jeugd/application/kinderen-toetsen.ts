import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { actorVanInwoner, inwonerAlsObject } from '../../personen/application/actor-van-inwoner.js';
import type { Brp, BrpPersoon } from '../../personen/application/brp.js';
import type { Gezagsbron, GezagOverKind } from '../../personen/application/gezagsbron.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import {
  type Bevoegdheid,
  type Bronantwoord,
  type Gezagsuitkomst,
  type Gezagsvraag,
  toetsBevoegdheid,
  toetsGezag,
} from '../domain/bevoegdheid.js';
import type { GetoetsteGemeentehandeling } from '../domain/taken.js';
import type { GetoetsteHandeling, Jeugdaanvraag, Jeugdopslag, Jeugdtransacties } from './jeugdopslag.js';

// R-039 De bevoegdheid van een ouder, bij elke handeling opnieuw (docs/context/jeugd/regels.md; ADR-0043). Elke use case voor
// een ouder begint hier: eerst lezen wat we weten, dan de bron vragen buiten een transactie, zodat niemand op een lock
// wacht zolang de bron nadenkt, en daarna in één transactie de vaststelling, de auditregel en het werk.

/** Mag niet, bestaat niet, of de bron zwijgt: voor de ouder altijd hetzelfde (JG-I1). De reden staat alleen in de audit. */
export class NietBeschikbaar extends Error {
  constructor() {
    super('Deze gegevens zijn niet beschikbaar');
    this.name = 'NietBeschikbaar';
  }
}

/** Weigert een token zonder de rol inwoner of met een rol die dit doel niet heeft; de route weigert dan al met 403. */
export function eisOuder(ouder: Inwoner, doel: Doel): void {
  if (!ouder.rollen.includes('inwoner') || !toetsDoel(ouder.rollen, doel).toegestaan) throw new GeenInwoner();
}

/** Een kind dat al in de administratie van de gemeente staat. */
export interface BekendKind {
  readonly persoon: string;
  readonly bsn: Bsn;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  /** Geldt er een blokkade voor deze ouder en dit kind? Los van een aanvraag van een andere ouder. */
  readonly geblokkeerd: boolean;
}

/** Het antwoord van de bron over één kind, en wat dat voor deze ouder betekent. */
export interface GetoetstKind {
  readonly bsn: Bsn;
  readonly antwoord: Bronantwoord;
  /** Zei de bron erbij dat het gezag in onderzoek is? */
  readonly inOnderzoek: boolean;
  readonly bevoegdheid: Bevoegdheid;
  /** Wat de BRP van de eigen gemeente over het kind zegt; undefined als het daar niet staat. */
  readonly gegevens: BrpPersoon | undefined;
}

/** Of deze ouder nu bij één eigen aanvraag mag, en wat er over de toets moet worden vastgelegd. */
export interface ToegangTotAanvraag {
  /** Het interne ID van de ouder, als de gemeente hem kent. */
  readonly persoon: string | undefined;
  /** Het kind van de aanvraag; undefined als de aanvraag niet bestaat. */
  readonly jeugdige: string | undefined;
  /** De aanvraag, alleen als deze ouder haar deed en nu bevoegd is. */
  readonly aanvraag: Jeugdaanvraag | undefined;
  /** Legt de toets vast, in de transactie van het werk. `uitkomst` als die onder de lock anders is dan de toets zei. */
  readonly legVast: (opslag: Jeugdopslag, uitkomst?: Gezagsuitkomst) => Promise<void>;
}

/** De verse toets van de aanvrager bij een handeling van de gemeente. */
export interface GetoetsteAanvrager {
  readonly bevoegdheid: Bevoegdheid<Gezagsuitkomst>;
  /** Legt de toets vast, in de transactie van de handeling. `uitkomst` als die onder de lock anders is dan de toets zei. */
  readonly legVast: (opslag: Pick<Jeugdopslag, 'voegVaststellingToe'>, uitkomst?: Gezagsuitkomst) => Promise<void>;
}

export async function persoonMetBsn(opslag: Jeugdopslag, bsn: Bsn): Promise<string | undefined> {
  return (await opslag.personen.metBsn(bsn))[0]?.id;
}

/** Het kind van een aanvraag, voor deze ouder. Het heeft altijd een BSN en een geboortedatum: het kwam uit de BRP. */
export async function bekendKind(
  opslag: Jeugdopslag,
  persoon: string,
  /** De ouder die nu handelt; undefined als de gemeente hem niet kent, en dan is er ook geen blokkade. */
  ouder: string | undefined,
): Promise<BekendKind> {
  const bsn = await opslag.personen.bsnVan(persoon);
  const rij = bsn === null ? undefined : (await opslag.personen.metBsn(bsn))[0];
  if (bsn === null || rij === undefined || rij.geboortedatum === null) {
    throw new Error('Een jeugdige zonder BSN of geboortedatum in de administratie');
  }
  const geblokkeerd = ouder !== undefined && (await opslag.isGeblokkeerd(ouder, persoon));
  return { persoon, bsn, geboortedatum: rij.geboortedatum, geblokkeerd };
}

const STIL: Bronantwoord = 'bron niet bereikbaar';

/** Undefined als de bron zwijgt of dit kind niet kent. */
export async function gezagVolgens(
  bron: Gezagsbron,
  gemeente: GemeenteId,
  kind: Bsn,
): Promise<GezagOverKind | undefined> {
  try {
    return await bron.gezagOver(gemeente, kind);
  } catch {
    return undefined;
  }
}

type Oordeel<B extends Bevoegdheid = Bevoegdheid> = Pick<GetoetstKind, 'antwoord' | 'inOnderzoek'> & {
  readonly bevoegdheid: B;
};

function gezagsvraag(ouder: Bsn, geblokkeerd: boolean, over: GezagOverKind | undefined): Gezagsvraag {
  return {
    geblokkeerd,
    antwoord: over?.antwoord ?? STIL,
    ouderHeeftGezag: over?.gezagsdragers.includes(ouder) ?? false,
    inOnderzoek: over?.inOnderzoek ?? false,
  };
}

/** Wat het antwoord van de bron nu betekent voor wat de gemeente aan deze ouder toekent, stuurt of over hem doorgeeft. */
export function gezagsoordeelOver(
  ouder: Bsn,
  { geblokkeerd }: Pick<BekendKind, 'geblokkeerd'>,
  over: GezagOverKind | undefined,
): Oordeel<Bevoegdheid<Gezagsuitkomst>> {
  const vraag = gezagsvraag(ouder, geblokkeerd, over);
  return { antwoord: vraag.antwoord, inOnderzoek: vraag.inOnderzoek, bevoegdheid: toetsGezag(vraag) };
}

/** Wat het antwoord van de bron nu voor deze ouder in het portaal betekent. */
export function oordeelOver(
  ouder: Bsn,
  { geboortedatum, geblokkeerd }: Pick<BekendKind, 'geboortedatum' | 'geblokkeerd'>,
  /** Geen antwoord over dit kind telt als een bron die zwijgt: dicht bij twijfel. */
  over: GezagOverKind | undefined,
  tijdstip: string,
): Oordeel {
  const vraag = gezagsvraag(ouder, geblokkeerd, over);
  const bevoegdheid = toetsBevoegdheid({
    ...vraag,
    geboortedatum: kalenderdatum(geboortedatum),
    dag: dagInNederland(tijdstip),
  });
  return { antwoord: vraag.antwoord, inOnderzoek: vraag.inOnderzoek, bevoegdheid };
}

export class KinderenToetsen {
  constructor(
    /** Met een tijdslimiet (`metTijdslimiet`): te laat telt als niet bereikbaar. */
    private readonly bron: Gezagsbron,
    private readonly brp: Brp,
    private readonly transacties: Jeugdtransacties,
    private readonly nieuwId: () => string,
  ) {}

  /** De bevoegdheid voor één bekend kind, nu. */
  async voorKind(ouder: Inwoner, kind: BekendKind, tijdstip: string): Promise<GetoetstKind> {
    const over = await gezagVolgens(this.bron, ouder.gemeente, kind.bsn);
    const gegevens = await this.brp.bevraag(ouder.gemeente, kind.bsn);
    return { bsn: kind.bsn, gegevens, ...oordeelOver(ouder.bsn, kind, over, tijdstip) };
  }

  /**
   * Of de aanvrager nu het gezag heeft, voor een handeling van de gemeente (R-043); zonder de leeftijdsgrens van het portaal. Undefined als de aanvraag niet bestaat.
   * Het BSN komt niet verder dan hier.
   */
  async vanDeAanvrager(
    gemeente: GemeenteId,
    aanvraag: string,
    handeling: GetoetsteGemeentehandeling,
    tijdstip: string,
  ): Promise<GetoetsteAanvrager | undefined> {
    const wie = await this.transacties.binnen(gemeente, async (opslag) => {
      const gevonden = await opslag.aanvraag(aanvraag);
      if (gevonden === undefined) return undefined;
      const bsn = await opslag.personen.bsnVan(gevonden.aanvrager);
      if (bsn === null) throw new Error('Een aanvrager zonder BSN in de administratie');
      return { gevonden, bsn, kind: await bekendKind(opslag, gevonden.jeugdige, gevonden.aanvrager) };
    });
    if (wie === undefined) return undefined;
    const { gevonden, bsn, kind } = wie;
    const over = await gezagVolgens(this.bron, gemeente, kind.bsn);
    const getoetst = gezagsoordeelOver(bsn, kind, over);
    return {
      bevoegdheid: getoetst.bevoegdheid,
      legVast: (opslag, uitkomst = getoetst.bevoegdheid.uitkomst) =>
        this.legVast(
          opslag,
          { ...getoetst, bevoegdheid: { uitkomst } },
          { ouder: gevonden.aanvrager, jeugdige: gevonden.jeugdige },
          { aanvraag, handeling, tijdstip },
        ),
    };
  }

  /** De toegang tot één eigen aanvraag, op dit moment (V-J24). De bron wordt buiten een transactie gevraagd. */
  async voorAanvraag(
    ouder: Inwoner,
    id: string,
    tijdstip: string,
    handeling: 'raadplegen' | 'instemmen' = 'raadplegen',
  ): Promise<ToegangTotAanvraag> {
    const { persoon, gevonden, kind } = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const aanvraag = await opslag.aanvraag(id);
      const wie = await persoonMetBsn(opslag, ouder.bsn);
      return {
        persoon: wie,
        gevonden: aanvraag,
        kind: aanvraag && (await bekendKind(opslag, aanvraag.jeugdige, wie)),
      };
    });
    // Ook voor wie niet de aanvrager is: dan legt de toets vast wat de bron over deze ouder zei (V-J5).
    const getoetst = kind && (await this.voorKind(ouder, kind, tijdstip));
    const mag = gevonden?.aanvrager === persoon && getoetst?.bevoegdheid.uitkomst === 'bevoegd';
    return {
      persoon,
      jeugdige: kind?.persoon,
      aanvraag: mag ? gevonden : undefined,
      legVast: async (opslag, uitkomst = getoetst?.bevoegdheid.uitkomst) => {
        if (getoetst === undefined || uitkomst === undefined) return;
        const wie = { ouder: persoon, jeugdige: kind?.persoon };
        await this.legVast(opslag, { ...getoetst, bevoegdheid: { uitkomst } }, wie, {
          aanvraag: id,
          handeling,
          tijdstip,
        });
      },
    };
  }

  /**
   * De kinderen van wie de bron deze ouder nu als gezagsdrager noemt, en daarbij de kinderen voor wie deze ouder eerder
   * aanvroeg: is het gezag weg of zwijgt de bron, dan wordt ook dat vastgelegd (V-J4, V-J7).
   */
  async alleKinderen(ouder: Inwoner, tijdstip: string): Promise<readonly GetoetstKind[]> {
    const eerder = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      const persoon = await persoonMetBsn(opslag, ouder.bsn);
      if (persoon === undefined) return [];
      const kinderen = new Set((await opslag.aanvragenVan(persoon)).map((a) => a.jeugdige));
      const bekend: BekendKind[] = [];
      for (const kind of kinderen) bekend.push(await bekendKind(opslag, kind, persoon));
      return bekend;
    });
    let genoemd: readonly GezagOverKind[];
    try {
      genoemd = await this.bron.kinderenVan(ouder.gemeente, ouder.bsn);
    } catch {
      genoemd = [];
    }

    const getoetst: GetoetstKind[] = [];
    for (const over of genoemd) {
      const gegevens = await this.brp.bevraag(ouder.gemeente, over.kind);
      // Een kind dat niet in de BRP van deze gemeente staat, kennen we niet: ook geen geboortedatum om op te toetsen.
      const bekend = eerder.find((k) => k.bsn === over.kind);
      const geboortedatum = gegevens?.geboortedatum ?? bekend?.geboortedatum;
      if (geboortedatum === undefined) continue;
      // Een blokkade hoort bij een aanvraag van deze ouder, dus zonder eerdere aanvraag is er geen.
      const kind = { geboortedatum, geblokkeerd: bekend?.geblokkeerd ?? false };
      getoetst.push({ bsn: over.kind, gegevens, ...oordeelOver(ouder.bsn, kind, over, tijdstip) });
    }
    for (const kind of eerder.filter((k) => !genoemd.some((over) => over.kind === k.bsn))) {
      getoetst.push(await this.voorKind(ouder, kind, tijdstip));
    }
    return getoetst;
  }

  /**
   * Legt de toets vast. Alleen als de ouder en het kind allebei in de administratie staan (R-039), en niet als de jeugdige
   * zelf is ingelogd: dan is er geen ouder om iets over vast te stellen.
   */
  async legVast(
    opslag: Pick<Jeugdopslag, 'voegVaststellingToe'>,
    getoetst: Omit<Oordeel, 'bevoegdheid'> & { readonly bevoegdheid: Pick<Bevoegdheid, 'uitkomst'> },
    wie: { readonly ouder: string | undefined; readonly jeugdige: string | undefined },
    bij: { readonly aanvraag: string | null; readonly handeling: GetoetsteHandeling; readonly tijdstip: string },
  ): Promise<void> {
    if (wie.ouder === undefined || wie.jeugdige === undefined || wie.ouder === wie.jeugdige) return;
    await opslag.voegVaststellingToe({
      id: `JV-${this.nieuwId()}`,
      ouder: wie.ouder,
      jeugdige: wie.jeugdige,
      ...bij,
      bron: this.bron.naam,
      antwoord: getoetst.antwoord,
      inOnderzoek: getoetst.inOnderzoek,
      uitkomst: getoetst.bevoegdheid.uitkomst,
    });
  }
}

/** De auditregel van een ouder. `namens` is het interne ID van het kind, en ontbreekt als de gemeente het niet kent. */
export function auditregelVanOuder(
  ouder: Inwoner,
  persoon: string | undefined,
  regel: Pick<AuditRegel, 'handeling' | 'doel'> & {
    readonly namens?: string | undefined;
    /** Het object; zonder object de ouder zelf. */
    readonly object?: Pick<AuditRegel, 'objecttype' | 'objectId'>;
  },
): AuditRegel {
  return {
    ...actorVanInwoner(ouder, persoon),
    handeling: regel.handeling,
    ...(regel.object ?? inwonerAlsObject(ouder, persoon)),
    doel: regel.doel,
    ...(regel.namens !== undefined && { namens: regel.namens }),
  };
}
