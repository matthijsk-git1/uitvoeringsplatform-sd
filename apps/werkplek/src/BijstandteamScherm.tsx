import { AanvraagteamScherm, type Teamdomein } from './AanvraagteamScherm';
import { BIJSTAND_WACHT_OP, haalInkomensteams, type Inkomensteam, wijsBijstandsaanvraagToe } from './bff/inkomen';
import { BijstandDossierHerverdelen } from './BijstandDossierHerverdelen';
import { termijnstandVanBijstand } from './opmaak-bijstand';

// Het werk van de eigen teams van Inkomen (R-072 van inkomen), `GET /api/inkomen/teams`: geen inwoner, bedrag, rekeningnummer of waarom een
// aanvraag buiten de route valt. Naar een ander team kan nog niet.

const BIJSTAND: Teamdomein<Inkomensteam['aanvragen'][number]> = {
  domein: 'Bijzondere bijstand',
  titel: 'Teamwerkvoorraad bijzondere bijstand',
  geenTeam: 'Je bent van geen enkel team van Inkomen teamleider.',
  wachtOp: BIJSTAND_WACHT_OP,
  termijnkeuzes: [
    { waarde: 'staat stil', label: 'Staat stil' },
    { waarde: 'geen', label: 'Geen lopende termijn' },
  ],
  haal: haalInkomensteams,
  wijsToe: wijsBijstandsaanvraagToe,
  termijnstand: termijnstandVanBijstand,
  besloten: (a) => termijnstandVanBijstand(a) === 'geen',
  stand: (a) => a.stand,
  onder: (namen) => <BijstandDossierHerverdelen namen={namen} />,
};

export const BijstandteamScherm = () => <AanvraagteamScherm domein={BIJSTAND} />;
