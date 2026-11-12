import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { richtBucketsIn } from '../objectopslag/buckets.js';
import { leesObjectopslagBeheer } from '../objectopslag/configuratie.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { migreerAlleGemeenten } from './migreer.js';

// Elke regel begint met de gemeente; van een fout alleen de naam en de code, zoals de SQLSTATE (ADR-0003).

const configuratie = leesConfiguratie(process.env);
const uitkomsten = await migreerAlleGemeenten(configuratie, leesBeheerConfiguratie(process.env));

for (const { gemeente, uitgevoerd, fout } of uitkomsten) {
  if (fout !== undefined) {
    log.fout(gemeente, 'migratie mislukt', fout);
  } else if (uitgevoerd.length === 0) {
    log.info(gemeente, 'al bijgewerkt');
  } else {
    log.info(gemeente, `uitgevoerd: ${uitgevoerd.join(', ')}`);
  }
}

// Per gemeente een bucket met Object Lock, met de sleutel beheer (ADR-0030).
let bucketsMislukt = false;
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

process.exitCode = uitkomsten.some((u) => u.fout !== undefined) || bucketsMislukt ? 1 : 0;
