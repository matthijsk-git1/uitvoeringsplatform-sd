import { type Aanvraagdomein, AanvraagteamScherm } from './AanvraagteamScherm';
import { haalInkomensteams, type Inkomensteam, wijsBijstandsaanvraagToe } from './bff/inkomen';
import { besluitUiterlijk } from './opmaak-bijstand';

// Het werk van de eigen teams van Inkomen (R-072 van inkomen), `GET /api/inkomen/teams`: geen inwoner, bedrag, rekeningnummer of waarom een
// aanvraag buiten de route valt. Naar een ander team kan nog niet.

const BIJSTAND: Aanvraagdomein<Inkomensteam['aanvragen'][number]> = {
  titel: 'Teamwerkvoorraad bijzondere bijstand',
  geenTeam: 'Je bent van geen enkel team van Inkomen teamleider.',
  volgorde: 'Op volgorde van de uiterste datum van het besluit.',
  haal: haalInkomensteams,
  wijsToe: wijsBijstandsaanvraagToe,
  besluitUiterlijk: (a) => besluitUiterlijk(a.beslissing),
  stand: (a) => a.stand,
};

export const BijstandteamScherm = () => <AanvraagteamScherm domein={BIJSTAND} />;
