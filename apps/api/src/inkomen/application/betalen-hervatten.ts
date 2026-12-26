import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  type Betaalstand,
  type Betaalstop,
  betaalstandVan,
  type BetalingNaHerstel,
  nogNaTeGaan,
  redenNietHervatten,
  type Vergelijkuitkomst,
} from '../domain/betaling.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING } from './bijstand-betalen.js';
import { InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { type Werkuitkomst, werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-069 Na een herstel uit een back-up staat het betalen stil (docs/context/inkomen/regels.md; ADR-0049, "Na een herstel"). De uitkeringsadministrateur ziet elke
// opdracht zonder eindstand naast wat het financiële systeem zegt, en apart de betalingen waarvan het besluit er niet meer is. Die gaat hij elk na. Daarna zet hij
// het betalen weer aan. De database toetst dezelfde voorwaarden (migratie 0105).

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

export interface BetalenStil {
  readonly stop: string;
  /** Wanneer het herstel was; ISO-tijdstip. */
  readonly begonnenOp: string;
  /** Het laatste moment dat de back-up kent; ISO-tijdstip, of null. */
  readonly sinds: string | null;
  /** Waarom het betalen nog niet aan kan, of null als het kan. */
  readonly wachtOp: ReturnType<typeof redenNietHervatten>;
  readonly betalingen: readonly BetalingOmNaTeGaan[];
}

export class BetalenHervatten {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Null als het betalen gewoon loopt. Een auditregel per betaling. */
  async inzien(medewerker: Inkomensmedewerker): Promise<BetalenStil | null> {
    if (!heeftDoel(medewerker, ROL, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const stil = await opslag.betaalstop();
      if (stil === undefined) return null;
      const betalingen = await opslag.betalingenNaHerstel(stil.id);
      for (const { opdracht } of betalingen) {
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen', opdracht.kenmerk, DOEL, BETALING));
      }
      return {
        stop: stil.id,
        begonnenOp: stil.begonnenOp,
        sinds: stil.sinds,
        wachtOp: redenNietHervatten(stil, betalingen),
        betalingen: betalingen.map(toon),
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

  /** Daarna biedt het betaalproces weer aan wat is vrijgegeven. */
  hervat(medewerker: Inkomensmedewerker, stop: string): Promise<void> {
    const regel = (handeling: string) => auditregelVanMedewerker(medewerker, handeling, stop, DOEL, BETAALSTOP);
    return this.#werk(medewerker, stop, 'betalen hervatten', regel, async (opslag, stil, betalingen) => {
      const reden = redenNietHervatten(stil, betalingen);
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
