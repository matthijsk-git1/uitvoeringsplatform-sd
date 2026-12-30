import type { Termijn } from './bff/signaalgrenzen';

// De termijnen met een signaalgrens, in woorden (R-077).

export const TERMIJN: Record<Termijn, { titel: string; onderwerp: string; zaak: string; zaken: string }> = {
  'wmo-onderzoek': {
    titel: 'Onderzoek bij de Wmo',
    onderwerp: 'het onderzoek bij de Wmo',
    zaak: 'melding',
    zaken: 'meldingen',
  },
  'wmo-beslissen': {
    titel: 'Beslissen bij de Wmo',
    onderwerp: 'het beslissen bij de Wmo',
    zaak: 'aanvraag',
    zaken: 'aanvragen',
  },
  'jeugd-beslissen': {
    titel: 'Beslissen bij Jeugd',
    onderwerp: 'het beslissen bij Jeugd',
    zaak: 'aanvraag',
    zaken: 'aanvragen',
  },
  'inkomen-beslissen': {
    titel: 'Beslissen bij Inkomen',
    onderwerp: 'het beslissen bij Inkomen',
    zaak: 'aanvraag',
    zaken: 'aanvragen',
  },
};

/** Het laagste aantal is 3, dus altijd meervoud. */
export const ofMinder = (dagen: number): string => `${dagen} dagen of minder`;
