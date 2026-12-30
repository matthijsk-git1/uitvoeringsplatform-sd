import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { laatsteMigratie } from '../database/migraties/index.js';
import { leesLaatsteMigratie } from '../gemeente/beschikbaarheid.js';
import { leesBeheerConfiguratie, leesServer } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { WijktabelOpslag } from './adapters/database/wijktabel-opslag.js';
import { WijktabelInlezen } from './application/wijktabel-inlezen.js';
import { leesAdressen, leesWijken, zonderNaam } from './domain/cbs-bestand.js';
import { GEBRUIK, leesWijkenopdracht, type Wijkenopdracht, wijkenregels } from './wijken-opdracht.js';

// Het beheercommando dat de tabel van het CBS met de wijk en buurt per adres (B-108) in de database van één gemeente zet (R-081; ADR-0027, aanvulling
// 2026-12-29), met de beheerrol van de database, zoals de migraties. Gebruik:
//   node dist/wijk/wijken-cli.js <gemeente> <adressen.csv> <wijken.csv> <peildatum> [--voer-uit]
// Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. De bestanden van het CBS gelden voor heel Nederland; het commando neemt
// alleen de regels van de gemeentecode uit de inrichting. Een verzonnen voorbeeld staat in `infra/wijken/`; het echte bestand komt niet in de repository.
//
// Uitgang 0: gelukt, of een proef. 1: afgebroken, en er is niets veranderd. 2: de opdracht of een bestand klopt niet.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

const opdracht = leesWijkenopdracht(process.argv.slice(2));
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
const pad = (bestand: string) => resolve(process.env.INIT_CWD ?? '.', bestand);
for (const bestand of [opdracht.adressen, opdracht.wijken]) {
  await access(pad(bestand)).catch((fout: unknown) => {
    log.fout(gemeente, 'een van de bestanden is niet te lezen', fout);
    process.exit(2);
  });
}
const regelsVan = (bestand: string) => createInterface({ input: createReadStream(pad(bestand)), crlfDelay: Infinity });

const db = maakPostgresDatabase(
  {
    host: server.host,
    poort: server.poort,
    database: `gemeente_${gemeente}`,
    ...leesBeheerConfiguratie(process.env),
  },
  gemeente,
);

/** Geeft de uitgang van het commando. */
async function voerUit(
  gemeente: GemeenteId,
  opdracht: Wijkenopdracht,
  gemeentecode: string,
  opslag: WijktabelOpslag,
): Promise<0 | 2> {
  const { peildatum } = opdracht;
  const wijken = await leesWijken(regelsVan(opdracht.wijken), gemeentecode, peildatum);
  const adressen = await leesAdressen(regelsVan(opdracht.adressen), gemeentecode, peildatum);
  if ('fouten' in wijken || 'fouten' in adressen) {
    for (const gelezen of [wijken, adressen])
      if ('fouten' in gelezen) for (const fout of gelezen.fouten) log.fout(gemeente, `fout in het bestand: ${fout}`);
    log.fout(gemeente, 'er is niets veranderd');
    return 2;
  }
  const naamloos = zonderNaam(adressen.rijen, wijken.rijen);
  if (naamloos.length > 0) {
    log.fout(gemeente, `fout in het bestand: geen naam voor wijk ${naamloos.join(', ')}; er is niets veranderd`);
    return 2;
  }
  const tabel = { peildatum, adressen: adressen.rijen, wijken: wijken.rijen };
  const verslag = await new WijktabelInlezen(opslag).ronde(gemeente, tabel, opdracht.voerUit);
  for (const regel of wijkenregels(verslag)) log.info(gemeente, regel);
  return verslag.uitkomst === 'ouder dan wat er staat' ? 2 : 0;
}

try {
  if ((await leesLaatsteMigratie(db)) !== laatsteMigratie()) {
    log.fout(gemeente, 'het schema is niet bij: draai eerst de migraties; er is niets veranderd');
    process.exitCode = 1;
  } else {
    const opslag = new WijktabelOpslag({ voor: () => db });
    const gemeentecode = await opslag.gemeentecode(gemeente);
    if (gemeentecode === null) {
      log.fout(gemeente, 'de gemeente heeft nog geen gemeentecode: richt haar eerst in; er is niets veranderd');
      process.exitCode = 1;
    } else process.exitCode = await voerUit(gemeente, opdracht, gemeentecode, opslag);
  }
} catch (fout) {
  log.fout(gemeente, 'wijken inlezen afgebroken; er is niets veranderd', fout);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
