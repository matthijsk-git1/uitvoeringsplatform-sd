import { type Inkomensteams, inkomensteamsSchema } from '../bff/inkomen';
import { bijstandswerkvoorraad } from './bijstandswerkvoorraad';

// Het werk van de teams van Inkomen zoals de inkomensteamleider het ziet (`GET /api/inkomen/teams`, R-072 van inkomen): geen inwoner, bedrag of
// reden. Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = inkomensteamsSchema;

const [eerste, tweede, derde] = bijstandswerkvoorraad.map(
  ({ id, zaaknummer, datumVanOntvangst, beslissing, termijn }) => ({
    id,
    zaaknummer,
    datumVanOntvangst,
    beslissing,
    termijn,
  }),
);
if (!eerste || !tweede || !derde) throw new Error('De voorbeelden van de werkvoorraad ontbreken');

/** Eén team met twee consulenten: IA-2 bij Ivo, in behandeling, en IA-1 nog bij niemand. */
export const inkomensteams: Inkomensteams = [
  {
    id: 'inkomen',
    naam: 'Team Inkomen',
    consulenten: [
      { id: 'I-1', naam: 'Ivo Synthetisch' },
      { id: 'I-2', naam: 'Ilona Synthetisch' },
    ],
    aanvragen: [
      { ...eerste, stand: 'in behandeling', wachtOp: 'consulent', consulent: 'I-1' },
      { ...tweede, stand: 'nog niet toegewezen', wachtOp: 'teamleider', consulent: null },
    ],
    emailNietVerstuurd: [],
  },
];

/** Een team zonder aanvragen. */
export const inkomensteamZonderWerk: Inkomensteams = inkomensteams.map((t) => ({ ...t, aanvragen: [] }));

/** Van geen enkel team teamleider. */
export const geenInkomensteams: Inkomensteams = [];

/** Ook een aanvraag waarvan de termijn stilstaat, en onderaan een die wacht op de betaling. */
export const inkomensteamMetElkeTermijn: Inkomensteams = inkomensteams.map((team) => ({
  ...team,
  aanvragen: [
    ...team.aanvragen,
    {
      ...derde,
      stand: 'in behandeling' as const,
      wachtOp: 'inwoner' as const,
      consulent: 'I-2',
    },
    {
      ...tweede,
      id: 'IA-4',
      zaaknummer: '2027-000003',
      termijn: null,
      stand: 'in behandeling' as const,
      wachtOp: 'uitkeringsadministrateur' as const,
      consulent: 'I-1',
    },
  ],
}));
