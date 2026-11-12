// De regels die de kennisgever bij een fout in de log zet (ADR-0031, dreigingsmodel KG3). Alleen de soort
// van de fout en de plek, nooit de melding: die kan een e-mailadres bevatten, bijvoorbeeld van de mailserver.

// Een naam of code ziet eruit als een woord (`SmtpFout`, `EENVELOPE`, `57P01`). Anders laten we hem weg.
const WOORD = /^[\w.-]{1,64}$/;

/** De naam van de fout en een eventuele code, zoals `SmtpFout (EENVELOPE)`. Bij een niet-Error de soort. */
function soortVan(fout: unknown): string {
  const naam = fout instanceof Error ? (WOORD.test(fout.name) ? fout.name : 'Error') : typeof fout;
  const code =
    typeof fout === 'object' && fout !== null && 'code' in fout && WOORD.test(String(fout.code))
      ? ` (${String(fout.code)})`
      : '';
  return `${naam}${code}`;
}

/** De plek uit de stack, zonder de melding: alleen regels die met `at` beginnen, hoogstens acht. */
function plekVan(fout: unknown): string[] {
  if (!(fout instanceof Error) || fout.stack === undefined) return [];
  // De stack begint met de melding, en die kan over meer regels gaan. Haal hem er eerst uit.
  const stack = fout.message === '' ? fout.stack : fout.stack.split(fout.message).join('');
  return stack
    .split('\n')
    .filter((regel) => regel.trimStart().startsWith('at '))
    .slice(0, 8);
}

/** De regel als een ronde voor een gemeente mislukt. */
export function foutregel(gemeente: string, fout: unknown): string {
  return `${gemeente}: ronde mislukt: ${soortVan(fout)}`;
}

/** De regels als het proces stopt na een fout buiten een ronde. */
export function stopregel(soort: string, fout: unknown): string {
  return [`kennisgever: gestopt na ${soort}: ${soortVan(fout)}`, ...plekVan(fout)].join('\n');
}
