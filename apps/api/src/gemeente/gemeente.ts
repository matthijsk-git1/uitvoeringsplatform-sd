declare const merk: unique symbol;

/**
 * Een gemeente (tenant, ADR-0003). Alleen te maken via parseGemeente, zodat een willekeurige
 * string nooit als gemeente kan dienen. Komt later uitsluitend uit het token, nooit uit URL,
 * body of header (.claude/rules/security.md).
 */
export type GemeenteId = string & { readonly [merk]: 'GemeenteId' };

export function parseGemeente(waarde: string, toegestaan: readonly string[]): GemeenteId {
  if (!toegestaan.includes(waarde)) {
    throw new Error(`Onbekende gemeente: ${waarde}`);
  }
  return waarde as GemeenteId;
}
