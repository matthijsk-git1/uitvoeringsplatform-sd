/** De rijen per sleutel, in de volgorde waarin ze kwamen; leeg als er geen zijn. Voor vragen die een hele lijst in één keer lezen. */
export function perSleutel<T extends { readonly sleutel: string }>(
  rijen: readonly T[],
): (sleutel: string) => readonly T[] {
  const uit = new Map<string, T[]>();
  for (const rij of rijen) {
    const al = uit.get(rij.sleutel);
    if (al === undefined) uit.set(rij.sleutel, [rij]);
    else al.push(rij);
  }
  return (sleutel) => uit.get(sleutel) ?? [];
}
