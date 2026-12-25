import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Status } from './status.js';

// R-009 Verdelen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 1 t/m 3; ADR-0027).
// Eigen productregel [P]: de Wmo regelt niet hoe een gemeente werk verdeelt (bronnen-briefing-c.md).
// - C-R01 op wijk: een wijkcode wijst naar precies één consulent. Kent de regel de wijk niet, of heeft
//   de melding geen wijkcode: `wijk onbekend`. Is die consulent geen consulent in het team of afwezig:
//   `niemand beschikbaar` (twijfels-briefing-c.md, vervolgcase).
// - C-R02 op caseload: meldingen in het team die aan de consulent zijn toegewezen en niet `afgerond`
//   zijn. De laagste wint; bij gelijke stand wie het langst geen toewijzing kreeg (nooit telt als het
//   langst, ADR-0027), daarna het ID als tekst (punt 2).
// - C-R03: vindt de regel niemand, dan is dat een uitkomst met een reden, geen fout.
// - Alleen consulenten in het team die op de peildatum niet afwezig zijn, doen mee (T3), en alleen wie ooit inlogde: een
//   verkeerd overgetypt account-ID krijgt zo geen meldingen die niemand ziet (AUD-018).

export type Verdeelregel =
  | {
      readonly id: string;
      readonly versie: number;
      readonly soort: 'wijk';
      /** Wijkcode naar consulent (intern ID). */
      readonly wijken: ReadonlyMap<string, string>;
    }
  | { readonly id: string; readonly versie: number; readonly soort: 'caseload' };

export interface Afwezigheid {
  readonly medewerker: string;
  readonly van: Kalenderdatum;
  readonly totEnMet: Kalenderdatum;
}

export interface Verdeelsituatie {
  readonly peildatum: Kalenderdatum;
  readonly regel: Verdeelregel;
  readonly wijkcode: string | null;
  /** De medewerkers met de rol consulent in het team waar de melding ligt. */
  readonly consulenten: readonly string[];
  readonly afwezigheden: readonly Afwezigheid[];
  /** Wie van de consulenten nog nooit inlogde (AUD-018). */
  readonly nooitIngelogd: readonly string[];
  /** De andere meldingen in het team, vlak vóór deze toewijzing. */
  readonly meldingenInTeam: readonly { readonly toegewezenAan: string | null; readonly status: Status }[];
  /** Tijdstip (ISO) van de laatste toewijzing per consulent; ontbreekt of null: nooit. */
  readonly laatsteToewijzing: ReadonlyMap<string, string | null>;
}

export type GeenConsulentReden = 'wijk onbekend' | 'niemand beschikbaar';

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
    situatie.afwezigheden.some(
      (a) => a.medewerker === consulent && a.van <= situatie.peildatum && situatie.peildatum <= a.totEnMet,
    );
  return [...new Set(situatie.consulenten)].filter((c) => !afwezig(c) && !situatie.nooitIngelogd.includes(c));
}

function opWijk(situatie: Verdeelsituatie, wijken: ReadonlyMap<string, string>): Verdeeluitkomst {
  const consulent = situatie.wijkcode === null ? undefined : wijken.get(situatie.wijkcode);
  if (consulent === undefined) return { soort: 'geen consulent', reden: 'wijk onbekend' };
  return beschikbaar(situatie).includes(consulent) ? { soort: 'consulent', consulent } : NIEMAND;
}

function opCaseload(situatie: Verdeelsituatie): Verdeeluitkomst {
  const kandidaten = beschikbaar(situatie).map((consulent) => ({
    consulent,
    caseload: situatie.meldingenInTeam.filter((m) => m.toegewezenAan === consulent && m.status !== 'afgerond').length,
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
    uitkomst: regel.soort === 'wijk' ? opWijk(situatie, regel.wijken) : opCaseload(situatie),
  };
}
