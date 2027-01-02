import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { KETENVERZENDER } from '../../berichtenverkeer/application/verzendproces.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';
import { type Berichtkenmerk, type Ontvangstfeiten, retourcodesBij, type Verzoekbericht } from '../domain/verzoek.js';

// R-110 Een verzoek van een aanbieder ontvangen (docs/context/jeugd/regels.md; ADR-0058), in het proces van de ketenverzender. Ontvangen is bewaren en
// antwoorden, in één transactie: het bericht, het retourbericht in de wachtrij en één auditregel. Pas daarna is het bericht bij de bron weg.
// Een zaak maken doet de API in een eigen ronde (`verzoeken-verwerken.ts`), want daar horen de BRP en de rechten op een zaak.
// Van een bericht dat niet klopt, blijft de inhoud niet bewaard [P]: de gemeente doet er niets mee. Nooit iets uit de inhoud in de log of de audit.

export const ONTVANGEN_BERICHT = 'jeugdontvangenbericht';
/** Het doel van de systeemactor bij wat er van een aanbieder binnenkomt. */
export const VERZOEK_ONTVANGEN: Doel = 'verzoek om jeugdhulp ontvangen';

/** [P] Hoogstens zoveel berichten per gemeente per ronde; de rest volgt in de volgende. */
const PER_RONDE = 100;
/** [P] Een groter bericht is geen verzoek: de check in de database heeft dezelfde grens. */
const GROOTSTE_BERICHT = 1_000_000;

/** Waar berichten van aanbieders wachten. Pas na `bevestig` is een bericht daar weg. */
export interface Verzoekenbron {
  wachtend(
    gemeente: GemeenteId,
    hoogstens: number,
  ): Promise<readonly { readonly id: string; readonly inhoud: string }[]>;
  bevestig(gemeente: GemeenteId, id: string): Promise<void>;
}

/** Het antwoord op een verzoek, met het kenmerk van dat verzoek. */
export interface AntwoordOpVerzoek extends Berichtkenmerk {
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: string;
  /** Leeg: in goede orde. */
  readonly retourcodes: readonly string[];
}

/** Leest en schrijft de berichten; wat XML is, weet alleen de adapter. */
export interface Verzoekformaat {
  /** Null als het geen geldig verzoek is. */
  leesVerzoekbericht(inhoud: string): Verzoekbericht | null;
  /** Undefined als niet te lezen is van wie het bericht is: dan is er geen antwoord mogelijk. */
  kenmerkVan(inhoud: string): Berichtkenmerk | undefined;
  maakAntwoordOpVerzoek(antwoord: AntwoordOpVerzoek): string;
}

export interface OntvangenBericht {
  readonly id: string;
  readonly kenmerk: Berichtkenmerk;
  /** De XML, met gegevens van een kind: nooit loggen. Null als het bericht is afgekeurd. */
  readonly inhoud: string | null;
  readonly retourcodes: readonly string[];
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
}

/** Binnen één transactie, met het slot op de afzender en de identificatie. */
export interface Ontvangstopslag {
  /** De dagtekeningen van wat deze afzender eerder met deze identificatie stuurde. */
  eerder(kenmerk: Berichtkenmerk): Promise<readonly string[]>;
  gemeentecode(): Promise<string | null>;
  kentAanbieder(agbCode: string): Promise<boolean>;
  volgendeBerichtidentificatie(): Promise<string>;
  voegOntvangenToe(bericht: OntvangenBericht): Promise<void>;
  /** Zet het retourbericht in de wachtrij van de verzender. */
  zetAntwoordKlaar(antwoord: {
    readonly id: string;
    readonly ontvangen: string;
    readonly identificatie: string;
    readonly dagtekening: string;
    readonly inhoud: string;
    readonly gemaaktOp: string;
  }): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Ontvangsttransacties {
  metSlot<T>(gemeente: GemeenteId, kenmerk: Berichtkenmerk, werk: (opslag: Ontvangstopslag) => Promise<T>): Promise<T>;
}

/** Alleen aantallen en interne ID's. */
export interface Ontvangstverslag {
  readonly goedgekeurd: number;
  readonly afgekeurd: number;
  /** Hetzelfde bericht nog een keer: niets nieuws, en geen tweede antwoord. */
  readonly dubbel: number;
  /** Zo kapot dat niet te zien is van wie het is: er kan geen antwoord terug. */
  readonly onleesbaar: number;
  readonly mislukt: readonly MisluktBericht[];
}

type Uitkomst = 'goedgekeurd' | 'afgekeurd' | 'dubbel' | 'onleesbaar';

export class Jeugdontvanger {
  constructor(
    private readonly bron: Verzoekenbron,
    private readonly transacties: Ontvangsttransacties,
    private readonly formaat: Verzoekformaat,
    private readonly nieuwId: () => string,
  ) {
    eisDoel(KETENVERZENDER, VERZOEK_ONTVANGEN);
  }

  async ronde(
    gemeente: GemeenteId,
    nu: string,
    naElkBericht: () => Promise<void> = async () => {},
  ): Promise<Ontvangstverslag> {
    const telling: Record<Uitkomst, number> = { goedgekeurd: 0, afgekeurd: 0, dubbel: 0, onleesbaar: 0 };
    const mislukt = await perBericht(
      await this.bron.wachtend(gemeente, PER_RONDE),
      async ({ id, inhoud }) => {
        const uitkomst = await this.#ontvang(gemeente, inhoud, nu);
        // Gaat het hier mis, dan komt het bericht nog een keer, en dan is het dubbel.
        await this.bron.bevestig(gemeente, id);
        telling[uitkomst] += 1;
      },
      naElkBericht,
    );
    return { ...telling, mislukt };
  }

  async #ontvang(gemeente: GemeenteId, inhoud: string, nu: string): Promise<Uitkomst> {
    if (Buffer.byteLength(inhoud) > GROOTSTE_BERICHT) return 'onleesbaar';
    const verzoek = this.formaat.leesVerzoekbericht(inhoud);
    const kenmerk = verzoek ?? this.formaat.kenmerkVan(inhoud);
    if (kenmerk === undefined) return 'onleesbaar';

    return this.transacties.metSlot(gemeente, kenmerk, async (opslag) => {
      const eerder = await opslag.eerder(kenmerk);
      if (eerder.includes(kenmerk.dagtekening)) return 'dubbel';
      const feiten: Ontvangstfeiten = {
        gemeentecode: await opslag.gemeentecode(),
        kentAfzender: await opslag.kentAanbieder(kenmerk.afzender),
        identificatieGebruikt: eerder.length > 0,
      };
      const retourcodes = retourcodesBij(kenmerk, verzoek, feiten);
      const goed = retourcodes.length === 0;
      const ontvangen = `JO-${this.nieuwId()}`;
      await opslag.voegOntvangenToe({
        id: ontvangen,
        kenmerk,
        inhoud: goed ? inhoud : null,
        retourcodes,
        ontvangenOp: nu,
      });
      const identificatie = await opslag.volgendeBerichtidentificatie();
      const dagtekening = dagInNederland(nu);
      await opslag.zetAntwoordKlaar({
        id: this.nieuwId(),
        ontvangen,
        identificatie,
        dagtekening,
        inhoud: this.formaat.maakAntwoordOpVerzoek({
          afzender: kenmerk.afzender,
          ontvanger: kenmerk.ontvanger,
          identificatie: kenmerk.identificatie,
          dagtekening: kenmerk.dagtekening,
          identificatieRetour: identificatie,
          dagtekeningRetour: dagtekening,
          retourcodes,
        }),
        gemaaktOp: nu,
      });
      await opslag.schrijfAudit({
        actor: KETENVERZENDER.id,
        actortype: 'systeem',
        handeling: goed ? 'verzoek ontvangen' : 'verzoek afgekeurd',
        objecttype: ONTVANGEN_BERICHT,
        objectId: ontvangen,
        doel: VERZOEK_ONTVANGEN,
      });
      return goed ? 'goedgekeurd' : 'afgekeurd';
    });
  }
}
