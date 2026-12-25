import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../wmo-melding/domain/raadpleging.js';
import { type Bewaarcategorie, bewaringVanZaak } from '../domain/bewaartermijn.js';
import {
  besluitOverVernietigen,
  HANDELING_BIJ_WEIGERING,
  verklaringVoor,
  type Vernietigingsverklaring,
  type Weigerreden,
} from '../domain/vernietigen.js';
import type { Vernietigingsoordeel } from '../domain/vernietigingslijst.js';
import type { ZaakVoorBewaring } from './bewaring-afleiden.js';
import { kanOpDeLijst, type Kandidaat } from './vernietigingslijst.js';

// R-036 Vernietigen en de verklaring (docs/context/archief/regels.md; ADR-0041, opties 3A, 4A en 6A). Het
// beheercommando loopt per gemeente de zaken af die op de vernietigingslijst kunnen staan, plus elke zaak waarvan het
// laatste oordeel een akkoord is. Per zaak één transactie: eerst de lock op de melding (ADR-0033), dan opnieuw de
// toets op de klok van nu (nooit een peildatum), dan de verklaring, de objectsleutels die nog weg moeten, het
// verwijderen en de auditregel. Zonder `voerUit` verandert er niets: het commando toont wat het zou doen en schrijft
// per bekeken zaak een auditregel `raadplegen`. De objecten zelf gaan daarna weg (optie 4A; stap C5).

/** Een oordeel met het tijdstip erbij: de verklaring noemt wanneer het akkoord viel. */
export interface OordeelMetTijdstip extends Vernietigingsoordeel {
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Alles in één transactie in de database van één gemeente, als de rol `vernietiger_<gemeente>`. */
export interface Vernietigopslag {
  categorieen(): Promise<Bewaarcategorie[]>;
  /** Elke afgeronde zaak met een bekendgemaakte beschikking, van elk team. */
  kandidaten(): Promise<Omit<Kandidaat, 'zaaknummer'>[]>;
  /** De zaken zonder verklaring waarvan het laatste oordeel een akkoord is. */
  zakenMetAkkoord(): Promise<string[]>;
  /**
   * De eerste stap (ADR-0033): een lock op de melding tot het einde van de transactie. Geeft het team, of undefined
   * als de melding er niet (meer) is.
   */
  vergrendelMelding(id: string): Promise<{ readonly team: string } | undefined>;
  heeftVerklaring(zaak: string): Promise<boolean>;
  heeftTeamleider(team: string): Promise<boolean>;
  /** De zaak met haar auditregels (R-034), of undefined als de melding er niet is. */
  zaak(melding: string): Promise<ZaakVoorBewaring | undefined>;
  oordelen(melding: string): Promise<OordeelMetTijdstip[]>;
  /** De sleutels in de objectopslag van de documenten van de zaak. */
  objectsleutels(melding: string): Promise<string[]>;
  /** De stand van de database: de laatste migratie. De verklaring noemt haar als de versie van het systeem. */
  stand(): Promise<string>;
  /** De verklaring, en per document de objectsleutel die nog weg moet (optie 4A). */
  legVerklaringVast(verklaring: Vernietigingsverklaring, objectsleutels: readonly string[]): Promise<void>;
  /**
   * Verwijdert alles wat bij de zaak hoort, en elke persoon van de zaak die daarna geen melding en geen
   * contactmoment meer heeft. De auditregels blijven. Geeft het aantal verwijderde personen.
   */
  verwijderZaak(melding: string): Promise<{ readonly personen: number }>;
  /** Een auditregel op de zaak; de actor is de databaserol, die de adapter invult. */
  schrijfAudit(regel: AuditregelVanVernietigen): Promise<void>;
}

/**
 * Een auditregel van het commando (R-005, ADR-0041 optie 3A): actortype `beheer`, op de melding, met het doel
 * `bewaartermijn bewaken`. De actor is de databaserol (`current_user`), zoals bij het herstel (herstel.ts): nooit een
 * naam. Daarom vult de adapter hem in en staat hij hier niet.
 */
export interface AuditregelVanVernietigen {
  readonly handeling: string;
  readonly actortype: 'beheer';
  readonly objecttype: 'melding';
  readonly zaak: string;
  readonly doel: Doel;
}

const DOEL: Doel = 'bewaartermijn bewaken';

function auditregel(handeling: string, zaak: string): AuditregelVanVernietigen {
  return { handeling, actortype: 'beheer', objecttype: 'melding', zaak, doel: DOEL };
}

export interface Vernietigtransacties {
  /** Een lock_timeout wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Vernietigopslag) => Promise<T>): Promise<T>;
}

/** Wat een ronde deed, of zou doen: alleen nummers van zaken en aantallen, geen persoonsgegevens. */
export interface Rondeverslag {
  readonly gemeente: GemeenteId;
  /** false: er is niets vernietigd, het verslag zegt wat een echte run zou doen. */
  readonly uitgevoerd: boolean;
  /** Vernietigd, of zonder `voerUit`: aan de beurt met een akkoord dat geldt. */
  readonly vernietigd: readonly string[];
  readonly geweigerd: readonly {
    readonly zaak: string;
    readonly reden: Weigerreden;
    /** Het team van de zaak heeft geen teamleider: niemand kan haar beoordelen (ADR-0041). */
    readonly zonderTeamleider: boolean;
  }[];
  /** Een andere transactie hield de zaak vast; een volgende run probeert het opnieuw. */
  readonly bezet: readonly string[];
  /** Zoveel zaken bleven liggen omdat de run aan zijn grens zat; een volgende run gaat verder. */
  readonly uitgesteld: number;
  readonly documenten: number;
  readonly personen: number;
}

/** Hoogstens zoveel zaken per run [P]: elke zaak is een eigen transactie met een lock (dreigingsmodel VN-D1). */
export const HOOGSTENS_PER_RUN = 500;

type Uitkomst =
  | { readonly soort: 'vernietigd'; readonly documenten: number; readonly personen: number }
  | { readonly soort: 'geweigerd'; readonly reden: Weigerreden; readonly zonderTeamleider: boolean }
  | { readonly soort: 'overgeslagen' };

export class Vernietigen {
  constructor(
    private readonly transacties: Vernietigtransacties,
    /** De klok van nu, als ISO-tijdstip. Er is geen peildatum: vernietigen gaat altijd over vandaag (R-036). */
    private readonly nu: () => string,
    private readonly systeem: string,
  ) {}

  /**
   * Eén ronde voor één gemeente. Zonder `voerUit` verandert er niets behalve de audit. Met `zaken` alleen die zaken,
   * met dezelfde toetsen: zo oefent het herstel op een zaak die het zelf maakte, en raakt een test geen zaak van een
   * ander (LES-0011). Een zaak noemen maakt haar niet eerder aan de beurt.
   */
  async ronde(
    gemeente: GemeenteId,
    opties: {
      readonly voerUit: boolean;
      readonly zaken?: readonly string[] | undefined;
      readonly hoogstens?: number | undefined;
    },
  ): Promise<Rondeverslag> {
    const alle = opties.zaken === undefined ? await this.#aanDeBeurt(gemeente) : [...new Set(opties.zaken)].sort();
    const zaken = alle.slice(0, opties.hoogstens ?? HOOGSTENS_PER_RUN);
    const uitgesteld = alle.length - zaken.length;

    const vernietigd: string[] = [];
    const geweigerd: Rondeverslag['geweigerd'][number][] = [];
    const bezet: string[] = [];
    let documenten = 0;
    let personen = 0;
    for (const zaak of zaken) {
      let uitkomst: Uitkomst;
      try {
        uitkomst = await this.transacties.binnen(gemeente, (opslag) => this.#behandel(opslag, zaak, opties.voerUit));
      } catch (fout) {
        if (!(fout instanceof MeldingBezet)) throw fout;
        // De auditregel neemt geen lock, dus wacht niet op wie de zaak vasthoudt (ADR-0033).
        await this.transacties.binnen(gemeente, (opslag) => opslag.schrijfAudit(auditregel('vernietigen bezet', zaak)));
        bezet.push(zaak);
        continue;
      }
      if (uitkomst.soort === 'vernietigd') {
        vernietigd.push(zaak);
        documenten += uitkomst.documenten;
        personen += uitkomst.personen;
      } else if (uitkomst.soort === 'geweigerd') {
        geweigerd.push({ zaak, reden: uitkomst.reden, zonderTeamleider: uitkomst.zonderTeamleider });
      }
    }
    return { gemeente, uitgevoerd: opties.voerUit, vernietigd, geweigerd, bezet, uitgesteld, documenten, personen };
  }

  /**
   * Elke zaak die op de lijst kan staan, en elke zaak waarvan het laatste oordeel een akkoord is. De zaken met een
   * akkoord eerst: alleen die kunnen weg. Anders zou een run met meer zaken dan de grens telkens dezelfde zaken zonder
   * akkoord bekijken en kwamen de zaken met een akkoord daarachter nooit aan de beurt.
   */
  #aanDeBeurt(gemeente: GemeenteId): Promise<string[]> {
    const vandaag = kalenderdatum(datumInNederland(this.nu()));
    return this.transacties.binnen(gemeente, async (opslag) => {
      const categorieen = await opslag.categorieen();
      const kortste = Math.min(...categorieen.map((c) => c.bewaartermijnJaren));
      const opDeLijst =
        categorieen.length === 0
          ? []
          : (await opslag.kandidaten()).filter((k) => kanOpDeLijst(k, kortste, vandaag)).map((k) => k.melding);
      const metAkkoord = [...new Set(await opslag.zakenMetAkkoord())].sort();
      const zonderAkkoord = [...new Set(opDeLijst)].filter((z) => !metAkkoord.includes(z)).sort();
      return [...metAkkoord, ...zonderAkkoord];
    });
  }

  async #behandel(opslag: Vernietigopslag, zaak: string, voerUit: boolean): Promise<Uitkomst> {
    const melding = await opslag.vergrendelMelding(zaak);
    // Een andere run was eerder (er is een verklaring), of het oordeel wijst naar niets: niets te doen.
    if (melding === undefined) return { soort: 'overgeslagen' };
    const gelezen = await opslag.zaak(zaak);
    if (gelezen === undefined) return { soort: 'overgeslagen' };

    // Na de lock opnieuw, op de klok van nu: de derde toets (ADR-0041).
    const nu = this.nu();
    const vandaag = kalenderdatum(datumInNederland(nu));
    const bewaring = bewaringVanZaak(gelezen.afhandeling, gelezen.sporen, await opslag.categorieen(), vandaag);
    const oordelen = await opslag.oordelen(zaak);
    const besluit = besluitOverVernietigen(bewaring, gelezen.toegekendTot, oordelen, vandaag);
    if (besluit.besluit === 'overslaan') return { soort: 'overgeslagen' };

    if (besluit.besluit === 'weigeren') {
      await opslag.schrijfAudit(auditregel(voerUit ? HANDELING_BIJ_WEIGERING : 'raadplegen', zaak));
      const zonderTeamleider = besluit.reden === 'geen akkoord' && !(await opslag.heeftTeamleider(melding.team));
      return { soort: 'geweigerd', reden: besluit.reden, zonderTeamleider };
    }

    const sleutels = await opslag.objectsleutels(zaak);
    if (!voerUit) {
      await opslag.schrijfAudit(auditregel('raadplegen', zaak));
      return { soort: 'vernietigd', documenten: sleutels.length, personen: 0 };
    }
    const akkoord = oordelen.find((o) => o.volgnummer === besluit.akkoord.volgnummer);
    if (akkoord === undefined) throw new Error('Het akkoord van de zaak is niet terug te vinden');
    await opslag.legVerklaringVast(
      verklaringVoor({
        zaak,
        bewaring: besluit.bewaring,
        akkoordDoor: akkoord.door,
        akkoordOp: akkoord.tijdstip,
        vernietigdOp: nu,
        systeem: this.systeem,
        versie: await opslag.stand(),
        aantalDocumenten: sleutels.length,
      }),
      sleutels,
    );
    const { personen } = await opslag.verwijderZaak(zaak);
    await opslag.schrijfAudit(auditregel('vernietigen', zaak));
    return { soort: 'vernietigd', documenten: sleutels.length, personen };
  }
}
