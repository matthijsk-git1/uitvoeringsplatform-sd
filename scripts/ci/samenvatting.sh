# Samenvatting van een CI-job in GitHub Actions ($GITHUB_STEP_SUMMARY): een tabel bovenaan, vóór
# wat tools als Vitest er zelf in schrijven. Zonder GITHUB_STEP_SUMMARY (lokaal) doet dit niets.
# Gebruikt door scripts/ci/alles.sh en scripts/ci/test-omgeving.sh.
# shellcheck shell=bash

samenvatting="${GITHUB_STEP_SUMMARY:-}"
samenvatting_regels=""

# Eén regel in de tabel; elk argument is een cel. Een | in de tekst breekt de tabel niet.
samenvatting_regel() {
  local regel="" cel
  for cel in "$@"; do regel+="| ${cel//|/\\|} "; done
  samenvatting_regels+="$regel|"$'\n'
}

samenvatting_duur() { # seconden
  if [ "$1" -ge 60 ]; then echo "$(($1 / 60))m$(($1 % 60))s"; else echo "${1}s"; fi
}

# Een kop boven wat een tool hierna zelf in de samenvatting schrijft (zoals een tabel van Vitest).
samenvatting_kop() {
  [ -z "$samenvatting" ] || printf '\n### %s\n\n' "$1" >>"$samenvatting"
}

samenvatting_schrijven() { # titel, uitkomst (0 is groen), toelichting, kolomkoppen...
  [ -n "$samenvatting" ] || return 0
  local titel="$1" uitkomst="$2" toelichting="$3" eerder kop="" streep="" k
  shift 3
  for k in "$@"; do kop+="| $k "; streep+="| --- "; done
  eerder=$(cat "$samenvatting" 2>/dev/null || true)
  {
    echo "## $titel"
    echo
    if [ "$uitkomst" -eq 0 ]; then echo "**Groen.** $toelichting"; else echo "**Mislukt.** $toelichting"; fi
    echo
    echo "$kop|"
    echo "$streep|"
    printf '%s' "$samenvatting_regels"
    echo
    echo "$eerder"
  } >"$samenvatting"
}
