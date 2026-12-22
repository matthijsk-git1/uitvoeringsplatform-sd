// Een vaste, uitlegbare volgorde voor iets met een ID en een naam (ADR-0034) [P]: alfabetisch op naam (Nederlandse volgorde),
// bij gelijke naam op ID; wie geen naam heeft, achteraan, op ID. Voor elk domein en voor het beheer.

/** Iets met een ID en een naam, zoals een team of een collega. */
export interface MetNaam {
  readonly id: string;
  readonly naam: string | null;
}

const NEDERLANDSE_VOLGORDE = new Intl.Collator('nl');

export function opId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** De vaste volgorde: op naam, dan op ID; zonder naam achteraan. */
export function opNaamDanId(a: MetNaam, b: MetNaam): number {
  if (a.naam !== null && b.naam !== null) {
    const opNaam = NEDERLANDSE_VOLGORDE.compare(a.naam, b.naam);
    if (opNaam !== 0) return opNaam;
  } else if (a.naam !== b.naam) {
    return a.naam === null ? 1 : -1;
  }
  return opId(a.id, b.id);
}
