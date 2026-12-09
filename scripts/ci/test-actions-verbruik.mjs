// Test het meetscript voor het verbruik van GitHub Actions (scripts/ci/actions-verbruik.mjs) zonder netwerk: het
// script leest de runs, jobs en pull requests uit een map (--gegevens) en rekent daarmee. Getoetst wordt vooral waar
// een verkeerde som ongemerkt een verkeerd besluit geeft: de afronding per job, de prijs per runner, wat niet
// meetelt (overgeslagen, buiten de periode, de eigen runs van Dependabot), en dat een fout in de invoer het script
// laat falen in plaats van een half rapport te geven. In pnpm controle; vereist node.
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { minuten, prijsPerMinuut } from './actions-verbruik.mjs';

const script = fileURLToPath(new URL('./actions-verbruik.mjs', import.meta.url));
const voerUit = promisify(execFile);

let fouten = 0;
function geval(naam, klopt, gekregen) {
  if (klopt) {
    console.log(`ok: ${naam}`);
  } else {
    console.log(`FOUT: ${naam} (kreeg ${JSON.stringify(gekregen)})`);
    fouten += 1;
  }
}

// De afronding: GitHub rekent per job, naar boven afgerond op een hele minuut.
const job = (start, klaar, conclusion = 'success') => ({
  conclusion,
  started_at: start,
  completed_at: klaar,
});
geval('12 seconden kost een minuut', minuten(job('2026-12-01T10:00:00Z', '2026-12-01T10:00:12Z')) === 1);
geval('precies 60 seconden kost een minuut', minuten(job('2026-12-01T10:00:00Z', '2026-12-01T10:01:00Z')) === 1);
geval('61 seconden kost twee minuten', minuten(job('2026-12-01T10:00:00Z', '2026-12-01T10:01:01Z')) === 2);
geval('een overgeslagen job kost niets', minuten(job('2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z', 'skipped')) === 0);
geval(
  'een job die afbrak voor hij begon, kost niets',
  minuten(job('2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z', 'cancelled')) === 0,
);
geval('een job zonder eindtijd kost niets', minuten(job('2026-12-01T10:00:00Z', null, null)) === 0);

// De prijs per runner (documentatie van GitHub, 2026-12-08). Een onbekende runner krijgt geen stille gok.
geval('ubuntu-24.04: $0,006', prijsPerMinuut(['ubuntu-24.04']) === 0.006);
geval('ubuntu-slim: $0,002', prijsPerMinuut(['ubuntu-slim']) === 0.002);
geval('ubuntu-24.04-arm: $0,005', prijsPerMinuut(['ubuntu-24.04-arm']) === 0.005);
geval('windows-2025: $0,010', prijsPerMinuut(['windows-2025']) === 0.01);
geval('macos-15: $0,062', prijsPerMinuut(['macos-15']) === 0.062);
geval('self-hosted: gratis', prijsPerMinuut(['self-hosted', 'linux']) === 0);
geval('een onbekende runner: geen prijs', prijsPerMinuut(['grote-runner-8-cores']) === null);
geval('geen labels: geen prijs', prijsPerMinuut([]) === null);

// De gegevens: drie runs van ci binnen de periode, één erbuiten, één eigen run van Dependabot.
const run = (id, event, conclusion, created_at, extra = {}) => ({
  id,
  name: 'ci',
  path: '.github/workflows/ci.yml',
  event,
  conclusion,
  created_at,
  head_branch: event === 'push' ? 'main' : 'een-tak',
  ...extra,
});
const runs = [
  run(1, 'pull_request', 'success', '2026-12-01T10:00:00Z'),
  run(2, 'pull_request', 'cancelled', '2026-12-01T11:00:00Z'),
  run(3, 'push', 'success', '2026-12-01T12:00:00Z'),
  // Buiten de periode: telt niet.
  run(4, 'pull_request', 'success', '2026-11-30T23:59:59Z'),
  // De eigen run van Dependabot: niet gefactureerd, telt niet.
  run(5, 'dynamic', 'success', '2026-12-01T13:00:00Z', { name: 'npm_and_yarn in /. - Update #1' }),
  run(6, 'pull_request', 'failure', '2026-12-02T10:00:00Z'),
];
const j = (run_id, name, conclusion, seconden, labels = ['ubuntu-24.04']) => ({
  run_id,
  name,
  conclusion,
  started_at: '2026-12-01T10:00:00Z',
  completed_at: new Date(Date.parse('2026-12-01T10:00:00Z') + seconden * 1000).toISOString(),
  labels,
});
const jobs = [
  // Run 1 (PR, geslaagd): 1 + 12 + 1 = 14 minuten; wijzigingen op slim.
  j(1, 'wijzigingen', 'success', 20, ['ubuntu-slim']),
  j(1, 'omgeving', 'success', 700),
  j(1, 'geheimen', 'success', 12),
  // Run 2 (PR, afgebroken): omgeving draaide al 5 minuten, geheimen begon niet.
  j(2, 'omgeving', 'cancelled', 290),
  j(2, 'geheimen', 'cancelled', 0),
  // Run 3 (main): omgeving overgeslagen, geheimen 1 minuut.
  j(3, 'omgeving', 'skipped', 0),
  j(3, 'geheimen', 'success', 30),
  // Run 4 en 5 tellen niet mee, ook hun jobs niet.
  j(4, 'omgeving', 'success', 6000),
  j(5, 'Dependabot', 'success', 6000),
  // Run 6 (PR, mislukt): omgeving overgeslagen (alleen documentatie), controles faalt na 3 minuten.
  j(6, 'omgeving', 'skipped', 0),
  j(6, 'controles', 'failure', 170),
];
const prs = [
  { number: 10, merged_at: '2026-12-01T12:00:00Z' },
  { number: 11, merged_at: '2026-12-02T12:00:00Z' },
  // Gesloten zonder merge, en gemerged buiten de periode: tellen niet.
  { number: 12, merged_at: null },
  { number: 13, merged_at: '2026-11-30T12:00:00Z' },
];

const map = mkdtempSync(join(tmpdir(), 'actions-verbruik-'));
// jobs.json: per run-ID de lijst met jobs. Een run zonder jobs (de workflow startte niet) heeft een lege lijst; een
// run die ontbreekt, is niet opgehaald.
function perRun(lijst, zonder = []) {
  const uit = Object.fromEntries(runs.filter((r) => !zonder.includes(r.id)).map((r) => [r.id, []]));
  for (const x of lijst) uit[x.run_id]?.push(x);
  return uit;
}
function schrijf(naar, inhoud) {
  writeFileSync(join(naar, 'runs.json'), JSON.stringify(inhoud.runs));
  writeFileSync(join(naar, 'jobs.json'), JSON.stringify(perRun(inhoud.jobs, inhoud.zonder)));
  writeFileSync(join(naar, 'prs.json'), JSON.stringify(inhoud.prs));
}
schrijf(map, { runs, jobs, prs });

async function draai(args) {
  try {
    const { stdout, stderr } = await voerUit(process.execPath, [script, ...args]);
    return { code: 0, stdout, stderr };
  } catch (fout) {
    return { code: fout.code, stdout: String(fout.stdout ?? ''), stderr: String(fout.stderr ?? '') };
  }
}
const periode = ['--van', '2026-12-01', '--tot', '2026-12-03'];

let uit = await draai([...periode, '--gegevens', map]);
const heeft = (regel) => uit.stdout.split('\n').includes(regel);
geval('het rapport slaagt', uit.code === 0, uit);
// 14 (run 1) + 5 (run 2) + 1 (run 3) + 3 (run 6) = 23 minuten; 22 daarvan tegen $0,006 en 1 tegen $0,002.
geval('het totaal: 4 runs, 23 minuten, $0,13', heeft('| Totaal | 4 | 23 | $0,13 | 100,0% |'), uit.stdout);
geval(
  'per workflow en gebeurtenis: de pull requests',
  heeft('| ci | pull_request | 3 | 22 | $0,13 | 95,7% |'),
  uit.stdout,
);
geval('per workflow en gebeurtenis: main', heeft('| ci | push | 1 | 1 | $0,01 | 4,3% |'), uit.stdout);
geval(
  'per job: omgeving op een pull request, één keer overgeslagen',
  heeft('| ci | omgeving | pull_request | 2 | 1 | 17 | 495 | 73,9% |'),
  uit.stdout,
);
geval(
  'per job: omgeving op main overgeslagen kost niets',
  heeft('| ci | omgeving | push | 0 | 1 | 0 | - | 0,0% |'),
  uit.stdout,
);
geval(
  'per job: wijzigingen op ubuntu-slim',
  heeft('| ci | wijzigingen | pull_request | 1 | 0 | 1 | 20 | 4,3% |'),
  uit.stdout,
);
geval('afgebroken runs: 1 run, 5 minuten', heeft('| Afgebroken | 1 | 5 | 21,7% |'), uit.stdout);
geval('mislukte runs: 1 run, 3 minuten', heeft('| Mislukt | 1 | 3 | 13,0% |'), uit.stdout);
geval('maat: twee gemergde pull requests', heeft('| Gemergde pull requests | 2 |'), uit.stdout);
geval(
  'maat: 11,5 minuten per gemergde pull request',
  heeft('| Minuten per gemergde pull request | 11,5 |'),
  uit.stdout,
);
geval('maat: aandeel van main', heeft('| Aandeel van de runs op main in de minuten | 4,3% |'), uit.stdout);
geval(
  'maat: drie runs van ci op een pull request, bij twee gemergde',
  heeft('| Runs van `ci` op een pull request, per gemergde pull request | 1,5 |'),
  uit.stdout,
);
geval(
  'maat: omgeving draaide één keer per gemergde pull request',
  heeft('| Runs van `omgeving` op een pull request, per gemergde pull request | 1,0 |'),
  uit.stdout,
);
geval(
  'maat: de duur van omgeving telt alleen geslaagde runs',
  heeft('| Duur van `omgeving`, gemiddeld over de geslaagde runs | 700 s |'),
  uit.stdout,
);
geval(
  'maat: een run van een pull request zonder omgeving',
  heeft('| Minuten per run van een pull request waarin `omgeving` oversloeg | 3,0 (aantal runs: 1) |'),
  uit.stdout,
);
geval('de eigen runs van Dependabot staan apart', uit.stdout.includes('1 eigen runs van Dependabot'), uit.stdout);

// Een runner zonder bekende prijs: het rapport komt er, met een waarschuwing en zonder bedrag voor die minuten.
const metOnbekend = mkdtempSync(join(tmpdir(), 'actions-verbruik-'));
schrijf(metOnbekend, { runs, jobs: [...jobs, j(1, 'groot', 'success', 60, ['grote-runner'])], prs });
uit = await draai([...periode, '--gegevens', metOnbekend]);
geval(
  'een onbekende runner: een waarschuwing met het label en de minuten',
  uit.code === 0 && uit.stdout.includes('grote-runner') && uit.stdout.includes('geen prijs bekend'),
  uit,
);

// Wat het script moet weigeren: liever geen rapport dan een half rapport.
uit = await draai(['--van', '2026-13-01', '--tot', '2026-12-03', '--gegevens', map]);
geval('een datum die niet bestaat: fout', uit.code === 1 && uit.stderr.includes('FOUT'), uit);
uit = await draai(['--van', '2026-12-03', '--tot', '2026-12-01', '--gegevens', map]);
geval('van na tot: fout', uit.code === 1 && uit.stderr.includes('FOUT'), uit);
uit = await draai([...periode, '--gegevens', join(map, 'bestaat-niet')]);
geval('een map die niet bestaat: fout', uit.code === 1 && uit.stderr.includes('FOUT'), uit);
uit = await draai([...periode, '--onbekend']);
geval('een onbekende optie: fout', uit.code === 1 && uit.stderr.includes('FOUT'), uit);
const kapot = mkdtempSync(join(tmpdir(), 'actions-verbruik-'));
schrijf(kapot, { runs, jobs, prs });
writeFileSync(join(kapot, 'jobs.json'), '[1, 2]');
uit = await draai([...periode, '--gegevens', kapot]);
geval('jobs.json is geen object per run: fout', uit.code === 1 && uit.stderr.includes('FOUT'), uit);
// Een run in de periode die in jobs.json ontbreekt: de gegevens zijn niet compleet.
const onvolledig = mkdtempSync(join(tmpdir(), 'actions-verbruik-'));
schrijf(onvolledig, { runs, jobs, prs, zonder: [3] });
uit = await draai([...periode, '--gegevens', onvolledig]);
geval('een run die in jobs.json ontbreekt: fout', uit.code === 1 && uit.stderr.includes('run 3'), uit);

for (const m of [map, metOnbekend, kapot, onvolledig]) rmSync(m, { recursive: true, force: true });

if (fouten > 0) {
  console.log(`${fouten} geval(len) mislukt.`);
  process.exit(1);
}
console.log('Alle gevallen geslaagd.');
