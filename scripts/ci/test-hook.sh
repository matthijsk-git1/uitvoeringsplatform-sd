#!/bin/bash
# Bewijst in de pipeline dat de hook die specificaties beschermt nog werkt.
set -uo pipefail
cd "$(dirname "$0")/../.."
export CLAUDE_PROJECT_DIR="$PWD"
HOOK=.claude/hooks/bescherm-specs.mjs
fout=0

check() { # verwachte-exitcode omschrijving json
  echo "$3" | node "$HOOK" >/dev/null 2>&1
  local code=$?
  if [ "$code" -ne "$1" ]; then echo "FOUT: $2 (verwacht $1, kreeg $code)"; fout=1; else echo "ok: $2"; fi
}

check 2 "spec bewerken wordt geblokkeerd" '{"tool_name":"Edit","tool_input":{"file_path":"tests/specificaties/werkvoorraad.feature"}}'
check 2 "golden case schrijven wordt geblokkeerd" '{"tool_name":"Write","tool_input":{"file_path":"docs/context/wmo-melding/golden-cases/GC-001.md"}}'
check 2 "settings bewerken wordt geblokkeerd" '{"tool_name":"Edit","tool_input":{"file_path":".claude/settings.json"}}'
check 2 "hook bewerken wordt geblokkeerd" '{"tool_name":"Write","tool_input":{"file_path":".claude/hooks/bescherm-specs.mjs"}}'
check 2 "spec via sed -i wordt geblokkeerd" '{"tool_name":"Bash","tool_input":{"command":"sed -i s/a/b/ tests/specificaties/x.feature"}}'
check 2 "settings overschrijven via shell wordt geblokkeerd" '{"tool_name":"Bash","tool_input":{"command":"echo {} > .claude/settings.json"}}'
check 0 "applicatiecode bewerken mag" '{"tool_name":"Edit","tool_input":{"file_path":"apps/api/src/main.ts"}}'
check 0 "woordenlijst bewerken mag" '{"tool_name":"Edit","tool_input":{"file_path":"docs/context/wmo-melding/woordenlijst.md"}}'
check 0 "spec lezen via shell mag" '{"tool_name":"Bash","tool_input":{"command":"cat tests/specificaties/werkvoorraad.feature"}}'

exit $fout
