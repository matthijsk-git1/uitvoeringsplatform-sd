import type { Doel } from '../../autorisatie/domain/doel.js';
import type { VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum, plusDagen, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Aansluiting, aansluitingVan } from '../domain/aansluiting.js';
import {
  afTeHandelen,
  type Betaalafhandeling,
  betaaldagfout,
  betaalkenmerk,
  type Betaalopdracht,
  type Betaalstand,
  betaalstandVan,
  betalenUiterlijk,
  isAangeboden,
  isDringend,
  opnieuwVanaf,
  redenNietVrijgeven,
  type Weigerreden,
} from '../domain/betaling.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import { toelichtingsfout } from '../domain/vervolg.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { inwonerVan } from './voortgang.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-069 Een toekenning klaarzetten om te betalen, en de opdracht vrijgeven (docs/context/inkomen/regels.md; ADR-0049, ADR-0050). Klaarzetten hoort bij het
// bekendmaken, in dezelfde transactie. Vrijgeven doet de uitkeringsadministrateur, voor de hele gemeente. Hij ziet alleen wat een betaling nodig heeft, en
// niet waarvoor ze is (IN-I4 in docs/dreigingsmodel/inkomen.md). De audit noemt het kenmerk, nooit een bedrag of een rekeningnummer.

const DOEL: Doel = 'bijstand betalen';
const ROL = 'uitkeringsadministrateur';
export const BETALING = 'inkomensbetaling';
const AANSLUITING = 'inkomensaansluiting';

/** Wat de uitkeringsadministrateur ziet. Elk veld erbij is een beslissing over privacy. */
export interface BetalingInDeLijst {
  readonly kenmerk: string;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly bedrag: Centen;
  /** Welk rekeningnummer dit is, voor het vrijgeven. */
  readonly rekening: number;
  readonly stand: Betaalstand;
  /** Alleen bij `geweigerd`, en alleen als het financiële systeem een reden gaf. */
  readonly weigerreden: Weigerreden | null;
  /** Hoe vaak ze is aangeboden; voor het besluit om haar opnieuw aan te bieden. */
  readonly pogingen: number;
  /** Vanaf welke dag een mens mag besluiten haar opnieuw aan te bieden; null als dat niet aan de orde is. */
  readonly opnieuwVanaf: Kalenderdatum | null;
  /** De laatste dag om te betalen; null als het besluit er na een herstel niet meer is. */
  readonly uiterlijk: Kalenderdatum | null;
  /** Die dag is over een week of eerder. */
  readonly dringend: boolean;
  /** Er ging al een betaling zonder besluit naar dit rekeningnummer: kijk of dit een tweede aanvraag voor hetzelfde is (ADR-0049, "Na een herstel"). */
  readonly eerderBetaald: boolean;
  /** Kan hij vastleggen dat er buiten het systeem is betaald? */
  readonly afTeHandelen: boolean;
  /** Waarom deze medewerker niets met haar kan doen, of null. */
  readonly houdtTegen: 'eigen zaak' | null;
}

export interface Betalingenlijst {
  /** Na een herstel uit een back-up biedt het betaalproces niets aan (`betalen-hervatten.ts`). */
  readonly staatStil: boolean;
  readonly betalingen: readonly BetalingInDeLijst[];
}

export interface Maandaansluiting extends Aansluiting {
  /** De eerste dag van de maand. */
  readonly maand: Kalenderdatum;
  /** Deze maand loopt nog, of moet nog komen. */
  readonly nogBezig: boolean;
}

export const BETALING_VELDEN = [
  'kenmerk',
  'naam',
  'rekeningnummer',
  'bedrag',
  'rekening',
  'stand',
  'weigerreden',
  'pogingen',
  'opnieuwVanaf',
  'uiterlijk',
  'dringend',
  'eerderBetaald',
  'afTeHandelen',
  'houdtTegen',
] as const satisfies readonly (keyof BetalingInDeLijst)[];

/**
 * Een toekenning die net is bekendgemaakt, in dezelfde transactie. Geeft het kenmerk van de nieuwe opdracht. Een afwijzing geeft geen opdracht.
 *
 * Na een herstel kan er al een opdracht van deze aanvraag zijn, bij een besluit dat weg is. Is die nooit aangeboden, dan komt de nieuwe ervoor in de plaats. Anders
 * komt er geen tweede: het geld kan al bij de inwoner zijn (ADR-0049, "Na een herstel").
 */
export async function zetBetalingKlaar(
  opslag: Inkomenswerkopslag,
  aanvraag: Pick<AanvraagMetToewijzing, 'id' | 'persoon' | 'datumVanOntvangst'>,
  { kern }: Pick<VastgesteldBesluit, 'kern'>,
  door: { readonly volgnummer: number; readonly actor: string; readonly tijdstip: string; readonly uuid: string },
): Promise<string | null> {
  if (kern.soort !== 'toekenning') return null;
  const rekening = await opslag.inkomensrekening(aanvraag.id);
  if (rekening === undefined) throw new Error('Een toekenning zonder rekeningnummer');
  const gevonden = await opslag.laatsteBetaalopdracht(aanvraag.id);
  if (gevonden !== undefined) await opslag.vergrendelBetaling(gevonden.kenmerk);
  // Nog een keer lezen: het betaalproces kan haar tot de lock hebben aangeboden (LES-0015).
  const eerder = gevonden && (await opslag.betaalopdracht(gevonden.kenmerk));
  if (eerder !== undefined && isAangeboden(eerder)) return null;
  const kenmerk = betaalkenmerk(door.uuid);
  await opslag.voegBetaalopdrachtToe({
    kenmerk,
    aanvraag: aanvraag.id,
    besluit: door.volgnummer,
    bedrag: kern.bedrag,
    naam: (await inwonerVan(opslag, aanvraag)).naam,
    rekeningnummer: rekening.rekeningnummer,
    vervangt: eerder?.kenmerk ?? null,
    actor: door.actor,
    tijdstip: door.tijdstip,
  });
  return kenmerk;
}

export class BijstandBetalen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Wat nog niet is uitgevoerd, vervangen of buiten het systeem betaald; een auditregel per opdracht. */
  async lijst(medewerker: Inkomensmedewerker): Promise<Betalingenlijst> {
    if (!heeftDoel(medewerker, ROL, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const opdrachten = await opslag.openBetaalopdrachten();
      for (const { kenmerk } of opdrachten) await opslag.schrijfAudit(regel(medewerker, 'raadplegen', kenmerk));
      const betalingen = opdrachten.map((opdracht) => this.#toon(medewerker, opdracht));
      return { staatStil: (await opslag.betaalstop()) !== undefined, betalingen };
    });
  }

  /** De aansluiting over de maand waar `dag` in valt, of over deze maand. Alleen aantallen en totalen; één auditregel met de maand. */
  async aansluiting(medewerker: Inkomensmedewerker, dag?: Kalenderdatum): Promise<Maandaansluiting> {
    if (!heeftDoel(medewerker, ROL, DOEL)) throw new GeenInkomensrol();
    const vandaag = dagInNederland(this.nu());
    const maand = kalenderdatum(`${(dag ?? vandaag).slice(0, 7)}-01`);
    const daarna = plusMaanden(maand, 1);
    return this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      await opslag.schrijfAudit(
        auditregelVanMedewerker(medewerker, 'raadplegen', maand.slice(0, 7), DOEL, AANSLUITING),
      );
      const verlopen = await opslag.betaalverlopen(maand, plusDagen(daarna, -1));
      return { maand, nogBezig: vandaag < daarna, ...aansluitingVan(maand, verlopen) };
    });
  }

  /** `rekening` is het rekeningnummer dat hij zag; is er intussen een ander, dan geeft hij niets vrij. */
  async geefVrij(medewerker: Inkomensmedewerker, kenmerk: string, rekening: number): Promise<BetalingInDeLijst> {
    return this.#opOpdracht(medewerker, kenmerk, 'vrijgeven', async (opslag, opdracht) => {
      // Na een herstel kan het besluit weg zijn, of opnieuw genomen; dan is er niets om op te betalen (ADR-0049).
      if (!opdracht.bijBesluit) return new InkomensstandPastNiet('besluit ontbreekt');
      if (opdracht.rekening.volgnummer !== rekening) return new InkomensstandPastNiet('rekeningnummer veranderd');
      if (opdracht.vrijgegeven) return new InkomensstandPastNiet('al vrijgegeven');
      await opslag.voegBetaalvrijgaveToe({ kenmerk, rekening, actor: medewerker.id, tijdstip: this.nu() });
      return { ...opdracht, vrijgegeven: true };
    });
  }

  /**
   * Na `onbekend`, als het financiële systeem de opdracht niet kent: het betaalproces mag haar nog één keer aanbieden, met hetzelfde kenmerk (ADR-0049, optie
   * 3A). `poging` is het aantal pogingen dat hij zag.
   */
  async biedOpnieuwAan(medewerker: Inkomensmedewerker, kenmerk: string, poging: number): Promise<BetalingInDeLijst> {
    return this.#opOpdracht(medewerker, kenmerk, 'opnieuw laten aanbieden', async (opslag, opdracht) => {
      const vanaf = opnieuwVanaf(opdracht);
      if (vanaf === null || opdracht.pogingen.length !== poging) {
        return new InkomensstandPastNiet('niet opnieuw aan te bieden');
      }
      const tijdstip = this.nu();
      if (dagInNederland(tijdstip) < vanaf) return new InkomensstandPastNiet('nog te vroeg om opnieuw aan te bieden');
      await opslag.voegBetaalbeslissingToe({ kenmerk, poging, actor: medewerker.id, tijdstip });
      const pogingen = opdracht.pogingen.map((p) => (p.nummer === poging ? { ...p, opnieuwBesloten: true } : p));
      return { ...opdracht, pogingen };
    });
  }

  /**
   * Het financiële systeem weigerde haar, er kan geen vervangende opdracht komen, en de gemeente betaalde op een andere manier (F8, V-I29). Hij verklaart dat; er is geen
   * bewijs uit het financiële systeem. Daarna staat ze niet meer in de lijst en kan het dossier dicht (R-071).
   */
  async legBuitenHetSysteemBetaaldVast(
    medewerker: Inkomensmedewerker,
    kenmerk: string,
    { betaaldOp, toelichting }: Omit<Betaalafhandeling, 'tijdstip'>,
  ): Promise<BetalingInDeLijst> {
    return this.#opOpdracht(medewerker, kenmerk, 'buiten het systeem betaald vastleggen', async (opslag, opdracht) => {
      if (!afTeHandelen(opdracht)) return new InkomensstandPastNiet('betaling niet af te handelen');
      const tijdstip = this.nu();
      const fout = toelichtingsfout(toelichting) ?? betaaldagfout(opdracht, betaaldOp, dagInNederland(tijdstip));
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      const afhandeling = { betaaldOp, toelichting, tijdstip };
      await opslag.voegBetaalafhandelingToe({ ...afhandeling, kenmerk, actor: medewerker.id });
      return { ...opdracht, afhandeling };
    });
  }

  /** Een handeling op één opdracht onder de lock van haar aanvraag, met een auditregel; ook als ze niet mag. */
  #opOpdracht(
    medewerker: Inkomensmedewerker,
    kenmerk: string,
    handeling: string,
    werk: (
      opslag: Inkomenswerkopslag,
      opdracht: Betaalopdracht,
    ) => Promise<Betaalopdracht | InkomensstandPastNiet | InkomensinvoerGeweigerd>,
  ): Promise<BetalingInDeLijst> {
    return werkOnderLock(
      this.transacties,
      medewerker,
      (wat) => regel(medewerker, wat, kenmerk),
      handeling,
      async (opslag) => {
        // De aanvraag van een opdracht verandert nooit. Eerst haar lock, dan lezen wat er nu geldt (LES-0015).
        const gevonden = heeftDoel(medewerker, ROL, DOEL) ? await opslag.betaalopdracht(kenmerk) : undefined;
        if (gevonden === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
        await opslag.vergrendelAanvraag(gevonden.aanvraag);
        const nu = await opslag.betaalopdracht(kenmerk);
        return nu === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: nu };
      },
      async (opslag, opdracht) => {
        const reden = redenNietVrijgeven(medewerker.id, opdracht);
        if (reden !== null) return { weigering: new InkomensinvoerGeweigerd(reden) };
        const uitkomst = await werk(opslag, opdracht);
        if (uitkomst instanceof Error) return { weigering: uitkomst };
        await opslag.schrijfAudit(regel(medewerker, handeling, kenmerk));
        return { klaar: this.#toon(medewerker, uitkomst) };
      },
    );
  }

  #toon(medewerker: Inkomensmedewerker, opdracht: Betaalopdracht): BetalingInDeLijst {
    return {
      kenmerk: opdracht.kenmerk,
      naam: opdracht.naam,
      rekeningnummer: opdracht.rekening.rekeningnummer,
      bedrag: opdracht.bedrag,
      rekening: opdracht.rekening.volgnummer,
      stand: betaalstandVan(opdracht),
      weigerreden: opdracht.weigerreden,
      pogingen: opdracht.pogingen.length,
      opnieuwVanaf: opnieuwVanaf(opdracht),
      uiterlijk: betalenUiterlijk(opdracht),
      dringend: isDringend(opdracht, dagInNederland(this.nu())),
      eerderBetaald: opdracht.eerderBetaald,
      afTeHandelen: afTeHandelen(opdracht),
      houdtTegen: redenNietVrijgeven(medewerker.id, opdracht),
    };
  }
}

const regel = (medewerker: Inkomensmedewerker, handeling: string, kenmerk: string) =>
  auditregelVanMedewerker(medewerker, handeling, kenmerk, DOEL, BETALING);
