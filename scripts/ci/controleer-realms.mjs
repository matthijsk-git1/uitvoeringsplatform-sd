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

function haaltElfproef(nummer) {
  const cijfers = [...nummer].map(Number);
  const som = cijfers.slice(0, 8).reduce((totaal, cijfer, i) => totaal + (9 - i) * cijfer, 0) - cijfers[8];
  return som % 11 === 0;
}
// Een mapper die het attribuut bsn leest of een claim bsn maakt.
const zetBsn = (mapper) =>
  [mapper.config?.['user.attribute'], mapper.config?.['claim.name']].some(
    (v) => String(v ?? '').toLowerCase() === 'bsn',
  );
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
    // ADR-0026: het BSN komt alleen in tokens van de client portaal (dreigingsmodel portaal, P3).
    if (client.clientId !== 'portaal' && (client.protocolMappers ?? []).some(zetBsn)) {
      fouten.push(`${naam}: client ${client.clientId} zet het BSN in een token`);
    }
  }
  // Een clientscope kan voor elke client gelden; daar hoort het BSN dus nooit in.
  for (const scope of realm.clientScopes ?? []) {
    if ((scope.protocolMappers ?? []).some(zetBsn))
      fouten.push(`${naam}: clientscope ${scope.name} zet het BSN in een token`);
  }
  // ADR-0025: een inwoner is nooit ook medewerker, en een BSN staat alleen bij een inwoner. [Q] V11:
  // zolang de officiële test-BSN's niet in het bronregister staan, alleen synthetische nummers die de
  // elfproef niet halen en dus geen uitgegeven BSN kunnen zijn [A].
  for (const gebruiker of realm.users ?? []) {
    const rollen = gebruiker.realmRoles ?? [];
    const inwoner = rollen.includes('inwoner');
    if (inwoner && rollen.some((rol) => rol === 'consulent' || rol === 'teamleider')) {
      fouten.push(`${naam}: ${gebruiker.username} is inwoner en medewerker`);
    }
    const bsns = gebruiker.attributes?.bsn ?? [];
    if (bsns.length > 0 && !inwoner) fouten.push(`${naam}: ${gebruiker.username} heeft een BSN maar is geen inwoner`);
    if (inwoner && bsns.length !== 1) fouten.push(`${naam}: inwoner ${gebruiker.username} heeft niet precies één BSN`);
    for (const bsn of bsns) {
      if (!/^\d{9}$/.test(bsn) || haaltElfproef(bsn)) {
        fouten.push(`${naam}: ${gebruiker.username} heeft een nummer dat een echt BSN kan zijn`);
      }
    }
  }
  // M1: brute-forcebescherming aan, nooit permanent blokkeren.
  if (realm.bruteForceProtected !== true) fouten.push(`${naam}: bruteForceProtected staat niet aan`);
  if (realm.permanentLockout === true) fouten.push(`${naam}: permanentLockout hoort uit te staan`);
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(
  `ok: ${bestanden.length} realm-exports zonder testclient of wachtwoordgrant, met brute-forcebescherming, inwoners met een synthetisch nummer, het BSN alleen in de client portaal`,
);
