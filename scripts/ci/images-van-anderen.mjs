// De images van anderen die het platform draait: wat in infra/k8s/base/basis/ staat (postgres,
// Keycloak, SeaweedFS, Mailpit), op tag plus digest. Dezelfde bron en dezelfde herkenning als
// scripts/ci/controleer-k8s-images.mjs; die bewaakt dat compose hetzelfde draait. Gereedschap voor
// het lokale cluster (Fulcio, TSA, socat, de registry, de policy-controller) staat niet in
// base/basis en hoort er niet bij (ADR-0022, aanvulling 2026-11-12).
//
//   node scripts/ci/images-van-anderen.mjs lijst
//     Per image een regel "naam<tab>image". Faalt zonder images, op een image zonder digest en op
//     twee versies van hetzelfde image.
//   node scripts/ci/images-van-anderen.mjs rapport <map> [--uitvoer <bestand>] [--github-output <bestand>]
//     Leest per image <map>/<naam>.json (Trivy, --format json) en noemt elke HIGH en CRITICAL, met
//     of er een fix is. Zonder --uitvoer faalt het op een bevinding met een fix (pull request); een
//     bevinding zonder fix noemt het alleen. Met --uitvoer schrijft het een rapport in Markdown met
//     alles en faalt het niet (de dagelijkse run). --github-output zet het aantal en het rapport als
//     uitvoer van de stap.
//
// CONTROLE_ROOT: een andere map lezen (scripts/ci/test-controles.sh).
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Ook als image het eerste veld van een lijstitem is ("- image: ...").
export const imagesIn = (tekst) => [...tekst.matchAll(/^\s*(?:-\s+)?image:\s*["']?([^\s"']+)/gm)].map((m) => m[1]);
// Naam zonder tag en digest: quay.io/keycloak/keycloak:26@sha256:... wordt quay.io/keycloak/keycloak.
export const naamVan = (image) => image.split('@')[0].replace(/:[^/]*$/, '');

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const BASIS = 'infra/k8s/base/basis/';
const ERNST = new Set(['HIGH', 'CRITICAL']);
// Het issue mag hoogstens 65536 tekens hebben; ruim eronder blijven.
const MAX_RAPPORT = 60000;

// Op stderr: de lijst op stdout leest scripts/ci/images-van-anderen.sh in een variabele.
const fail = (fouten) => {
  for (const fout of fouten) console.error(`FOUT: ${fout}`);
  process.exit(1);
};

function lijst() {
  const map = new URL(BASIS, root);
  const bestanden = existsSync(map) ? readdirSync(map, { recursive: true }).filter((pad) => /\.ya?ml$/.test(pad)) : [];
  const fouten = [];
  const perNaam = new Map();
  for (const bestand of bestanden.sort()) {
    for (const image of imagesIn(readFileSync(new URL(bestand, map), 'utf8'))) {
      if (!/@sha256:[0-9a-f]+$/.test(image)) {
        fouten.push(`${BASIS}${bestand}: ${image}: zonder digest (tag plus digest, ADR-0022)`);
        continue;
      }
      const naam = naamVan(image).split('/').pop();
      const eerder = perNaam.get(naam);
      if (eerder && eerder !== image) fouten.push(`twee versies van ${naam}: ${eerder} en ${image}`);
      perNaam.set(naam, image);
    }
  }
  if (perNaam.size === 0 && fouten.length === 0) fouten.push(`geen images gevonden in ${BASIS}`);
  if (fouten.length > 0) fail(fouten);
  return [...perNaam].map(([naam, image]) => ({ naam, image }));
}

function rapport(args) {
  const map = args[0];
  const optie = (naam) => {
    const i = args.indexOf(naam);
    return i === -1 ? undefined : args[i + 1];
  };
  const uitvoer = optie('--uitvoer');
  const githubOutput = optie('--github-output');
  if (!map) fail(['gebruik: rapport <map> [--uitvoer <bestand>] [--github-output <bestand>]']);

  const fouten = [];
  const bevindingen = [];
  for (const { naam, image } of lijst()) {
    const bestand = `${map}/${naam}.json`;
    if (!existsSync(bestand)) {
      fouten.push(`geen uitslag voor ${naam} (${bestand}); de scan is niet compleet`);
      continue;
    }
    const uitslag = JSON.parse(readFileSync(bestand, 'utf8'));
    for (const resultaat of uitslag.Results ?? []) {
      for (const v of resultaat.Vulnerabilities ?? []) {
        if (!ERNST.has(v.Severity)) continue;
        bevindingen.push({
          image,
          id: v.VulnerabilityID,
          ernst: v.Severity,
          pakket: v.PkgName,
          versie: v.InstalledVersion ?? '',
          // Een fix: een versie met de fix, of de status fixed (wat --ignore-unfixed van Trivy
          // overhoudt). Een van beide is genoeg; bij twijfel blokkeren.
          fix: Boolean(v.FixedVersion) || v.Status === 'fixed',
          opgelost: v.FixedVersion ?? '',
        });
      }
    }
  }
  if (fouten.length > 0) fail(fouten);

  const regel = (b) =>
    `${b.image}: ${b.id} (${b.ernst}) in ${b.pakket} ${b.versie}, ` +
    (b.fix ? `opgelost in ${b.opgelost || 'een nieuwere versie'}` : 'nog geen fix');
  const uniek = (lijst) => [...new Set(lijst.map(regel))].sort();
  const metFix = uniek(bevindingen.filter((b) => b.fix));
  const zonderFix = uniek(bevindingen.filter((b) => !b.fix));
  const totaal = metFix.length + zonderFix.length;
  console.log(
    `${totaal} bevinding(en), waarvan ${metFix.length} met een fix, met HIGH of CRITICAL in de images van anderen`,
  );

  if (!uitvoer) {
    // Pull request: blokkerend, maar alleen op wat een fix heeft. Zonder fix kan een pull request
    // er niets aan doen; die staan in het dagelijkse issue (ADR-0022, aanvulling 2026-11-12).
    for (const r of zonderFix) console.log(`  zonder fix, blokkeert niet: ${r}`);
    if (metFix.length > 0) fail(metFix);
    return;
  }

  // Dagelijkse run: een rapport voor het issue met alles, ook zonder fix; niet blokkerend. De
  // vingerafdruk verandert alleen als de bevindingen veranderen (ook als er een fix bijkomt); zo
  // werkt het issue zich niet elke dag bij.
  for (const r of [...metFix, ...zonderFix]) console.log(`  ${r}`);
  const vingerafdruk = createHash('sha256')
    .update([...metFix, ...zonderFix].join('\n'))
    .digest('hex')
    .slice(0, 16);
  const kort = (image) => image.split('@')[0];
  const tabel = [...new Map(bevindingen.map((b) => [`${b.image} ${b.id} ${b.pakket}`, b])).values()]
    .sort(
      (a, b) =>
        Number(b.fix) - Number(a.fix) ||
        `${a.image} ${a.id} ${a.pakket}`.localeCompare(`${b.image} ${b.id} ${b.pakket}`),
    )
    .map(
      (b) =>
        `| \`${kort(b.image)}\` | ${b.id} | ${b.ernst} | ${b.pakket} | ${b.versie} | ` +
        `${b.fix ? `ja: ${b.opgelost || 'een nieuwere versie'}` : 'nee'} |`,
    );
  const run = process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : 'lokaal';
  const images = [...new Set(bevindingen.map((b) => b.image))].sort();
  let tekst = [
    `De dagelijkse scan van de images van anderen (\`scripts/ci/images-van-anderen.sh\`, ADR-0022) vond`,
    `${totaal} bevinding(en) met HIGH of CRITICAL, na de uitzonderingen in`,
    '`scripts/ci/trivy/uitzonderingen-images.yaml`. Daarvan hebben er',
    `${metFix.length} een fix; op een pull request die een image wijzigt, blokkeren alleen die.`,
    '',
    `Laatste run met een andere uitslag: ${run}`,
    '',
    'Wat te doen bij een fix: een nieuwere versie of digest van het image (Dependabot, of met de hand in',
    '`infra/compose/docker-compose.yml` en `infra/k8s/base/basis/`). Zit de fix nog in geen uitgebracht',
    'image: een uitzondering met reden en einddatum, met akkoord van de eigenaar. Zonder fix: volgen.',
    '',
    ...(images.length > 0 ? ['Images:', '', ...images.map((i) => `- \`${i}\``), ''] : []),
    ...(tabel.length > 0
      ? ['| Image | Kwetsbaarheid | Ernst | Pakket | Versie | Fix |', '| --- | --- | --- | --- | --- | --- |', ...tabel]
      : ['Geen bevindingen meer.']),
  ].join('\n');
  const slot = `\n\n<!-- vingerafdruk: ${vingerafdruk} -->\n`;
  if (tekst.length + slot.length > MAX_RAPPORT) {
    tekst = `${tekst.slice(0, MAX_RAPPORT - slot.length - 200)}\n\n(Afgekapt; de hele lijst staat in de log van de run.)`;
  }
  tekst += slot;
  writeFileSync(uitvoer, tekst);
  if (githubOutput) {
    const grens = `RAPPORT_${randomBytes(8).toString('hex')}`;
    appendFileSync(githubOutput, `bevindingen=${totaal}\nrapport<<${grens}\n${tekst}\n${grens}\n`);
  }
}

const [opdracht, ...args] = process.argv.slice(2);
if (opdracht === 'lijst') {
  const images = lijst();
  for (const { naam, image } of images) console.log(`${naam}\t${image}`);
  console.error(`ok: ${images.length} image(s) van anderen in ${BASIS}`);
} else if (opdracht === 'rapport') {
  rapport(args);
} else if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  fail(['gebruik: images-van-anderen.mjs lijst | rapport <map> [--uitvoer <bestand>]']);
}
