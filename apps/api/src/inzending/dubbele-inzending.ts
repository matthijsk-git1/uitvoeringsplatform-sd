/** De unieke index op `inzending` van deze tabel gaat af (migraties 0063 en 0089). Alleen die index; elke andere `23505` blijft een fout. */
export function isDubbeleInzending(fout: unknown, tabel: 'melding' | 'jeugdaanvraag' | 'inkomensaanvraag'): boolean {
  return (
    typeof fout === 'object' &&
    fout !== null &&
    (fout as { code?: unknown }).code === '23505' &&
    (fout as { constraint?: unknown }).constraint === `${tabel}_inzending`
  );
}
