import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { laatsteMigratie } from '../database/migraties/index.js';
import { leesLaatsteMigratie } from '../gemeente/beschikbaarheid.js';
import { leesBeheerConfiguratie, leesServer } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { dagInNederland } from '../kalender/domain/dag-in-nederland.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { leesNormen } from './adapters/bestand/parameterinvoer-lezen.js';
import { NormenOpslag } from './adapters/database/normen-opslag.js';
import { NormenBijwerken } from './application/normen-bijwerken.js';
import { GEBRUIK, leesNormenopdracht, normenregels } from './normen-opdracht.js';

// Het beheercommando dat de landelijke bedragen in elke gemeente van deze omgeving zet (R-065 en R-066 van inkomen; ADR-0048, optie 2A), met de
// beheerrol van de database, zoals de migraties. Gebruik:
//   node dist/inkomen/normen-cli.js <bestand.json> [--voer-uit]
// Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen, en wat er de komende dertig dagen afloopt. Het voegt alleen toe.
// Het bestand is `infra/normen/inkomen.json`.
//
// Uitgang 0: gelukt, of een proef. 1: bij minstens één gemeente mislukt; daar is niets veranderd. 2: de opdracht of het bestand klopt niet.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

const opdracht = leesNormenopdracht(process.argv.slice(2));
if (opdracht === undefined) {
  log.fout(GEEN_GEMEENTE, GEBRUIK);
  process.exit(2);
}
// pnpm start het commando in `apps/api`; een pad geldt vanaf de map waar je het typte.
const tekst = await readFile(resolve(process.env.INIT_CWD ?? '.', opdracht.bestand), 'utf8').catch((fout: unknown) => {
  log.fout(GEEN_GEMEENTE, 'het bestand is niet te lezen', fout);
  process.exit(2);
});
const gelezen = leesNormen(tekst);
if ('fouten' in gelezen) {
  for (const fout of gelezen.fouten) log.fout(GEEN_GEMEENTE, `fout in het bestand: ${fout}`);
  log.fout(GEEN_GEMEENTE, 'er is niets veranderd');
  process.exit(2);
}

const server = leesServer(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vandaag = dagInNederland(new Date().toISOString());

for (const gemeente of server.gemeenten) {
  const db = maakPostgresDatabase(
    { host: server.host, poort: server.poort, database: `gemeente_${gemeente}`, ...beheer },
    gemeente,
  );
  try {
    if ((await leesLaatsteMigratie(db)) !== laatsteMigratie()) {
      log.fout(gemeente, 'het schema is niet bij: draai eerst de migraties; er is niets veranderd');
      process.exitCode = 1;
      continue;
    }
    const verslag = await new NormenBijwerken(new NormenOpslag({ voor: () => db })).ronde(
      gemeente,
      gelezen.normen,
      vandaag,
      opdracht.voerUit,
    );
    for (const regel of normenregels(verslag)) log.info(gemeente, regel);
  } catch (fout) {
    log.fout(gemeente, 'normen bijwerken mislukt; in deze gemeente is er niets veranderd', fout);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}
