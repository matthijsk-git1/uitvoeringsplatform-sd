import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  type Betaalstand,
  type Betaalstop,
  betaalstandVan,
  type BetalingNaHerstel,
  type GevondenBetaling,
  nogNaTeGaan,
  redenNietHervatten,
  redenNietKoppelen,
  type Systeemstand,
  type Vergelijkuitkomst,
} from '../domain/betaling.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import { AANVRAAG, InkomensaanvraagNietGevonden } from './aanvrager.js';
import type { AanvraagMetRekeningnummer } from './betalingopslag.js';
import { BETALING } from './bijstand-betalen.js';
import { inwonerVan } from './bijstand-behandelen.js';
import { InkomensstandPastNiet, type Standreden } from './bijstand-beoordelen.js';
import { type Werkuitkomst, werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-069 Na een herstel uit een back-up staat het betalen stil (docs/context/inkomen/regels.md; ADR-0049, "Na een herstel"). De uitkeringsadministrateur ziet elke
// opdracht zonder eindstand naast wat het financiële systeem zegt, en apart de betalingen waarvan het besluit er niet meer is. Die gaat hij elk na. Daarna zet hij
// het betalen weer aan. De database toetst dezelfde voorwaarden (migratie 0105).
//
// Was de hele database weg, dan leest het betaalproces eerst uit het financiële systeem wat er na de back-up is betaald (migratie 0106, V-I21). Hij zegt van elke
// gevonden betaling bij welke aanvraag ze hoort, of dat die er niet meer is. Pas daarna kan het betalen weer aan.

const DOEL: Doel = 'bijstand betalen';
const ROL = 'uitkeringsadministrateur';
export const BETAALSTOP = 'inkomensbetaalstop';

/** Wat de uitkeringsadministrateur ziet. Elk veld erbij is een beslissing over privacy. */
export interface BetalingOmNaTeGaan {
  readonly kenmerk: string;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly bedrag: Centen;
  readonly stand: Betaalstand;
  /** Wat het financiële systeem na het herstel zei; null als dat nog niet is gevraagd. */
  readonly vergelijking: Vergelijkuitkomst | null;
  /** Het besluit is er niet meer, of is na het herstel opnieuw genomen. Het geld kan al bij de inwoner zijn. */
  readonly zonderBesluit: boolean;
  /** Alleen bij `zonderBesluit`: een mens keek ernaar. */
  readonly nagegaan: boolean;
}

export const BETALING_OM_NA_TE_GAAN_VELDEN = [
  'kenmerk',
  'naam',
  'rekeningnummer',
  'bedrag',
  'stand',
  'vergelijking',
  'zonderBesluit',
  'nagegaan',
] as const satisfies readonly (keyof BetalingOmNaTeGaan)[];

/** Een betaling van na de back-up die alleen het financiële systeem nog kent. Elk veld erbij is een beslissing over privacy. */
export interface BetalingOmTeKoppelen {
  readonly kenmerk: string;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly bedrag: Centen;
  /** Wanneer het financiële systeem haar ontving; ISO-tijdstip. */
  readonly ontvangenOp: string;
  /** Hoe het ermee stond toen de lijst werd gelezen. */
  readonly stand: Systeemstand;
  readonly uitkomst: 'aanvraag' | 'geen aanvraag' | null;
  /** Zolang er geen uitkomst is: de aanvragen met dit rekeningnummer. Niet waarvoor ze zijn (IN-I4). */
  readonly mogelijk: readonly { readonly zaaknummer: string; readonly datumVanOntvangst: Kalenderdatum }[];
}

export const BETALING_OM_TE_KOPPELEN_VELDEN = [
  'kenmerk',
  'naam',
  'rekeningnummer',
  'bedrag',
  'ontvangenOp',
  'stand',
  'uitkomst',
  'mogelijk',
] as const satisfies readonly (keyof BetalingOmTeKoppelen)[];

export interface BetalenStil {
  readonly stop: string;
  /** Wanneer het herstel was; ISO-tijdstip. */
  readonly begonnenOp: string;
  /** Het laatste moment dat de back-up kent; ISO-tijdstip, of null. */
  readonly sinds: string | null;
  /** Waarom het betalen nog niet aan kan, of null als het kan. */
  readonly wachtOp: ReturnType<typeof redenNietHervatten>;
  readonly betalingen: readonly BetalingOmNaTeGaan[];
  /** Alleen als de database de back-up niet kende. */
  readonly gevonden: readonly BetalingOmTeKoppelen[];
}

export class BetalenHervatten {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Null als het betalen gewoon loopt. Een auditregel per betaling, en per aanvraag die bij een gevonden betaling kan horen. */
  async inzien(medewerker: Inkomensmedewerker): Promise<BetalenStil | null> {
    if (!heeftDoel(medewerker, ROL, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const stil = await opslag.betaalstop();
      if (stil === undefined) return null;
      const betalingen = await opslag.betalingenNaHerstel(stil.id);
      for (const { opdracht } of betalingen) {
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen', opdracht.kenmerk, DOEL, BETALING));
      }
      const gevonden = await opslag.gevondenBetalingen();
      const open = gevonden.filter(({ uitkomst }) => uitkomst === null);
      const aanvragen = await opslag.aanvragenMetRekeningnummer(open.map(({ rekeningnummer }) => rekeningnummer));
      for (const { kenmerk } of gevonden) {
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen', kenmerk, DOEL, BETALING));
      }
      for (const aanvraag of new Set(aanvragen.map((a) => a.aanvraag))) {
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen', aanvraag, DOEL, AANVRAAG));
      }
      return {
        stop: stil.id,
        begonnenOp: stil.begonnenOp,
        sinds: stil.sinds,
        wachtOp: redenNietHervatten(stil, betalingen, gevonden),
        betalingen: betalingen.map(toon),
        gevonden: gevonden.map((g) => toonGevonden(g, aanvragen)),
      };
    });
  }

  /** Hij keek naar deze betaling zonder besluit, en zocht uit of de inwoner opnieuw aanvroeg. */
  gaNa(medewerker: Inkomensmedewerker, stop: string, kenmerk: string): Promise<void> {
    const regel = (handeling: string) => auditregelVanMedewerker(medewerker, handeling, kenmerk, DOEL, BETALING);
    return this.#werk(medewerker, stop, 'nagaan na een herstel', regel, async (opslag, _stil, betalingen) => {
      const betaling = betalingen.find(({ opdracht }) => opdracht.kenmerk === kenmerk);
      if (betaling === undefined) return new InkomensaanvraagNietGevonden();
      if (!nogNaTeGaan(betaling)) return new InkomensstandPastNiet('niets na te gaan');
      await opslag.voegNagegaanToe({ stop, kenmerk, actor: medewerker.id, tijdstip: this.nu() });
      return null;
    });
  }

  /**
   * Hij zegt bij welke aanvraag een gevonden betaling hoort; `zaaknummer` is null als die er niet meer is. Ze komt dan in het betaaljournaal van die aanvraag, en er
   * komt geen tweede (V-I21).
   */
  koppel(medewerker: Inkomensmedewerker, stop: string, kenmerk: string, zaaknummer: string | null): Promise<void> {
    const regel = (handeling: string) => auditregelVanMedewerker(medewerker, handeling, kenmerk, DOEL, BETALING);
    const handeling = zaaknummer === null ? 'geen aanvraag na een herstel' : 'koppelen na een herstel';
    return this.#werk(medewerker, stop, handeling, regel, async (opslag, _stil, betalingen) => {
      const gevonden = await opslag.gevondenBetalingen();
      const betaling = gevonden.find((g) => g.kenmerk === kenmerk);
      if (betaling === undefined) return new InkomensaanvraagNietGevonden();
      if (betaling.uitkomst !== null) return new InkomensstandPastNiet('niets na te gaan');
      let id: string | null = null;
      if (zaaknummer !== null) {
        id = (await opslag.aanvraagMetZaaknummer(zaaknummer)) ?? null;
        if (id === null) return new InkomensstandPastNiet('zaaknummer onbekend');
        const reden = await redenBijAanvraag(opslag, id, betaling, gevonden, betalingen);
        if (reden !== null) return new InkomensstandPastNiet(reden);
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'betaling koppelen', id, DOEL, AANVRAAG));
      }
      await opslag.voegUitkomstToe({ kenmerk, aanvraag: id, actor: medewerker.id, tijdstip: this.nu() });
      return null;
    });
  }

  /** Daarna biedt het betaalproces weer aan wat is vrijgegeven. */
  hervat(medewerker: Inkomensmedewerker, stop: string): Promise<void> {
    const regel = (handeling: string) => auditregelVanMedewerker(medewerker, handeling, stop, DOEL, BETAALSTOP);
    return this.#werk(medewerker, stop, 'betalen hervatten', regel, async (opslag, stil, betalingen) => {
      const reden = redenNietHervatten(stil, betalingen, await opslag.gevondenBetalingen());
      if (reden !== null) return new InkomensstandPastNiet(reden);
      await opslag.hervatBetalen({ actor: medewerker.id, tijdstip: this.nu() });
      return null;
    });
  }

  /** `stop` is de stop die hij zag. Is er intussen een ander herstel geweest, of loopt het betalen weer, dan gebeurt er niets. */
  #werk(
    medewerker: Inkomensmedewerker,
    stop: string,
    handeling: string,
    regel: (handeling: string) => AuditRegel,
    werk: (
      opslag: Inkomenswerkopslag,
      stil: Betaalstop,
      betalingen: readonly BetalingNaHerstel[],
    ) => Promise<Error | null>,
  ): Promise<void> {
    return werkOnderLock(
      this.transacties,
      medewerker,
      regel,
      handeling,
      async (opslag): Promise<Werkuitkomst<Betaalstop>> => {
        if (!heeftDoel(medewerker, ROL, DOEL)) return { weigering: new InkomensaanvraagNietGevonden() };
        await opslag.vergrendelBetaalstop();
        const stil = await opslag.betaalstop();
        return stil?.id === stop
          ? { klaar: stil }
          : { weigering: new InkomensstandPastNiet('betalen staat niet stil') };
      },
      async (opslag, stil) => {
        const weigering = await werk(opslag, stil, await opslag.betalingenNaHerstel(stop));
        if (weigering !== null) return { weigering };
        await opslag.schrijfAudit(regel(handeling));
        return { klaar: undefined };
      },
    );
  }
}

/** Neemt de lock op de aanvraag: tot de koppeling er staat, wordt er geen nieuwe betaling voor klaargezet. */
async function redenBijAanvraag(
  opslag: Inkomenswerkopslag,
  id: string,
  { naam, kenmerk }: GevondenBetaling,
  gevonden: readonly GevondenBetaling[],
  betalingen: readonly BetalingNaHerstel[],
): Promise<Standreden | null> {
  await opslag.vergrendelAanvraag(id);
  const aanvraag = await opslag.aanvraag(id);
  if (aanvraag === undefined) return 'zaaknummer onbekend';
  if ((await inwonerVan(opslag, aanvraag)).naam !== naam) return 'andere inwoner';
  // De oudste eerst: een latere betaling kan een vervangende zijn voor een die terugkwam, en komt dan ervoor in de plaats.
  const oudste = gevonden.find((g) => g.uitkomst === null && g.naam === naam);
  if (oudste?.kenmerk !== kenmerk) return 'eerst de oudere betaling';
  const eerder = await opslag.laatsteBetaalopdracht(id);
  const vergeleken = betalingen.find(({ opdracht }) => opdracht.kenmerk === eerder?.kenmerk)?.vergelijking ?? null;
  return redenNietKoppelen(eerder, vergeleken);
}

const toonGevonden = (
  { uitkomst, ...betaling }: GevondenBetaling,
  aanvragen: readonly AanvraagMetRekeningnummer[],
): BetalingOmTeKoppelen => ({
  kenmerk: betaling.kenmerk,
  naam: betaling.naam,
  rekeningnummer: betaling.rekeningnummer,
  bedrag: betaling.bedrag,
  ontvangenOp: betaling.ontvangenOp,
  stand: betaling.stand,
  uitkomst: uitkomst && (uitkomst.aanvraag === null ? 'geen aanvraag' : 'aanvraag'),
  mogelijk:
    uitkomst === null
      ? aanvragen
          .filter((a) => a.rekeningnummer === betaling.rekeningnummer)
          .map(({ zaaknummer, datumVanOntvangst }) => ({ zaaknummer, datumVanOntvangst }))
      : [],
});

const toon = ({ opdracht, vergelijking, nagegaan }: BetalingNaHerstel): BetalingOmNaTeGaan => ({
  kenmerk: opdracht.kenmerk,
  naam: opdracht.naam,
  rekeningnummer: opdracht.rekening.rekeningnummer,
  bedrag: opdracht.bedrag,
  stand: betaalstandVan(opdracht),
  vergelijking,
  zonderBesluit: opdracht.zonderBesluit,
  nagegaan: opdracht.zonderBesluit && nagegaan,
});
