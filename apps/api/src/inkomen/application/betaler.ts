import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { DatabaseOnbereikbaar } from '../../gemeente/gemeente-databases.js';
import {
  NAVRAGEN_NA_UITVOERING_DAGEN,
  type Systeemstand,
  type Vergelijkuitkomst,
  vervolgOp,
  type Weigerreden,
} from '../domain/betaling.js';
import { BETALING } from './bijstand-betalen.js';
import {
  type AanTeBiedenBetaling,
  type FinancieelSysteem,
  GeenAntwoordVanFinancieelSysteem,
  type Systeemantwoord,
} from './financieel-systeem.js';

// R-069 Het betaalproces (docs/context/inkomen/regels.md; ADR-0049, optie 1B, 2A en 3A). Per opdracht, met een slot:
//
// 1. Vraag na of het financiële systeem het kenmerk kent. Kent het haar, dan geldt dat antwoord en volgt er geen aanbieding.
// 2. Kent het haar niet en mag ze worden aangeboden, leg dan eerst de poging vast, in een eigen transactie.
// 3. Bied haar dan pas aan. Het antwoord is een nieuwe rij. Zonder antwoord is de opdracht `onbekend`: de poging staat er, en gaat nooit vanzelf opnieuw.
// 4. Kent het systeem een opdracht die al is aangeboden niet, leg dat dan één keer vast. Een mens beslist of ze nog een keer mag.
//
// Na een herstel uit een back-up staat het betalen stil tot een mens het weer aanzet (migratie 0105). Stap 1 gaat door: elke opdracht zonder eindstand wordt één keer
// nagevraagd, ook een die nooit is aangeboden, en het proces legt vast wat daaruit kwam. Zo ziet een mens wat het financiële systeem weet voordat hij het
// betalen weer aanzet.
//
// Geeft het systeem geen antwoord, dan stopt de ronde voor deze gemeente: anders krijgt bij een storing elke opdracht een poging zonder uitkomst. Een andere fout
// bij één opdracht houdt de rest niet op.

export const BETALER = { id: 'betaler', rollen: ['systeem'] } as const;
const DOEL: Doel = 'bijstand betalen';

/** Een opdracht zoals het betaalproces haar ziet, zonder naam, rekeningnummer en bedrag. */
export interface OpenBetaling {
  readonly kenmerk: string;
  /** Het aantal pogingen tot nu toe. */
  readonly pogingen: number;
  /** Het aantal antwoorden tot nu toe, met `niet bekend` erbij. */
  readonly antwoorden: number;
  /** Wat het financiële systeem eerder zei, op volgorde. */
  readonly standen: readonly Systeemstand[];
  /** Het systeem kende de opdracht niet na de laatste poging. */
  readonly nietBekend: boolean;
  /** De betaalstop waarvoor deze opdracht nog moet worden vergeleken, of null. */
  readonly teVergelijken: string | null;
}

/** Wat het navragen na een herstel opleverde. Bij `tegenspraak` past het antwoord niet op wat het journaal al wist. */
export interface NieuweVergelijking {
  readonly stop: string;
  readonly kenmerk: string;
  readonly uitkomst: Vergelijkuitkomst;
  readonly tijdstip: string;
}

export interface NieuwBetaalantwoord {
  readonly kenmerk: string;
  readonly volgnummer: number;
  /** De poging waar het antwoord direct op kwam; null bij navragen. */
  readonly poging: number | null;
  readonly soort: Systeemstand | 'niet bekend';
  readonly reden: Weigerreden | null;
  readonly tijdstip: string;
}

/** Eén transactie op de database van de gemeente, met de rol betaler_<gemeente>. */
export interface Betaaltransactie {
  betaling(kenmerk: string): Promise<OpenBetaling | undefined>;
  /** Met het volgnummer van de rekening. Undefined als de opdracht nu niet mag worden aangeboden. */
  omAanTeBieden(kenmerk: string): Promise<(AanTeBiedenBetaling & { readonly rekening: number }) | undefined>;
  voegPogingToe(poging: { kenmerk: string; nummer: number; rekening: number; tijdstip: string }): Promise<void>;
  voegAntwoordToe(antwoord: NieuwBetaalantwoord): Promise<void>;
  voegVergelijkingToe(vergelijking: NieuweVergelijking): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Betaleropslag {
  /** Wat is vrijgegeven, al eens aangeboden of na een herstel nog te vergelijken, zonder wat is geweigerd, teruggeboekt of vóór `uitgevoerdSinds` uitgevoerd. Het langst geleden vrijgegeven eerst. */
  open(gemeente: GemeenteId, uitgevoerdSinds: string): Promise<readonly OpenBetaling[]>;
  /** Doet `werk` als niemand anders met deze opdracht bezig is. Het werk opent zelf zijn transacties. */
  metSlot(gemeente: GemeenteId, kenmerk: string, werk: () => Promise<void>): Promise<void>;
  binnen<T>(gemeente: GemeenteId, werk: (transactie: Betaaltransactie) => Promise<T>): Promise<T>;
}

export interface Betaalverslag {
  /** Aangeboden en beantwoord. */
  readonly aangeboden: number;
  /** Aangeboden zonder antwoord. */
  readonly onbekend: number;
  /** Nieuwe standen die bij navragen bleken. */
  readonly bijgewerkt: number;
  /** Eerder aangeboden, en het financiële systeem kent haar niet: een mens moet beslissen. */
  readonly nietBekend: number;
  /** De ronde stopte omdat het financiële systeem geen antwoord gaf. */
  readonly geenAntwoord: boolean;
  /** Een onverwachte fout bij één opdracht. De fout kan gegevens bevatten: alleen naar `log.fout`. */
  readonly onverwacht: readonly { readonly kenmerk: string; readonly fout: unknown }[];
}

/** Het financiële systeem zegt iets dat niet kan volgen op wat het eerder zei. Dat zoekt een mens uit. */
export class AntwoordKloptNiet extends Error {
  constructor() {
    super('Het financiële systeem spreekt een eerder antwoord tegen');
    this.name = 'AntwoordKloptNiet';
  }
}

const DAG_MS = 86_400_000;

export interface Betalerinstellingen {
  /** Zo lang wacht het proces met opnieuw navragen naar een opdracht die al is aangeboden. */
  readonly navraagNaSeconden: number;
}

export class Betaler {
  readonly #opslag: Betaleropslag;
  readonly #systeem: FinancieelSysteem;
  readonly #navraagNaMs: number;
  /**
   * Wanneer het proces voor het laatst navroeg, per opdracht. Alleen in het geheugen: navragen verandert niets, en na een herstart vraagt het alles één keer
   * opnieuw.
   */
  readonly #gevraagd = new Map<string, number>();

  constructor(opslag: Betaleropslag, systeem: FinancieelSysteem, instellingen: Betalerinstellingen) {
    eisDoel(BETALER, DOEL);
    this.#opslag = opslag;
    this.#systeem = systeem;
    this.#navraagNaMs = instellingen.navraagNaSeconden * 1000;
  }

  /** `naElk` loopt na elke opdracht. Geeft `stoppen` true, dan begint er geen volgende meer. */
  async ronde(
    gemeente: GemeenteId,
    nu: () => string,
    naElk: () => Promise<void> = () => Promise.resolve(),
    stoppen: () => boolean = () => false,
  ): Promise<Betaalverslag> {
    const telling = { aangeboden: 0, onbekend: 0, bijgewerkt: 0, nietBekend: 0 };
    const onverwacht: { kenmerk: string; fout: unknown }[] = [];
    const uitgevoerdSinds = new Date(Date.parse(nu()) - NAVRAGEN_NA_UITVOERING_DAGEN * DAG_MS).toISOString();
    for (const betaling of await this.#opslag.open(gemeente, uitgevoerdSinds)) {
      if (stoppen()) break;
      const { kenmerk } = betaling;
      if (!this.#isAanDeBeurt(gemeente, betaling, nu())) continue;
      let geenAntwoord = false;
      try {
        await this.#opslag.metSlot(gemeente, kenmerk, async () => {
          const uitkomst = await this.#verwerk(gemeente, kenmerk, nu);
          if (uitkomst !== undefined) telling[uitkomst] += 1;
          geenAntwoord = uitkomst === 'onbekend';
        });
      } catch (fout) {
        if (fout instanceof DatabaseOnbereikbaar) throw fout;
        if (fout instanceof GeenAntwoordVanFinancieelSysteem) geenAntwoord = true;
        else onverwacht.push({ kenmerk, fout });
      }
      await naElk();
      if (geenAntwoord) return { ...telling, geenAntwoord, onverwacht };
    }
    return { ...telling, geenAntwoord: false, onverwacht };
  }

  /** Een nieuwe opdracht altijd, en ook wat na een herstel nog moet worden vergeleken; verder pas na de wachttijd. */
  #isAanDeBeurt(
    gemeente: GemeenteId,
    { kenmerk, pogingen, antwoorden, teVergelijken }: OpenBetaling,
    nu: string,
  ): boolean {
    if ((pogingen === 0 && antwoorden === 0) || teVergelijken !== null) return true;
    const laatst = this.#gevraagd.get(`${gemeente}:${kenmerk}`);
    return laatst === undefined || Date.parse(nu) - laatst >= this.#navraagNaMs;
  }

  async #verwerk(
    gemeente: GemeenteId,
    kenmerk: string,
    nu: () => string,
  ): Promise<'aangeboden' | 'onbekend' | 'bijgewerkt' | 'nietBekend' | undefined> {
    const gezegd = await this.#systeem.vraagNa(gemeente, kenmerk);
    this.#gevraagd.set(`${gemeente}:${kenmerk}`, Date.parse(nu()));
    if (gezegd.length > 0)
      return (await this.#legVast(gemeente, kenmerk, gezegd, null, nu())) ? 'bijgewerkt' : undefined;

    // Vóór het aanbieden, in een eigen transactie: stopt het proces hierna, dan staat er een poging zonder uitkomst.
    const stap = await this.#opslag.binnen(gemeente, async (t) => {
      const betaling = await t.betaling(kenmerk);
      if (betaling === undefined) return undefined;
      if (betaling.standen.length > 0) {
        if (await this.#vergelijk(t, betaling, 'tegenspraak', nu())) return undefined;
        throw new AntwoordKloptNiet();
      }
      await this.#vergelijk(t, betaling, 'niet bekend', nu());
      const opdracht = await t.omAanTeBieden(kenmerk);
      if (opdracht !== undefined) {
        const nummer = betaling.pogingen + 1;
        await t.voegPogingToe({ kenmerk, nummer, rekening: opdracht.rekening, tijdstip: nu() });
        await t.schrijfAudit(auditregel('aanbieden aan het financiële systeem', kenmerk));
        return { opdracht, nummer };
      }
      if (betaling.pogingen === 0 || betaling.nietBekend) return undefined;
      const volgnummer = betaling.antwoorden + 1;
      const antwoord = { kenmerk, volgnummer, poging: betaling.pogingen, soort: 'niet bekend', reden: null } as const;
      await t.voegAntwoordToe({ ...antwoord, tijdstip: nu() });
      await t.schrijfAudit(auditregel('niet bekend bij het financiële systeem', kenmerk));
      return 'nietBekend' as const;
    });
    if (stap === undefined || stap === 'nietBekend') return stap;

    const { rekeningnummer, naam, bedrag } = stap.opdracht;
    let antwoord: readonly Systeemantwoord[];
    try {
      antwoord = await this.#systeem.biedAan(gemeente, { kenmerk, rekeningnummer, naam, bedrag });
    } catch (fout) {
      if (fout instanceof GeenAntwoordVanFinancieelSysteem) return 'onbekend';
      throw fout;
    }
    if (antwoord.length === 0) return 'onbekend';
    await this.#legVast(gemeente, kenmerk, antwoord, stap.nummer, nu());
    return 'aangeboden';
  }

  /** Na een herstel, één keer per opdracht. False als er niets te vergelijken is. */
  async #vergelijk(
    t: Betaaltransactie,
    { kenmerk, teVergelijken }: OpenBetaling,
    uitkomst: Vergelijkuitkomst,
    tijdstip: string,
  ): Promise<boolean> {
    if (teVergelijken === null) return false;
    await t.voegVergelijkingToe({ stop: teVergelijken, kenmerk, uitkomst, tijdstip });
    await t.schrijfAudit(auditregel('vergelijken na een herstel', kenmerk));
    return true;
  }

  /** Legt vast wat nog niet bekend was. False als er niets nieuws is. */
  #legVast(
    gemeente: GemeenteId,
    kenmerk: string,
    gezegd: readonly Systeemantwoord[],
    poging: number | null,
    tijdstip: string,
  ): Promise<boolean> {
    return this.#opslag.binnen(gemeente, async (t) => {
      const betaling = await t.betaling(kenmerk);
      if (betaling === undefined) return false;
      const nieuw = vervolgOp(betaling.standen, gezegd);
      if (nieuw === null) {
        if (await this.#vergelijk(t, betaling, 'tegenspraak', tijdstip)) return false;
        throw new AntwoordKloptNiet();
      }
      await this.#vergelijk(t, betaling, nieuw.length > 0 ? 'nieuwe stand' : 'gelijk', tijdstip);
      for (const [i, { stand, reden }] of nieuw.entries()) {
        const volgnummer = betaling.antwoorden + 1 + i;
        await t.voegAntwoordToe({ kenmerk, volgnummer, poging, soort: stand, reden, tijdstip });
        await t.schrijfAudit(auditregel(`stand ${stand}`, kenmerk));
      }
      return nieuw.length > 0;
    });
  }
}

const auditregel = (handeling: string, objectId: string): AuditRegel => ({
  actor: BETALER.id,
  actortype: 'systeem',
  handeling,
  objecttype: BETALING,
  objectId,
  doel: DOEL,
});
