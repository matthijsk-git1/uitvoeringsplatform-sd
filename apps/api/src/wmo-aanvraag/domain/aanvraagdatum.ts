import type { Kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';

// R-025 De aanvraag (docs/context/wmo-aanvraag/regels.md).
// - B-007, Awb art. 2:20 [F]: een elektronisch bericht is ontvangen op het tijdstip waarop het het systeem van het
//   bestuursorgaan bereikt.
// - Besluit 1 [P]: de aanvraagdatum is de kalenderdatum in Nederlandse tijd van dat tijdstip, zoals de meldingsdatum
//   (R-001, besluit B4). Bij registreren door de consulent: de dag waarop de aanvraag de gemeente bereikte.

/** `ontvangenOp` is een ISO-tijdstip met tijdzone, bijvoorbeeld 2027-02-12T23:20:00Z. */
export function aanvraagdatumUit(ontvangenOp: string): Kalenderdatum {
  return meldingsdatumUit(ontvangenOp);
}

export interface ToetsDagVanOntvangst {
  readonly regel: 'R-025';
  readonly toegestaan: boolean;
  /** Waarom niet; null als de dag mag. */
  readonly reden: 'dag van ontvangst in de toekomst' | null;
}

/**
 * De consulent registreert een aanvraag die op een andere weg binnenkwam, met de dag van ontvangst. Die dag ligt
 * niet na de peildatum (R-025; concept-case GC-134). Een grens aan hoe ver terug is er niet [Q] (BS-T2).
 */
export function toetsDagVanOntvangst(dagVanOntvangst: Kalenderdatum, peildatum: Kalenderdatum): ToetsDagVanOntvangst {
  const toegestaan = dagVanOntvangst <= peildatum;
  return { regel: 'R-025', toegestaan, reden: toegestaan ? null : 'dag van ontvangst in de toekomst' };
}
