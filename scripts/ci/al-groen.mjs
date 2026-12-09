// Welke jobs mag de run van ci.yml op main overslaan, omdat ze op de pull request al groen waren op precies dezelfde
// inhoud (ADR-0021, aanvulling 2026-12-09)? Schrijft per job die mag overslaan een regel `<job><tab><run-ID>` naar
// stdout, en de reden als laatste regel naar stderr. Geen regel: alles draait. Aangeroepen door wijzigingen.sh.
//
// Een job mag alleen overslaan als alles klopt:
//   1. de gebeurtenis is een push naar main van precies één commit (VOOR is de eerste ouder van SHA);
//   2. die commit is een merge met twee ouders, zoals de knop "Merge pull request" maakt;
//   3. de branch was bij met main: de eerste ouder is een voorouder van de tweede (de PR-head);
//   4. de inhoud is gelijk: de tree van de merge is die van de PR-head;
//   5. voor de PR-head is er een run van ci.yml op een pull request waarin deze job als laatste uitslag `success`
//      heeft. Overgeslagen en afgebroken zijn geen uitslag; een job die nog loopt, laat de job draaien;
//   6. die uitslag is jonger dan 24 uur: een scan van gisteren zegt niets over de kwetsbaarheden van vandaag.
// Bij twijfel niets: een squash, een rebase, een directe push, een API die niet antwoordt of iets anders zegt dan
// verwacht. Een job die ten onrechte overslaat, telt als geslaagd, en dan is main niet getoetst (LES-0003).
//
// [F] Waarom 3 en 4 samen genoeg zijn: de run van een pull request toetst de merge van de PR-head met main van dat
// moment. main schuift alleen op; op elk moment tussen het maken van de PR-head en de merge was main dus een
// voorouder van de eerste ouder, en daarmee van de PR-head. De getoetste merge had dan de inhoud van de PR-head.
// [A] De run was voor een pull request naar main. Een pull request naar een andere tak, die daarna zonder nieuwe
// commit naar main is omgezet, is niet te onderscheiden: de run-API geeft na de merge de basis niet meer. De
// verplichte checks van GitHub zelf kijken op dezelfde manier naar de laatste uitslag op de head.
//
// Leest uit de omgeving: GEBEURTENIS, REF, SHA en VOOR (github.event_name, .ref, .sha en .event.before; via env, niet
// als expressie in run, tegen injectie), GITHUB_REPOSITORY, en voor `gh` GH_TOKEN (recht actions: read).
// CONTROLE_ROOT is de repository voor git (standaard deze); AL_GROEN_NU zet de klok vast (de test).
// Exitcode 0 als er een antwoord is, ook als dat "niets" is; 1 bij een onverwachte fout, ook dan zonder regel op
// stdout. Getest in scripts/ci/test-al-groen.sh. Vereist node, git en gh; geen dependency.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const voerUit = promisify(execFile);
const WORKFLOW = '.github/workflows/ci.yml';
const MAX_LEEFTIJD_MS = 24 * 60 * 60 * 1000;
const repoMap = process.env.CONTROLE_ROOT || fileURLToPath(new URL('../..', import.meta.url));

/** Een reden om niets over te slaan. Geen fout van het script: het antwoord is dan "alles draait". */
class Twijfel extends Error {}

// Alleen een volledige SHA (SHA-1 of SHA-256) gaat naar git: geen taknaam, geen optie.
const isSha = (tekst) => /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(tekst ?? '');

async function git(...args) {
  const { stdout } = await voerUit('git', ['-C', repoMap, ...args]);
  return stdout.trim();
}

async function api(pad) {
  let stdout;
  try {
    ({ stdout } = await voerUit('gh', ['api', '-X', 'GET', pad], { maxBuffer: 64 * 1024 * 1024 }));
  } catch {
    throw new Twijfel(`de API antwoordde niet op ${pad.split('?')[0]}`);
  }
  try {
    return JSON.parse(stdout);
  } catch {
    throw new Twijfel(`het antwoord op ${pad.split('?')[0]} is geen JSON`);
  }
}

/** De PR-head (de tweede ouder) als SHA de merge van een bijgewerkte pull request is; anders Twijfel. */
async function prHead(sha, voor) {
  let ouders;
  try {
    ouders = (await git('rev-list', '--parents', '-n', '1', sha)).split(' ').slice(1);
  } catch {
    throw new Twijfel('de commit staat niet in de repository');
  }
  if (ouders.length !== 2)
    throw new Twijfel(`de commit heeft ${ouders.length} ouder(s): geen merge van een pull request`);
  const [eerste, tweede] = ouders;
  if (eerste !== voor) throw new Twijfel('de push bevat meer dan deze ene merge (VOOR is niet de eerste ouder)');
  try {
    await git('merge-base', '--is-ancestor', eerste, tweede);
  } catch {
    throw new Twijfel('de pull request was niet bij met main (de eerste ouder is geen voorouder van de PR-head)');
  }
  let gelijk;
  try {
    gelijk = (await git('rev-parse', `${sha}^{tree}`)) === (await git('rev-parse', `${tweede}^{tree}`));
  } catch {
    throw new Twijfel('de inhoud van de merge en de PR-head zijn niet te vergelijken');
  }
  if (!gelijk) throw new Twijfel('de inhoud van de merge is niet die van de PR-head');
  return tweede;
}

/** Alle jobs van de runs van ci.yml op een pull request met deze head, elk met het ID van hun run. */
async function jobsVanDePr(repo, head) {
  const antwoord = await api(`repos/${repo}/actions/runs?head_sha=${head}&event=pull_request&per_page=100`);
  if (!Array.isArray(antwoord?.workflow_runs)) throw new Twijfel('het antwoord met de runs heeft geen lijst');
  if (antwoord.total_count !== antwoord.workflow_runs.length) {
    throw new Twijfel('de API gaf niet alle runs van de PR-head');
  }
  // De API filtert al; toch elke eigenschap zelf toetsen, zodat een run van een andere workflow, een andere
  // gebeurtenis of een andere commit nooit meetelt.
  const runs = antwoord.workflow_runs.filter(
    (run) =>
      run?.path === WORKFLOW && run.event === 'pull_request' && run.head_sha === head && Number.isInteger(run.id),
  );
  if (runs.length === 0) throw new Twijfel('geen run van ci.yml op een pull request met deze head');
  const jobs = [];
  for (const run of runs) {
    // filter=all: ook eerdere pogingen van dezelfde run; de laatste uitslag telt.
    const lijst = await api(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all&per_page=100`);
    if (!Array.isArray(lijst?.jobs)) throw new Twijfel(`het antwoord met de jobs van run ${run.id} heeft geen lijst`);
    if (lijst.total_count !== lijst.jobs.length) throw new Twijfel(`de API gaf niet alle jobs van run ${run.id}`);
    for (const job of lijst.jobs) jobs.push({ ...job, run: run.id });
  }
  return jobs;
}

/** Per jobnaam: de run van de laatste uitslag, als die geslaagd en vers is en geen job met die naam nog loopt. */
function alGroen(jobs, nu) {
  const perNaam = new Map();
  for (const job of jobs) {
    if (typeof job?.name !== 'string') continue;
    if (!perNaam.has(job.name)) perNaam.set(job.name, []);
    perNaam.get(job.name).push(job);
  }
  const uit = [];
  for (const [naam, lijst] of perNaam) {
    // Een job die nog loopt of wacht: de uitslag op deze inhoud staat nog niet vast.
    if (lijst.some((job) => job.status !== 'completed')) continue;
    const uitslagen = lijst
      .filter((job) => job.conclusion !== 'skipped' && job.conclusion !== 'cancelled' && job.conclusion != null)
      .map((job) => ({ ...job, klaar: Date.parse(job.completed_at ?? '') }));
    // Een uitslag zonder leesbare eindtijd is niet te ordenen: dan is niet te zeggen welke de laatste is.
    if (uitslagen.length === 0 || uitslagen.some((job) => !Number.isFinite(job.klaar))) continue;
    const laatste = uitslagen.reduce((a, b) => (b.klaar >= a.klaar ? b : a));
    const leeftijd = nu - laatste.klaar;
    if (laatste.conclusion === 'success' && leeftijd >= 0 && leeftijd < MAX_LEEFTIJD_MS) {
      uit.push({ naam, run: laatste.run });
    }
  }
  return uit.sort((a, b) => a.naam.localeCompare(b.naam));
}

async function hoofd() {
  const { GEBEURTENIS, REF, SHA, VOOR, GITHUB_REPOSITORY: repo } = process.env;
  if (GEBEURTENIS !== 'push' || REF !== 'refs/heads/main') throw new Twijfel('geen push naar main');
  if (!isSha(SHA) || !isSha(VOOR)) throw new Twijfel('SHA of VOOR is geen commit-SHA');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Twijfel('GITHUB_REPOSITORY is geen eigenaar/naam');
  const nu = process.env.AL_GROEN_NU ? Date.parse(process.env.AL_GROEN_NU) : Date.now();
  if (!Number.isFinite(nu)) throw new Twijfel('AL_GROEN_NU is geen tijdstip');

  const head = await prHead(SHA, VOOR);
  const groen = alGroen(await jobsVanDePr(repo, head), nu);
  // Pas schrijven als alles bekend is: een fout halverwege geeft geen half antwoord.
  process.stdout.write(groen.map(({ naam, run }) => `${naam}\t${run}\n`).join(''));
  console.error(
    groen.length > 0
      ? `dezelfde inhoud als de PR-head ${head.slice(0, 12)}; al groen: ${groen.map((x) => x.naam).join(', ')}`
      : `dezelfde inhoud als de PR-head ${head.slice(0, 12)}, maar geen job met een verse, geslaagde uitslag`,
  );
}

try {
  await hoofd();
} catch (fout) {
  if (fout instanceof Twijfel) {
    console.error(fout.message);
  } else {
    console.error(`onverwachte fout: ${fout instanceof Error ? fout.message : String(fout)}`);
    process.exitCode = 1;
  }
}
