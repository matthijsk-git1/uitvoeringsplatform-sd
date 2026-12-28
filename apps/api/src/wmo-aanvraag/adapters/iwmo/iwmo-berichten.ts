import { Standaardberichten } from '../../../berichtenverkeer/adapters/istandaard/standaardberichten.js';
import type { Berichtenformaat } from '../../application/berichtenformaat.js';
import type { Berichtsoort } from './xsd.js';

/** Het berichtformaat van de keten als iWmo 3.2 (ADR-0039): een WMO301 maken en een WMO302 lezen. */
export class IwmoBerichten extends Standaardberichten<Berichtsoort> implements Berichtenformaat {}
