import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { berekeningsfout, type Bijstandsberekening } from '../domain/bijstandsberekening.js';
import type { Centen } from '../domain/centen.js';
import { verdeelPerioden } from '../domain/draagkrachtperiode.js';
import { leesBerekening, rekenNu } from './berekening-lezen.js';
import { vergrendelOpgepakte } from './bijstand-beoordelen.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  werkOnderLock,
} from './eigen-aanvraag.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import { personenBij } from './partner.js';
import type { NietTeBerekenen, Opgave } from './rekeninvoer.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-065 tot en met R-067 Rekenen (docs/context/inkomen/regels.md; ADR-0048). De consulent van de aanvraag rekent op proef zo vaak hij wil, en legt vast wat
// hij wil aanbieden. Een vastgelegde berekening verandert nooit; opnieuw vastleggen is een volgende. Het is een voorstel: er verbruikt pas iets als een
// besluit vaststaat (R-068). Bedragen en herkomst staan nooit in de audit (R-072).

export const BEREKENING = 'inkomensberekening';
/** De draagkracht van een inwoner in een periode; het nummer in de audit is dat van de aanvraag die haar vaststelde of verbruikte. */
export const DRAAGKRACHT = 'inkomensdraagkracht';

export interface BerekeningVoorDeConsulent extends MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** 0 als er nog niets is vastgelegd. */
  readonly volgnummer: number;
  /** ISO-tijdstip, of null. */
  readonly vastgelegdOp: string | null;
  readonly berekening: Bijstandsberekening | null;
  /** De feiten, de beoordeling of een parameter is veranderd: wie nu rekent, krijgt iets anders. De vastgelegde berekening blijft zoals ze is. */
  readonly verouderd: boolean;
  /** Een ander besluit verbruikte daarna draagkracht van deze inwoner: dit is er nu nog over. Null als dat niet speelt. */
  readonly draagkrachtNu: Centen | null;
  /** Waar eerder verbruik vandaan komt, alleen uit aanvragen die deze consulent zelf mag zien (R-072); de berekening noemt altijd het totaal. */
  readonly eerderVerbruik: readonly EerderVerbruik[];
}

export interface EerderVerbruik {
  readonly aanvraag: string;
  readonly zaaknummer: string;
  readonly bedrag: Centen;
  /** Null voor de kosten van die aanvraag zelf; anders waar het aan opging. */
  readonly herkomst: string | null;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const BEREKENING_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'volgnummer',
  'vastgelegdOp',
  'berekening',
  'verouderd',
  'draagkrachtNu',
  'eerderVerbruik',
  'zaakkop',
] as const satisfies readonly (keyof BerekeningVoorDeConsulent)[];

export type Proefberekening =
  { readonly soort: 'berekend'; readonly berekening: Bijstandsberekening } | NietTeBerekenen;

export interface VastTeLeggen extends Opgave {
  /** Het volgnummer van de berekening die het scherm toonde, 0 als er nog geen was. */
  readonly gezien: number;
  /** Het bedrag van de proefberekening op het scherm: niemand legt iets anders vast dan hij zag. */
  readonly bijstand: Centen;
}

export class BijstandBerekenen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<BerekeningVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await this.#lees(opslag, consulent, aanvraag);
      await opslag.schrijfAudit(this.#regel(consulent, 'raadplegen', id));
      return gelezen;
    });
  }

  /** Rekent en legt niets vast. Is er niet te rekenen, dan staat er waarom; een oud bedrag telt nooit door (V-I19). */
  async proef(consulent: Inkomensmedewerker, id: string, opgave: Opgave): Promise<Proefberekening> {
    const uitkomst = await leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gedaan = await this.#reken(opslag, aanvraag, opgave);
      await opslag.schrijfAudit(
        this.#regel(consulent, gedaan instanceof Error ? 'proefberekenen geweigerd' : 'proefberekenen', id),
      );
      return gedaan;
    });
    if (uitkomst instanceof Error) throw uitkomst;
    return uitkomst.soort === 'berekend' ? { soort: 'berekend', berekening: uitkomst.berekening } : uitkomst;
  }

  legVast(consulent: Inkomensmedewerker, id: string, nieuw: VastTeLeggen): Promise<BerekeningVoorDeConsulent> {
    const regel = (handeling: string, object = id): AuditRegel => this.#regel(consulent, handeling, object);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      'vastleggen',
      (opslag) => vergrendelOpgepakte(opslag, consulent, id),
      async (opslag, aanvraag) => {
        const volgnummer = (await opslag.laatsteBerekening(id))?.volgnummer ?? 0;
        if (volgnummer !== nieuw.gezien) return { weigering: new InkomensstandPastNiet('berekening veranderd') };
        const poging = await this.#reken(opslag, aanvraag, nieuw);
        if (poging instanceof Error) return { weigering: poging };
        if (poging.soort !== 'berekend') return { weigering: new InkomensstandPastNiet(poging.soort) };
        const fout = berekeningsfout(poging.berekening, aanvraag.datumVanOntvangst);
        if (fout !== null) return { weigering: new InkomensinvoerGeweigerd(fout) };
        if (poging.berekening.bijstand !== nieuw.bijstand) {
          return { weigering: new InkomensstandPastNiet('uitkomst veranderd') };
        }
        await opslag.voegBerekeningToe(
          { aanvraag: id, actor: consulent.id, tijdstip: this.nu() },
          { volgnummer: volgnummer + 1, feiten: poging.feiten, berekening: poging.berekening },
        );
        await opslag.schrijfAudit(regel('vastleggen', `${id}/${volgnummer + 1}`));
        return { klaar: await this.#lees(opslag, consulent, aanvraag) };
      },
    );
  }

  async #reken(opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag, opgave: Opgave) {
    if (!aanvraag.toewijzing.opgepakt) return new InkomensstandPastNiet('nog niet opgepakt');
    return rekenNu(opslag, aanvraag, opgave, this.#vandaag());
  }

  async #lees(
    opslag: Inkomenswerkopslag,
    consulent: Inkomensmedewerker,
    aanvraag: EigenAanvraag,
  ): Promise<BerekeningVoorDeConsulent> {
    const laatste = await leesBerekening(opslag, aanvraag, this.#vandaag());
    const lopend = laatste?.berekening.lopend ?? null;
    return {
      aanvraag: aanvraag.id,
      zaaknummer: aanvraag.zaaknummer,
      volgnummer: laatste?.volgnummer ?? 0,
      vastgelegdOp: laatste?.tijdstip ?? null,
      berekening: laatste?.berekening ?? null,
      verouderd: laatste?.verouderd ?? false,
      draagkrachtNu: laatste?.draagkrachtNu ?? null,
      eerderVerbruik: lopend === null ? [] : await this.#eerderVerbruik(opslag, consulent, aanvraag, lopend.begin),
      zaakkop: await bijstandszaakkopVan(opslag, consulent.gemeente, aanvraag, this.#vandaag()),
    };
  }

  /** Alleen uit aanvragen die deze consulent nu zelf mag zien; een auditregel per aanvraag. */
  async #eerderVerbruik(
    opslag: Inkomenswerkopslag,
    consulent: Inkomensmedewerker,
    aanvraagNu: EigenAanvraag,
    begin: Kalenderdatum,
  ): Promise<readonly EerderVerbruik[]> {
    const { id } = aanvraagNu;
    const personen = personenBij(aanvraagNu);
    const { eigen } = verdeelPerioden(await opslag.draagkrachtperioden(personen), personen);
    const periode = eigen.find((p) => p.begin === begin);
    // Van een vernietigd dossier is alleen het bedrag over (R-073): dat telt mee in de berekening, en er valt niets bij te tonen.
    const andere = (periode?.verbruik ?? []).flatMap(({ aanvraag, ...v }) =>
      aanvraag === null || aanvraag === id ? [] : [{ aanvraag, ...v }],
    );
    const gezien: EerderVerbruik[] = [];
    for (const nummer of new Set(andere.map((v) => v.aanvraag))) {
      const gevonden = await eigenAanvraag(opslag, consulent, nummer);
      if (gevonden === undefined) continue;
      gezien.push(
        ...andere.filter((v) => v.aanvraag === nummer).map((v) => ({ ...v, zaaknummer: gevonden.zaaknummer })),
      );
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', nummer, BEOORDELEN, DRAAGKRACHT));
    }
    return gezien;
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  #regel(consulent: Inkomensmedewerker, handeling: string, object: string): AuditRegel {
    return auditregelVanMedewerker(consulent, handeling, object, BEOORDELEN, BEREKENING);
  }
}
