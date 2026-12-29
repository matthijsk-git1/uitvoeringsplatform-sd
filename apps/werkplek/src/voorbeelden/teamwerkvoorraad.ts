import { type Teamwerkvoorraad, teamwerkvoorraadSchema } from '../bff/teamwerkvoorraad';
import { nieuweRegel, regelInBehandeling, regelVandaag, regelVerstreken } from './werkvoorraadregel';

// Voorbeelden van de teamwerkvoorraad, zoals de BFF ze geeft (`GET /api/teamwerkvoorraad`): de regels van de
// werkvoorraad met het team en de toegewezen consulent als intern ID, of null. Alleen synthetisch, met vaste
// datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = teamwerkvoorraadSchema;

const peildatum = '2026-11-16';

/**
 * Vier meldingen van twee teams, elk met een andere termijnstatus (R-002), twee toegewezen en twee niet, in de
 * volgorde van de API: op einddatum (R-003).
 */
export const teamwerkvoorraad: Teamwerkvoorraad = {
  peildatum,
  emailNietVerstuurd: [],
  meldingen: [
    { ...regelVerstreken, wachtOp: 'consulent', team: 'noord', toegewezenAan: 'C-15', waaromBijTeam: 'wijk' },
    { ...regelVandaag, wachtOp: 'teamleider', team: 'zuid', toegewezenAan: null, waaromBijTeam: 'wijk onbekend' },
    { ...nieuweRegel, wachtOp: 'teamleider', team: 'noord', toegewezenAan: null, waaromBijTeam: null },
    { ...regelInBehandeling, wachtOp: 'consulent', team: 'noord', toegewezenAan: 'C-22', waaromBijTeam: 'ander team' },
  ],
};

/** Eén melding, aan niemand toegewezen. */
export const teamwerkvoorraadMetEenMelding: Teamwerkvoorraad = {
  peildatum,
  emailNietVerstuurd: [],
  meldingen: [{ ...nieuweRegel, wachtOp: 'teamleider', team: 'noord', toegewezenAan: null, waaromBijTeam: null }],
};

/** Geen meldingen bij jouw teams, of je bent van geen team teamleider (T6). */
export const legeTeamwerkvoorraad: Teamwerkvoorraad = { peildatum, emailNietVerstuurd: [], meldingen: [] };

/** ADR-0038, optie 6A. Na bekendmaking staat er nog een taak open. */
export const metOpenTaak: Teamwerkvoorraad = {
  peildatum,
  emailNietVerstuurd: [],
  meldingen: [
    ...teamwerkvoorraad.meldingen,
    {
      ...regelInBehandeling,
      id: 'M-10',
      zaaknummer: '2026-000010',
      wachtOp: 'consulent',
      team: 'zuid',
      toegewezenAan: 'C-41',
      waaromBijTeam: 'geen team bij de wijk',
      status: 'afgerond',
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
      uitleg: 'De melding is afgerond: er loopt geen termijn. Ze staat hier omdat er nog een taak open is.',
    },
  ],
};

/** Zestien meldingen met een teamnaam van echte lengte: een pagina vol en een tweede (AUD-096). */
export const tweePaginasEchteLengte: Teamwerkvoorraad = {
  peildatum,
  emailNietVerstuurd: [],
  meldingen: Array.from({ length: 16 }, (_, i) => ({
    ...nieuweRegel,
    id: `4f1c2a7e-9b3d-4c58-8e16-7a2d5f0b9c${(i + 10).toString(16).padStart(2, '0')}`,
    zaaknummer: `2026-${String(i + 101).padStart(6, '0')}`,
    wachtOp: 'teamleider',
    team: 'standaard',
    toegewezenAan: null,
    waaromBijTeam: null,
  })),
};

/** Bij twee meldingen is de e-mail na 48 uur nog niet weg; M-9 is afgerond en staat dus niet in de lijst (R-021). */
export const metEmailsignaal: Teamwerkvoorraad = {
  ...teamwerkvoorraad,
  emailNietVerstuurd: [
    { id: 'M-9', zaaknummer: '2026-000009' },
    { id: 'M-1', zaaknummer: '2026-000001' },
  ],
};

/** Een storing bij het versturen: bij veel meldingen tegelijk. */
export const metVeelEmailsignalen: Teamwerkvoorraad = {
  ...tweePaginasEchteLengte,
  emailNietVerstuurd: tweePaginasEchteLengte.meldingen.slice(0, 12).map(({ id, zaaknummer }) => ({ id, zaaknummer })),
};
