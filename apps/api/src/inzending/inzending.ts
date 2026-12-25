// Hetzelfde verzoek twee keer is één zaak (RG13, docs/context/wmo-melding/besluiten-golden-cases-personen.md; ADR-0046). Het
// scherm geeft elke inzending een willekeurige sleutel mee, ook bij een nieuwe poging. De sleutel staat bij de zaak zelf, met een
// unieke index. Zonder sleutel verandert er niets.

/** Een gelijktijdige transactie legde deze sleutel vast; een nieuwe poging vindt wat er al is. */
export class InzendingBestaatAl extends Error {
  constructor() {
    super('Deze inzending werd tegelijk vastgelegd');
    this.name = 'InzendingBestaatAl';
  }
}

/**
 * Er is al iets ontvangen met deze sleutel, met een andere inhoud of van iemand anders (409). Welke van de twee het is, staat
 * alleen in de audit.
 */
export class InzendingAlOntvangen extends Error {
  readonly reden = 'al ontvangen';

  constructor() {
    super('Deze inzending is al ontvangen');
    this.name = 'InzendingAlOntvangen';
  }
}
