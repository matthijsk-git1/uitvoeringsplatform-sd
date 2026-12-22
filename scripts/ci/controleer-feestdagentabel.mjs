// Is de feestdagentabel op tijd aangevuld (ADR-0015, aanvulling 2026-12-22; #505)? De termijnen rekenen alleen in jaren
// die de tabel dekt (GEDEKTE_JAREN in apps/api/src/wmo-melding/domain/feestdagen.ts). Raakt de tabel op, dan kan
// niemand meer melden, aanvragen of een besluit bekendmaken: er wordt geen datum gegokt. De eerste termijn die buiten
// de tabel valt, begint ongeveer zes weken voor het einde (R-001: zes weken).
//
// Gebruik: node scripts/ci/controleer-feestdagentabel.mjs            (pnpm controle)
//          node scripts/ci/controleer-feestdagentabel.mjs --rapport  (.github/workflows/feestdagentabel.yml)
// - Zonder vlag: een fout vanaf 8 weken voor het einde van de tabel, en vanaf 26 weken een waarschuwing. Ook een fout
//   als een jaar ontbreekt: een jaar gaat nooit uit de tabel, want zaken blijven langer staan dan hun termijn (R-034).
// - Met --rapport: `opraken=ja` of `opraken=nee` in GITHUB_OUTPUT, `ja` vanaf 26 weken voor het einde; geen fout daarop.
//
// CONTROLE_ROOT: een andere map controleren; CONTROLE_VANDAAG (jjjj-mm-dd): de datum van vandaag (beide voor de test).
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const EERSTE_JAAR = 2026;
const WAARSCHUW_DAGEN = 26 * 7;
const FOUT_DAGEN = 8 * 7;
const PAD = 'apps/api/src/wmo-melding/domain/feestdagen.ts';
const AANVULLEN = 'vul de tabel aan volgens docs/context/wmo-melding/feestdagen.md, "Bijhouden"';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);

function stop(tekst) {
  console.error(`FOUT: ${tekst}`);
  process.exit(1);
}

// Bij twijfel falen: zonder de jaren of de datum zegt de controle niets.
const lijst = /GEDEKTE_JAREN[^=]*=\s*\[([^\]]*)\]/.exec(readFileSync(new URL(PAD, root), 'utf8'))?.[1];
const jaren = (lijst ?? '')
  .split(',')
  .map((j) => j.trim())
  .filter((j) => j !== '')
  .map(Number);
if (jaren.length === 0 || !jaren.every(Number.isInteger)) stop(`${PAD}: GEDEKTE_JAREN niet te lezen`);

const vandaag = process.env.CONTROLE_VANDAAG ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(vandaag) || Number.isNaN(Date.parse(vandaag))) stop(`"${vandaag}" is geen datum`);

const laatste = Math.max(...jaren);
for (let jaar = EERSTE_JAAR; jaar <= laatste; jaar += 1) {
  if (!jaren.includes(jaar)) stop(`${PAD}: ${jaar} ontbreekt in GEDEKTE_JAREN; een jaar gaat nooit uit de tabel`);
}

const einde = `${laatste}-12-31`;
const dagen = Math.round((Date.parse(einde) - Date.parse(vandaag)) / 864e5);
const opraken = dagen < WAARSCHUW_DAGEN;

if (process.argv.includes('--rapport')) {
  console.log(`de feestdagentabel loopt tot en met ${einde}, nog ${dagen} dagen; opraken=${opraken ? 'ja' : 'nee'}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `opraken=${opraken ? 'ja' : 'nee'}\njaar=${laatste + 1}\n`);
  }
} else if (dagen < FOUT_DAGEN) {
  stop(`de feestdagentabel loopt tot en met ${einde}, nog ${dagen} dagen; ${AANVULLEN}`);
} else if (opraken) {
  console.log(`let op: de feestdagentabel loopt tot en met ${einde}, nog ${dagen} dagen; ${AANVULLEN}`);
} else {
  console.log(`ok: de feestdagentabel loopt tot en met ${einde}`);
}
