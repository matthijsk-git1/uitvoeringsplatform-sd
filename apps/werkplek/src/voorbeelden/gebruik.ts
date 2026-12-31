import type { Teamrol } from '../bff/beheer';
import { type Gebruiksoverzicht, gebruikSchema, type Maandgebruik } from '../bff/gebruik';

// Hoe vaak de schermen worden gebruikt (R-087, ADR-0054), zoals de API het geeft. Synthetisch.

export const schema = gebruikSchema;

const schermen = (rol: Teamrol, geopend: Readonly<Record<string, number>>): Maandgebruik['schermen'] =>
  Object.entries(geopend).map(([scherm, keer]) => ({ rol, scherm, geopend: keer }));

const NIET_GEBRUIKT = { begonnen: 0, opgeslagen: 0, nietOpgeslagen: 0, stoptBij: null, tegengehoudenDoor: null };

const TEAMLEIDER: Maandgebruik['schermen'] = schermen('teamleider', {
  '/team': 0,
  '/team/waar-ligt-het-werk': 0,
});

const december: Maandgebruik = {
  maand: '2026-12',
  schermen: [
    ...schermen('consulent', {
      '/': 1240,
      '/afgerond': 38,
      '/taken': 0,
      '/contactmoment': 64,
      '/meldingen/:id': 912,
      '/meldingen/:id/verslag': 403,
      '/meldingen/:id/documenten': 187,
      '/meldingen/:id/besluit': 156,
    }),
    ...TEAMLEIDER,
  ],
  formulieren: [
    {
      rol: 'consulent',
      formulier: 'verslag',
      begonnen: 210,
      opgeslagen: 188,
      nietOpgeslagen: 22,
      stoptBij: 'inhoud',
      tegengehoudenDoor: 'concept veranderd',
    },
    {
      rol: 'consulent',
      formulier: 'besluit',
      begonnen: 121,
      opgeslagen: 74,
      nietOpgeslagen: 47,
      stoptBij: 'motivering',
      tegengehoudenDoor: 'niet compleet',
    },
    { rol: 'consulent', formulier: 'contactmoment', ...NIET_GEBRUIKT },
  ],
};

const november: Maandgebruik = {
  maand: '2026-11',
  schermen: [...schermen('consulent', { '/': 980, '/taken': 3 }), ...TEAMLEIDER],
  formulieren: [
    {
      rol: 'consulent',
      formulier: 'besluit',
      begonnen: 90,
      opgeslagen: 81,
      nietOpgeslagen: 9,
      stoptBij: 'omvang',
      tegengehoudenDoor: 'einddatum voor de ingangsdatum',
    },
  ],
};

const groepen: Gebruiksoverzicht['groepen'] = [
  { rol: 'consulent', genoeg: true },
  { rol: 'teamleider', genoeg: false },
  { rol: 'jeugdconsulent', genoeg: false },
  { rol: 'jeugdteamleider', genoeg: false },
  { rol: 'inkomensconsulent', genoeg: false },
  { rol: 'inkomensteamleider', genoeg: false },
];

export const gebruik: Gebruiksoverzicht = { tellen: true, minstens: 5, groepen, maanden: [december, november] };
export const gebruikUit: Gebruiksoverzicht = { ...gebruik, tellen: false, maanden: [] };
export const gebruikNogNiets: Gebruiksoverzicht = { ...gebruik, maanden: [] };
