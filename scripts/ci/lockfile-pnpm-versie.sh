#!/bin/bash
# Controleert dat pnpm-lock.yaml de pnpm-versie uit packageManager vastlegt (LES-0002).
# pnpm 12 schrijft die in packageManagerDependencies; zonder dat blok faalt
# `pnpm install --frozen-lockfile` in CI, terwijl het lokaal via de versiewissel slaagt.
# CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
set -euo pipefail
cd "${CONTROLE_ROOT:-$(dirname "$0")/../..}"

versie=$(node -p "(require('./package.json').packageManager || '').replace(/^pnpm@/, '').split('+')[0]")
if [ -z "$versie" ]; then
  echo "fout: packageManager ontbreekt in package.json (ADR-0009)"
  exit 1
fi

if ! grep -A3 'packageManagerDependencies:' pnpm-lock.yaml | grep -q "version: ${versie}\$"; then
  echo "fout: pnpm-lock.yaml legt pnpm ${versie} niet vast in packageManagerDependencies."
  echo "Maak de lockfile opnieuw met pnpm ${versie} zelf, niet via de versiewissel van een oudere pnpm."
  exit 1
fi

echo "ok: lockfile legt pnpm ${versie} vast"
