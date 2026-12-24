// Het verbruik van GitHub Actions over een periode: per workflow, gebeurtenis en job de runs, de minuten en de
// kosten, de afgebroken en mislukte runs, en de maten uit docs/github-actions-kostenplan.md (hoofdstuk 7). Doet wat
// de analyse van 2026-12-08 met de hand deed, zodat een maand later te zien is of een maatregel werkte.
//
// Gebruik: node scripts/ci/actions-verbruik.mjs [--van JJJJ-MM-DD] [--tot JJJJ-MM-DD] [--repo eigenaar/naam]
//                                               [--gegevens <map>] [--bewaar <map>]
//   --van, --tot  de periode in UTC, op de datum waarop een run is gemaakt; van telt mee, tot niet. Standaard de 30
//                 dagen tot vandaag.
//   --repo        standaard GITHUB_REPOSITORY, anders de remote origin.
//   --gegevens    lees runs.json, jobs.json en prs.json uit deze map in plaats van ze op te halen (de test, of
//                 opnieuw rekenen op bewaarde gegevens).
//   --bewaar      schrijf wat is opgehaald naar deze map, in dezelfde vorm.
// Het rapport (Markdown) gaat naar stdout, de voortgang naar stderr. Vereist node en, zonder --gegevens, een
// ingelogde `gh`. Geen dependency.
//
// [F] Zo rekent GitHub (docs.github.com/en/billing/reference/actions-runner-pricing en
// .../concepts/product-billing/github-actions, opgehaald op 2026-12-08): per job, naar boven afgerond op een hele
// minuut, tegen de prijs van de runner. Dit script rekent dat na uit de begin- en eindtijd van elke job. Een
// overgeslagen job en een job die afbrak voor hij een runner had, tellen nul.
// [A] De factuur is leidend: het tegoed van het abonnement en de opslag van artifacts staan hier niet in, en GitHub
// kan een job anders afronden dan zijn begin- en eindtijd doen verwachten. De API voor de factuur is niet voor elk
// token open; daarom deze som.
// De eigen runs van Dependabot (gebeurtenis `dynamic`) worden niet gefactureerd en tellen niet mee.
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const voerUit = promisify(execFile);
const DAG_MS = 864e5;
const TEGELIJK = 6;

/** Dollar per minuut voor de labels van een job; null als de prijs niet bekend is. Prijzen van 2026-12-08. */
export function prijsPerMinuut(labels) {
  const lijst = Array.isArray(labels) ? labels.map(String) : [];
  if (lijst.includes('self-hosted')) return 0;
  for (const label of lijst) {
    if (label === 'ubuntu-slim') return 0.002;
    if (/^ubuntu-[0-9.]+-arm$|^ubuntu-latest-arm$/.test(label)) return 0.005;
    if (/^ubuntu-([0-9.]+|latest)$/.test(label)) return 0.006;
    if (/^windows-([0-9.]+|latest)$/.test(label)) return 0.01;
    if (/^macos-([0-9.]+|latest)$/.test(label)) return 0.062;
  }
  return null;
}

/** De seconden die een job draaide; 0 als hij oversloeg of geen begin- en eindtijd heeft. */
export function seconden(job) {
  if (job.conclusion === 'skipped' || !job.started_at || !job.completed_at) return 0;
  const duur = (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000;
  return Number.isFinite(duur) && duur > 0 ? duur : 0;
}

/** De minuten die GitHub voor een job rekent: naar boven afgerond op een hele minuut. */
export function minuten(job) {
  return Math.ceil(seconden(job) / 60);
}

class Invoerfout extends Error {}

function leesDatum(tekst, naam) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tekst ?? '');
  const tijd = m ? Date.parse(`${tekst}T00:00:00Z`) : NaN;
  // Date.parse maakt van 2026-02-31 stil 3 maart; alleen een datum die hetzelfde terugkomt, bestaat.
  if (!Number.isFinite(tijd) || new Date(tijd).toISOString().slice(0, 10) !== tekst) {
    throw new Invoerfout(`${naam} "${tekst ?? ''}" is geen datum (JJJJ-MM-DD)`);
  }
  return tijd;
}

function leesOpties(args) {
  const opties = {};
  const bekend = new Set(['--van', '--tot', '--repo', '--gegevens', '--bewaar']);
  for (let i = 0; i < args.length; i += 2) {
    if (!bekend.has(args[i])) throw new Invoerfout(`onbekende optie "${args[i]}"`);
    if (args[i + 1] === undefined) throw new Invoerfout(`${args[i]} mist een waarde`);
    opties[args[i].slice(2)] = args[i + 1];
  }
  const vandaag = Math.floor(Date.now() / DAG_MS) * DAG_MS;
  const tot = opties.tot === undefined ? vandaag : leesDatum(opties.tot, '--tot');
  const van = opties.van === undefined ? tot - 30 * DAG_MS : leesDatum(opties.van, '--van');
  if (van >= tot) throw new Invoerfout('--van moet voor --tot liggen');
  if (opties.repo !== undefined && !/^[\w.-]+\/[\w.-]+$/.test(opties.repo)) {
    throw new Invoerfout(`--repo "${opties.repo}" is geen eigenaar/naam`);
  }
  return { ...opties, van, tot };
}

const dag = (tijd) => new Date(tijd).toISOString().slice(0, 10);

// --- Ophalen ---------------------------------------------------------------------------------------------------

async function gh(pad) {
  const { stdout } = await voerUit('gh', ['api', '-X', 'GET', pad], { maxBuffer: 256 * 1024 * 1024 });
  return JSON.parse(stdout);
}

async function repoVanGit() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const { stdout } = await voerUit('git', ['remote', 'get-url', 'origin']);
  const m = /[:/]([\w.-]+\/[\w.-]+?)(\.git)?\s*$/.exec(stdout);
  if (!m) throw new Invoerfout('de repository is niet af te leiden uit de remote origin; geef --repo');
  return m[1];
}

/** Voert `werk` uit voor elk item, hoogstens TEGELIJK tegelijk; de uitkomsten in de volgorde van de items. */
async function metBeperking(items, werk) {
  const uit = new Array(items.length);
  let volgende = 0;
  async function werker() {
    while (volgende < items.length) {
      const i = volgende;
      volgende += 1;
      uit[i] = await werk(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(TEGELIJK, items.length) }, werker));
  return uit;
}

// Alleen de velden waar het rapport mee rekent: zo blijft wat --bewaar schrijft klein en zonder namen van mensen.
const kiesRun = (r) => ({
  id: r.id,
  name: r.name,
  path: r.path,
  event: r.event,
  conclusion: r.conclusion,
  created_at: r.created_at,
  head_branch: r.head_branch,
});
const kiesJob = (j) => ({
  run_id: j.run_id,
  name: j.name,
  conclusion: j.conclusion,
  started_at: j.started_at,
  completed_at: j.completed_at,
  labels: j.labels,
});

async function haalOp(repo, van, tot) {
  // Per dag: de API geeft per zoekvraag hoogstens 1.000 runs terug.
  const dagen = [];
  for (let t = van; t < tot; t += DAG_MS) dagen.push(dag(t));
  const perDag = await metBeperking(dagen, async (datum) => {
    const lijst = [];
    for (let pagina = 1; ; pagina += 1) {
      const antwoord = await gh(`repos/${repo}/actions/runs?created=${datum}&per_page=100&page=${pagina}`);
      if (antwoord.total_count > 1000) {
        throw new Error(`${datum} heeft ${antwoord.total_count} runs; de API geeft er hoogstens 1.000 per dag`);
      }
      lijst.push(...antwoord.workflow_runs);
      if (antwoord.workflow_runs.length < 100) break;
    }
    return lijst;
  });
  const runs = perDag.flat().map(kiesRun);
  console.error(`${runs.length} runs; de jobs ophalen...`);

  const jobsPerRun = await metBeperking(runs, async (run) => {
    const lijst = [];
    for (let pagina = 1; ; pagina += 1) {
      // filter=all: ook de jobs van eerdere pogingen; een herstart kost opnieuw minuten.
      const antwoord = await gh(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all&per_page=100&page=${pagina}`);
      lijst.push(...antwoord.jobs);
      if (antwoord.jobs.length < 100) break;
    }
    return lijst.map(kiesJob);
  });
  const jobs = Object.fromEntries(runs.map((run, i) => [run.id, jobsPerRun[i]]));

  // Gesloten pull requests, de laatst bijgewerkte eerst, tot ze van voor de periode zijn.
  const prs = [];
  for (let pagina = 1; ; pagina += 1) {
    const lijst = await gh(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${pagina}`);
    prs.push(...lijst.map((p) => ({ number: p.number, merged_at: p.merged_at })));
    if (lijst.length < 100 || Date.parse(lijst.at(-1).updated_at) < van) break;
  }
  return { runs, jobs, prs };
}

async function leesGegevens(map) {
  const lees = async (naam) => JSON.parse(await readFile(join(map, naam), 'utf8'));
  const [runs, jobs, prs] = await Promise.all([lees('runs.json'), lees('jobs.json'), lees('prs.json')]);
  return { runs, jobs, prs };
}

// --- Rekenen ---------------------------------------------------------------------------------------------------

/** Maakt van de ruwe gegevens de cijfers van het rapport. Gooit een fout als de gegevens niet compleet zijn. */
export function vatSamen({ runs, jobs, prs }, van, tot) {
  if (!Array.isArray(runs)) throw new Invoerfout('runs.json is geen lijst');
  if (!Array.isArray(prs)) throw new Invoerfout('prs.json is geen lijst');
  if (jobs === null || typeof jobs !== 'object' || Array.isArray(jobs)) {
    throw new Invoerfout('jobs.json is geen object met per run-ID een lijst');
  }
  const inPeriode = (tekst) => {
    const tijd = Date.parse(tekst ?? '');
    return Number.isFinite(tijd) && tijd >= van && tijd < tot;
  };
  const allemaal = runs.filter((r) => inPeriode(r.created_at));
  const vanDependabot = allemaal.filter((r) => r.event === 'dynamic').length;
  const eigen = allemaal.filter((r) => r.event !== 'dynamic');

  const regels = []; // één per job in de periode
  const perRun = new Map();
  const zonderPrijs = new Map(); // labels -> minuten
  for (const run of eigen) {
    const lijst = jobs[run.id];
    if (!Array.isArray(lijst))
      throw new Invoerfout(`run ${run.id} staat niet in jobs.json: de gegevens zijn niet compleet`);
    let som = 0;
    for (const job of lijst) {
      const min = minuten(job);
      const prijs = min > 0 ? prijsPerMinuut(job.labels) : 0;
      if (prijs === null) {
        const sleutel = (job.labels ?? []).join(', ') || '(geen labels)';
        zonderPrijs.set(sleutel, (zonderPrijs.get(sleutel) ?? 0) + min);
      }
      regels.push({
        workflow: run.name,
        gebeurtenis: run.event,
        job: job.name,
        uitslag: job.conclusion,
        seconden: seconden(job),
        minuten: min,
        dollar: min * (prijs ?? 0),
      });
      som += min;
    }
    perRun.set(run.id, { run, minuten: som, jobs: lijst });
  }

  const som = (lijst, veld) => lijst.reduce((totaal, x) => totaal + x[veld], 0);
  const totaal = { runs: eigen.length, minuten: som(regels, 'minuten'), dollar: som(regels, 'dollar') };

  function groepeer(lijst, sleutelVan) {
    const groepen = new Map();
    for (const x of lijst) {
      const sleutel = sleutelVan(x);
      if (!groepen.has(sleutel)) groepen.set(sleutel, []);
      groepen.get(sleutel).push(x);
    }
    return groepen;
  }

  const runsPerGroep = groepeer(eigen, (r) => `${r.name}\t${r.event}`);
  const perWorkflow = [...groepeer(regels, (x) => `${x.workflow}\t${x.gebeurtenis}`)].map(([sleutel, lijst]) => {
    const [workflow, gebeurtenis] = sleutel.split('\t');
    return {
      workflow,
      gebeurtenis,
      runs: runsPerGroep.get(sleutel)?.length ?? 0,
      minuten: som(lijst, 'minuten'),
      dollar: som(lijst, 'dollar'),
    };
  });
  // Een groep runs zonder één job (de workflow startte niet) staat er ook in, met nul minuten.
  for (const [sleutel, lijst] of runsPerGroep) {
    const [workflow, gebeurtenis] = sleutel.split('\t');
    if (!perWorkflow.some((x) => x.workflow === workflow && x.gebeurtenis === gebeurtenis)) {
      perWorkflow.push({ workflow, gebeurtenis, runs: lijst.length, minuten: 0, dollar: 0 });
    }
  }
  perWorkflow.sort((a, b) => b.minuten - a.minuten || a.workflow.localeCompare(b.workflow));

  const perJob = [...groepeer(regels, (x) => `${x.workflow}\t${x.job}\t${x.gebeurtenis}`)]
    .map(([sleutel, lijst]) => {
      const [workflow, job, gebeurtenis] = sleutel.split('\t');
      const gedraaid = lijst.filter((x) => x.minuten > 0);
      return {
        workflow,
        job,
        gebeurtenis,
        gedraaid: gedraaid.length,
        overgeslagen: lijst.filter((x) => x.uitslag === 'skipped').length,
        minuten: som(lijst, 'minuten'),
        gemiddeld: gedraaid.length > 0 ? som(gedraaid, 'seconden') / gedraaid.length : null,
      };
    })
    .sort((a, b) => b.minuten - a.minuten || `${a.workflow}${a.job}`.localeCompare(`${b.workflow}${b.job}`));

  const metUitslag = (uitslag) => {
    const lijst = [...perRun.values()].filter((x) => x.run.conclusion === uitslag);
    return { runs: lijst.length, minuten: som(lijst, 'minuten') };
  };

  // De maten uit het kostenplan. `omgeving` is de zwaarste job van deze repository.
  const gemerged = prs.filter((p) => inPeriode(p.merged_at)).length;
  const opPr = [...perRun.values()].filter((x) => x.run.event === 'pull_request');
  const omgevingOpPr = regels.filter((x) => x.job === 'omgeving' && x.gebeurtenis === 'pull_request');
  const omgevingGeslaagd = regels.filter((x) => x.job === 'omgeving' && x.uitslag === 'success');
  const zonderOmgeving = opPr.filter((x) => x.jobs.some((j) => j.name === 'omgeving' && j.conclusion === 'skipped'));
  const maten = {
    gemerged,
    minutenPerPr: gemerged > 0 ? totaal.minuten / gemerged : null,
    aandeelMain:
      totaal.minuten > 0
        ? som(
            regels.filter((x) => x.gebeurtenis === 'push'),
            'minuten',
          ) / totaal.minuten
        : null,
    // Alleen ci.yml: een tweede workflow op dezelfde pull request is geen extra ronde van de pipeline.
    ciOpPrPerPr: gemerged > 0 ? opPr.filter((x) => x.run.path === '.github/workflows/ci.yml').length / gemerged : null,
    omgevingPerPr: gemerged > 0 ? omgevingOpPr.filter((x) => x.minuten > 0).length / gemerged : null,
    omgevingDuur: omgevingGeslaagd.length > 0 ? som(omgevingGeslaagd, 'seconden') / omgevingGeslaagd.length : null,
    zonderOmgeving: {
      runs: zonderOmgeving.length,
      minutenPerRun: zonderOmgeving.length > 0 ? som(zonderOmgeving, 'minuten') / zonderOmgeving.length : null,
    },
  };

  return {
    totaal,
    perWorkflow,
    perJob,
    afgebroken: metUitslag('cancelled'),
    mislukt: metUitslag('failure'),
    maten,
    vanDependabot,
    zonderPrijs: [...zonderPrijs].map(([labels, min]) => ({ labels, minuten: min })),
  };
}

// --- Schrijven -------------------------------------------------------------------------------------------------

const getal = (x, decimalen = 0) =>
  x.toLocaleString('nl-NL', { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
const dollar = (x) => `$${getal(x, 2)}`;
const aandeel = (deel, geheel) => (geheel > 0 ? `${getal((100 * deel) / geheel, 1)}%` : '-');
const ofStreep = (x, maak) => (x === null ? '-' : maak(x));

/** Het rapport als Markdown. Tabellen zonder uitlijning (ADR-0019, aanvulling 2026-11-13). */
export function alsMarkdown(cijfers, { repo, van, tot, gemaakt }) {
  const { totaal, maten } = cijfers;
  const r = [];
  r.push(`# Verbruik van GitHub Actions, ${dag(van)} tot ${dag(tot)}`);
  r.push('');
  r.push(
    `Repository ${repo}, gemaakt op ${gemaakt} met \`scripts/ci/actions-verbruik.mjs\`. De minuten zijn nagerekend uit ` +
      'de begin- en eindtijd van elke job, per job naar boven afgerond; de factuur is leidend. De runs zijn ' +
      `geteld op de datum waarop ze zijn gemaakt (UTC); ${dag(tot)} telt niet mee.`,
  );
  if (cijfers.vanDependabot > 0) {
    r.push('');
    r.push(`Niet meegeteld: ${cijfers.vanDependabot} eigen runs van Dependabot (niet gefactureerd).`);
  }
  for (const { labels, minuten: min } of cijfers.zonderPrijs) {
    r.push('');
    r.push(
      `**Let op:** voor de runner \`${labels}\` is geen prijs bekend; de ${getal(min)} minuten tellen mee, het ` +
        'bedrag niet. Vul `prijsPerMinuut` aan.',
    );
  }
  r.push('');
  r.push('## Per workflow en gebeurtenis');
  r.push('');
  r.push('| Workflow | Gebeurtenis | Runs | Minuten | Kosten | Aandeel |');
  r.push('| --- | --- | --- | --- | --- | --- |');
  for (const x of cijfers.perWorkflow) {
    r.push(
      `| ${x.workflow} | ${x.gebeurtenis} | ${getal(x.runs)} | ${getal(x.minuten)} | ${dollar(x.dollar)} | ${aandeel(x.minuten, totaal.minuten)} |`,
    );
  }
  r.push('');
  r.push('| | Runs | Minuten | Kosten | Aandeel |');
  r.push('| --- | --- | --- | --- | --- |');
  r.push(`| Totaal | ${getal(totaal.runs)} | ${getal(totaal.minuten)} | ${dollar(totaal.dollar)} | 100,0% |`);
  r.push('');
  r.push('## Per job');
  r.push('');
  r.push('Gedraaid: de job kostte minuten. De gemiddelde duur is van de keren dat hij draaide.');
  r.push('');
  r.push('| Workflow | Job | Gebeurtenis | Gedraaid | Overgeslagen | Minuten | Gemiddelde duur (s) | Aandeel |');
  r.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of cijfers.perJob) {
    r.push(
      `| ${x.workflow} | ${x.job} | ${x.gebeurtenis} | ${getal(x.gedraaid)} | ${getal(x.overgeslagen)} | ${getal(x.minuten)} | ${ofStreep(x.gemiddeld, (s) => getal(s))} | ${aandeel(x.minuten, totaal.minuten)} |`,
    );
  }
  r.push('');
  r.push('## Afgebroken en mislukte runs');
  r.push('');
  r.push('| Uitslag van de run | Runs | Minuten | Aandeel |');
  r.push('| --- | --- | --- | --- |');
  for (const [naam, x] of [
    ['Afgebroken', cijfers.afgebroken],
    ['Mislukt', cijfers.mislukt],
  ]) {
    r.push(`| ${naam} | ${getal(x.runs)} | ${getal(x.minuten)} | ${aandeel(x.minuten, totaal.minuten)} |`);
  }
  r.push('');
  r.push('## Maten uit het kostenplan');
  r.push('');
  r.push('Per gemergde pull request, zodat meer of minder bouwen het beeld niet vertekent.');
  r.push('');
  r.push('| Maat | Waarde |');
  r.push('| --- | --- |');
  r.push(`| Gemergde pull requests | ${getal(maten.gemerged)} |`);
  r.push(`| Minuten per gemergde pull request | ${ofStreep(maten.minutenPerPr, (x) => getal(x, 1))} |`);
  r.push(
    `| Aandeel van de runs op main in de minuten | ${ofStreep(maten.aandeelMain, (x) => `${getal(100 * x, 1)}%`)} |`,
  );
  r.push(
    `| Runs van \`ci\` op een pull request, per gemergde pull request | ${ofStreep(maten.ciOpPrPerPr, (x) => getal(x, 1))} |`,
  );
  r.push(
    `| Runs van \`omgeving\` op een pull request, per gemergde pull request | ${ofStreep(maten.omgevingPerPr, (x) => getal(x, 1))} |`,
  );
  r.push(
    `| Duur van \`omgeving\`, gemiddeld over de geslaagde runs | ${ofStreep(maten.omgevingDuur, (x) => `${getal(x)} s`)} |`,
  );
  r.push(
    `| Minuten per run van een pull request waarin \`omgeving\` oversloeg | ${ofStreep(maten.zonderOmgeving.minutenPerRun, (x) => `${getal(x, 1)} (aantal runs: ${getal(maten.zonderOmgeving.runs)})`)} |`,
  );
  r.push(`| Afgebroken runs, aandeel in de minuten | ${aandeel(cijfers.afgebroken.minuten, totaal.minuten)} |`);
  r.push(`| Kosten in de periode, zonder het tegoed van het abonnement | ${dollar(totaal.dollar)} |`);
  r.push('');
  return r.join('\n');
}

// --- Als commando ----------------------------------------------------------------------------------------------

async function hoofd(args) {
  const opties = leesOpties(args);
  let gegevens;
  let repo = opties.repo;
  if (opties.gegevens !== undefined) {
    try {
      gegevens = await leesGegevens(opties.gegevens);
    } catch (f) {
      throw new Invoerfout(
        `de gegevens in ${opties.gegevens} zijn niet te lezen (${f instanceof Error ? f.message : f})`,
      );
    }
    repo ??= process.env.GITHUB_REPOSITORY ?? '(uit bewaarde gegevens)';
  } else {
    repo ??= await repoVanGit();
    console.error(`${repo}, ${dag(opties.van)} tot ${dag(opties.tot)}: de runs ophalen...`);
    gegevens = await haalOp(repo, opties.van, opties.tot);
  }
  // Eerst rekenen, dan pas bewaren of schrijven: een fout geeft geen half rapport.
  const cijfers = vatSamen(gegevens, opties.van, opties.tot);
  if (opties.bewaar !== undefined) {
    await mkdir(opties.bewaar, { recursive: true });
    for (const naam of ['runs', 'jobs', 'prs']) {
      await writeFile(join(opties.bewaar, `${naam}.json`), `${JSON.stringify(gegevens[naam])}\n`);
    }
  }
  process.stdout.write(alsMarkdown(cijfers, { repo, van: opties.van, tot: opties.tot, gemaakt: dag(Date.now()) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await hoofd(process.argv.slice(2));
  } catch (f) {
    console.error(`FOUT: ${f instanceof Error ? f.message : String(f)}`);
    process.exitCode = 1;
  }
}
