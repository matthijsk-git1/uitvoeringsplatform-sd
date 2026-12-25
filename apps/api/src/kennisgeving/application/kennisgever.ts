import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import {
  aanDeBeurt,
  besluit,
  type Kennisgevingsmail,
  kennisgevingsmail,
  type Kennisgevingstekst,
  linkNaarBericht,
  type Poging,
  type Reden,
  teLaat,
  type Uitkomst,
} from '../domain/kennisgeving.js';
import type { Kennisgevingvoorkeur } from '../domain/voorkeur.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';

// R-021 De kennisgeving per e-mail (docs/context/wmo-melding/regels.md; ADR-0031, aanvulling B3b), voor elk
// domein met berichten. De
// kennisgever loopt per gemeente de berichten af die aan de beurt zijn. Per bericht eerst een slot, zodat
// twee kennisgevers nooit hetzelfde bericht doen; binnen het slot opnieuw kijken of het nog aan de beurt is.
// Elke poging is een rij en een auditregel van de systeemactor `kennisgever`, doel `kennisgeving sturen`
// (B-007 art. 2:10 lid 1). Het adres komt nooit in de audit, de log of een foutmelding. De link in de mail gaat
// naar het bericht zelf; vanaf 2027-01-01 noemt de mail ook wat het bericht is, wat het betekent en de termijn
// (art. 2:10 lid 2; besluit 15, optie a en b; ADR-0031, aanvulling 2026-12-05). De peildatum is de dag van de
// kennisgeving in Nederlandse tijd.
// Een onverwachte fout bij één bericht houdt de andere niet tegen (AUD-043): het bericht komt in `onverwacht`, en zo in de log.
// Mislukt de transactie nadat de mail weg is, dan onthoudt de kennisgever dat en legt hij de volgende ronde alleen de poging
// nog vast. [A] Na een herstart weet hij het niet meer en gaat de mail nog eens: liever twee keer dan geen keer; de mail zegt
// niets over de zaak.

export const KENNISGEVER = { id: 'kennisgever', rollen: ['systeem'] } as const;
const DOEL: Doel = 'kennisgeving sturen';

export interface OpenBericht {
  readonly id: string;
  readonly persoon: string;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /**
   * Uit de soort en de datums van de momentopname; niet uit de rest van de inhoud (KG2). Pas gemaakt bij het bericht zelf: een
   * tekst die niet te maken is, houdt zo alleen dat bericht tegen (AUD-043).
   */
  readonly tekst: () => Kennisgevingstekst;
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
  /**
   * Mag de inwoner dit bericht nu nog zien? Alleen bij een domein waar dat kan veranderen, vlak voor elke poging (R-039 van
   * jeugd). `onbekend`: de bron zwijgt.
   */
  magNog?(bericht: string, nu: string): Promise<'ja' | 'nee' | 'onbekend'>;
  voegPogingToe(poging: NieuwePoging): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** De berichten van één domein, met de pogingen erbij (ADR-0031, aanvulling 2026-12-22, optie 1A). */
export interface Kennisgevingsbron {
  /** Hoe een bericht van dit domein in de audit heet. */
  readonly objecttype: string;
  /** Waar het bericht staat, zoals de inwoner het kent: "Mijn Wmo" of "het portaal". */
  readonly plek: string;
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
  /** Berichten waarvan het verwerken een onverwachte fout gaf. De volgende ronde probeert ze opnieuw. */
  readonly onverwacht: readonly MisluktBericht[];
}

const HANDELING: Record<Uitkomst, string> = {
  verstuurd: 'kennisgeving sturen',
  mislukt: 'kennisgeving sturen mislukt',
  'niet verstuurd': 'kennisgeving niet sturen',
};

export class Kennisgever {
  readonly #bronnen: readonly Kennisgevingsbron[];
  readonly #mailer: Mailer;
  readonly #gemeentenaam: (gemeente: GemeenteId) => string;
  readonly #portaalUrl: string;
  /** Per bericht de poging waarvan de mail weg is en het vastleggen nog niet lukte. */
  readonly #nogVastTeLeggen = new Map<string, NieuwePoging>();

  /** `portaalUrl`: het adres van het portaal; de link in de mail gaat naar `/berichten/:id` daarin. */
  constructor(
    bronnen: readonly Kennisgevingsbron[],
    mailer: Mailer,
    gemeentenaam: (gemeente: GemeenteId) => string,
    portaalUrl: string,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(KENNISGEVER, DOEL);
    this.#bronnen = bronnen;
    this.#mailer = mailer;
    this.#gemeentenaam = gemeentenaam;
    this.#portaalUrl = portaalUrl;
  }

  /**
   * Eén ronde voor één gemeente. `naElkBericht` loopt na elk bericht, ook als het niet lukte: de hartslag van het
   * proces (ADR-0031, aanvulling 2026-12-05), zodat een lange ronde met een trage mailserver niet als hangend telt.
   * Een fout bij het ene domein houdt de berichten van het andere niet tegen; de ronde faalt daarna alsnog.
   */
  async ronde(
    gemeente: GemeenteId,
    nu: string,
    naElkBericht: () => Promise<void> = async () => {},
  ): Promise<Rondeverslag> {
    const telling: Record<Uitkomst, number> = { verstuurd: 0, mislukt: 0, 'niet verstuurd': 0 };
    const laat: string[] = [];
    const onverwacht: MisluktBericht[] = [];
    const fouten: unknown[] = [];
    for (const bron of this.#bronnen) {
      try {
        const open = await bron.openBerichten(gemeente, nu);
        const mislukt = await perBericht(
          open,
          async (bericht) => {
            const uitkomst = await bron.metSlot(gemeente, bericht.id, (opslag) =>
              this.#kennisgeving(gemeente, bron, bericht, nu, opslag),
            );
            if (uitkomst === undefined) return;
            this.#nogVastTeLeggen.delete(bericht.id);
            telling[uitkomst] += 1;
            if (uitkomst === 'mislukt' && teLaat(bericht.toegankelijkOp, nu)) laat.push(bericht.id);
          },
          naElkBericht,
        );
        onverwacht.push(...mislukt);
        // Ook een bericht dat steeds een onverwachte fout geeft, hoort na de 48 uur bij de te late.
        const kapot = new Set(mislukt.map((m) => m.bericht));
        laat.push(...open.filter((b) => kapot.has(b.id) && teLaat(b.toegankelijkOp, nu)).map((b) => b.id));
      } catch (fout) {
        fouten.push(fout);
      }
    }
    if (fouten.length > 0) throw fouten[0];
    return {
      verstuurd: telling.verstuurd,
      mislukt: telling.mislukt,
      nietVerstuurd: telling['niet verstuurd'],
      teLaat: laat,
      onverwacht,
    };
  }

  async #kennisgeving(
    gemeente: GemeenteId,
    bron: Kennisgevingsbron,
    bericht: OpenBericht,
    nu: string,
    opslag: Kennisgevingopslag,
  ): Promise<Uitkomst | undefined> {
    if (!aanDeBeurt(bericht.toegankelijkOp, await opslag.pogingen(bericht.id), nu)) return undefined;
    const poging =
      this.#nogVastTeLeggen.get(bericht.id) ?? (await this.#doePoging(gemeente, bron, bericht, nu, opslag));
    if (poging.uitkomst === 'verstuurd') this.#nogVastTeLeggen.set(bericht.id, poging);

    await opslag.voegPogingToe(poging);
    await opslag.schrijfAudit({
      actor: KENNISGEVER.id,
      actortype: 'systeem',
      handeling: HANDELING[poging.uitkomst],
      objecttype: bron.objecttype,
      objectId: bericht.id,
      doel: DOEL,
    });
    return poging.uitkomst;
  }

  /** Verstuurt de mail, of niet, en zegt wat er vast te leggen is. */
  async #doePoging(
    gemeente: GemeenteId,
    bron: Kennisgevingsbron,
    bericht: OpenBericht,
    nu: string,
    opslag: Kennisgevingopslag,
  ): Promise<NieuwePoging> {
    const voorkeur = await opslag.voorkeur(bericht.persoon);
    const poging = (uitkomst: Uitkomst, reden: Reden | null): NieuwePoging => ({
      bericht: bericht.id,
      tijdstip: nu,
      uitkomst,
      reden,
      voorkeur: voorkeur?.id ?? null,
    });

    const keuze = besluit(voorkeur, await opslag.moetOpnieuwInstellen(bericht.persoon));
    if (!keuze.versturen) return poging('niet verstuurd', keuze.reden);
    const mag = opslag.magNog ? await opslag.magNog(bericht.id, nu) : 'ja';
    if (mag === 'nee') return poging('niet verstuurd', 'niet meer bevoegd');
    if (mag === 'onbekend') return poging('mislukt', 'gezagsbron');

    // Buiten de `try`: een tekst die niet te maken is, is geen fout van de mailserver.
    const mail = kennisgevingsmail(
      this.#gemeentenaam(gemeente),
      linkNaarBericht(this.#portaalUrl, bericht.id),
      bericht.tekst(),
      // De dag van de kennisgeving in Nederlandse tijd, zoals de meldingsdatum (R-001).
      kalenderdatum(dagInNederland(nu)),
      bron.plek,
    );
    try {
      await this.#mailer.verstuur({ aan: keuze.adres, ...mail });
    } catch {
      // Bewust zonder de fout: die kan het adres bevatten.
      return poging('mislukt', 'mailserver');
    }
    return poging('verstuurd', null);
  }
}
