/** De waarde uit de vaste lijst; de database bewaakt dezelfde lijst met een check. */
export function uitLijst<T extends string>(lijst: readonly T[], waarde: string | null): T {
  const gevonden = lijst.find((w) => w === waarde);
  if (gevonden === undefined) throw new Error('Onbekende waarde in een tabel van Inkomen');
  return gevonden;
}
