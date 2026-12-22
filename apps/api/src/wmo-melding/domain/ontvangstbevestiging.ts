import { type Kalenderdatum, formatteerLang } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';
import { bepaalPlangelegenheid } from './plangelegenheid.js';

// R-008 Ontvangstbevestiging (docs/context/wmo-melding/regels.md; R-VB1 in besluiten-briefing-b.md).
// - B-001, Wmo 2015 art. 2.3.2 lid 1: het college bevestigt de ontvangst van de melding; het onderzoek
//   is uiterlijk binnen zes weken klaar (R-001).
// - Lid 2: het college wijst op het persoonlijk plan en geeft binnen zeven dagen na de melding de
//   gelegenheid het in te dienen. De datum is het einde van de wettelijke plangelegenheid (R-001,
//   vraag 1: optie A). "In elk geval tot en met": een later plan wordt nooit geweigerd (R-VB3). Alleen
//   de datum, zonder de reden van een verschuiving [P]; die staat in de plangelegenheid zelf.
// - Lid 3: het college wijst cliënt en mantelzorger op gratis cliëntondersteuning.

export interface Ontvangstbevestiging {
  readonly regel: 'R-008';
  readonly meldingsdatum: Kalenderdatum;
  readonly onderzoek: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  readonly persoonlijkPlan: { readonly totEnMet: Kalenderdatum; readonly uitleg: string };
  readonly cliëntondersteuning: { readonly uitleg: string };
  readonly bronnen: readonly string[];
}

export function bevestigOntvangst(meldingsdatum: Kalenderdatum): Ontvangstbevestiging {
  const termijn = bepaalOnderzoekstermijn(meldingsdatum);
  const plan = bepaalPlangelegenheid(meldingsdatum);
  return {
    regel: 'R-008',
    meldingsdatum,
    onderzoek: { einddatum: termijn.einddatum, uitleg: termijn.uitleg },
    persoonlijkPlan: {
      totEnMet: plan.totEnMet,
      uitleg:
        `U kunt een persoonlijk plan indienen, in elk geval tot en met ${formatteerLang(plan.totEnMet)}. ` +
        'Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: {
      uitleg:
        'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
    },
    bronnen: [...new Set(['B-001', ...termijn.bronnen, ...plan.bronnen])],
  };
}
