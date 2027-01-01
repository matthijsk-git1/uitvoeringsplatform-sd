// R-004 Op wie een melding wacht (docs/context/wmo-melding/regels.md; AUD-065). Eigen productregel [P], geen wettelijke eis. Afgeleid uit
// wat er al is vastgelegd en nergens opgeslagen (ADR-0029): de stand van nu. Het zegt wie aan zet is en niets over de inhoud van de zaak.

export const WACHT_OP = ['consulent', 'inwoner', 'toetser', 'besluitvormer', 'teamleider'] as const;
export type WachtOp = (typeof WACHT_OP)[number];

export interface Zaakstand {
  readonly toegewezen: boolean;
  /** Staat er een taak open, ook een afgeleide zoals een teruggestuurd besluit? */
  readonly openTaak: boolean;
  readonly verslagVerstrekt: boolean;
  readonly aanvraag: boolean;
  /** Wie nu iets met het aangeboden besluit moet doen (R-029); null als er niets is aangeboden of de aanbieding niet meer geldt. */
  readonly besluitWachtOp: 'toetser' | 'besluitvormer' | null;
  /** Vroeg de gemeente om een aanvulling, en kan de inwoner die nog geven (R-090 van wmo-aanvraag)? */
  readonly wachtOpAanvulling: boolean;
}

export function wachtOp(zaak: Zaakstand): WachtOp {
  if (!zaak.toegewezen) return 'teamleider';
  // Een open taak voor de consulent gaat altijd voor. Oppakken is bij de Wmo nergens een voorwaarde voor, dus de status telt niet mee.
  if (zaak.openTaak) return 'consulent';
  if (zaak.besluitWachtOp !== null) return zaak.besluitWachtOp;
  if (zaak.wachtOpAanvulling) return 'inwoner';
  return zaak.verslagVerstrekt && !zaak.aanvraag ? 'inwoner' : 'consulent';
}
