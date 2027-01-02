import { type Bijstandsrekening, bijstandsrekeningSchema } from '../bff/bijstandsrekening';
import { bijstandszaakBesloten } from './bijstandszaak';
import { kopBekendgemaakt, kopInBehandeling } from './bijstandszaakkop';

// Voorbeelden van de betaling zoals de consulent haar ziet (`GET /api/inkomen/aanvragen/:id/betaling`, R-069 van inkomen). Alleen synthetisch, en nooit een
// rekeningnummer. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandsrekeningSchema;

export const klaargezet: Bijstandsrekening = {
  zaakkop: kopBekendgemaakt,
  aanvraag: bijstandszaakBesloten.id,
  zaaknummer: bijstandszaakBesloten.zaaknummer,
  rekening: 1,
  stand: 'klaargezet',
  weigerreden: null,
  afhandeling: null,
  uiterlijk: '2027-04-05',
  dringend: false,
  mogelijk: 'wijzigen',
};
export const nogGeenBetaling: Bijstandsrekening = {
  ...klaargezet,
  zaakkop: kopInBehandeling,
  stand: null,
  uiterlijk: null,
};
/** Een aanvraag op papier noemde geen rekeningnummer (R-097). */
export const rekeningnummerOnbekend: Bijstandsrekening = { ...nogGeenBetaling, rekening: 0 };
export const vrijgegeven: Bijstandsrekening = { ...klaargezet, stand: 'vrijgegeven' };
export const uitgevoerd: Bijstandsrekening = { ...klaargezet, stand: 'uitgevoerd', mogelijk: null };
export const teruggeboekt: Bijstandsrekening = {
  ...klaargezet,
  zaakkop: { ...kopBekendgemaakt, rekeningnummerNodig: true },
  stand: 'teruggeboekt',
  dringend: true,
  mogelijk: 'vervangen',
};
export const rekeningnummerGeweigerd: Bijstandsrekening = {
  ...teruggeboekt,
  stand: 'geweigerd',
  weigerreden: 'rekeningnummer',
  dringend: false,
};
/** Het financiële systeem weigerde om iets anders, en de gemeente betaalde zelf (V-I29). */
export const buitenHetSysteem: Bijstandsrekening = {
  ...uitgevoerd,
  stand: 'buiten het systeem betaald',
  afhandeling: { betaaldOp: '2027-03-02', toelichting: 'Synthetisch: met een spoedbetaling, zie het afschrift.' },
};
/** Na het vastleggen: een nieuwe betaling, met een ander nummer. */
export const vervangen: Bijstandsrekening = { ...klaargezet, rekening: 2 };
