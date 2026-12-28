import { type Betaling, type Betalingen, betalingenSchema } from '../bff/bijstandsbetaling';

// Voorbeelden van de betalingen van bijzondere bijstand (`GET /api/inkomen/betalingen`, R-069 van inkomen). Alleen synthetisch; het rekeningnummer is het
// voorbeeld uit de documentatie van IBAN. Elke andere export dan `schema` is een voorbeeld.

export const schema = betalingenSchema;

const klaargezet: Betaling = {
  kenmerk: '0a1b2c3d00004000800000000000000a',
  naam: 'Nora Synthetisch',
  rekeningnummer: 'NL91ABNA0417164300',
  bedrag: 4_996,
  rekening: 1,
  stand: 'klaargezet',
  weigerreden: null,
  pogingen: 0,
  opnieuwVanaf: null,
  uiterlijk: '2027-04-05',
  dringend: false,
  eerderBetaald: false,
  afTeHandelen: false,
  houdtTegen: null,
};
const betaling = (letter: string, anders: Partial<Betaling>): Betaling => ({
  ...klaargezet,
  kenmerk: klaargezet.kenmerk.slice(0, -1) + letter,
  ...anders,
});

/** Een week voor de laatste dag nog niet vrijgegeven, zoals er in elke stand een staat. */
export const betalingen: Betalingen = {
  staatStil: false,
  betalingen: [
    betaling('b', { naam: 'Kees Synthetisch', bedrag: 19_600, uiterlijk: '2027-03-08', dringend: true }),
    betaling('c', {
      naam: 'Sam Synthetisch',
      stand: 'onbekend',
      pogingen: 1,
      opnieuwVanaf: '2027-03-02',
      uiterlijk: '2027-03-22',
    }),
    betaling('d', {
      naam: 'Mira Synthetisch',
      stand: 'geweigerd',
      weigerreden: 'anders',
      pogingen: 1,
      afTeHandelen: true,
      uiterlijk: '2027-03-29',
    }),
    klaargezet,
    betaling('e', { naam: 'Olga Synthetisch', bedrag: 42_400, eerderBetaald: true }),
    betaling('f', { naam: 'Tom Synthetisch', stand: 'teruggeboekt', pogingen: 1 }),
    betaling('1', { naam: 'Lies Synthetisch', houdtTegen: 'eigen zaak' }),
    betaling('2', { naam: 'Piet Synthetisch', stand: 'aangenomen', pogingen: 1, uiterlijk: '2027-04-09' }),
  ],
};

export const betalenStaatStil: Betalingen = { ...betalingen, staatStil: true };
export const geenBetalingen: Betalingen = { staatStil: false, betalingen: [] };
