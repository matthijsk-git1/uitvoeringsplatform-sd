import type { Kalenderdatum } from './kalenderdatum.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';

// R-008 Ontvangstbevestiging (docs/context/wmo-melding/regels.md).
// - B-001, Wmo 2015 art. 2.3.2 lid 1: het college bevestigt de ontvangst van de melding; het onderzoek
//   is uiterlijk binnen zes weken klaar (R-001).
// - Lid 2: het college wijst op het persoonlijk plan en geeft binnen zeven dagen na de melding de
//   gelegenheid het in te dienen. [Q] Hoe de zeven dagen tellen (kalenderdagen, Atw, B-006) is open;
//   daarom geen datum, alleen het aantal dagen.
// - Lid 3: het college wijst cliënt en mantelzorger op gratis cliëntondersteuning.

const DAGEN_VOOR_PERSOONLIJK_PLAN = 7;

export interface Ontvangstbevestiging {
  readonly regel: 'R-008';
  readonly meldingsdatum: Kalenderdatum;
  readonly onderzoek: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  readonly persoonlijkPlan: { readonly dagenNaMelding: number; readonly uitleg: string };
  readonly cliëntondersteuning: { readonly uitleg: string };
  readonly bronnen: readonly string[];
}

export function bevestigOntvangst(meldingsdatum: Kalenderdatum): Ontvangstbevestiging {
  const termijn = bepaalOnderzoekstermijn(meldingsdatum);
  return {
    regel: 'R-008',
    meldingsdatum,
    onderzoek: { einddatum: termijn.einddatum, uitleg: termijn.uitleg },
    persoonlijkPlan: {
      dagenNaMelding: DAGEN_VOOR_PERSOONLIJK_PLAN,
      uitleg:
        `U kunt binnen ${DAGEN_VOOR_PERSOONLIJK_PLAN} dagen na uw melding een persoonlijk plan indienen. ` +
        'Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: {
      uitleg:
        'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
    },
    bronnen: [...new Set(['B-001', ...termijn.bronnen])],
  };
}
