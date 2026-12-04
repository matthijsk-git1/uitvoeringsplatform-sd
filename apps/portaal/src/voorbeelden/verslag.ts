import { ONDERWERPEN } from '../../../api/src/wmo-melding/domain/verslag';
import { type EigenVerslag, eigenVerslagSchema } from '../bff';

// Het verstrekte verslag (`GET /api/portaal/meldingen/:id/verslag`, R-014), met de wettekst van de zeven onderwerpen
// uit de API (`ONDERWERPEN`, Wmo 2015 art. 2.3.2 lid 4, B-001).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenVerslagSchema;

/** Zes onderwerpen ingevuld, d niet van toepassing, met een correctieverzoek dat niet is overgenomen. */
export const verslag: EigenVerslag = {
  melding: 'M-1',
  verslag: 'V-1',
  versie: 1,
  verstrektOp: '2026-10-26T09:00:00.000Z',
  onderwerpen: ONDERWERPEN.map(({ letter, wettekst }) => ({
    letter,
    wettekst,
    stand: letter === 'd' ? 'niet van toepassing' : 'ingevuld',
    inhoud: letter === 'd' ? null : `Synthetisch onderwerp ${letter}`,
    nietVanToepassingReden: letter === 'd' ? 'Geen mantelzorger' : null,
    herkomst: 'gesprek op 22 oktober 2026',
  })),
  reactie: null,
  correctieverzoeken: [
    { id: 'CV-1', versie: 1, ingediendOp: '2026-10-28T10:00:00.000Z', status: 'niet overgenomen', nieuweVersie: null },
  ],
};

/** De inwoner reageerde al (R-015): het verslag klopt, de rest niet opgegeven. */
export const verslagMetReactie: EigenVerslag = {
  ...verslag,
  reactie: {
    verslag: 'klopt',
    oplossing: 'niet opgegeven',
    aanvraag: 'niet opgegeven',
    tijdstip: '2026-10-27T08:15:00.000Z',
  },
};
