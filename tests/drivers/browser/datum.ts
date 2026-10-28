// Een kalenderdatum zoals werkplek en portaal die tonen (apps/*/src/opmaak.ts): "28 oktober 2026".

const MAANDEN = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];

/** "28 oktober 2026", zoals werkplek en portaal een kalenderdatum tonen -> "2026-10-28". */
export function kalenderdatum(tekst: string): string {
  const delen = /^(\d{1,2}) (\p{L}+) (\d{4})$/u.exec(tekst.trim());
  const maand = delen ? MAANDEN.indexOf(delen[2] ?? '') + 1 : 0;
  if (!delen || maand === 0) throw new Error(`Geen datum zoals werkplek en portaal die tonen: "${tekst}"`);
  return `${delen[3]}-${String(maand).padStart(2, '0')}-${(delen[1] ?? '').padStart(2, '0')}`;
}
