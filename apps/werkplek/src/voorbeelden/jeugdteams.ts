import { type Jeugdteams, jeugdteamsSchema } from '../bff/jeugd';
import { groteJeugdwerkvoorraad, jeugdwerkvoorraad } from './jeugdwerkvoorraad';

// Het werk van de Jeugdteams zoals de jeugdteamleider het ziet (`GET /api/jeugd/teams`, R-041 van jeugd): geen kind,
// ouder, voorziening of hulpvraag. Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdteamsSchema;

const [eerste, tweede] = jeugdwerkvoorraad.map(({ id, zaaknummer, weg, datumVanOntvangst, beslissing, termijn }) => ({
  id,
  zaaknummer,
  weg,
  datumVanOntvangst,
  beslissing,
  termijn,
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
      { ...eerste, stand: 'in behandeling', bekendgemaakt: false, wachtOp: 'consulent', consulent: 'J-1' },
      { ...tweede, stand: 'nog niet toegewezen', bekendgemaakt: false, wachtOp: 'teamleider', consulent: null },
    ],
    emailNietVerstuurd: [],
  },
];

/** Bij één aanvraag is de e-mail na 48 uur nog niet weg (R-037). */
export const jeugdteamsMetEmailsignaal: Jeugdteams = jeugdteams.map((t) => ({
  ...t,
  emailNietVerstuurd: [{ id: eerste.id, zaaknummer: eerste.zaaknummer }],
}));

/** Eén aanvraag begon met een verwijzing van een arts (R-111). */
export const jeugdteamsNaVerwijzing: Jeugdteams = jeugdteams.map((t) => ({
  ...t,
  aanvragen: t.aanvragen.map((a, i) => (i === 1 ? { ...a, weg: 'verwijzing' } : a)),
}));

/** Twee teams met samen twintig aanvragen, elk team in de volgorde van de API; de helft ligt nog bij niemand. */
export const groteJeugdteams: Jeugdteams = [0, 1].map((team) => ({
  id: team === 0 ? 'jeugd' : 'jeugd-oost',
  naam: team === 0 ? 'Team Jeugd' : 'Team Jeugd Oost',
  consulenten:
    team === 0
      ? [
          { id: 'J-1', naam: 'Jasmijn Synthetisch' },
          { id: 'J-2', naam: 'Jelle Synthetisch' },
        ]
      : [{ id: 'J-3', naam: 'Joost Synthetisch' }],
  andereTeams: [],
  aanvragen: groteJeugdwerkvoorraad
    .filter((_, i) => i % 2 === team)
    .map(({ id, zaaknummer, weg, datumVanOntvangst, beslissing, termijn, besluit, wachtOp }, i) => ({
      id,
      zaaknummer,
      weg,
      datumVanOntvangst,
      beslissing,
      termijn,
      stand: i % 2 === 0 ? 'in behandeling' : 'nog niet toegewezen',
      bekendgemaakt: besluit === 'bekendgemaakt',
      wachtOp: i % 2 === 0 ? wachtOp : 'teamleider',
      consulent: i % 2 === 0 ? (team === 0 ? 'J-1' : 'J-3') : null,
    })),
  emailNietVerstuurd: [],
}));

/** Een team zonder aanvragen. */
export const jeugdteamZonderWerk: Jeugdteams = jeugdteams.map((t) => ({ ...t, aanvragen: [] }));

/** Van geen enkel team teamleider. */
export const geenJeugdteams: Jeugdteams = [];
