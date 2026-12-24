import { type Verschillen, verschillenSchema } from '../bff/verslag';

// Voorbeelden van de verschillen tussen twee versies (`GET /api/meldingen/:id/verslag/versies/:versie/verschillen`,
// #273), zoals de BFF ze geeft. Alleen synthetisch. `voorbeelden.test.ts` haalt elk door `schema`.

export const schema = verschillenSchema;

/** Versie 2 van `naCorrecties` tegen versie 1: onderwerp a aangepast na het correctieverzoek, de rest gelijk. */
export const versie2: Verschillen = {
  verslag: 'V-1',
  versie: 2,
  vorigeVersie: 1,
  onderwerpen: [
    {
      letter: 'a',
      stand: 'gewijzigd',
      vorige: {
        inhoud: 'Synthetisch: de inwoner wil weer zelf boodschappen doen.',
        nietVanToepassingReden: null,
        herkomst: 'gesprek',
      },
      nieuwe: {
        inhoud: 'Synthetisch: de inwoner wil weer zelf boodschappen doen, ook op de markt.',
        nietVanToepassingReden: null,
        herkomst: 'gesprek',
      },
    },
    { letter: 'b', stand: 'ongewijzigd' },
    { letter: 'c', stand: 'ongewijzigd' },
    { letter: 'd', stand: 'ongewijzigd' },
    { letter: 'e', stand: 'ongewijzigd' },
    { letter: 'f', stand: 'ongewijzigd' },
    { letter: 'g', stand: 'ongewijzigd' },
  ],
};
