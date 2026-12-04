// Een migratie die bewust weigert, omdat de gegevens niet passen bij wat ze gaat doen (zoals 0018, ADR-0029,
// aanvulling 2026-11-12). De tekst noemt alleen interne ID's en aantallen, nooit een BSN, naam of adres. Daarom mag
// die tekst in de log, anders dan de melding van een andere fout (ADR-0003, aanvulling 2026-12-04; #196 punt 2).

/** Een migratie weigert; de tekst noemt alleen interne ID's en wat er te doen is. */
export class MigratieGeweigerd extends Error {
  override name = 'MigratieGeweigerd';
}

/**
 * De tekst voor de log bij een fout uit een migratie: van een `MigratieGeweigerd` de tekst zelf, zodat de beheerder
 * de ID's ziet; van een andere fout niets, want die kan waarden uit de database bevatten. De soort van de fout zet
 * `log.fout` erachter.
 */
export function tekstBijMigratiefout(fout: unknown): string {
  return fout instanceof MigratieGeweigerd ? `migratie mislukt: ${fout.message}` : 'migratie mislukt';
}
