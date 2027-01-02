import { AanvraagteamScherm, type Teamdomein } from './AanvraagteamScherm';
import {
  haalJeugdteams,
  JEUGD_WACHT_OP,
  jeugdaanvraagNaarTeam,
  type Jeugdteam,
  wijsJeugdaanvraagToe,
} from './bff/jeugd';
import { JeugdVerzoeken } from './JeugdVerzoeken';
import { beginVanJeugdwerk, standVanJeugdwerk, termijnstandVanJeugd } from './opmaak';

// Het werk van de eigen Jeugdteams (R-041 van jeugd), `GET /api/jeugd/teams`: geen kind, ouder, voorziening of hulpvraag.

const JEUGD: Teamdomein<Jeugdteam['aanvragen'][number]> = {
  domein: 'Jeugd',
  titel: 'Teamwerkvoorraad Jeugd',
  geenTeam: 'Je bent van geen enkel Jeugdteam teamleider.',
  wachtOp: JEUGD_WACHT_OP,
  jeugd: true,
  termijnkeuzes: [
    { waarde: 'staat stil', label: 'Staat stil' },
    { waarde: 'onbekend', label: 'Onbekend' },
    { waarde: 'geen', label: 'Geen lopende termijn' },
  ],
  haal: haalJeugdteams,
  wijsToe: wijsJeugdaanvraagToe,
  naarTeam: jeugdaanvraagNaarTeam,
  termijnstand: (a) => termijnstandVanJeugd(a.stand, a.bekendgemaakt),
  besloten: (a) => a.bekendgemaakt,
  stand: (a) => standVanJeugdwerk(a.stand, a.bekendgemaakt),
  begin: (a) => beginVanJeugdwerk(a.weg),
  onder: () => <JeugdVerzoeken />,
};

export const JeugdteamScherm = () => <AanvraagteamScherm domein={JEUGD} />;
