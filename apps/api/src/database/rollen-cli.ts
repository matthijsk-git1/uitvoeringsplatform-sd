import { leesAlleRollen, leesBeheerConfiguratie, leesServer } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { type Roluitkomst, voegRollenToe } from './rollen-toevoegen.js';

// Het beheercommando dat ontbrekende databaserollen toevoegt, in elke gemeente van deze omgeving (ADR-0050, optie 4A). Met de beheerrol van de
// database, zoals de migraties. Gebruik:
//   node dist/database/rollen-cli.js [--voer-uit]
// Zonder `--voer-uit` verandert er niets. Daarna de migraties draaien: die geven de rol haar rechten, en weigeren zolang ze er niet is.
//
// Uitgang 0: gelukt, of een proef. 1: bij minstens één gemeente mislukt; daar is niets veranderd. 2: de opdracht klopt niet.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

const argumenten = process.argv.slice(2);
if (argumenten.length > 1 || argumenten.some((a) => a !== '--voer-uit')) {
  log.fout(GEEN_GEMEENTE, 'gebruik: rollen-cli.js [--voer-uit]');
  process.exit(2);
}
const voerUit = argumenten.length === 1;

const tekst = ({ rol, stand }: Roluitkomst): string => {
  if (stand === 'was er al') return `${rol}: was er al`;
  const wat = stand === 'ontbreekt' ? 'rol' : 'recht om te verbinden';
  return `${rol}: ${wat} ${voerUit ? 'toegevoegd' : 'ontbreekt; met --voer-uit toevoegen'}`;
};

const server = leesServer(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const rollen = leesAlleRollen(process.env);

for (const gemeente of server.gemeenten) {
  const db = maakPostgresDatabase(
    { host: server.host, poort: server.poort, database: `gemeente_${gemeente}`, ...beheer },
    gemeente,
  );
  try {
    const eigen = rollen.filter((r) => r.gemeente === gemeente);
    for (const uitkomst of await voegRollenToe(db, eigen, voerUit)) log.info(gemeente, tekst(uitkomst));
  } catch (fout) {
    log.fout(gemeente, 'rollen toevoegen mislukt; in deze gemeente is er niets veranderd', fout);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}
