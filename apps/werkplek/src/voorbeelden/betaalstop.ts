import { type BetalenStil, type Betaalstop, betaalstopSchema } from '../bff/bijstandsbetaling';

// Voorbeelden van het betalen dat stilstaat na een herstel uit een back-up (`GET /api/inkomen/betaalstop`, R-069 van inkomen, ADR-0049). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = betaalstopSchema;

const kenmerk = (letter: string) => `0a1b2c3d00004000800000000000000${letter}`;
const NORA = { naam: 'Nora Synthetisch', rekeningnummer: 'NL91ABNA0417164300', bedrag: 4_996 };
const KEES = { naam: 'Kees Synthetisch', rekeningnummer: 'NL91ABNA0417164300', bedrag: 19_600 };

const stil: BetalenStil = {
  stop: 'BS-1',
  begonnenOp: '2027-03-01T08:30:00.000Z',
  sinds: '2027-02-28T23:15:00.000Z',
  wachtOp: 'betalingen nog nagaan',
  betalingen: [
    {
      ...NORA,
      kenmerk: kenmerk('a'),
      stand: 'aangenomen',
      vergelijking: 'gelijk',
      zonderBesluit: false,
      nagegaan: false,
    },
    {
      ...KEES,
      kenmerk: kenmerk('b'),
      stand: 'uitgevoerd',
      vergelijking: 'nieuwe stand',
      zonderBesluit: true,
      nagegaan: false,
    },
  ],
  gevonden: [],
};

/** Een betaling zonder besluit: het geld is weg, het besluit was van na de back-up. */
export const nogNagaan: Betaalstop = { stil };
export const allesNagegaan: Betaalstop = {
  stil: { ...stil, wachtOp: null, betalingen: stil.betalingen.map((b) => ({ ...b, nagegaan: b.zonderBesluit })) },
};
export const nogNietVergeleken: Betaalstop = {
  stil: {
    ...stil,
    wachtOp: 'nog niet vergeleken',
    betalingen: stil.betalingen.map((b) => ({ ...b, vergelijking: null })),
  },
};
/** De hele database was weg: het financiële systeem kent betalingen die hier niet bekend zijn (V-I21). */
export const nogKoppelen: Betaalstop = {
  stil: {
    ...stil,
    wachtOp: 'betalingen nog koppelen',
    gevonden: [
      {
        ...KEES,
        kenmerk: kenmerk('c'),
        ontvangenOp: '2027-03-01T07:10:00.000Z',
        stand: 'uitgevoerd',
        uitkomst: null,
        mogelijk: [{ zaaknummer: '2027-000012', datumVanOntvangst: '2027-02-08' }],
      },
      {
        ...NORA,
        kenmerk: kenmerk('d'),
        ontvangenOp: '2027-03-01T07:12:00.000Z',
        stand: 'aangenomen',
        uitkomst: 'geen aanvraag',
        mogelijk: [],
      },
    ],
  },
};
export const nogNietBekend: Betaalstop = {
  stil: { ...stil, sinds: null, wachtOp: 'betalingen niet bekend', betalingen: [] },
};
export const betalenLoopt: Betaalstop = { stil: null };
