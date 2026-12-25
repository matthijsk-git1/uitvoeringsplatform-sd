// Waaraan een medewerker een zaak herkent in een lijst of een bevestiging (R-051 van wmo-melding): het ID voor de link, het zaaknummer om te
// tonen. Verder niets van de zaak. Voor elk domein.

export interface Zaakverwijzing {
  readonly id: string;
  readonly zaaknummer: string;
}

/** Alleen het ID en het zaaknummer van deze zaken, op volgorde van zaaknummer. */
export function zaakverwijzingen(zaken: readonly Zaakverwijzing[]): Zaakverwijzing[] {
  return zaken.map(({ id, zaaknummer }) => ({ id, zaaknummer })).sort((a, b) => (a.zaaknummer < b.zaaknummer ? -1 : 1));
}
