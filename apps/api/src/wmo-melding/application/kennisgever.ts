import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kennisgevingvoorkeur } from '../domain/bericht.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import {
  aanDeBeurt,
  besluit,
  type BerichtVoorDeMail,
  type Kennisgevingsmail,
  kennisgevingsmail,
  linkNaarBericht,
  type Poging,
  type Reden,
  teLaat,
  type Uitkomst,
} from '../domain/kennisgeving.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';

// R-021 De kennisgeving per e-mail (docs/context/wmo-melding/regels.md; ADR-0031, aanvulling B3b). De
// kennisgever loopt per gemeente de berichten af die aan de beurt zijn. Per bericht eerst een slot, zodat
// twee kennisgevers nooit hetzelfde bericht doen; binnen het slot opnieuw kijken of het nog aan de beurt is.
// Elke poging is een rij en een auditregel van de systeemactor `kennisgever`, doel `kennisgeving sturen`
// (B-007 art. 2:10 lid 1). Het adres komt nooit in de audit, de log of een foutmelding. De link in de mail gaat
// naar het bericht zelf; vanaf 2027-01-01 noemt de mail ook wat het bericht is, wat het betekent en de termijn
// (art. 2:10 lid 2; besluit 15, optie a en b; ADR-0031, aanvulling 2026-12-05). De peildatum is de dag van de
// kennisgeving in Nederlandse tijd.
// [A] Mislukt de transactie nadat de mail weg is, dan gaat hij bij de volgende ronde nog eens: liever twee
// keer dan geen keer; de mail zegt niets over de zaak.

export const KENNISGEVER = { id: 'kennisgever', rollen: ['systeem'] } as const;
const DOEL: Doel = 'kennisgeving sturen';

export interface OpenBericht {
  readonly id: string;
  readonly persoon: string;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /** De soort en de datums uit de momentopname; niet de rest van de inhoud (KG2). */
  readonly voorDeMail: BerichtVoorDeMail;
}

/** De laatste voorkeur, met het ID van de rij: daarmee is te bewijzen welk adres gebruikt is. */
export interface Voorkeursrij extends Kennisgevingvoorkeur {
  readonly id: string;
}

export interface NieuwePoging {
  readonly bericht: string;
  readonly tijdstip: string;
  readonly uitkomst: Uitkomst;
  readonly reden: Reden | null;
  readonly voorkeur: string | null;
}

/** Binnen de transactie met het slot op één bericht. */
export interface Kennisgevingopslag {
  pogingen(bericht: string): Promise<Poging[]>;
  voorkeur(persoon: string): Promise<Voorkeursrij | undefined>;
  /** Na een herstel: moet de persoon de voorkeur nog opnieuw instellen (KG9; ADR-0031, aanvulling 2026-11-14)? */
  moetOpnieuwInstellen(persoon: string): Promise<boolean>;
  voegPogingToe(poging: NieuwePoging): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Kennisgevingtransacties {
  /** De berichten die nu aan de beurt kunnen zijn, oudste eerst, hoogstens een vast aantal per ronde. */
  openBerichten(gemeente: GemeenteId, nu: string): Promise<OpenBericht[]>;
  /** Werk in een transactie met een slot op het bericht; undefined als een andere kennisgever het slot heeft. */
  metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Kennisgevingopslag) => Promise<T>,
  ): Promise<T | undefined>;
}

export interface Mail extends Kennisgevingsmail {
  readonly aan: string;
}

/** Verstuurt één mail; gooit bij elke fout. */
export interface Mailer {
  verstuur(mail: Mail): Promise<void>;
}

export interface Rondeverslag {
  readonly verstuurd: number;
  readonly mislukt: number;
  readonly nietVerstuurd: number;
  /** Berichten waarvan de kennisgeving na de 48 uur nog mislukte (interne ID's, geen adressen). */
  readonly teLaat: readonly string[];
}

const HANDELING: Record<Uitkomst, string> = {
  verstuurd: 'kennisgeving sturen',
  mislukt: 'kennisgeving sturen mislukt',
  'niet verstuurd': 'kennisgeving niet sturen',
};

export class Kennisgever {
  readonly #transacties: Kennisgevingtransacties;
  readonly #mailer: Mailer;
  readonly #gemeentenaam: (gemeente: GemeenteId) => string;
  readonly #portaalUrl: string;

  /** `portaalUrl`: het adres van het portaal; de link in de mail gaat naar `/berichten/:id` daarin. */
  constructor(
    transacties: Kennisgevingtransacties,
    mailer: Mailer,
    gemeentenaam: (gemeente: GemeenteId) => string,
    portaalUrl: string,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KENNISGEVER, DOEL);
    this.#transacties = transacties;
    this.#mailer = mailer;
    this.#gemeentenaam = gemeentenaam;
    this.#portaalUrl = portaalUrl;
  }

  /**
   * Eén ronde voor één gemeente. `naElkBericht` loopt na elk bericht, ook als het niet lukte: de hartslag van het
   * proces (ADR-0031, aanvulling 2026-12-05), zodat een lange ronde met een trage mailserver niet als hangend telt.
   */
  async ronde(
    gemeente: GemeenteId,
    nu: string,
    naElkBericht: () => Promise<void> = async () => {},
  ): Promise<Rondeverslag> {
    const telling: Record<Uitkomst, number> = { verstuurd: 0, mislukt: 0, 'niet verstuurd': 0 };
    const laat: string[] = [];
    for (const bericht of await this.#transacties.openBerichten(gemeente, nu)) {
      const uitkomst = await this.#transacties.metSlot(gemeente, bericht.id, (opslag) =>
        this.#kennisgeving(gemeente, bericht, nu, opslag),
      );
      await naElkBericht();
      if (uitkomst === undefined) continue;
      telling[uitkomst] += 1;
      if (uitkomst === 'mislukt' && teLaat(bericht.toegankelijkOp, nu)) laat.push(bericht.id);
    }
    return {
      verstuurd: telling.verstuurd,
      mislukt: telling.mislukt,
      nietVerstuurd: telling['niet verstuurd'],
      teLaat: laat,
    };
  }

  async #kennisgeving(
    gemeente: GemeenteId,
    bericht: OpenBericht,
    nu: string,
    opslag: Kennisgevingopslag,
  ): Promise<Uitkomst | undefined> {
    if (!aanDeBeurt(bericht.toegankelijkOp, await opslag.pogingen(bericht.id), nu)) return undefined;
    const voorkeur = await opslag.voorkeur(bericht.persoon);
    const keuze = besluit(voorkeur, await opslag.moetOpnieuwInstellen(bericht.persoon));

    let uitkomst: Uitkomst;
    let reden: Reden | null;
    if (!keuze.versturen) {
      uitkomst = 'niet verstuurd';
      reden = keuze.reden;
    } else {
      try {
        await this.#mailer.verstuur({
          aan: keuze.adres,
          ...kennisgevingsmail(
            this.#gemeentenaam(gemeente),
            linkNaarBericht(this.#portaalUrl, bericht.id),
            bericht.voorDeMail,
            // De dag van de kennisgeving in Nederlandse tijd, zoals de meldingsdatum (R-001).
            meldingsdatumUit(nu),
          ),
        });
        uitkomst = 'verstuurd';
        reden = null;
      } catch {
        // Bewust zonder de fout: die kan het adres bevatten.
        uitkomst = 'mislukt';
        reden = 'mailserver';
      }
    }

    await opslag.voegPogingToe({ bericht: bericht.id, tijdstip: nu, uitkomst, reden, voorkeur: voorkeur?.id ?? null });
    await opslag.schrijfAudit({
      actor: KENNISGEVER.id,
      actortype: 'systeem',
      handeling: HANDELING[uitkomst],
      objecttype: 'bericht',
      objectId: bericht.id,
      doel: DOEL,
    });
    return uitkomst;
  }
}
