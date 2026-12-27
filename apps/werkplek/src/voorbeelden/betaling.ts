import { betalingSchema, type Betaling } from '../bff/bijstandsbetaling';
import { betalingen } from './bijstandsbetalingen';

// Wat de API teruggeeft na een handeling op één betaling (`POST /api/inkomen/betalingen/:kenmerk/...`, R-069 van inkomen). Elke andere export dan `schema`
// is een voorbeeld.

export const schema = betalingSchema;

const na = (naam: string, anders: Partial<Betaling>): Betaling => {
  const gevonden = betalingen.betalingen.find((b) => b.naam === `${naam} Synthetisch`);
  if (!gevonden) throw new Error(`Geen betaling aan ${naam}`);
  return { ...gevonden, ...anders };
};

export const keesVrijgegeven = na('Kees', { stand: 'vrijgegeven' });
export const noraVrijgegeven = na('Nora', { stand: 'vrijgegeven' });
/** Een mens besloot haar opnieuw te laten aanbieden; het betaalproces doet de rest. */
export const samOpnieuw = na('Sam', { opnieuwVanaf: null });
export const miraBetaald = na('Mira', { stand: 'buiten het systeem betaald', afTeHandelen: false });
