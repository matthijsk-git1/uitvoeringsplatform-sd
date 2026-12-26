import { type Jeugdteams, jeugdteamsSchema } from '../bff/jeugd';
import { jeugdwerkvoorraad } from './jeugdwerkvoorraad';

// Het werk van de Jeugdteams zoals de jeugdteamleider het ziet (`GET /api/jeugd/teams`, R-041 van jeugd): geen kind,
// ouder, voorziening of hulpvraag. Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdteamsSchema;

const [eerste, tweede] = jeugdwerkvoorraad.map(({ id, zaaknummer, datumVanOntvangst, beslissing }) => ({
  id,
  zaaknummer,
  datumVanOntvangst,
  beslissing,
}));
if (!eerste || !tweede) throw new Error('De voorbeelden van de werkvoorraad ontbreken');

/** Eén team met twee consulenten: JA-2 bij Jasmijn, in behandeling, en JA-1 nog bij niemand. */
export const jeugdteams: Jeugdteams = [
  {
    id: 'jeugd',
    naam: 'Team Jeugd',
    consulenten: [
      { id: 'J-1', naam: 'Jasmijn Synthetisch' },
      { id: 'J-2', naam: 'Jelle Synthetisch' },
    ],
    andereTeams: [{ id: 'jeugd-oost', naam: 'Team Jeugd Oost' }],
    aanvragen: [
      { ...eerste, stand: 'in behandeling', bekendgemaakt: false, consulent: 'J-1' },
      { ...tweede, stand: 'nog niet toegewezen', bekendgemaakt: false, consulent: null },
    ],
    emailNietVerstuurd: [],
  },
];

/** Bij één aanvraag is de e-mail na 48 uur nog niet weg (R-037). */
export const jeugdteamsMetEmailsignaal: Jeugdteams = jeugdteams.map((t) => ({
  ...t,
  emailNietVerstuurd: [{ id: eerste.id, zaaknummer: eerste.zaaknummer }],
}));

/** Een team zonder aanvragen. */
export const jeugdteamZonderWerk: Jeugdteams = jeugdteams.map((t) => ({ ...t, aanvragen: [] }));

/** Van geen enkel team teamleider. */
export const geenJeugdteams: Jeugdteams = [];
