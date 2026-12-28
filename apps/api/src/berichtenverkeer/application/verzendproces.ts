import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';
import { retourberichtUitgebleven } from '../domain/retourtermijn.js';
import {
  aanDeBeurt,
  OPNIEUW_NA_TRANSPORTFOUT_SECONDEN,
  retourPastBij,
  type UitkomstPoging,
  type UitkomstRetour,
  type Verzendpoging,
  volgendVolgnummer,
} from '../domain/verzending.js';
import { OngeldigBericht, type Retourlezer } from './berichtenformaat.js';
import type { Aanbieding, AangenomenBericht, Keten } from './keten.js';

// Het verzendproces voor elk domein met berichtenverkeer (ADR-0044, optie 1A; R-032 en R-033 in
// docs/context/wmo-aanvraag/regels.md, R-045 in docs/context/jeugd/regels.md). Per gemeente loopt het de wachtrij van één domein af:
// eerst de berichten die te versturen zijn, dan de berichten die op hun retourbericht wachten. Per bericht eerst een slot, zodat
// twee verzenders nooit hetzelfde bericht doen; binnen het slot opnieuw kijken of het nog aan de beurt is. Het maakt geen
// XML en kent geen domein: het domein levert de wachtrij, het formaat, het doel, de toets vlak voor het verzenden en de taak.
// - Elke poging is een rij en een auditregel van de systeemactor `ketenverzender`, met het doel van het domein. De
//   verstrekking telt pas als het bericht is aangenomen (GC-167): die regel heet `verstrekken aan aanbieder`; een
//   transportfout `verstrekken aan aanbieder mislukt`.
// - De poging staat vast vóór het aanbieden, in een eigen transactie: een rij met de uitkomst `onbekend` en de auditregel
//   `verstrekken aan aanbieder begonnen` (AUD-044, GC-231). Pas daarna gaat het bericht weg, en dan volgt de uitkomst. Mislukt dat
//   laatste, dan blijft `onbekend` staan en ziet de consulent dat bij de zaak.
// - Een retourbericht wordt eerst getoetst op het formaat en moet bij het bericht horen (KB-S2, KB-T3). Bewaard
//   worden alleen de uitkomst, de retourcodes en het kenmerk van het retourbericht, nooit de cliënt erin (KB-I7).
//   Het verwerken schrijft een auditregel `retourbericht verwerken` (K6).
// - De reden van een transportfout of van een geweigerd retourbericht komt niet in de database, de audit of de
//   log: ze kan gegevens uit het bericht bevatten (KB-I3).
// [A] Mislukt de transactie nadat de keten het bericht aannam, dan gaat het na de wachttijd nog eens, met
// dezelfde identificatie; de keten keurt een dubbele af (TR056).
// - Een afkeurend retourbericht wordt meteen een taak, in dezelfde transactie. Is een bericht na de retourtermijn, gerekend
//   vanaf zijn dagtekening, nog door geen keten aangenomen (alleen transportfouten), dan een taak `niet verzonden` met de
//   auditregel `bericht niet verzonden`; het proces blijft het aanbieden. Blijft het retourbericht uit, dan ontstaat de taak
//   op de eerste werkdag na de retourtermijn, gerekend vanaf de dag waarop de keten het bericht aannam (Nederlandse tijd), met
//   een auditregel `retourbericht uitgebleven`. Hoogstens één taak per bericht.
// - Een onverwachte fout bij één bericht houdt de andere niet tegen (AUD-043): het bericht komt in `onverwacht`, en zo in de log,
//   en krijgt na de retourtermijn dezelfde taak als een bericht zonder antwoord.
// [A] Een dag buiten de feestdagentabel geeft een fout (ADR-0015); elk bericht dat die dag nodig heeft, staat dan elke ronde
// in de log, tot de tabel is aangevuld.

/** De vaste systeemactor van de toewijzing en het berichtenverkeer (ADR-0038, optie 1A). */
export const KETENVERZENDER = { id: 'ketenverzender', rollen: ['systeem'] } as const;

/** [A] Zo lang wacht de verzender op één antwoord van de keten; daarna telt het als transportfout (KB-D1). */
export const KETEN_TIMEOUT_MS = 10_000;

export interface BerichtInWachtrij extends AangenomenBericht {
  /** JJJJ-MM-DD: de dagtekening in het bericht. */
  readonly dagtekening: string;
}

export interface NieuwePoging {
  readonly bericht: string;
  readonly volgnummer: number;
  readonly tijdstip: string;
  readonly uitkomst: UitkomstPoging;
}

export interface NieuwRetourbericht {
  readonly bericht: string;
  readonly uitkomst: UitkomstRetour;
  readonly retourcodes: readonly string[];
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: string;
  readonly ontvangenOp: string;
}

/**
 * Waarom een bericht iemand nodig heeft: `afgekeurd`, het antwoord bleef uit na de retourtermijn, of geen keten nam het aan
 * binnen die termijn.
 */
export type Aanleiding = 'afgekeurd' | 'uitgebleven' | 'niet verzonden';

/** Binnen de transactie met het slot op één bericht. Een domein voegt toe wat het voor zijn taak nodig heeft. */
export interface Verzendopslag {
  bericht(id: string): Promise<BerichtInWachtrij | undefined>;
  /**
   * De inhoud, met persoonsgegevens: alleen gelezen om het bericht aan te bieden. Een domein mag hem na de aanname weigeren
   * (undefined); Jeugd doet dat (R-044 van jeugd, migratie 0055).
   */
  inhoud(id: string): Promise<string | undefined>;
  pogingen(bericht: string): Promise<Verzendpoging[]>;
  heeftRetourbericht(bericht: string): Promise<boolean>;
  voegPogingToe(poging: NieuwePoging): Promise<void>;
  /** De uitkomst van een poging die nog `onbekend` is; één keer, daarna staat ze vast. */
  legUitkomstVast(bericht: string, volgnummer: number, uitkomst: Aanbieding): Promise<void>;
  voegRetourberichtToe(retour: NieuwRetourbericht): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Verzendtransacties<O extends Verzendopslag> {
  /** De berichten die nu te versturen kunnen zijn, oudste eerst, hoogstens een vast aantal per ronde. */
  teVersturen(gemeente: GemeenteId, nu: string, opnieuwNaSeconden: number): Promise<string[]>;
  /** De berichten die zijn aangenomen en nog geen retourbericht hebben, oudste eerst, hoogstens een vast aantal. */
  wachtendOpRetour(gemeente: GemeenteId): Promise<string[]>;
  /**
   * Werk in een transactie met een slot op het bericht; undefined als een andere verzender het slot heeft. Met `wacht` wacht het op het
   * slot in plaats van het bericht over te slaan.
   */
  metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: O) => Promise<T>,
    wacht?: boolean,
  ): Promise<T | undefined>;
}

/** Wat een domein aan het verzendproces levert (ADR-0044, optie 1A). */
export interface Verzenddomein<O extends Verzendopslag> {
  /** Het doel van de verstrekking (R-005): in elke auditregel, en geëist bij het opstarten. */
  readonly doel: Doel;
  /** Hoe een bericht van dit domein in de audit heet. */
  readonly objecttype: string;
  /** De eigen wachtrij van het domein (optie 2A). */
  readonly transacties: Verzendtransacties<O>;
  readonly keten: Keten;
  readonly formaat: Retourlezer;
  /**
   * De toets vlak voor elke poging, binnen het slot. False: het bericht mag nu niet weg. Dan is er geen poging en blijft het
   * klaarstaan; het domein maakt hier zelf de taak met de reden. Zonder deze toets mag een bericht altijd weg.
   */
  magWeg?(gemeente: GemeenteId, bericht: string, nu: string, opslag: O): Promise<boolean>;
  /** Maakt de taak bij de zaak van het bericht; false als die er al is. */
  maakTaak(bericht: string, aanleiding: Aanleiding, opslag: O, nu: string): Promise<boolean>;
}

export interface Rondeverslag {
  readonly aangenomen: number;
  readonly transportfouten: number;
  readonly goedgekeurd: number;
  readonly afgekeurd: number;
  /** Berichten waarvan het retourbericht na de retourtermijn nog uitblijft en die nu een taak kregen (R-032). */
  readonly uitgebleven: number;
  /** Berichten die na de retourtermijn nog door geen keten zijn aangenomen en die nu een taak kregen (R-032). */
  readonly nietVerzonden: number;
  /** Berichten die van het eigen domein nu niet weg mogen: geen poging gedaan. */
  readonly tegengehouden: number;
  /** Berichten met een retourbericht dat niet is verwerkt: ongeldig, of het hoort niet bij het bericht (interne ID's). */
  readonly geweigerdeRetourberichten: readonly string[];
  /** Berichten waarvan het verwerken een onverwachte fout gaf. De volgende ronde probeert ze opnieuw. */
  readonly onverwacht: readonly MisluktBericht[];
}

export interface Verzendinstellingen {
  readonly opnieuwNaSeconden?: number;
  readonly timeoutMs?: number;
}

type Verzenduitkomst = { readonly poging: Aanbieding; readonly taak: boolean } | 'tegengehouden';
/** Een poging die vastligt en nog moet gebeuren. */
interface BegonnenPoging {
  readonly volgnummer: number;
  readonly bericht: BerichtInWachtrij;
  readonly inhoud: string;
}
type Retouruitkomst = UitkomstRetour | 'geweigerd' | 'uitgebleven' | 'geweigerd en uitgebleven';

export class Verzendproces<O extends Verzendopslag> {
  readonly #domein: Verzenddomein<O>;
  readonly #opnieuwNaSeconden: number;
  readonly #timeoutMs: number;

  constructor(
    domein: Verzenddomein<O>,
    instellingen: Verzendinstellingen = {},
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KETENVERZENDER, domein.doel);
    this.#domein = domein;
    this.#opnieuwNaSeconden = instellingen.opnieuwNaSeconden ?? OPNIEUW_NA_TRANSPORTFOUT_SECONDEN;
    this.#timeoutMs = instellingen.timeoutMs ?? KETEN_TIMEOUT_MS;
  }

  /**
   * Eén ronde voor één gemeente. `naElkBericht` loopt na elk bericht, ook als het niet lukte: de hartslag van het
   * proces, zodat een lange ronde met een trage keten niet als hangend telt.
   */
  async ronde(
    gemeente: GemeenteId,
    nu: string,
    naElkBericht: () => Promise<void> = async () => {},
  ): Promise<Rondeverslag> {
    const telling = { aangenomen: 0, transportfout: 0, goedgekeurd: 0, afgekeurd: 0, uitgebleven: 0, nietVerzonden: 0 };
    let tegengehouden = 0;
    const geweigerd: string[] = [];

    const { transacties } = this.#domein;
    const metSlot = <T>(id: string, werk: (opslag: O) => Promise<T>) => transacties.metSlot(gemeente, id, werk);

    const bijVersturen = await perBericht(
      await transacties.teVersturen(gemeente, nu, this.#opnieuwNaSeconden),
      async (id) => {
        const uitkomst = await this.#verstuur(gemeente, id, nu);
        if (uitkomst === undefined) return;
        if (uitkomst === 'tegengehouden') {
          tegengehouden += 1;
          return;
        }
        telling[uitkomst.poging] += 1;
        if (uitkomst.taak) telling.nietVerzonden += 1;
      },
      naElkBericht,
    );

    // Ook de berichten die zojuist zijn aangenomen: een keten die meteen antwoordt, is in dezelfde ronde klaar.
    const bijRetour = await perBericht(
      await transacties.wachtendOpRetour(gemeente),
      async (id) => {
        const uitkomst = await metSlot(id, (opslag) => this.#verwerkRetour(gemeente, id, nu, opslag));
        if (uitkomst === undefined) return;
        if (uitkomst === 'geweigerd' || uitkomst === 'geweigerd en uitgebleven') geweigerd.push(id);
        if (uitkomst === 'uitgebleven' || uitkomst === 'geweigerd en uitgebleven') telling.uitgebleven += 1;
        if (uitkomst === 'goedgekeurd' || uitkomst === 'afgekeurd') telling[uitkomst] += 1;
      },
      naElkBericht,
    );

    // De transactie van een kapot bericht is teruggedraaid, dus ook de toets op de retourtermijn. Daarom die toets hier nog eens,
    // los van wat er misging: anders merkt niemand het (R-032). Mislukt ook deze, dan staat het bericht al bij `onverwacht`.
    const zonderHartslag = async () => {};
    await perBericht(
      bijVersturen.map((m) => m.bericht),
      async (id) => {
        if (await metSlot(id, (opslag) => this.#nietVerzondenNaTermijn(id, nu, opslag))) telling.nietVerzonden += 1;
      },
      zonderHartslag,
    );
    await perBericht(
      bijRetour.map((m) => m.bericht),
      async (id) => {
        if (await metSlot(id, (opslag) => this.#uitgeblevenNaTermijn(id, nu, opslag))) telling.uitgebleven += 1;
      },
      zonderHartslag,
    );

    return {
      aangenomen: telling.aangenomen,
      transportfouten: telling.transportfout,
      goedgekeurd: telling.goedgekeurd,
      afgekeurd: telling.afgekeurd,
      uitgebleven: telling.uitgebleven,
      nietVerzonden: telling.nietVerzonden,
      tegengehouden,
      geweigerdeRetourberichten: geweigerd,
      onverwacht: [...bijVersturen, ...bijRetour],
    };
  }

  /** Eerst vastleggen dat de poging begint, en pas als dat vaststaat het bericht aanbieden (AUD-044). */
  async #verstuur(gemeente: GemeenteId, id: string, nu: string): Promise<Verzenduitkomst | undefined> {
    const { transacties } = this.#domein;
    const begonnen = await transacties.metSlot(gemeente, id, (opslag) => this.#begin(gemeente, id, nu, opslag));
    if (begonnen === undefined || begonnen === 'tegengehouden') return begonnen;
    // Hier wachten op het slot: wie het nu heeft, is snel klaar, en overslaan zou een poging zonder uitkomst achterlaten.
    return transacties.metSlot(gemeente, id, (opslag) => this.#biedAan(gemeente, begonnen, nu, opslag), true);
  }

  async #begin(
    gemeente: GemeenteId,
    id: string,
    nu: string,
    opslag: O,
  ): Promise<BegonnenPoging | 'tegengehouden' | undefined> {
    const bericht = await opslag.bericht(id);
    if (bericht === undefined) return undefined;
    const pogingen = await opslag.pogingen(id);
    if (!aanDeBeurt(pogingen, nu, this.#opnieuwNaSeconden)) return undefined;
    if ((await this.#domein.magWeg?.(gemeente, id, nu, opslag)) === false) return 'tegengehouden';
    const inhoud = await opslag.inhoud(id);
    if (inhoud === undefined) throw new Error('Een te versturen bericht zonder inhoud in de database');

    const volgnummer = volgendVolgnummer(pogingen);
    await opslag.voegPogingToe({ bericht: id, volgnummer, tijdstip: nu, uitkomst: 'onbekend' });
    await opslag.schrijfAudit(this.#auditregel('verstrekken aan aanbieder begonnen', id));
    return { volgnummer, bericht, inhoud };
  }

  async #biedAan(
    gemeente: GemeenteId,
    { volgnummer, bericht: { id, identificatie, dagtekening }, inhoud }: BegonnenPoging,
    nu: string,
    opslag: O,
  ): Promise<Verzenduitkomst | undefined> {
    // Tussen de twee transacties kan een andere verzender het bericht na de wachttijd hebben overgenomen; dan is het van hem.
    const pogingen = await opslag.pogingen(id);
    if (pogingen.length !== volgnummer || pogingen.at(-1)?.uitkomst !== 'onbekend') return undefined;

    // Trok de consulent het bericht intussen in, dan gaat het niet weg (R-044 van jeugd).
    const ingetrokken = (await opslag.bericht(id)) === undefined;
    let uitkomst: Aanbieding = 'transportfout';
    if (!ingetrokken) {
      try {
        uitkomst = await this.#binnenDeTijd(this.#domein.keten.biedAan(gemeente, { id, identificatie, inhoud }));
      } catch {
        // Een transportfout. Bewust zonder de fout: die kan gegevens uit het bericht bevatten (KB-I3).
      }
    }

    await opslag.legUitkomstVast(id, volgnummer, uitkomst);
    await opslag.schrijfAudit(
      this.#auditregel(
        uitkomst === 'aangenomen' ? 'verstrekken aan aanbieder' : 'verstrekken aan aanbieder mislukt',
        id,
      ),
    );
    // R-032: nog door geen keten aangenomen na de retourtermijn, gerekend vanaf de dagtekening van het bericht: een
    // taak, zodat iemand het merkt. De verzender blijft het bericht aanbieden.
    const taak =
      uitkomst === 'aangenomen' || ingetrokken ? false : await this.#taakBijNietVerzonden(id, dagtekening, nu, opslag);
    return { poging: uitkomst, taak };
  }

  async #verwerkRetour(gemeente: GemeenteId, id: string, nu: string, opslag: O): Promise<Retouruitkomst | undefined> {
    const bericht = await opslag.bericht(id);
    if (bericht === undefined) return undefined;
    // Binnen het slot opnieuw: alleen een bericht dat op retour wacht, en hoogstens één keer (IV028; KB-S2).
    const aangenomenOp = await this.#aangenomenOp(id, opslag);
    if (aangenomenOp === undefined || (await opslag.heeftRetourbericht(id))) return undefined;
    /** Geen bruikbaar retourbericht in deze ronde: is de retourtermijn voorbij, dan nu de taak (R-032). */
    const zonderRetour = async (geweigerd: boolean): Promise<Retouruitkomst | undefined> => {
      const taak = await this.#taakBijUitblijven(id, aangenomenOp, nu, opslag);
      if (geweigerd) return taak ? 'geweigerd en uitgebleven' : 'geweigerd';
      return taak ? 'uitgebleven' : undefined;
    };

    let inhoud: string | undefined;
    try {
      inhoud = await this.#binnenDeTijd(this.#domein.keten.haalRetourOp(gemeente, bericht));
    } catch {
      // De volgende ronde vraagt het opnieuw.
      return zonderRetour(false);
    }
    if (inhoud === undefined) return zonderRetour(false);

    let retour;
    try {
      retour = this.#domein.formaat.leesRetourbericht(inhoud);
    } catch (fout) {
      if (fout instanceof OngeldigBericht) return zonderRetour(true);
      throw fout;
    }
    if (!retourPastBij(bericht, retour)) return zonderRetour(true);

    await opslag.voegRetourberichtToe({
      bericht: id,
      uitkomst: retour.uitkomst,
      retourcodes: retour.retourcodes,
      identificatieRetour: retour.identificatieRetour,
      dagtekeningRetour: retour.dagtekeningRetour,
      ontvangenOp: nu,
    });
    await opslag.schrijfAudit(this.#auditregel('retourbericht verwerken', id));
    // R-032: een afkeur wordt meteen een taak; was er al een taak omdat het antwoord uitbleef, dan blijft het bij die.
    if (retour.uitkomst === 'afgekeurd') await this.#domein.maakTaak(id, 'afgekeurd', opslag, nu);
    return retour.uitkomst;
  }

  /** Maakt de taak `uitgebleven` als de retourtermijn voorbij is en er nog geen taak is; zegt of dat gebeurde. */
  async #taakBijUitblijven(id: string, aangenomenOp: string, nu: string, opslag: O): Promise<boolean> {
    const verzenddag = kalenderdatum(dagInNederland(aangenomenOp));
    const peildatum = kalenderdatum(dagInNederland(nu));
    if (!retourberichtUitgebleven(verzenddag, peildatum)) return false;
    if (!(await this.#domein.maakTaak(id, 'uitgebleven', opslag, nu))) return false;
    await opslag.schrijfAudit(this.#auditregel('retourbericht uitgebleven', id));
    return true;
  }

  /** Maakt de taak `niet verzonden` als de retourtermijn sinds de dagtekening voorbij is en er nog geen taak is. */
  async #taakBijNietVerzonden(id: string, dagtekening: string, nu: string, opslag: O): Promise<boolean> {
    const peildatum = kalenderdatum(dagInNederland(nu));
    if (!retourberichtUitgebleven(kalenderdatum(dagtekening), peildatum)) return false;
    if (!(await this.#domein.maakTaak(id, 'niet verzonden', opslag, nu))) return false;
    await opslag.schrijfAudit(this.#auditregel('bericht niet verzonden', id));
    return true;
  }

  /** Na een onverwachte fout bij het versturen: de taak `niet verzonden`, als geen keten het bericht intussen aannam. */
  async #nietVerzondenNaTermijn(id: string, nu: string, opslag: O): Promise<boolean> {
    const bericht = await opslag.bericht(id);
    if (bericht === undefined || (await this.#aangenomenOp(id, opslag)) !== undefined) return false;
    return this.#taakBijNietVerzonden(id, bericht.dagtekening, nu, opslag);
  }

  /** Na een onverwachte fout bij het retourbericht: de taak `uitgebleven`, als dat er intussen niet is. */
  async #uitgeblevenNaTermijn(id: string, nu: string, opslag: O): Promise<boolean> {
    const aangenomenOp = await this.#aangenomenOp(id, opslag);
    if (aangenomenOp === undefined || (await opslag.heeftRetourbericht(id))) return false;
    return this.#taakBijUitblijven(id, aangenomenOp, nu, opslag);
  }

  async #aangenomenOp(id: string, opslag: O): Promise<string | undefined> {
    return (await opslag.pogingen(id)).find((p) => p.uitkomst === 'aangenomen')?.tijdstip;
  }

  #auditregel(handeling: string, bericht: string): AuditRegel {
    return {
      actor: KETENVERZENDER.id,
      actortype: 'systeem',
      handeling,
      objecttype: this.#domein.objecttype,
      objectId: bericht,
      doel: this.#domein.doel,
    };
  }

  /** Het antwoord van de keten, of een fout als het te lang duurt (KB-D1). */
  async #binnenDeTijd<T>(antwoord: Promise<T>): Promise<T> {
    let wekker: NodeJS.Timeout | undefined;
    const teLaat = new Promise<never>((_, weiger) => {
      wekker = setTimeout(() => weiger(new Error('de keten antwoordt niet op tijd')), this.#timeoutMs);
    });
    try {
      return await Promise.race([antwoord, teLaat]);
    } finally {
      clearTimeout(wekker);
    }
  }
}
