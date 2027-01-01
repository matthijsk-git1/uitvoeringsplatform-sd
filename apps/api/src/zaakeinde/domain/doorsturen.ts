import { type Kalenderdatum, leesKalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Wat er bij het doorsturen van een melding of aanvraag wordt vastgelegd, voor elk domein gelijk (ADR-0055; R-091 van wmo-aanvraag en
// R-095 van jeugd).
// - B-007, Awb art. 2:3 lid 1 [F]: is kennelijk een ander bestuursorgaan bevoegd, dan stuurt het college het bericht onverwijld door, met
//   bericht aan de afzender.
// - Het doorsturen zelf gebeurt buiten het systeem. Dat het hier alleen wordt vastgelegd, is een eigen productregel [P].

export const SOORTEN_ONTVANGER = ['andere gemeente', 'andere instantie'] as const;
export type SoortOntvanger = (typeof SOORTEN_ONTVANGER)[number];

export const NAAM_ONTVANGER_MAX = 200;
/** De cliënt krijgt deze tekst te lezen. */
export const REDEN_DOORSTUREN_MAX = 2000;

export interface Doorsturing {
  readonly soort: SoortOntvanger;
  /** De naam van de gemeente of de instantie; een organisatie, geen persoon. */
  readonly naar: string;
  readonly doorgestuurdOp: Kalenderdatum;
  /** Waarom, in de woorden van de consulent. Nooit loggen. */
  readonly reden: string;
}

export type Doorstuurfout =
  | 'onbekende soort ontvanger'
  | 'naam van de ontvanger ontbreekt'
  | 'naam van de ontvanger te lang'
  | 'dag van doorsturen is geen datum'
  | 'dag van doorsturen in de toekomst'
  | 'dag van doorsturen voor de ontvangst'
  | 'reden ontbreekt'
  | 'reden te lang';

export interface Doorstuurinvoer {
  readonly soort?: string | undefined;
  readonly naar?: string | undefined;
  readonly dag?: string | undefined;
  readonly reden?: string | undefined;
}

export function toetsDoorsturing(
  invoer: Doorstuurinvoer,
  feiten: {
    /** De dag waarop de gemeente ontving wat ze doorstuurt. */
    readonly ontvangenOp: Kalenderdatum;
    readonly vandaag: Kalenderdatum;
  },
):
  | { readonly geldig: true; readonly doorsturing: Doorsturing }
  | { readonly geldig: false; readonly fout: Doorstuurfout } {
  const fout = (f: Doorstuurfout) => ({ geldig: false, fout: f }) as const;
  const soort = SOORTEN_ONTVANGER.find((s) => s === invoer.soort);
  if (soort === undefined) return fout('onbekende soort ontvanger');
  const naar = invoer.naar?.trim() ?? '';
  if (naar === '') return fout('naam van de ontvanger ontbreekt');
  if (naar.length > NAAM_ONTVANGER_MAX) return fout('naam van de ontvanger te lang');
  const dag = leesKalenderdatum(invoer.dag);
  if (dag === undefined) return fout('dag van doorsturen is geen datum');
  if (dag > feiten.vandaag) return fout('dag van doorsturen in de toekomst');
  if (dag < feiten.ontvangenOp) return fout('dag van doorsturen voor de ontvangst');
  const reden = invoer.reden?.trim() ?? '';
  if (reden === '') return fout('reden ontbreekt');
  if (reden.length > REDEN_DOORSTUREN_MAX) return fout('reden te lang');
  return { geldig: true, doorsturing: { soort, naar, doorgestuurdOp: dag, reden } };
}
