/**
 * Een vast zaaknummer bij een ID uit een test: `M-1` heeft `2027-000001`. In het echt geeft de database het nummer uit een reeks, en
 * is het nummer niet uit het ID af te leiden (R-051 van wmo-melding).
 */
export const zaaknummerBij = (id: string): string => `2027-${(/\d+$/.exec(id)?.[0] ?? '0').padStart(6, '0')}`;
