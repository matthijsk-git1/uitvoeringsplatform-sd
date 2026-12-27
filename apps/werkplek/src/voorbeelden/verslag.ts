// De wettekst van de zeven onderwerpen komt uit de API (Wmo 2015 art. 2.3.2 lid 4, B-001), zoals in de
// voorbeelden van het portaal in het schermenboek: geen kopie die uit de pas kan lopen.
import { ONDERWERPEN } from '../../../api/src/wmo-melding/domain/verslag';
import { type Onderwerp, type Verslag, verslagSchema } from '../bff/verslag';
import { kees } from './client';

// Voorbeelden van het verslag van het onderzoek (W4), zoals de BFF ze geeft (`GET /api/meldingen/:id/verslag`).
// Alleen synthetisch, met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = verslagSchema;

type Invulling = Partial<Pick<Onderwerp, 'inhoud' | 'nietVanToepassingReden' | 'herkomst'>>;

/** De zeven onderwerpen; wat niet in `invulling` staat, is leeg. De stand zoals de API hem afleidt. */
function zeven(invulling: Partial<Record<Onderwerp['letter'], Invulling>> = {}): Onderwerp[] {
  return ONDERWERPEN.map(({ letter, wettekst }) => {
    const inhoud = invulling[letter]?.inhoud ?? null;
    const nietVanToepassingReden = invulling[letter]?.nietVanToepassingReden ?? null;
    return {
      letter,
      wettekst,
      stand: inhoud !== null ? 'ingevuld' : nietVanToepassingReden !== null ? 'niet van toepassing' : 'leeg',
      inhoud,
      nietVanToepassingReden,
      herkomst: invulling[letter]?.herkomst ?? null,
    };
  });
}

/** Nog geen verslag: de zeven lege onderwerpen met de wettekst, en van wie de zaak is. */
export const geenVerslag: Verslag = {
  melding: 'M-1',
  zaaknummer: '2026-000001',
  cliënt: kees,
  verslag: null,
  status: 'concept',
  conceptversie: null,
  bijgewerkt: null,
  onderwerpen: zeven(),
  versies: [],
};

/**
 * Een concept, op 12 november 2026 om 10.15 uur opgeslagen: vier onderwerpen ingevuld, één niet van toepassing
 * met een reden, twee nog leeg. Een inhoud met regeleinden, zoals de consulent hem schreef.
 */
export const concept: Verslag = {
  melding: 'M-1',
  zaaknummer: '2026-000001',
  cliënt: kees,
  verslag: 'V-1',
  status: 'concept',
  conceptversie: 1,
  bijgewerkt: '2026-11-12T09:15:00.000Z',
  onderwerpen: zeven({
    a: {
      inhoud:
        'Synthetisch: de inwoner wil weer zelf boodschappen doen.\nDe trap naar de voordeur lukt niet zonder hulp.',
      herkomst: 'gesprek op 12 november 2026',
    },
    b: { inhoud: 'Synthetisch: met een tweede trapleuning lukt de trap misschien zelf.', herkomst: 'gesprek' },
    c: { inhoud: 'Synthetisch: een buurman helpt eens per week.', herkomst: 'hulpvraag' },
    d: { nietVanToepassingReden: 'Synthetisch: er is geen mantelzorger.', herkomst: 'gesprek' },
    e: { inhoud: 'Synthetisch: de boodschappendienst van het wijkcentrum.' },
  }),
  versies: [],
};

/** Een volledig concept, nog niet gedeeld: alle zeven onderwerpen ingevuld of niet van toepassing met een reden. */
export const volledig: Verslag = {
  ...concept,
  conceptversie: 2,
  bijgewerkt: '2026-11-16T12:40:00.000Z',
  onderwerpen: zeven({
    a: { inhoud: 'Synthetisch: de inwoner wil weer zelf boodschappen doen.', herkomst: 'gesprek' },
    b: { inhoud: 'Synthetisch: met een tweede trapleuning lukt de trap misschien zelf.', herkomst: 'gesprek' },
    c: { inhoud: 'Synthetisch: een buurman helpt eens per week.', herkomst: 'hulpvraag' },
    d: { nietVanToepassingReden: 'Synthetisch: er is geen mantelzorger.', herkomst: 'gesprek' },
    e: { inhoud: 'Synthetisch: de boodschappendienst van het wijkcentrum.', herkomst: 'gesprek' },
    f: { nietVanToepassingReden: 'Synthetisch: geen andere partijen nodig.', herkomst: 'gesprek' },
    g: { inhoud: 'Synthetisch: een eigen bijdrage volgens de verordening.', herkomst: 'gesprek' },
  }),
};

/** Gedeeld met de inwoner op 12 november 2026 (versie 1, nog geen reactie); het concept is dat van versie 1. */
export const verstrekt: Verslag = {
  ...concept,
  status: 'verstrekt',
  onderwerpen: zeven({
    a: { inhoud: 'Synthetisch: de inwoner wil weer zelf boodschappen doen.', herkomst: 'gesprek' },
    b: { inhoud: 'Synthetisch: met een tweede trapleuning lukt de trap misschien zelf.', herkomst: 'gesprek' },
    c: { inhoud: 'Synthetisch: een buurman helpt eens per week.', herkomst: 'hulpvraag' },
    d: { nietVanToepassingReden: 'Synthetisch: er is geen mantelzorger.', herkomst: 'gesprek' },
    e: { inhoud: 'Synthetisch: de boodschappendienst van het wijkcentrum.' },
    f: { nietVanToepassingReden: 'Synthetisch: geen andere partijen nodig.' },
    g: { inhoud: 'Synthetisch: een eigen bijdrage volgens de verordening.' },
  }),
  versies: [
    {
      versie: 1,
      verstrektOp: '2026-11-12T10:15:00.000Z',
      verstrektAan: 'P-1',
      reactie: null,
      correctieverzoeken: [],
      status: 'verstrekt',
    },
  ],
};

/**
 * Gedeeld (versie 1); de inwoner reageerde dat het verslag niet klopt en vroeg op 13 november 2026 een correctie, die
 * nog openstaat (R-015, R-017). Het formulier gaat dan weer open.
 */
export const metOpenCorrectie: Verslag = {
  ...verstrekt,
  versies: [
    {
      versie: 1,
      verstrektOp: '2026-11-12T10:15:00.000Z',
      verstrektAan: 'P-1',
      reactie: {
        verslag: 'klopt niet',
        oplossing: 'niet opgegeven',
        aanvraag: 'wil aanvragen',
        tijdstip: '2026-11-13T08:30:00.000Z',
      },
      correctieverzoeken: [
        {
          id: 'CV-2',
          tekst: 'Synthetisch: bij onderwerp a staat niet wat ik zei.\nIk wil ook zelf naar de markt kunnen.',
          ingediendOp: '2026-11-13T08:40:00.000Z',
          status: 'open',
          uitleg: null,
          nieuweVersie: null,
        },
      ],
      status: 'verstrekt',
    },
  ],
};

/**
 * Twee versies: het eerste verzoek is verwerkt in versie 2 (14 november 2026), op versie 2 vroeg de inwoner nog een
 * correctie, die niet is overgenomen, met uitleg. Geen open verzoek, dus op slot.
 */
export const naCorrecties: Verslag = {
  ...verstrekt,
  conceptversie: 3,
  bijgewerkt: '2026-11-14T09:00:00.000Z',
  versies: [
    {
      versie: 1,
      verstrektOp: '2026-11-12T10:15:00.000Z',
      verstrektAan: 'P-1',
      reactie: {
        verslag: 'klopt niet',
        oplossing: 'niet opgegeven',
        aanvraag: 'niet opgegeven',
        tijdstip: '2026-11-13T08:30:00.000Z',
      },
      correctieverzoeken: [
        {
          id: 'CV-1',
          tekst: 'Synthetisch: bij onderwerp a staat niet wat ik zei.',
          ingediendOp: '2026-11-13T08:40:00.000Z',
          status: 'verwerkt',
          uitleg: null,
          nieuweVersie: 2,
        },
      ],
      status: 'vervangen',
    },
    {
      versie: 2,
      verstrektOp: '2026-11-14T09:00:00.000Z',
      verstrektAan: 'P-1',
      reactie: {
        verslag: 'klopt',
        oplossing: 'eens',
        aanvraag: 'wil aanvragen',
        tijdstip: '2026-11-15T07:45:00.000Z',
      },
      correctieverzoeken: [
        {
          id: 'CV-2',
          tekst: 'Synthetisch: de boodschappendienst past niet bij mij.',
          ingediendOp: '2026-11-15T08:00:00.000Z',
          status: 'niet overgenomen',
          uitleg: 'Synthetisch: dat is een afweging in het onderzoek, geen fout in het verslag.',
          nieuweVersie: null,
        },
      ],
      status: 'verstrekt',
    },
  ],
};
