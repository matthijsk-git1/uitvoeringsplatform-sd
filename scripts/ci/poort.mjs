// De poort: mogen de zware jobs van ci.yml op deze pull request overslaan, omdat hij nu toch niet gemerged kan worden
// (ADR-0021, aanvulling 2026-12-09, de poort)? Schrijft precies één woord naar stdout: `dicht` (de zware jobs slaan
// over) of `open` (ze draaien), en de reden als laatste regel naar stderr. Aangeroepen door wijzigingen.sh.
//
// De poort is alleen dicht als vaststaat dat GitHub de merge nu weigert:
//   1. de pull request is een draft: een draft kan niet gemerged worden; of
//   2. de pull request gaat naar main en loopt achter op main: de ruleset van main eist dat de branch bij is
//      (`strict`).
// Met het label `volle-run` is de poort altijd open: voor wie op een draft toch de zware jobs wil zien.
// Bij twijfel `open`: een API die niet antwoordt of iets anders zegt dan verwacht, een pull request die intussen op
// een andere commit staat. Een job die ten onrechte overslaat, telt als geslaagd (LES-0003).
//
// [F] Live uit de API, niet uit de gebeurtenis: een run die opnieuw gestart wordt, krijgt de gebeurtenis van toen,
// en `base.sha` in de gebeurtenis is niet de stand van main van nu.
// [A] `strict` staat aan in de ruleset van main. Wie dat uitzet, haalt eerst voorwaarde 2 hier weg: anders is een
// pull request die achterloopt te mergen met overgeslagen jobs. main toetst het dan alsnog (al-groen.mjs slaat op
// main alleen over wat op dezelfde inhoud echt geslaagd is), maar pas na de merge.
//
// Leest uit de omgeving: GEBEURTENIS, PR en HEAD (github.event_name, .event.pull_request.number en
// .event.pull_request.head.sha; via env, niet als expressie in run, tegen injectie), GITHUB_REPOSITORY, en voor `gh`
// GH_TOKEN (rechten contents: read en pull-requests: read). Exitcode 0 als er een antwoord is, ook bij twijfel; 1 bij
// een onverwachte fout, dan zonder woord op stdout. Getest in scripts/ci/test-poort.sh. Vereist node en gh; geen
// dependency.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const voerUit = promisify(execFile);
const LABEL = 'volle-run';
const BASIS = 'main';

/** Een reden om de poort open te laten. Geen fout van het script: het antwoord is dan `open`. */
class Twijfel extends Error {}

// Alleen een volledige SHA (SHA-1 of SHA-256) gaat in een pad van de API: geen taknaam, geen ander pad.
const isSha = (tekst) => /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(tekst ?? '');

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

/** Hoeveel commits de head achterloopt op main; 0 is bij. Twijfel als het getal en de status elkaar tegenspreken. */
async function achterOpMain(repo, head) {
  // per_page=1: alleen de tellingen zijn nodig, niet de lijst met commits.
  const vergelijking = await api(`repos/${repo}/compare/${BASIS}...${head}?per_page=1`);
  const achter = vergelijking?.behind_by;
  if (!Number.isInteger(achter) || achter < 0) throw new Twijfel('de vergelijking met main geeft geen aantal commits');
  const status = vergelijking.status;
  const bij = achter === 0 && (status === 'ahead' || status === 'identical');
  const looptAchter = achter > 0 && (status === 'behind' || status === 'diverged');
  if (!bij && !looptAchter) throw new Twijfel('de vergelijking met main spreekt zichzelf tegen');
  return achter;
}

/** Geeft { dicht, reden }. */
async function poort() {
  const { GEBEURTENIS, PR, HEAD, GITHUB_REPOSITORY: repo } = process.env;
  if (GEBEURTENIS !== 'pull_request') throw new Twijfel('geen pull request');
  if (!/^[1-9][0-9]*$/.test(PR ?? '')) throw new Twijfel('PR is geen nummer van een pull request');
  if (!isSha(HEAD)) throw new Twijfel('HEAD is geen commit-SHA');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Twijfel('GITHUB_REPOSITORY is geen eigenaar/naam');

  const pr = await api(`repos/${repo}/pulls/${PR}`);
  if (pr?.number !== Number(PR) || pr.state !== 'open') throw new Twijfel('de API gaf niet deze open pull request');
  // Een nieuwere push heeft een eigen run; over deze commit zegt de stand van nu dan niets.
  if (pr.head?.sha !== HEAD) throw new Twijfel('de pull request staat intussen op een andere commit');
  if (!Array.isArray(pr.labels)) throw new Twijfel('het antwoord over de pull request heeft geen labels');
  if (typeof pr.draft !== 'boolean') throw new Twijfel('het antwoord zegt niet of de pull request een draft is');
  if (typeof pr.base?.ref !== 'string') throw new Twijfel('het antwoord zegt niet naar welke tak de pull request gaat');

  if (pr.labels.some((label) => label?.name === LABEL)) return { dicht: false, reden: `het label ${LABEL}` };
  if (pr.draft) return { dicht: true, reden: 'een draft: de zware jobs draaien bij "klaar voor review"' };
  if (pr.base.ref !== BASIS) return { dicht: false, reden: `geen draft, naar ${pr.base.ref}` };
  const achter = await achterOpMain(repo, HEAD);
  if (achter > 0) {
    const commits = achter === 1 ? '1 commit' : `${achter} commits`;
    return { dicht: true, reden: `${commits} achter op main: de zware jobs draaien na het bijwerken met main` };
  }
  return { dicht: false, reden: 'geen draft en bij met main' };
}

try {
  const { dicht, reden } = await poort();
  // Pas schrijven als alles bekend is: een fout halverwege geeft geen half antwoord.
  console.log(dicht ? 'dicht' : 'open');
  console.error(reden);
} catch (fout) {
  if (fout instanceof Twijfel) {
    console.log('open');
    console.error(`${fout.message}: bij twijfel open`);
  } else {
    console.error(`onverwachte fout: ${fout instanceof Error ? fout.message : String(fout)}`);
    process.exitCode = 1;
  }
}
