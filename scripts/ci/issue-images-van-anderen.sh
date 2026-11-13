#!/bin/bash
# Maakt of werkt het issue bij na de dagelijkse scan van de images van anderen (ADR-0022, aanvulling
# 2026-11-12). Er is hoogstens één open issue, met het label kwetsbaarheid-image; geen dubbele
# issues. Het issue krijgt alleen een nieuwe tekst en een comment als de bevindingen veranderen
# (de vingerafdruk onderaan het rapport). Zonder bevindingen en zonder open issue gebeurt er niets.
# Het issue sluiten doet de eigenaar.
#
# Draait in de job issue van .github/workflows/images-van-anderen.yml, met alleen issues: write.
# Vereist gh met GH_TOKEN en GH_REPO.
#
# Omgeving:
#   BEVINDINGEN    aantal HIGH en CRITICAL uit de scan
#   RAPPORT_TEKST  het rapport in Markdown, met de vingerafdruk (scripts/ci/images-van-anderen.mjs)
#   RUN_URL        link naar de run
set -euo pipefail
command -v gh >/dev/null || { echo "FOUT: gh vereist" >&2; exit 1; }
: "${BEVINDINGEN:?}" "${RAPPORT_TEKST:?}" "${RUN_URL:?}"

label="kwetsbaarheid-image"
titel="Images van anderen: HIGH of CRITICAL in de dagelijkse scan"
vandaag=$(date -u +%F)
vingerafdruk() { sed -n 's/.*<!-- vingerafdruk: \([0-9a-f]*\) -->.*/\1/p' | head -n 1; }

tekst=$(mktemp)
trap 'rm -f "$tekst"' EXIT
printf '%s\n' "$RAPPORT_TEKST" >"$tekst"
nieuw=$(vingerafdruk <"$tekst")

gh label create "$label" --color B60205 --force \
  --description "HIGH of CRITICAL in een image van anderen (scripts/ci/images-van-anderen.sh)" >/dev/null
nummer=$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')

if [ -z "$nummer" ]; then
  if [ "$BEVINDINGEN" -gt 0 ]; then
    echo "nieuw issue: $BEVINDINGEN bevinding(en)"
    gh issue create --title "$titel" --label "$label" --body-file "$tekst"
  else
    echo "geen bevindingen en geen open issue"
  fi
  exit 0
fi

oud=$(gh issue view "$nummer" --json body --jq .body | vingerafdruk)
if [ "$oud" = "$nieuw" ]; then
  echo "issue #$nummer ongewijzigd"
  exit 0
fi
echo "issue #$nummer bijgewerkt: $BEVINDINGEN bevinding(en)"
gh issue edit "$nummer" --body-file "$tekst"
if [ "$BEVINDINGEN" -gt 0 ]; then
  gh issue comment "$nummer" --body "**Run $vandaag**: andere bevindingen, nu $BEVINDINGEN. De tekst van dit issue is bijgewerkt. $RUN_URL"
else
  gh issue comment "$nummer" --body "**Run $vandaag**: geen HIGH of CRITICAL meer. Dit issue kan dicht. $RUN_URL"
fi
