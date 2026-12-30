import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { laatsteMigratie } from '../database/migraties/index.js';
import { leesLaatsteMigratie } from '../gemeente/beschikbaarheid.js';
import { leesBeheerConfiguratie, leesServer } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { InrichtOpslag } from './adapters/database/inricht-opslag.js';
import { Inrichten } from './application/inrichten.js';
import { leesInrichtingsbestand } from './adapters/bestand/inrichtingsbestand-lezen.js';
import { GEBRUIK, leesOpdracht, verslagregels } from './inrichten-opdracht.js';

// Het beheercommando dat een gemeente inricht uit een bestand (R-050; ADR-0051, aanvulling 2026-12-25, AUD-050): één gemeente, met de beheerrol
// van de database, zoals de migraties. Gebruik:
//   node dist/beheer/inrichten-cli.js <gemeente> <bestand.json> [--voer-uit] [--ook-wat-de-gemeente-beheert]
// Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. Het voegt toe en wijzigt, en haalt nooit iets weg. Een voorbeeld
// van een bestand staat in `infra/inrichting/polderveen.json`. Wat de gemeente zelf beheert, laat het staan en meldt het; alleen in een noodgeval zet
// `--ook-wat-de-gemeente-beheert` ook dat goed (ADR-0052).
//
// Uitgang 0: gelukt, of een proef zonder fouten. 1: afgebroken, en er is niets veranderd. 2: de opdracht of het bestand klopt niet.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

const opdracht = leesOpdracht(process.argv.slice(2));
if (opdracht === undefined) {
  log.fout(GEEN_GEMEENTE, GEBRUIK);
  process.exit(2);
}
// De gemeente moet een van de gemeenten van deze omgeving zijn; daarna alleen haar eigen verbinding.
const server = leesServer(process.env);
const gemeente = server.gemeenten.find((g) => g === opdracht.gemeente);
if (gemeente === undefined) {
  log.fout(GEEN_GEMEENTE, 'onbekende gemeente');
  process.exit(2);
}

// pnpm start het commando in `apps/api`; een pad geldt vanaf de map waar je het typte.
const tekst = await readFile(resolve(process.env.INIT_CWD ?? '.', opdracht.bestand), 'utf8').catch((fout: unknown) => {
  log.fout(gemeente, 'het bestand is niet te lezen', fout);
  process.exit(2);
});
const gelezen = leesInrichtingsbestand(tekst, gemeente);
if ('fouten' in gelezen) {
  for (const fout of gelezen.fouten) log.fout(gemeente, `fout in het bestand: ${fout}`);
  log.fout(gemeente, 'er is niets veranderd');
  process.exit(2);
}

const beheer = leesBeheerConfiguratie(process.env);
const db = maakPostgresDatabase(
  { host: server.host, poort: server.poort, database: `gemeente_${gemeente}`, ...beheer },
  gemeente,
);
try {
  // Op een ouder schema kan een kolom ontbreken; dan is het verslag niet te vertrouwen.
  if ((await leesLaatsteMigratie(db)) !== laatsteMigratie()) {
    log.fout(gemeente, 'het schema is niet bij: draai eerst de migraties; er is niets veranderd');
    process.exitCode = 1;
  } else {
    const verslag = await new Inrichten(new InrichtOpslag({ voor: () => db }), () => new Date().toISOString()).ronde(
      gemeente,
      gelezen.bestand,
      opdracht.voerUit,
      opdracht.ookVanDeGemeente,
    );
    for (const regel of verslagregels(verslag)) log.info(gemeente, regel);
    if (verslag.fouten.length > 0) process.exitCode = 1;
  }
} catch (fout) {
  log.fout(gemeente, 'inrichten afgebroken; er is niets veranderd', fout);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
