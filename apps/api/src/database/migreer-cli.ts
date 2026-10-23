import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { richtBucketsIn } from '../objectopslag/buckets.js';
import { leesObjectopslagBeheer } from '../objectopslag/configuratie.js';
import { migreerAlleGemeenten } from './migreer.js';

const configuratie = leesConfiguratie(process.env);
const uitkomsten = await migreerAlleGemeenten(configuratie, leesBeheerConfiguratie(process.env));

for (const { gemeente, uitgevoerd, fout } of uitkomsten) {
  if (fout) {
    console.error(`${gemeente}: migratie mislukt: ${fout}`);
  } else if (uitgevoerd.length === 0) {
    console.log(`${gemeente}: al bijgewerkt`);
  } else {
    console.log(`${gemeente}: uitgevoerd: ${uitgevoerd.join(', ')}`);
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
    console.log(`${gemeente}: bucket ${bucket} ${aangemaakt ? 'aangemaakt' : 'in orde'}`);
  }
} catch (fout) {
  bucketsMislukt = true;
  console.error(`objectopslag: buckets inrichten mislukt: ${fout instanceof Error ? fout.message : String(fout)}`);
}

process.exitCode = uitkomsten.some((u) => u.fout) || bucketsMislukt ? 1 : 0;
