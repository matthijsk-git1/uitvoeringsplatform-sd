// Bewaakt de realm-exports in infra/keycloak/realms (dreigingsmodel M1 en M2). Die gaan
// straks mee naar elke omgeving; wat alleen voor tests is, hoort er niet in. Draait in pnpm controle.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const map = new URL('infra/keycloak/realms/', root);
const fouten = [];
const bestanden = readdirSync(map).filter((naam) => naam.endsWith('.json'));

if (bestanden.length === 0) fouten.push('geen realm-exports gevonden');

for (const naam of bestanden) {
  const realm = JSON.parse(readFileSync(new URL(naam, map), 'utf8'));
  // M2: geen client met de wachtwoordgrant (direct access grants) en geen testclient.
  for (const client of realm.clients ?? []) {
    if (client.directAccessGrantsEnabled === true) {
      fouten.push(`${naam}: client ${client.clientId} staat de wachtwoordgrant toe`);
    }
    if (client.clientId === 'testclient') fouten.push(`${naam}: de testclient hoort niet in de realm-export`);
  }
  // M1: brute-forcebescherming aan, nooit permanent blokkeren.
  if (realm.bruteForceProtected !== true) fouten.push(`${naam}: bruteForceProtected staat niet aan`);
  if (realm.permanentLockout === true) fouten.push(`${naam}: permanentLockout hoort uit te staan`);
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${bestanden.length} realm-exports zonder testclient of wachtwoordgrant, met brute-forcebescherming`);
