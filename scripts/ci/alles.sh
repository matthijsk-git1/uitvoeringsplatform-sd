#!/bin/bash
# Alle controles die ook in de pipeline draaien (ADR-0008: logica in de repo, niet in Actions).
# In GitHub Actions komt bovenaan de samenvatting van de job een overzicht: per stap wat hij
# bewaakt, de uitkomst en de duur. De tabellen van Vitest staan eronder, per pakket.
set -euo pipefail
cd "$(dirname "$0")/../.."

samenvatting="${GITHUB_STEP_SUMMARY:-}"
regels=""
huidige=""
uitleg=""
begin=0

duur() { local s=$((SECONDS - begin)); if [ "$s" -ge 60 ]; then echo "$((s / 60))m$((s % 60))s"; else echo "${s}s"; fi; }
afsluiten() { # uitkomst van de lopende stap
  [ -n "$huidige" ] && regels+="| $1 | $huidige | $uitleg | $(duur) |"$'\n'
  huidige=""
}
stap() { # naam, wat de stap bewaakt
  afsluiten "✅"
  huidige="$1"
  uitleg="$2"
  begin=$SECONDS
  echo; echo "== $1"
}
overzicht() {
  local status=$?
  if [ "$status" -ne 0 ]; then afsluiten "❌"; else afsluiten "✅"; fi
  [ -n "$samenvatting" ] || return 0
  local tabellen
  tabellen=$(cat "$samenvatting" 2>/dev/null || true)
  {
    echo "## pnpm controle"
    echo
    if [ "$status" -ne 0 ]; then
      echo "**Mislukt.** De stap met ❌ faalde; de stappen erna zijn niet uitgevoerd. Zie de log van de stap Controles."
    else
      echo "Alle stappen groen. Elke regel is één stap uit \`scripts/ci/alles.sh\`."
    fi
    echo
    echo "| | Stap | Wat hij bewaakt | Duur |"
    echo "| --- | --- | --- | --- |"
    printf '%s' "$regels"
    echo
    echo "$tabellen"
  } >"$samenvatting"
}
trap overzicht EXIT

stap "Opmaak (ADR-0019)" "Code en configuratie zijn opgemaakt met Prettier"
pnpm format:controle

stap "Bescherming van specificaties" "De hook blokkeert schrijven in de alleen-lezen paden"
bash scripts/ci/test-hook.sh

if [ -f pnpm-lock.yaml ]; then
  stap "Lockfile past bij packageManager" "De lockfile is gemaakt met de vastgezette pnpm (LES-0002)"
  bash scripts/ci/lockfile-pnpm-versie.sh
fi

stap "Lintregel domeinlaag" "De lintregel weigert frameworks in \`*/domain/\`"
node scripts/ci/test-lintregel.mjs

stap "Realm-exports (dreigingsmodel M1 en M2)" "Realms zonder testclient of wachtwoordgrant, met brute-forcebescherming"
node scripts/ci/controleer-realms.mjs

stap "Images in infra/k8s gelijk aan compose (ADR-0021)" "Cluster en compose draaien dezelfde postgres en Keycloak"
node scripts/ci/controleer-k8s-images.mjs

stap "Pods in infra/k8s zonder service links (LES-0004)" "Elke pod heeft \`enableServiceLinks: false\`"
node scripts/ci/controleer-k8s-pods.mjs

stap "curl met --retry heeft --max-time (LES-0005)" "Geen retry zonder tijdsgrens per poging in de scripts"
node scripts/ci/controleer-curl.mjs

stap "Contextcontrole van de clusterscripts (LES-0007)" "Clusterscripts gaan alleen naar het lokale kind-cluster"
bash scripts/ci/test-contextcontrole.sh

stap "Dekking van de scenario's" "Elk scenario uit de specificaties is uitgevoerd of uitgesteld met reden"
node tests/controleer-scenarios.ts

stap "Lint" "ESLint over alle pakketten"
pnpm lint

stap "Typecheck" "TypeScript strict over alle pakketten"
pnpm typecheck

# Per pakket, zodat elke tabel van Vitest in de samenvatting een kop heeft.
pakketten=$(pnpm m ls --json --depth -1 | node -e '
  for (const p of JSON.parse(require("fs").readFileSync(0, "utf8")))
    if (p.path !== process.cwd() && require(p.path + "/package.json").scripts?.test) console.log(p.name)')
for pakket in $pakketten; do
  stap "Unittests ${pakket#@uitvoeringsplatform/}" "Vitest in $pakket, zonder database"
  [ -z "$samenvatting" ] || printf '\n### Unittests %s\n\n' "$pakket" >>"$samenvatting"
  pnpm --filter "$pakket" test
done

stap "Build" "Alle pakketten bouwen"
pnpm build

if [ -f pnpm-lock.yaml ]; then
  stap "Kwetsbaarheden in dependencies (hoog en kritiek)" "\`pnpm audit\` op HIGH en CRITICAL"
  pnpm audit --audit-level high
fi

echo; echo "Alle controles groen."
