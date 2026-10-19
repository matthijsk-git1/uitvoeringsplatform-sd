#!/bin/bash
# Alle controles die ook in de pipeline draaien (ADR-0008: logica in de repo, niet in Actions).
set -euo pipefail
cd "$(dirname "$0")/../.."

stap() { echo; echo "== $1"; }

stap "Opmaak (ADR-0019)"
pnpm format:controle

stap "Bescherming van specificaties"
bash scripts/ci/test-hook.sh

if [ -f pnpm-lock.yaml ]; then
  stap "Lockfile past bij packageManager"
  bash scripts/ci/lockfile-pnpm-versie.sh
fi

stap "Lintregel domeinlaag"
node scripts/ci/test-lintregel.mjs

stap "Realm-exports (dreigingsmodel M1 en M2)"
node scripts/ci/controleer-realms.mjs

stap "Images in infra/k8s gelijk aan compose (ADR-0021)"
node scripts/ci/controleer-k8s-images.mjs

stap "Pods in infra/k8s zonder service links (LES-0004)"
node scripts/ci/controleer-k8s-pods.mjs

stap "curl met --retry heeft --max-time (LES-0005)"
node scripts/ci/controleer-curl.mjs

stap "Contextcontrole van de clusterscripts (LES-0007)"
bash scripts/ci/test-contextcontrole.sh

stap "Dekking van de scenario's"
node tests/controleer-scenarios.ts

stap "Lint"
pnpm lint

stap "Typecheck"
pnpm typecheck

stap "Tests"
pnpm test

stap "Build"
pnpm build

if [ -f pnpm-lock.yaml ]; then
  stap "Kwetsbaarheden in dependencies (hoog en kritiek)"
  pnpm audit --audit-level high
fi

echo; echo "Alle controles groen."
