import { type Proefberekening, proefberekeningSchema } from '../bff/bijstandsbeoordeling';
import * as berekeningen from './bijstandsberekening';

// Voorbeelden van rekenen op proef (`POST /api/inkomen/aanvragen/:id/proefberekening`, R-065 tot en met R-067 van inkomen). Elke andere export dan `schema`
// is een voorbeeld.

export const schema = proefberekeningSchema;

export const proefDeelZelfDragen: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.deelZelfDragen,
};
export const proefAllesZelfDragen: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.allesZelfDragen,
};
export const proefMetAndereKosten: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.metAndereKosten,
};
export const proefEerdereKostenNodig: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.eerdereKostenNodig,
};
export const proefOnderDeDrempel: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.onderDeDrempel,
};
/** V-I22: er loopt al een draagkrachtperiode, en de gegevens van nu geven minder. */
export const proefLopendePeriode: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.lopendePeriode,
};
export const proefOpVerzoekVerlaagd: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.opVerzoekVerlaagd,
};
/** V-I40: met de norm en de vermogensgrens voor een stel. */
export const proefVoorEenStel: Proefberekening = {
  soort: 'berekend',
  berekening: berekeningen.voorEenStel,
};
/** R-099: een van beide partners heeft al een periode alleen of met een ander; er is niet gerekend. */
export const proefAnderePeriode: Proefberekening = { soort: 'andere draagkrachtperiode' };
/** V-I19: het beleid van de gemeente ontbreekt; er is niet gerekend. */
export const proefZonderParameters: Proefberekening = {
  soort: 'parameters ontbreken',
  dag: '2027-02-01',
  namen: ['vrijgesteld percentage', 'draagkrachtpercentage'],
};
