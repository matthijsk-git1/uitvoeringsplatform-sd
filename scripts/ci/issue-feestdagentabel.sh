#!/bin/bash
# Maakt één issue als de feestdagentabel opraakt (ADR-0015, aanvulling 2026-12-22; #505). Er is hoogstens één open
# issue, met het label feestdagentabel; staat het er al, dan gebeurt er niets. Sluiten doet de eigenaar.
#
# Draait in de job issue van .github/workflows/feestdagentabel.yml, met alleen issues: write.
# Vereist gh met GH_TOKEN en GH_REPO.
#
# Omgeving:
#   JAAR  het eerste jaar dat de tabel niet dekt (scripts/ci/controleer-feestdagentabel.mjs --rapport)
set -euo pipefail
command -v gh >/dev/null || { echo "FOUT: gh vereist" >&2; exit 1; }
[[ "${JAAR:-}" =~ ^[0-9]{4}$ ]] || { echo "FOUT: JAAR is geen jaartal" >&2; exit 1; }

label="feestdagentabel"
gh label create "$label" --color FBCA04 --force \
  --description "De feestdagentabel raakt op (scripts/ci/controleer-feestdagentabel.mjs)" >/dev/null
nummer=$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')
if [ -n "$nummer" ]; then
  echo "issue #$nummer staat al open"
  exit 0
fi

tekst=$(mktemp)
trap 'rm -f "$tekst"' EXIT
cat >"$tekst" <<EOF
De feestdagentabel dekt $JAAR nog niet. Zonder $JAAR kan straks niemand meer melden, aanvragen of een besluit
bekendmaken: een termijn die in $JAAR eindigt, geeft een fout in plaats van een gegokte datum (R-001, ADR-0015). Voor
melden en bekendmaken is dat ongeveer zes weken voor het einde van het jaar.

Aanvullen, volgens "Bijhouden" in \`docs/context/wmo-melding/feestdagen.md\`:

1. De datums van $JAAR bij de Rijksoverheid (B-017), en het besluit tot gelijkstelling in de Staatscourant (de opvolger
   van B-009, Algemene termijnenwet art. 3 lid 3). Beide in \`docs/bronnen/bronregister.md\`.
2. De tabel in \`feestdagen.md\` en in \`apps/api/src/wmo-melding/domain/feestdagen.ts\`, met de bron per dag. Eerdere
   jaren blijven staan.
3. Claude bereidt de pull request voor; Matthijs keurt hem goed.

Vanaf acht weken voor het einde van de tabel faalt \`pnpm controle\`.
EOF
gh issue create --title "Feestdagentabel aanvullen met $JAAR" --label "$label" --body-file "$tekst"
