import { type JeugdwerkOvergedragen, jeugdwerkOvergedragenSchema } from '../bff/overdragen';

// Voorbeelden van het antwoord op overdragen bij Jeugd (`POST /api/jeugd/teams/:team/overdragen`, R-041 van jeugd): alleen nummers. Bij de
// teams van `./mijn-jeugdteams.ts`. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdwerkOvergedragenSchema;

/** Het werk van Jasmijn (J-1) naar Jelle (J-2): twee aanvragen, op volgorde van zaaknummer. */
export const tweeOvergedragen: JeugdwerkOvergedragen = {
  team: 'jeugd',
  consulent: 'J-2',
  aanvragen: [
    { id: 'JA-2', zaaknummer: '2026-000042' },
    { id: 'JA-3', zaaknummer: '2026-000043' },
  ],
};

/** Niets: de vorige consulent had in het team niets wat niet is afgedaan. */
export const nietsOvergedragen: JeugdwerkOvergedragen = { team: 'jeugd', consulent: 'J-2', aanvragen: [] };
