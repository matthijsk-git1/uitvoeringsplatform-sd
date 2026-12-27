import { INKOMEN_DOELEN } from '../../inkomen/domain/inkomen-doelen.js';
import { JEUGD_DOELEN } from '../../jeugd/domain/jeugd-doelen.js';
import { WMO_DOELEN } from '../../wmo-melding/domain/wmo-doelen.js';
import type { Doelomschrijving } from './doelomschrijving.js';
import { GEDEELDE_DOELEN } from './gedeelde-doelen.js';

// R-005 Doel van een raadpleging of handeling (docs/context/wmo-melding/regels.md).
// Eigen productregel [P] op wettelijke grondslagen: ADR-0024, besluiten P5 in
// docs/context/wmo-melding/besluiten-personen-en-doelen.md. Een doel zegt waarvoor iemand gegevens
// ziet of wijzigt, niet wat die doet; de handeling staat in een eigen kolom van de audit.
//
// De gesloten lijst: de gedeelde doelen en die van elk domein (ADR-0042, optie 3A). Een nieuw domein voegt hier zijn eigen
// lijst toe. De audit en de use cases kennen alleen deze optelsom.

export const DOELEN = [
  ...GEDEELDE_DOELEN,
  ...WMO_DOELEN,
  ...JEUGD_DOELEN,
  ...INKOMEN_DOELEN,
] as const satisfies readonly Doelomschrijving[];

export type Doel = (typeof DOELEN)[number]['code'];
