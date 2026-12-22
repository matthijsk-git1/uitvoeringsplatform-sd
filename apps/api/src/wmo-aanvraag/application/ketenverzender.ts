import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import type { AanleidingRetourtaak } from '../../wmo-melding/domain/taak.js';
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
import { type Berichtenformaat, OngeldigBericht } from './berichtenformaat.js';
import type { Aanbieding, BerichtVoorDeKeten, Keten } from './keten.js';
import { KETENVERZENDER } from './vaststellen.js';

// R-033 en R-032 De verzender (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 4A). Per gemeente loopt hij de
// wachtrij af: eerst de berichten die te versturen zijn, dan de berichten die op hun retourbericht wachten. Per
// bericht eerst een slot, zodat twee verzenders nooit hetzelfde bericht doen; binnen het slot opnieuw kijken of het
// nog aan de beurt is. Hij maakt geen XML en leest geen persoon, melding of beschikking: alleen de wachtrij (optie 3A).
// - Elke poging is een rij en een auditregel van de systeemactor `ketenverzender`, doel `levering door aanbieder`
//   (B-001 art. 5.2.1). De verstrekking telt pas als het bericht is aangenomen (GC-167): die regel heet `verstrekken aan
//   aanbieder`; een transportfout `verstrekken aan aanbieder mislukt`.
// - Een retourbericht wordt eerst getoetst op het formaat en moet bij het bericht horen (KB-S2, KB-T3). Bewaard
//   worden alleen de uitkomst, de retourcodes en het kenmerk van het retourbericht, nooit de cliënt erin (KB-I7).
//   Het verwerken schrijft een auditregel `retourbericht verwerken` (K6).
// - De reden van een transportfout of van een geweigerd retourbericht komt niet in de database, de audit of de
//   log: ze kan gegevens uit het bericht bevatten (KB-I3).
// [A] Mislukt de transactie nadat de keten het bericht aannam, dan gaat het bij de volgende ronde nog eens, met
// dezelfde identificatie; de keten keurt een dubbele af (TR056).
// - R-032: een afkeurend retourbericht wordt meteen een taak `retourbericht` bij de melding van de toewijzing, in
//   dezelfde transactie. Is een bericht na de retourtermijn, gerekend vanaf zijn dagtekening, nog door geen keten
//   aangenomen (alleen transportfouten), dan een taak `niet verzonden` met de auditregel `bericht niet verzonden`; de
//   verzender blijft het aanbieden. Blijft het retourbericht uit, dan ontstaat de taak op de eerste werkdag na de retourtermijn,
//   gerekend vanaf de dag waarop de keten het bericht aannam (Nederlandse tijd), met een auditregel `retourbericht
//   uitgebleven`. Hoogstens één taak per bericht. De taak noemt het bericht en de aanleiding, niets van de cliënt.
// [A] Een dag buiten de feestdagentabel geeft een fout (ADR-0015); de ronde van die gemeente stopt dan en staat in
// de log, tot de tabel is aangevuld.

const DOEL: Doel = 'levering door aanbieder';
const OBJECTTYPE = 'uitgaand bericht';

/** [A] Zo lang wacht de verzender op één antwoord van de keten; daarna telt het als transportfout (KB-D1). */
export const KETEN_TIMEOUT_MS = 10_000;

export interface BerichtInWachtrij extends BerichtVoorDeKeten {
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

export interface NieuweRetourtaak {
  readonly melding: string;
  readonly bericht: string;
  readonly aanleiding: AanleidingRetourtaak;
}

/** Binnen de transactie met het slot op één bericht. */
export interface Verzendopslag {
  bericht(id: string): Promise<BerichtInWachtrij | undefined>;
  pogingen(bericht: string): Promise<Verzendpoging[]>;
  heeftRetourbericht(bericht: string): Promise<boolean>;
  /** De melding van de toewijzing waar het bericht bij hoort; daar komt de taak (R-032). */
  meldingBij(bericht: string): Promise<string | undefined>;
  heeftRetourtaak(bericht: string): Promise<boolean>;
  voegRetourtaakToe(taak: NieuweRetourtaak): Promise<void>;
  voegPogingToe(poging: NieuwePoging): Promise<void>;
  voegRetourberichtToe(retour: NieuwRetourbericht): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Verzendtransacties {
  /** De berichten die nu te versturen kunnen zijn, oudste eerst, hoogstens een vast aantal per ronde. */
  teVersturen(gemeente: GemeenteId, nu: string, opnieuwNaSeconden: number): Promise<string[]>;
  /** De berichten die zijn aangenomen en nog geen retourbericht hebben, oudste eerst, hoogstens een vast aantal. */
  wachtendOpRetour(gemeente: GemeenteId): Promise<string[]>;
  /** Werk in een transactie met een slot op het bericht; undefined als een andere verzender het slot heeft. */
  metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Verzendopslag) => Promise<T>,
  ): Promise<T | undefined>;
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
  /** Berichten met een retourbericht dat niet is verwerkt: ongeldig, of het hoort niet bij het bericht (interne ID's). */
  readonly geweigerdeRetourberichten: readonly string[];
}

type Retouruitkomst = UitkomstRetour | 'geweigerd' | 'uitgebleven' | 'geweigerd en uitgebleven';

export class Ketenverzender {
  readonly #transacties: Verzendtransacties;
  readonly #keten: Keten;
  readonly #formaat: Pick<Berichtenformaat, 'leesRetourbericht'>;
  readonly #opnieuwNaSeconden: number;
  readonly #timeoutMs: number;

  constructor(
    transacties: Verzendtransacties,
    keten: Keten,
    formaat: Pick<Berichtenformaat, 'leesRetourbericht'>,
    instellingen: { readonly opnieuwNaSeconden?: number; readonly timeoutMs?: number } = {},
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KETENVERZENDER, DOEL);
    this.#transacties = transacties;
    this.#keten = keten;
    this.#formaat = formaat;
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
    const geweigerd: string[] = [];

    for (const id of await this.#transacties.teVersturen(gemeente, nu, this.#opnieuwNaSeconden)) {
      const uitkomst = await this.#transacties.metSlot(gemeente, id, (opslag) =>
        this.#verstuur(gemeente, id, nu, opslag),
      );
      await naElkBericht();
      if (uitkomst === undefined) continue;
      telling[uitkomst.poging] += 1;
      if (uitkomst.taak) telling.nietVerzonden += 1;
    }

    // Ook de berichten die zojuist zijn aangenomen: een keten die meteen antwoordt, is in dezelfde ronde klaar.
    for (const id of await this.#transacties.wachtendOpRetour(gemeente)) {
      const uitkomst = await this.#transacties.metSlot(gemeente, id, (opslag) =>
        this.#verwerkRetour(gemeente, id, nu, opslag),
      );
      await naElkBericht();
      if (uitkomst === undefined) continue;
      if (uitkomst === 'geweigerd' || uitkomst === 'geweigerd en uitgebleven') geweigerd.push(id);
      if (uitkomst === 'uitgebleven' || uitkomst === 'geweigerd en uitgebleven') telling.uitgebleven += 1;
      if (uitkomst === 'goedgekeurd' || uitkomst === 'afgekeurd') telling[uitkomst] += 1;
    }

    return {
      aangenomen: telling.aangenomen,
      transportfouten: telling.transportfout,
      goedgekeurd: telling.goedgekeurd,
      afgekeurd: telling.afgekeurd,
      uitgebleven: telling.uitgebleven,
      nietVerzonden: telling.nietVerzonden,
      geweigerdeRetourberichten: geweigerd,
    };
  }

  async #verstuur(
    gemeente: GemeenteId,
    id: string,
    nu: string,
    opslag: Verzendopslag,
  ): Promise<{ readonly poging: UitkomstPoging; readonly taak: boolean } | undefined> {
    const bericht = await opslag.bericht(id);
    if (bericht === undefined) return undefined;
    const pogingen = await opslag.pogingen(id);
    if (!aanDeBeurt(pogingen, nu, this.#opnieuwNaSeconden)) return undefined;

    let uitkomst: Aanbieding;
    try {
      uitkomst = await this.#binnenDeTijd(this.#keten.biedAan(gemeente, bericht));
    } catch {
      // Bewust zonder de fout: die kan gegevens uit het bericht bevatten (KB-I3).
      uitkomst = 'transportfout';
    }

    await opslag.voegPogingToe({ bericht: id, volgnummer: volgendVolgnummer(pogingen), tijdstip: nu, uitkomst });
    await opslag.schrijfAudit(
      this.#auditregel(
        uitkomst === 'aangenomen' ? 'verstrekken aan aanbieder' : 'verstrekken aan aanbieder mislukt',
        id,
      ),
    );
    // R-032: nog door geen keten aangenomen na de retourtermijn, gerekend vanaf de dagtekening van het bericht: een
    // taak, zodat iemand het merkt. De verzender blijft het bericht aanbieden.
    const taak =
      uitkomst === 'aangenomen' ? false : await this.#taakBijNietVerzonden(id, bericht.dagtekening, nu, opslag);
    return { poging: uitkomst, taak };
  }

  async #verwerkRetour(
    gemeente: GemeenteId,
    id: string,
    nu: string,
    opslag: Verzendopslag,
  ): Promise<Retouruitkomst | undefined> {
    const bericht = await opslag.bericht(id);
    if (bericht === undefined) return undefined;
    // Binnen het slot opnieuw: alleen een bericht dat op retour wacht, en hoogstens één keer (IV028; KB-S2).
    const aangenomen = (await opslag.pogingen(id)).find((p) => p.uitkomst === 'aangenomen');
    if (aangenomen === undefined || (await opslag.heeftRetourbericht(id))) return undefined;
    /** Geen bruikbaar retourbericht in deze ronde: is de retourtermijn voorbij, dan nu de taak (R-032). */
    const zonderRetour = async (geweigerd: boolean): Promise<Retouruitkomst | undefined> => {
      const taak = await this.#taakBijUitblijven(id, aangenomen.tijdstip, nu, opslag);
      if (geweigerd) return taak ? 'geweigerd en uitgebleven' : 'geweigerd';
      return taak ? 'uitgebleven' : undefined;
    };

    let inhoud: string | undefined;
    try {
      inhoud = await this.#binnenDeTijd(this.#keten.haalRetourOp(gemeente, bericht));
    } catch {
      // De volgende ronde vraagt het opnieuw.
      return zonderRetour(false);
    }
    if (inhoud === undefined) return zonderRetour(false);

    let retour;
    try {
      retour = this.#formaat.leesRetourbericht(inhoud);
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
    if (retour.uitkomst === 'afgekeurd') await this.#voegTaakToe(id, 'afgekeurd', opslag);
    return retour.uitkomst;
  }

  /** Maakt de taak `uitgebleven` als de retourtermijn voorbij is en er nog geen taak is; zegt of dat gebeurde. */
  async #taakBijUitblijven(id: string, aangenomenOp: string, nu: string, opslag: Verzendopslag): Promise<boolean> {
    const verzenddag = kalenderdatum(meldingsdatumUit(aangenomenOp));
    const peildatum = kalenderdatum(meldingsdatumUit(nu));
    if (!retourberichtUitgebleven(verzenddag, peildatum)) return false;
    if (!(await this.#voegTaakToe(id, 'uitgebleven', opslag))) return false;
    await opslag.schrijfAudit(this.#auditregel('retourbericht uitgebleven', id));
    return true;
  }

  /** Maakt de taak `niet verzonden` als de retourtermijn sinds de dagtekening voorbij is en er nog geen taak is. */
  async #taakBijNietVerzonden(id: string, dagtekening: string, nu: string, opslag: Verzendopslag): Promise<boolean> {
    const peildatum = kalenderdatum(meldingsdatumUit(nu));
    if (!retourberichtUitgebleven(kalenderdatum(dagtekening), peildatum)) return false;
    if (!(await this.#voegTaakToe(id, 'niet verzonden', opslag))) return false;
    await opslag.schrijfAudit(this.#auditregel('bericht niet verzonden', id));
    return true;
  }

  async #voegTaakToe(id: string, aanleiding: AanleidingRetourtaak, opslag: Verzendopslag): Promise<boolean> {
    if (await opslag.heeftRetourtaak(id)) return false;
    const melding = await opslag.meldingBij(id);
    if (melding === undefined) throw new Error('Een uitgaand bericht zonder toewijzing in de database');
    await opslag.voegRetourtaakToe({ melding, bericht: id, aanleiding });
    return true;
  }

  #auditregel(handeling: string, bericht: string): AuditRegel {
    return {
      actor: KETENVERZENDER.id,
      actortype: 'systeem',
      handeling,
      objecttype: OBJECTTYPE,
      objectId: bericht,
      doel: DOEL,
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
