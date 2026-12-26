import { type Inkomensteams, inkomensteamsSchema } from '../bff/inkomen';
import { bijstandswerkvoorraad } from './bijstandswerkvoorraad';

// Het werk van de teams van Inkomen zoals de inkomensteamleider het ziet (`GET /api/inkomen/teams`, R-072 van inkomen): geen inwoner, bedrag of
// reden. Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = inkomensteamsSchema;

const [eerste, tweede] = bijstandswerkvoorraad.map(({ id, zaaknummer, datumVanOntvangst, beslissing }) => ({
  id,
  zaaknummer,
  datumVanOntvangst,
  beslissing,
}));
if (!eerste || !tweede) throw new Error('De voorbeelden van de werkvoorraad ontbreken');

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
      { ...eerste, stand: 'in behandeling', consulent: 'I-1' },
      { ...tweede, stand: 'nog niet toegewezen', consulent: null },
    ],
    emailNietVerstuurd: [],
  },
];

/** Een team zonder aanvragen. */
export const inkomensteamZonderWerk: Inkomensteams = inkomensteams.map((t) => ({ ...t, aanvragen: [] }));

/** Van geen enkel team teamleider. */
export const geenInkomensteams: Inkomensteams = [];
