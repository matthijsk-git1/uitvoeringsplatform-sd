#!/bin/bash
# Test scripts/ci/al-groen.mjs: welke jobs mag de run op main overslaan omdat ze op de pull request al groen waren
# op precies dezelfde inhoud (ADR-0021, aanvulling 2026-12-09)? Op een wegwerprepository met git en een nep-`gh` die
# de antwoorden van de API uit bestanden geeft. Getoetst wordt vooral wat het script moet weigeren (LES-0007): een
# job die ten onrechte overslaat, telt als geslaagd, en dan is main niet getoetst (LES-0003). Vereist bash, git en node.
set -euo pipefail
cd "$(dirname "$0")/../.."
script="$PWD/scripts/ci/al-groen.mjs"
fouten=0

werk=$(mktemp -d)
trap 'rm -rf "$werk"' EXIT
repo="$werk/repo"
api="$werk/api"
mkdir -p "$api" "$werk/bin"

# De nep-gh: `gh api -X GET <pad>` geeft het bestand dat bij het pad hoort. Een onbekend pad, een pad waarvoor geen
# bestand klaarstaat of NEP_GH_KAPOT faalt, zoals een API die niet antwoordt. Elk pad komt in het logboek.
cat >"$werk/bin/gh" <<'NEP'
#!/bin/bash
pad="${*: -1}"
echo "$pad" >>"$NEP_GH_LOG"
[ -z "${NEP_GH_KAPOT:-}" ] || exit 1
case "$pad" in
  "repos/eigenaar/naam/actions/runs?head_sha="*) bestand="$NEP_GH_MAP/runs.json" ;;
  repos/eigenaar/naam/actions/runs/*/jobs\?*)
    id="${pad#repos/eigenaar/naam/actions/runs/}"
    bestand="$NEP_GH_MAP/jobs-${id%%/*}.json"
    ;;
  *) exit 1 ;;
esac
[ -f "$bestand" ] || exit 1
cat "$bestand"
NEP
chmod +x "$werk/bin/gh"

g() { git -C "$repo" -c user.name=test -c user.email=test@example.invalid -c commit.gpgsign=false "$@"; }
schrijf() { # pad, inhoud
  mkdir -p "$repo/$(dirname "$1")"
  echo "$2" >"$repo/$1"
}
commit() { # omschrijving: alles vastleggen; geeft de SHA
  g add -A >/dev/null
  g commit -q -m "$1" >/dev/null
  g rev-parse HEAD
}
merge() { # tak...: een merge-commit op main, zoals de knop van GitHub; geeft de SHA
  g merge -q --no-ff -m "merge $*" "$@" >/dev/null
  g rev-parse HEAD
}

# main: m0. De pull request `bij` staat op m0 (de branch is bij met main); de merge m1 heeft dus de inhoud van de PR.
git init -q -b main "$repo"
schrijf a.txt een
m0=$(commit m0)
g checkout -q -b bij "$m0"
schrijf b.txt twee
pr=$(commit "de pull request")
g checkout -q main
m1=$(merge bij)

# Niet bij: de tak `achter` staat op m0, main is intussen m1. De merge heeft dan een andere inhoud dan de PR-head.
g checkout -q -b achter "$m0"
schrijf c.txt drie
pr_achter=$(commit "een pull request die achterloopt")
g checkout -q main
m2=$(merge achter)

# Dezelfde inhoud, maar niet bij: de tak `toeval` staat op m2 en doet dezelfde wijziging als main daarna krijgt (m3),
# plus een eigen. De merge heeft dan precies de inhoud van de PR-head, maar de PR was niet bijgewerkt met main.
# Alleen de voorouder-toets ziet dit.
g checkout -q -b toeval "$m2"
schrijf d.txt vier
schrijf e.txt vijf
pr_toeval=$(commit "dezelfde wijziging als main, en nog een")
g checkout -q main
schrijf d.txt vier
m3=$(commit "main krijgt d.txt ook")
m4=$(merge toeval)

# Een squash: één ouder. Een octopus: drie ouders.
g checkout -q -b squash "$m4"
schrijf f.txt zes
commit "voor de squash" >/dev/null
g checkout -q main
g merge -q --squash squash >/dev/null
m5=$(commit "squash")
g checkout -q -b een "$m5"; schrijf g.txt zeven; commit een >/dev/null
g checkout -q -b twee "$m5"; schrijf h.txt acht; commit twee >/dev/null
g checkout -q main
m6=$(merge een twee)

# Een merge waar met de hand iets aan is toegevoegd: de pull request was bij, maar de inhoud van de merge is niet die
# van de PR-head. Alleen de vergelijking van de trees ziet dit.
g checkout -q -b bijgewerkt "$m6"
schrijf i.txt negen
pr_bijgewerkt=$(commit "een pull request die bij is")
g checkout -q main
g merge -q --no-ff --no-commit bijgewerkt >/dev/null 2>&1
schrijf j.txt "niet in de pull request"
m7=$(commit "merge met een extra wijziging")

# Voor de vorm: de tree van m4 is echt die van de PR-head, en m3 is geen voorouder van die head.
if [ "$(g rev-parse "$m4^{tree}")" != "$(g rev-parse "$pr_toeval^{tree}")" ] || g merge-base --is-ancestor "$m3" "$pr_toeval"; then
  echo "FOUT in de test zelf: de opstelling 'dezelfde inhoud, niet bij' klopt niet"
  exit 1
fi

NU=2026-12-09T12:00:00Z
JOBS="controles geheimen kwetsbaarheden sast images cluster omgeving"

run() { # id, head_sha, [pad], [gebeurtenis]
  printf '{"id":%s,"head_sha":"%s","path":"%s","event":"%s"}' "$1" "$2" "${3:-.github/workflows/ci.yml}" "${4:-pull_request}"
}
runs() { # run...: het antwoord van de API met deze runs
  local IFS=,
  printf '{"total_count":%s,"workflow_runs":[%s]}\n' "$#" "$*" >"$api/runs.json"
}
job() { # naam, conclusion (of null), completed_at (of null), [status]
  local uitslag="\"$2\"" klaar="\"$3\""
  [ "$2" != null ] || uitslag=null
  [ "$3" != null ] || klaar=null
  printf '{"name":"%s","status":"%s","conclusion":%s,"completed_at":%s}' "$1" "${4:-completed}" "$uitslag" "$klaar"
}
jobs() { # run-ID, job...
  local id="$1" IFS=,
  shift
  printf '{"total_count":%s,"jobs":[%s]}\n' "$#" "$*" >"$api/jobs-$id.json"
}
allemaal_groen() { # run-ID, tijdstip: elke job geslaagd
  local id="$1" tijd="$2" naam lijst=()
  for naam in $JOBS wijzigingen; do lijst+=("$(job "$naam" success "$tijd")"); done
  jobs "$id" "${lijst[@]}"
}
standaard() { # de gewone toestand: één run van ci.yml op de PR-head, tien minuten geleden, alles groen
  rm -f "$api"/*.json
  runs "$(run 7 "$pr")"
  allemaal_groen 7 2026-12-09T11:50:00Z
}

# Draait het script; zet `uit` (de jobs die mogen overslaan, gesorteerd, op één regel) en `status`.
draai() { # GEBEURTENIS, REF, SHA, VOOR
  : >"$werk/gh.log"
  status=0
  uit=$(
    PATH="$werk/bin:$PATH" NEP_GH_MAP="$api" NEP_GH_LOG="$werk/gh.log" NEP_GH_KAPOT="${KAPOT:-}" \
      CONTROLE_ROOT="$repo" GITHUB_REPOSITORY="${REPO-eigenaar/naam}" AL_GROEN_NU="$NU" \
      GEBEURTENIS="$1" REF="$2" SHA="$3" VOOR="$4" \
      node "$script" 2>"$werk/reden" | cut -f1 | sort | tr '\n' ' '
  ) || status=$?
  uit="${uit% }"
}
geval() { # omschrijving, verwacht (jobs, gesorteerd), GEBEURTENIS, REF, SHA, VOOR
  draai "$3" "$4" "$5" "$6"
  if [ "$uit" != "$2" ]; then
    echo "FOUT: $1: mag overslaan \"$uit\", verwacht \"$2\" ($(tail -1 "$werk/reden"))"
    fouten=$((fouten + 1))
  else
    echo "ok: $1: \"$uit\" ($(tail -1 "$werk/reden"))"
  fi
}
main() { # omschrijving, verwacht: de gewone merge m1 op main
  geval "$1" "$2" push refs/heads/main "$m1" "$m0"
}
ALLES="cluster controles geheimen images kwetsbaarheden omgeving sast"
ZONDER_OMGEVING="cluster controles geheimen images kwetsbaarheden sast"

echo "== De gewone merge: alles wat op de pull request groen was"
standaard
main "merge van een bijgewerkte pull request, alles groen" "$ALLES wijzigingen"
if grep -q -- "head_sha=$pr&" "$werk/gh.log"; then
  echo "ok: de runs zijn gevraagd voor de PR-head (de tweede ouder)"
else
  echo "FOUT: de runs zijn niet gevraagd voor de PR-head $pr"; sed 's/^/    /' "$werk/gh.log"; fouten=$((fouten + 1))
fi

echo "== Een andere gebeurtenis of tak: niets"
standaard
geval "pull_request" "" pull_request refs/heads/main "$m1" "$m0"
geval "schedule" "" schedule refs/heads/main "$m1" "$m0"
geval "workflow_dispatch" "" workflow_dispatch refs/heads/main "$m1" "$m0"
geval "geen gebeurtenis" "" "" refs/heads/main "$m1" "$m0"
geval "push naar een andere tak" "" push refs/heads/bij "$m1" "$m0"
geval "push van een tag die main heet" "" push refs/tags/main "$m1" "$m0"
if [ -s "$werk/gh.log" ]; then
  echo "FOUT: de API is gevraagd terwijl de gebeurtenis al nee zei"; fouten=$((fouten + 1))
else
  echo "ok: zonder push naar main wordt de API niet gevraagd"
fi

echo "== De commit is niet de merge van een bijgewerkte pull request: niets"
standaard
runs "$(run 7 "$pr_achter")"
geval "de pull request liep achter: andere inhoud dan de PR-head" "" push refs/heads/main "$m2" "$m1"
runs "$(run 7 "$pr_toeval")"
geval "dezelfde inhoud, maar main is geen voorouder van de PR-head" "" push refs/heads/main "$m4" "$m3"
runs "$(run 7 "$pr_bijgewerkt")"
geval "de pull request was bij, maar de merge heeft een extra wijziging" "" push refs/heads/main "$m7" "$m6"
runs "$(run 7 "$m4")"
geval "squash: één ouder" "" push refs/heads/main "$m5" "$m4"
geval "octopus: drie ouders" "" push refs/heads/main "$m6" "$m5"
standaard
geval "de push bevat meer dan deze ene commit (VOOR is niet de eerste ouder)" "" push refs/heads/main "$m1" "$pr"
geval "VOOR is de commit zelf" "" push refs/heads/main "$m1" "$m1"
geval "VOOR allemaal nullen (een nieuwe tak)" "" push refs/heads/main "$m1" 0000000000000000000000000000000000000000
geval "SHA leeg" "" push refs/heads/main "" "$m0"
geval "VOOR leeg" "" push refs/heads/main "$m1" ""
geval "SHA ingekort" "" push refs/heads/main "${m1:0:12}" "$m0"
geval "SHA is een taknaam" "" push refs/heads/main main "$m0"
geval "SHA staat niet in de repository" "" push refs/heads/main 0123456789abcdef0123456789abcdef01234567 "$m0"
geval "SHA is een optie van git" "" push refs/heads/main "--output=$werk/geschreven" "$m0"
if [ -e "$werk/geschreven" ]; then
  echo "FOUT: een SHA die een optie is, is aan git doorgegeven"; fouten=$((fouten + 1))
else
  echo "ok: een SHA die een optie is, bereikt git niet"
fi
echt="$repo"; repo="$werk/geen-repo"; mkdir -p "$repo"
main "CONTROLE_ROOT is geen repository" ""
repo="$echt"
REPO="" main "GITHUB_REPOSITORY leeg" ""
REPO="eigenaar/naam/../x" main "GITHUB_REPOSITORY is geen eigenaar/naam" ""

echo "== De run van de pull request telt niet: niets"
standaard
runs
main "geen enkele run op de PR-head" ""
runs "$(run 7 "$pr" .github/workflows/anders.yml)"
main "een andere workflow met dezelfde jobnamen" ""
runs "$(run 7 "$pr" .github/workflows/ci.yml push)"
main "een run op een push, niet op een pull request" ""
runs "$(run 7 "$pr_achter")"
main "een run op een andere commit dan de PR-head" ""
standaard
printf '{"total_count":2,"workflow_runs":[%s]}\n' "$(run 7 "$pr")" >"$api/runs.json"
main "de API gaf niet alle runs (meer dan één pagina)" ""

echo "== De API antwoordt niet of onzin: niets, ook niet half"
standaard
KAPOT=ja main "gh faalt" ""
standaard
echo 'geen json' >"$api/runs.json"
main "de runs zijn geen JSON" ""
echo '{"total_count":1}' >"$api/runs.json"
main "de runs hebben geen lijst" ""
standaard
runs "$(run 7 "$pr")" "$(run 8 "$pr")"
main "de jobs van één van twee runs zijn niet op te halen" ""
standaard
echo '{"total_count":8}' >"$api/jobs-7.json"
main "de jobs hebben geen lijst" ""
standaard
printf '{"total_count":9,"jobs":[%s]}\n' "$(job controles success 2026-12-09T11:50:00Z)" >"$api/jobs-7.json"
main "de API gaf niet alle jobs (meer dan één pagina)" ""

echo "== Per job: alleen een echte, verse, geslaagde uitslag"
standaard
jobs 7 "$(job controles success 2026-12-09T11:50:00Z)" "$(job cluster skipped 2026-12-09T11:40:00Z)" \
  "$(job omgeving failure 2026-12-09T11:50:00Z)" "$(job images cancelled 2026-12-09T11:50:00Z)" \
  "$(job sast null null in_progress)" "$(job geheimen timed_out 2026-12-09T11:50:00Z)" \
  "$(job kwetsbaarheden neutral 2026-12-09T11:50:00Z)"
main "overgeslagen, mislukt, afgebroken, bezig, time-out en neutraal tellen niet" "controles"
standaard
jobs 7 "$(job omgeving success 2026-12-08T12:00:01Z)" "$(job controles success 2026-12-08T12:00:00Z)" \
  "$(job sast success 2026-12-08T11:59:59Z)" "$(job images success 2026-12-01T12:00:00Z)"
main "ouder dan 24 uur telt niet; precies 24 uur ook niet" "omgeving"
standaard
jobs 7 "$(job omgeving success 2026-12-09T12:00:01Z)" "$(job controles success 2026-12-09T12:00:00Z)"
main "een uitslag uit de toekomst telt niet" "controles"
standaard
jobs 7 "$(job omgeving success geen-tijd)" "$(job controles success null)" "$(job sast success 2026-12-09T11:50:00Z)"
main "een uitslag zonder leesbare eindtijd telt niet" "sast"

echo "== Meer dan één uitslag voor dezelfde job: de laatste telt"
standaard
runs "$(run 7 "$pr")" "$(run 8 "$pr")"
allemaal_groen 7 2026-12-09T11:30:00Z
jobs 8 "$(job omgeving failure 2026-12-09T11:50:00Z)" "$(job controles success 2026-12-09T11:50:00Z)"
main "eerst groen, in een latere run mislukt: omgeving draait" "$ZONDER_OMGEVING wijzigingen"
allemaal_groen 8 2026-12-09T11:50:00Z
jobs 7 "$(job omgeving failure 2026-12-09T11:30:00Z)" "$(job controles success 2026-12-09T11:30:00Z)"
main "eerst mislukt, in een latere run groen" "$ALLES wijzigingen"
standaard
jobs 7 "$(job omgeving failure 2026-12-09T11:30:00Z)" "$(job omgeving success 2026-12-09T11:50:00Z)" \
  "$(job controles success 2026-12-09T11:30:00Z)" "$(job controles failure 2026-12-09T11:50:00Z)"
main "twee pogingen in één run: de laatste poging telt" "omgeving"
standaard
runs "$(run 7 "$pr")" "$(run 8 "$pr")"
allemaal_groen 7 2026-12-09T11:30:00Z
jobs 8 "$(job omgeving cancelled 2026-12-09T11:50:00Z)" "$(job cluster skipped 2026-12-09T11:50:00Z)"
main "later afgebroken of overgeslagen verandert een eerdere groene uitslag niet" "$ALLES wijzigingen"
jobs 8 "$(job omgeving null null in_progress)" "$(job controles null null queued)"
main "een job die nog loopt of wacht: die job draait" "cluster geheimen images kwetsbaarheden sast wijzigingen"
standaard
runs "$(run 7 "$pr")" "$(run 8 "$pr" .github/workflows/anders.yml)"
jobs 7 "$(job controles success 2026-12-09T11:50:00Z)"
jobs 8 "$(job omgeving success 2026-12-09T11:50:00Z)"
main "een groene job uit een andere workflow telt niet mee" "controles"

echo "== De exitcode: nul als het script een antwoord heeft, ook als dat 'niets' is"
standaard
draai push refs/heads/main "$m1" "$m0"
if [ "$status" -eq 0 ]; then echo "ok: exitcode 0 bij een antwoord"; else echo "FOUT: exitcode $status bij een antwoord"; fouten=$((fouten + 1)); fi

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van al-groen.mjs faalden."
  exit 1
fi
echo "Alle gevallen van al-groen.mjs goed."
