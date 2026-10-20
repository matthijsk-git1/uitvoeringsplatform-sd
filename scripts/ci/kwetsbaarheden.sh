#!/bin/bash
# Scant de repository met Trivy op kwetsbaarheden, geheimen en misconfiguraties (hoog en
# kritiek). Het image staat gepind in scripts/ci/trivy/compose.yml. Uitzonderingen, elk met reden
# en voor één bestand, in .trivyignore.yaml. Vereist Docker.
set -euo pipefail
cd "$(dirname "$0")/../.."

trivy() { docker compose -f scripts/ci/trivy/compose.yml "$@"; }
trap 'trivy down --remove-orphans >/dev/null 2>&1' EXIT

trivy run --rm --quiet-pull trivy \
  fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --exit-code 1 \
  --ignorefile /src/.trivyignore.yaml /src
