import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { ZES_WEKEN_IN_DAGEN, zesWekenVanaf } from '../../kalender/domain/zes-weken.js';

// R-004 Een afgeronde zaak blijft voor de consulent nog zes weken in een aparte lijst staan (docs/context/wmo-melding/regels.md). Eigen
// productregel [P] (AUD-065): zo lang duurt de bezwaartermijn (B-007, Awb art. 6:7 en 6:8 lid 1 [F]), geteld zoals in R-030.

/**
 * Hoe een zaak eindigde: het besluit is bekendgemaakt (R-030 van wmo-aanvraag), de cliënt trok de aanvraag in (R-048), de gemeente stuurde haar door
 * (R-091) of de consulent sloot haar (R-092). Alleen een gesloten zaak kan weer open.
 */
export const WIJZEN_VAN_AFRONDEN = [
  'besluit bekendgemaakt',
  'aanvraag ingetrokken',
  'doorgestuurd',
  'zaak gesloten',
] as const;
export type WijzeVanAfronden = (typeof WIJZEN_VAN_AFRONDEN)[number];

/** De laatste dag in de lijst. Dekt de feestdagentabel die dag niet, dan zonder verschuiving: het is geen wettelijke termijn. */
const laatsteDagInDeLijst = (afgerondOp: Kalenderdatum): Kalenderdatum =>
  binnenDeTabel(
    () => zesWekenVanaf(afgerondOp).laatsteDag,
    () => plusDagen(afgerondOp, ZES_WEKEN_IN_DAGEN),
  );

export const nogInAfgerond = (afgerondOp: Kalenderdatum, peildatum: Kalenderdatum): boolean =>
  afgerondOp <= peildatum && peildatum <= laatsteDagInDeLijst(afgerondOp);
