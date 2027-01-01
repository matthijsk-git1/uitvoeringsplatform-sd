import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Afwezigheid, isAfwezigOp } from './afwezigheid.js';
import { isKlaar, type Toonstatus } from './status.js';

// R-009 Verdelen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 1 t/m 3; ADR-0027).
// Eigen productregel [P]: de Wmo regelt niet hoe een gemeente werk verdeelt (bronnen-briefing-c.md).
// - C-R01 op wijk, met één consulent per wijk, is vervallen: een wijk hoort sinds 2026-12-29 bij een team (R-082, `wijkteam.ts`).
// - C-R02 op caseload: meldingen in het team die aan de consulent zijn toegewezen en niet `afgerond`
//   zijn. De laagste wint; bij gelijke stand wie het langst geen toewijzing kreeg (nooit telt als het
//   langst, ADR-0027), daarna het ID als tekst (punt 2).
// - C-R03: vindt de regel niemand, dan is dat een uitkomst met een reden, geen fout.
// - Alleen consulenten in het team die op de peildatum niet afwezig zijn, doen mee (T3), en alleen wie ooit inlogde: een
//   verkeerd overgetypt account-ID krijgt zo geen meldingen die niemand ziet (AUD-018).

export interface Verdeelregel {
  readonly id: string;
  readonly versie: number;
  readonly soort: 'caseload';
}

export interface Verdeelsituatie {
  readonly peildatum: Kalenderdatum;
  readonly regel: Verdeelregel;
  /** De medewerkers met de rol consulent in het team waar de melding ligt. */
  readonly consulenten: readonly string[];
  readonly afwezigheden: readonly Afwezigheid[];
  /** Wie van de consulenten nog nooit inlogde (AUD-018). */
  readonly nooitIngelogd: readonly string[];
  /** De andere meldingen in het team, vlak vóór deze toewijzing. */
  readonly meldingenInTeam: readonly { readonly toegewezenAan: string | null; readonly status: Toonstatus }[];
  /** Tijdstip (ISO) van de laatste toewijzing per consulent; ontbreekt of null: nooit. */
  readonly laatsteToewijzing: ReadonlyMap<string, string | null>;
}

/** Een toewijzing of signaal van vóór migratie 0126 kan ook `wijk onbekend` noemen. */
export type GeenConsulentReden = 'niemand beschikbaar';

export type Verdeeluitkomst =
  | { readonly soort: 'consulent'; readonly consulent: string }
  | { readonly soort: 'geen consulent'; readonly reden: GeenConsulentReden };

export interface Verdeelbeslissing {
  readonly regel: 'R-009';
  readonly verdeelregel: { readonly id: string; readonly versie: number };
  readonly uitkomst: Verdeeluitkomst;
}

const NIEMAND: Verdeeluitkomst = { soort: 'geen consulent', reden: 'niemand beschikbaar' };

function beschikbaar(situatie: Verdeelsituatie): string[] {
  const afwezig = (consulent: string) =>
    situatie.afwezigheden.some((a) => a.medewerker === consulent && isAfwezigOp(a, situatie.peildatum));
  return [...new Set(situatie.consulenten)].filter((c) => !afwezig(c) && !situatie.nooitIngelogd.includes(c));
}

function opCaseload(situatie: Verdeelsituatie): Verdeeluitkomst {
  const kandidaten = beschikbaar(situatie).map((consulent) => ({
    consulent,
    caseload: situatie.meldingenInTeam.filter((m) => m.toegewezenAan === consulent && !isKlaar(m.status)).length,
    // Nooit toegewezen telt als het langst geleden: de lege tekst komt vóór elk tijdstip.
    laatste: situatie.laatsteToewijzing.get(consulent) ?? '',
  }));
  kandidaten.sort(
    (a, b) => a.caseload - b.caseload || vergelijk(a.laatste, b.laatste) || vergelijk(a.consulent, b.consulent),
  );
  const winnaar = kandidaten[0];
  return winnaar === undefined ? NIEMAND : { soort: 'consulent', consulent: winnaar.consulent };
}

/** Als tekst, per code-eenheid; ISO-tijdstippen in UTC sorteren zo ook op tijd. */
function vergelijk(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function kiesConsulent(situatie: Verdeelsituatie): Verdeelbeslissing {
  const { regel } = situatie;
  return {
    regel: 'R-009',
    verdeelregel: { id: regel.id, versie: regel.versie },
    uitkomst: opCaseload(situatie),
  };
}
