import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../raadplegingen/domain/raadpleging.js';
import { type Bewaarcategorie, bewaringVanZaak } from '../domain/bewaartermijn.js';
import {
  besluitOverVernietigen,
  HANDELING_BIJ_WEIGERING,
  verklaringVoor,
  type Vernietigingsverklaring,
} from '../domain/vernietigen.js';
import type { Vernietigingsoordeel } from '../domain/vernietigingslijst.js';
import type { ZaakVoorBewaring } from './bewaring-afleiden.js';
import { type Rondeopties, type Rondeverslag, type Uitkomst, opVolgorde, vernietigronde } from './vernietigronde.js';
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
  async ronde(gemeente: GemeenteId, opties: Rondeopties): Promise<Rondeverslag> {
    return vernietigronde(gemeente, opties, {
      aanDeBeurt: () => this.#aanDeBeurt(gemeente),
      behandel: (zaak) => this.transacties.binnen(gemeente, (opslag) => this.#behandel(opslag, zaak, opties.voerUit)),
      meldBezet: (zaak) =>
        this.transacties.binnen(gemeente, (opslag) => opslag.schrijfAudit(auditregel('vernietigen bezet', zaak))),
    });
  }

  /** Elke zaak die op de lijst kan staan, en elke zaak waarvan het laatste oordeel een akkoord is. */
  #aanDeBeurt(gemeente: GemeenteId): Promise<string[]> {
    const vandaag = kalenderdatum(datumInNederland(this.nu()));
    return this.transacties.binnen(gemeente, async (opslag) => {
      const categorieen = await opslag.categorieen();
      const kortste = Math.min(...categorieen.map((c) => c.bewaartermijnJaren));
      const opDeLijst =
        categorieen.length === 0
          ? []
          : (await opslag.kandidaten()).filter((k) => kanOpDeLijst(k, kortste, vandaag)).map((k) => k.melding);
      return opVolgorde(await opslag.zakenMetAkkoord(), opDeLijst);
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
        domein: 'wmo',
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
