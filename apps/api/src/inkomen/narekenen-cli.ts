import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { NarekenOpslag } from './adapters/database/nareken-opslag.js';
import { BerekeningenNarekenen } from './application/berekeningen-narekenen.js';
import { GEBRUIK, narekenregels } from './nareken-opdracht.js';

// Het beheercommando dat elke bewaarde berekening van bijzondere bijstand opnieuw uitrekent en vergelijkt (R-067; ADR-0048), in elke gemeente van deze
// omgeving, met de rol inkomen_<gemeente>. Gebruik:
//   node dist/inkomen/narekenen-cli.js
// Het verandert geen berekening. Het toont aantallen, en bij een verschil het ID van de berekening, met een auditregel.
//
// Uitgang 0: alles gelijk. 1: minstens één verschil, of in een gemeente mislukt. 2: de opdracht klopt niet.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

if (process.argv.length > 2) {
  log.fout(GEEN_GEMEENTE, GEBRUIK);
  process.exit(2);
}

const configuratie = leesInkomenConfiguratie(process.env);
const databases = new GemeenteDatabases(configuratie);
const narekenen = new BerekeningenNarekenen(new NarekenOpslag(databases));
try {
  for (const { gemeente } of configuratie.gemeenten) {
    try {
      const verslag = await narekenen.ronde(gemeente);
      for (const regel of narekenregels(verslag)) log.info(gemeente, regel);
      if (verslag.anders.length > 0) process.exitCode = 1;
    } catch (fout) {
      log.fout(gemeente, 'narekenen afgebroken; niet elke berekening is vergeleken', fout);
      process.exitCode = 1;
    }
  }
} finally {
  await databases.onModuleDestroy();
}
