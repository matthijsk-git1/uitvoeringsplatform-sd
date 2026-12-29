// De Node-runtime in de distroless-images van API en BFF (ADR-0022, aanvulling 2026-12-05; H uit
// docs/voortgang/review-week-4.md). Trivy ziet Node in distroless niet als pakket, dus ook geen kwetsbaarheid in Node
// zelf. Deze controle legt de versie in het image naast de releases van Node: is er in dezelfde hoofdversie een
// beveiligingsrelease (`security: true`) die nieuwer is, dan mist het image die fix.
//
// Gebruik: node scripts/ci/controleer-node-versie.mjs <naam>=<versie> ...   (bijvoorbeeld api=v24.22.3)
// De releases komen uit https://nodejs.org/dist/index.json, of uit het bestand in NODE_RELEASES (de test).
// CONTROLE_VANDAAG (jjjj-mm-dd) zet de datum van vandaag vast (de test).
//
// [P] Een beveiligingsrelease geeft eerst 7 dagen een waarschuwing: zo lang heeft distroless om opnieuw te bouwen en
// Dependabot om de digest bij te werken. Daarna faalt de controle, zoals Trivy op een HIGH met een fix. Gemeten: distroless
// had de laatste drie beveiligingsreleases van Node 24 binnen twee dagen (ADR-0022, aanvulling 2026-12-29).

const RELEASES = 'https://nodejs.org/dist/index.json';
const RUIMTE_DAGEN = 7;

function fout(tekst) {
  console.error(`FOUT: ${tekst}`);
  process.exitCode = 1;
}

function leesVersie(tekst) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(tekst).trim());
  return m ? m.slice(1, 4).map(Number) : null;
}

const nieuwer = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

async function releases() {
  if (process.env.NODE_RELEASES) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(process.env.NODE_RELEASES, 'utf8'));
  }
  const antwoord = await fetch(RELEASES, { signal: AbortSignal.timeout(30_000) });
  if (!antwoord.ok) throw new Error(`${RELEASES} gaf ${antwoord.status}`);
  return antwoord.json();
}

const images = process.argv.slice(2).map((arg) => {
  const [naam, versie] = arg.split('=');
  return { naam, versie, delen: leesVersie(versie ?? '') };
});
if (images.length === 0) {
  fout('geen images; gebruik: controleer-node-versie.mjs <naam>=<versie> ...');
  process.exit();
}

let lijst;
try {
  lijst = await releases();
  if (!Array.isArray(lijst)) throw new Error('geen lijst');
} catch (f) {
  // Bij twijfel falen: zonder de releases zegt de controle niets.
  fout(`de releases van Node zijn niet te lezen (${f instanceof Error ? f.message : String(f)})`);
  process.exit();
}

const vandaag = Date.parse(process.env.CONTROLE_VANDAAG ?? new Date().toISOString().slice(0, 10));
for (const { naam, versie, delen } of images) {
  if (delen === null) {
    fout(`${naam}: "${versie ?? ''}" is geen versie van Node`);
    continue;
  }
  const missend = lijst
    .filter((r) => r.security === true)
    .map((r) => ({ versie: r.version, datum: r.date, delen: leesVersie(r.version) }))
    .filter((r) => r.delen !== null && r.delen[0] === delen[0] && nieuwer(r.delen, delen) > 0)
    .sort((a, b) => Date.parse(a.datum) - Date.parse(b.datum));
  // De oudste die mist telt: een nieuwere beveiligingsrelease start de termijn niet opnieuw voor een oudere fix.
  const oudste = missend[0];
  if (oudste === undefined) {
    console.log(`ok: ${naam}: Node ${versie}, geen nieuwere beveiligingsrelease in Node ${delen[0]}`);
    continue;
  }
  const dagen = Math.floor((vandaag - Date.parse(oudste.datum)) / 864e5);
  const meer = missend.length > 1 ? ` (en nog ${missend.length - 1} nieuwere)` : '';
  const tekst = `${naam}: Node ${versie} mist beveiligingsrelease ${oudste.versie} van ${oudste.datum}${meer}`;
  if (dagen > RUIMTE_DAGEN) {
    fout(
      `${tekst} (${dagen} dagen geleden); merge de pull request van Dependabot voor distroless, of zet de digest van de tag nonroot met de hand in infra/images/Dockerfile`,
    );
  } else {
    console.log(`let op: ${tekst}; nog ${RUIMTE_DAGEN - dagen} dag(en) voor distroless en Dependabot, dan faalt dit`);
  }
}
