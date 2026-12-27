import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { richtBucketsIn } from '../objectopslag/buckets.js';
import { leesObjectopslagBeheer } from '../objectopslag/configuratie.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { tekstBijMigratiefout } from './migratie-geweigerd.js';
import { migreerAlleGemeenten } from './migreer.js';
import { migraties } from './migraties/index.js';

// Elke regel begint met de gemeente; van een fout alleen de naam en de code, zoals de SQLSTATE (ADR-0003). Van een
// migratie die bewust weigert (MigratieGeweigerd) ook de tekst: die noemt alleen interne ID's (aanvulling 2026-12-04).
// Met `--tot <migratie>` alleen tot en met die migratie, en zonder buckets: voor de toets van het herstel uit een
// oudere back-up (`scripts/ci/test-herstel-schema.sh`, LES-0014).

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

const argumenten = process.argv.slice(2);
let tot: string | undefined;
if (argumenten.length > 0) {
  const namen = Object.keys(await migraties.getMigrations());
  if (argumenten.length !== 2 || argumenten[0] !== '--tot' || !namen.includes(argumenten[1] ?? '')) {
    log.fout(GEEN_GEMEENTE, 'gebruik: migreer-cli.js [--tot <migratie>]');
    process.exit(2);
  }
  tot = argumenten[1];
}

const configuratie = leesConfiguratie(process.env);
const uitkomsten = await migreerAlleGemeenten(configuratie, leesBeheerConfiguratie(process.env), tot);

for (const { gemeente, uitgevoerd, fout } of uitkomsten) {
  if (fout !== undefined) {
    log.fout(gemeente, tekstBijMigratiefout(fout), fout);
  } else if (uitgevoerd.length === 0) {
    log.info(gemeente, 'al bijgewerkt');
  } else {
    log.info(gemeente, `uitgevoerd: ${uitgevoerd.join(', ')}`);
  }
}

// Per gemeente een bucket met Object Lock, met de sleutel beheer (ADR-0030). Niet met --tot.
let bucketsMislukt = false;
if (tot === undefined) {
  try {
    const buckets = await richtBucketsIn(
      leesObjectopslagBeheer(process.env),
      configuratie.gemeenten.map((g) => g.gemeente),
    );
    for (const { gemeente, bucket, aangemaakt } of buckets) {
      log.info(gemeente, `bucket ${bucket} ${aangemaakt ? 'aangemaakt' : 'in orde'}`);
    }
  } catch (fout) {
    bucketsMislukt = true;
    log.fout(GEEN_GEMEENTE, 'objectopslag: buckets inrichten mislukt', fout);
  }
}

process.exitCode = uitkomsten.some((u) => u.fout !== undefined) || bucketsMislukt ? 1 : 0;
