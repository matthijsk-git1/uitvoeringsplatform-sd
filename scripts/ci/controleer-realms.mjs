// Bewaakt de realm-exports in infra/keycloak/realms (dreigingsmodel M1 en M2, en BE-E2 in beheer.md). Die gaan
// straks mee naar elke omgeving; wat alleen voor tests is, hoort er niet in. Draait in pnpm controle.
// Elke inwoner in een realm moet een testinwoner uit de tabel zijn, in de eigen gemeente en met het eigen
// testnummer (apps/api/src/personen/adapters/testinwoners.ts; plan-testgegevens-brp-v.md, keuze 6). De tabel is
// TypeScript zonder imports; node leest haar zonder te bouwen.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const map = new URL('infra/keycloak/realms/', root);
const fouten = [];
// De rollen van een medewerker, zoals MEDEWERKERSROLLEN in apps/api/src/authenticatie/token-controle.ts.
const MEDEWERKERSROLLEN = [
  'consulent',
  'teamleider',
  'toetser',
  'besluitvormer',
  'jeugdconsulent',
  'jeugdteamleider',
  'jeugdbesluitvormer',
  'inkomensconsulent',
  'inkomensteamleider',
  'inkomensbesluitvormer',
  'uitkeringsadministrateur',
];

// De tabel met testinwoners: per account de gemeente en het BSN. Zonder tabel is geen inwoner toegestaan.
const TABEL = 'apps/api/src/personen/adapters/testinwoners.ts';
let testinwoners = {};
try {
  ({ TESTINWONERS: testinwoners } = await import(new URL(TABEL, root).href));
  if (typeof testinwoners !== 'object' || testinwoners === null) throw new Error('geen TESTINWONERS');
} catch (fout) {
  // De reden erbij (bestand ontbreekt, geen TypeScript die node kan strippen): anders is ze niet te vinden.
  const reden = String(fout instanceof Error ? fout.message : fout).split('\n')[0];
  testinwoners = {};
  fouten.push(`de tabel met testinwoners is niet te lezen (${TABEL}): ${reden}`);
}
const testinwoner = (account) => (Object.hasOwn(testinwoners, account) ? testinwoners[account] : undefined);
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
  // ADR-0025: een inwoner is nooit ook medewerker, en een BSN staat alleen bij een inwoner. Een inwoner is een
  // testinwoner uit de tabel: een persoon uit de testset van RvIG, met een gereserveerd testnummer (B-030, B-031).
  // Een ander account, een andere gemeente of een ander nummer faalt. De melding noemt het nummer niet.
  for (const gebruiker of realm.users ?? []) {
    const rollen = gebruiker.realmRoles ?? [];
    const inwoner = rollen.includes('inwoner');
    // Toetser en besluitvormer zijn ook medewerkers (ADR-0037, optie 3A; dreigingsmodel besluit.md, BS-S3).
    if (inwoner && rollen.some((rol) => MEDEWERKERSROLLEN.includes(rol))) {
      fouten.push(`${naam}: ${gebruiker.username} is inwoner en medewerker`);
    }
    // ADR-0035 (BH2, BE-S3) en ADR-0052: wie beheert of goedkeurt, is geen consulent, teamleider of inwoner; de API weigert zo'n token.
    // Beheerder en goedkeurder samen mag: twee beheerders keuren dan elkaars voorstellen goed, nooit het eigen (R-079).
    for (const rol of ['beheerder', 'goedkeurder']) {
      if (rollen.includes(rol) && rollen.some((ander) => [...MEDEWERKERSROLLEN, 'inwoner'].includes(ander))) {
        fouten.push(`${naam}: ${gebruiker.username} is ${rol} en heeft een andere rol`);
      }
    }
    const bsns = gebruiker.attributes?.bsn ?? [];
    if (bsns.length > 0 && !inwoner) fouten.push(`${naam}: ${gebruiker.username} heeft een BSN maar is geen inwoner`);
    if (inwoner && bsns.length !== 1) fouten.push(`${naam}: inwoner ${gebruiker.username} heeft niet precies één BSN`);
    if (!inwoner) continue;
    const bekend = testinwoner(gebruiker.username);
    if (!bekend) {
      fouten.push(`${naam}: inwoner ${gebruiker.username} staat niet in de tabel met testinwoners`);
      continue;
    }
    if (bekend.gemeente !== realm.realm) {
      fouten.push(`${naam}: inwoner ${gebruiker.username} hoort volgens de tabel bij een andere gemeente`);
    }
    if (bsns.some((bsn) => bsn !== bekend.bsn)) {
      fouten.push(`${naam}: inwoner ${gebruiker.username} heeft een ander nummer dan in de tabel met testinwoners`);
    }
  }
  // M1: brute-forcebescherming aan, nooit permanent blokkeren.
  if (realm.bruteForceProtected !== true) fouten.push(`${naam}: bruteForceProtected staat niet aan`);
  if (realm.permanentLockout === true) fouten.push(`${naam}: permanentLockout hoort uit te staan`);
  // AUD-012: achteraf is te zien wie wanneer een account of rol wijzigde (ADR-0004, aanvulling 2026-12-25; BE-E2 in beheer.md).
  // Zonder de inhoud staat er wel dat iemand een rol kreeg, maar niet welke.
  if (realm.adminEventsEnabled !== true) {
    fouten.push(`${naam}: Keycloak bewaart niet wie een account of rol wijzigde (adminEventsEnabled)`);
  } else if (realm.adminEventsDetailsEnabled !== true) {
    fouten.push(`${naam}: Keycloak bewaart niet welke rol iemand kreeg (adminEventsDetailsEnabled)`);
  }
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(
  `ok: ${bestanden.length} realm-exports zonder testclient of wachtwoordgrant, met brute-forcebescherming, met de beheergebeurtenissen bewaard, elke inwoner een testinwoner uit de tabel met het eigen testnummer, het BSN alleen in de client portaal, geen beheerder of goedkeurder die ook medewerker of inwoner is, geen inwoner die ook medewerker is, in welk domein ook`,
);
