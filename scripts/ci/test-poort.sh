#!/bin/bash
# Test scripts/ci/poort.mjs: mogen de zware jobs op deze pull request overslaan omdat hij nu toch niet gemerged kan
# worden (een draft, of achter op main; ADR-0021, aanvulling 2026-12-09, de poort)? Met een nep-`gh` die de antwoorden
# van de API uit bestanden geeft. Getoetst wordt vooral wat het script moet weigeren (LES-0007): een job die ten
# onrechte overslaat, telt als geslaagd (LES-0003). Bij elke twijfel is het antwoord `open`. Vereist bash en node.
set -euo pipefail
cd "$(dirname "$0")/../.."
script="$PWD/scripts/ci/poort.mjs"
fouten=0

werk=$(mktemp -d)
trap 'rm -rf "$werk"' EXIT
api="$werk/api"
mkdir -p "$api" "$werk/bin"

# De nep-gh: `gh api -X GET <pad>` geeft het bestand dat bij het pad hoort. Een onbekend pad, een pad waarvoor geen
# bestand klaarstaat of NEP_GH_KAPOT (een deel van het pad) faalt, zoals een API die niet antwoordt. Elk pad komt in
# het logboek.
cat >"$werk/bin/gh" <<'NEP'
#!/bin/bash
pad="${*: -1}"
echo "$pad" >>"$NEP_GH_LOG"
if [ -n "${NEP_GH_KAPOT:-}" ] && [[ "$pad" == *"$NEP_GH_KAPOT"* ]]; then exit 1; fi
case "$pad" in
  repos/eigenaar/naam/pulls/7) bestand="$NEP_GH_MAP/pull.json" ;;
  "repos/eigenaar/naam/compare/main...$NEP_HEAD?per_page=1") bestand="$NEP_GH_MAP/vergelijk.json" ;;
  *) exit 1 ;;
esac
[ -f "$bestand" ] || exit 1
cat "$bestand"
NEP
chmod +x "$werk/bin/gh"

kop=0123456789abcdef0123456789abcdef01234567
ander=fedcba9876543210fedcba9876543210fedcba98

# Het antwoord van de API op de pull request. Elk argument is een stuk JSON; `labels` een lijst namen.
pull() { # draft, [labels], [basis], [head], [state], [nummer]
  local labels="" naam
  for naam in ${2:-}; do labels+="${labels:+,}{\"name\":\"$naam\"}"; done
  printf '{"number":%s,"state":"%s","draft":%s,"head":{"sha":"%s"},"base":{"ref":"%s"},"labels":[%s]}\n' \
    "${6:-7}" "${5:-open}" "$1" "${4:-$kop}" "${3:-main}" "$labels" >"$api/pull.json"
}
# Het antwoord van de API op de vergelijking van main met de head.
vergelijk() { # behind_by (JSON), status
  printf '{"status":"%s","ahead_by":2,"behind_by":%s,"total_commits":2}\n' "$2" "$1" >"$api/vergelijk.json"
}

# Draait het script; zet `uit` (stdout), `status` en `werk/reden` (stderr).
draai() {
  : >"$werk/gh.log"
  status=0
  uit=$(
    PATH="$werk/bin:$PATH" NEP_GH_MAP="$api" NEP_GH_LOG="$werk/gh.log" NEP_GH_KAPOT="${KAPOT:-}" NEP_HEAD="$kop" \
      GITHUB_REPOSITORY="${REPO-eigenaar/naam}" GEBEURTENIS="${GEBEURTENIS-pull_request}" PR="${PR-7}" HEAD="${HEAD-$kop}" \
      node "$script" 2>"$werk/reden"
  ) || status=$?
}
geval() { # omschrijving, verwacht (open of dicht)
  draai
  if [ "$status" -ne 0 ]; then
    echo "FOUT: $1: exitcode $status, verwacht 0 ($(tail -1 "$werk/reden"))"; fouten=$((fouten + 1))
  elif [ "$uit" != "$2" ]; then
    echo "FOUT: $1: \"$uit\", verwacht \"$2\" ($(tail -1 "$werk/reden"))"; fouten=$((fouten + 1))
  else
    echo "ok: $1: $uit ($(tail -1 "$werk/reden"))"
  fi
}
gevraagd() { # omschrijving, deel van een pad, ja of nee: is dat pad aan de API gevraagd?
  local was=nee
  ! grep -q -- "$2" "$werk/gh.log" || was=ja
  if [ "$was" = "$3" ]; then
    echo "ok: $1"
  else
    echo "FOUT: $1 (gevraagd: $was, verwacht: $3)"; sed 's/^/    /' "$werk/gh.log"; fouten=$((fouten + 1))
  fi
}
schoon() { rm -f "$api"/*.json; }

echo "== Open: de pull request kan gemerged worden"
schoon; pull false; vergelijk 0 ahead
geval "geen draft en bij met main" open
gevraagd "de vergelijking is gevraagd voor de head, met main" "compare/main...$kop" ja
schoon; pull false; vergelijk 0 identical
geval "geen draft, gelijk aan main" open

echo "== Dicht: een draft"
schoon; pull true; vergelijk 0 ahead
geval "een draft die bij is met main" dicht
gevraagd "voor een draft is de vergelijking niet nodig" compare nee
schoon; pull true; vergelijk 3 diverged
geval "een draft die achterloopt" dicht
schoon; pull true "cluster dependencies"
geval "een draft met andere labels" dicht
schoon; pull true "" release
geval "een draft naar een andere tak dan main" dicht

echo "== Dicht: achter op main"
schoon; pull false; vergelijk 1 diverged
geval "geen draft, één commit achter" dicht
schoon; pull false; vergelijk 55 diverged
geval "geen draft, 55 commits achter" dicht
if grep -q '55 commits achter op main' "$werk/reden"; then
  echo "ok: de reden noemt het aantal commits"
else
  echo "FOUT: de reden noemt het aantal commits niet"; sed 's/^/    /' "$werk/reden"; fouten=$((fouten + 1))
fi
schoon; pull false; vergelijk 4 behind
geval "geen draft, alleen achter (geen eigen commits meer)" dicht
schoon; pull false "cluster volle-runs volle_run VOLLE-RUN"; vergelijk 2 diverged
geval "achter, met labels die op volle-run lijken" dicht

echo "== Het label volle-run: open, ook als draft of achter op main"
schoon; pull true volle-run
geval "een draft met het label volle-run" open
gevraagd "met het label is de vergelijking niet nodig" compare nee
schoon; pull false "dependencies volle-run cluster"; vergelijk 9 diverged
geval "achter op main, met het label volle-run tussen andere" open

echo "== Een andere basis dan main: alleen de draft telt (strict geldt voor main)"
schoon; pull false "" release; vergelijk 5 diverged
geval "geen draft, naar een andere tak" open
gevraagd "voor een andere basis is de vergelijking niet gevraagd" compare nee

echo "== Bij twijfel open: de invoer"
schoon; pull true
GEBEURTENIS=push geval "een andere gebeurtenis" open
gevraagd "bij een andere gebeurtenis is de API niet gevraagd" repos nee
GEBEURTENIS='' geval "geen gebeurtenis" open
PR='' geval "geen nummer" open
gevraagd "zonder nummer is de API niet gevraagd" repos nee
PR=7a geval "een nummer met een letter" open
PR=-7 geval "een nummer dat een optie lijkt" open
PR=7/../8 geval "een nummer met een pad" open
PR=0 geval "nummer nul" open
HEAD='' geval "geen head" open
HEAD=main geval "een taknaam als head" open
HEAD="${kop:0:12}" geval "een ingekorte SHA als head" open
gevraagd "zonder volledige SHA is de API niet gevraagd" repos nee
REPO='' geval "geen GITHUB_REPOSITORY" open
REPO='eigenaar/naam/../x' geval "een GITHUB_REPOSITORY met een pad" open
gevraagd "met een vreemde GITHUB_REPOSITORY is de API niet gevraagd" repos nee

echo "== Bij twijfel open: de API over de pull request"
schoon; pull true
KAPOT=pulls geval "de API antwoordt niet op de pull request" open
schoon
geval "geen antwoord klaar (gh faalt)" open
echo "geen json" >"$api/pull.json"
geval "het antwoord is geen JSON" open
echo null >"$api/pull.json"
geval "het antwoord is null" open
echo '[]' >"$api/pull.json"
geval "het antwoord is een lijst" open
schoon; pull true "" main "$kop" open 8
geval "het antwoord gaat over een andere pull request" open
schoon; pull true "" main "$kop" closed
geval "de pull request is gesloten" open
schoon; pull true "" main "$ander"
geval "de pull request staat intussen op een andere commit" open
schoon; pull '"true"'
geval "draft is een tekst, geen boolean" open
schoon; pull null
geval "draft is null" open
schoon; pull 1
geval "draft is een getal" open
schoon; echo "{\"number\":7,\"state\":\"open\",\"head\":{\"sha\":\"$kop\"},\"base\":{\"ref\":\"main\"},\"labels\":[]}" >"$api/pull.json"
geval "draft ontbreekt" open
schoon; echo "{\"number\":7,\"state\":\"open\",\"draft\":true,\"head\":{\"sha\":\"$kop\"},\"base\":{\"ref\":\"main\"}}" >"$api/pull.json"
geval "de labels ontbreken (dan is het label volle-run niet uit te sluiten)" open
schoon; echo "{\"number\":7,\"state\":\"open\",\"draft\":true,\"head\":{\"sha\":\"$kop\"},\"base\":{\"ref\":\"main\"},\"labels\":\"volle-run\"}" >"$api/pull.json"
geval "de labels zijn geen lijst" open
schoon; echo "{\"number\":7,\"state\":\"open\",\"draft\":false,\"head\":{\"sha\":\"$kop\"},\"labels\":[]}" >"$api/pull.json"; vergelijk 3 diverged
geval "de basis ontbreekt" open

echo "== Bij twijfel open: de API over de vergelijking met main"
schoon; pull false; vergelijk 3 diverged
KAPOT=compare geval "de API antwoordt niet op de vergelijking" open
schoon; pull false
geval "geen vergelijking klaar (gh faalt)" open
echo "geen json" >"$api/vergelijk.json"
geval "de vergelijking is geen JSON" open
echo null >"$api/vergelijk.json"
geval "de vergelijking is null" open
echo '{"status":"diverged"}' >"$api/vergelijk.json"
geval "behind_by ontbreekt" open
vergelijk '"3"' diverged
geval "behind_by is een tekst" open
vergelijk -1 diverged
geval "behind_by is negatief" open
vergelijk 1.5 diverged
geval "behind_by is geen geheel getal" open
vergelijk null diverged
geval "behind_by is null" open
vergelijk 3 ahead
geval "achter volgens het getal, bij volgens de status" open
vergelijk 3 identical
geval "achter volgens het getal, gelijk volgens de status" open
vergelijk 3 onbekend
geval "achter, met een onbekende status" open
vergelijk 0 diverged
geval "bij volgens het getal, uiteen volgens de status" open
vergelijk 0 behind
geval "bij volgens het getal, achter volgens de status" open

echo "== De uitvoer: precies één woord"
schoon; pull true
draai
if [ "$uit" = dicht ] && [ "$(printf '%s\n' "$uit" | wc -l)" -eq 1 ]; then
  echo "ok: op stdout staat alleen het woord"
else
  echo "FOUT: op stdout staat \"$uit\""; fouten=$((fouten + 1))
fi

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van poort.mjs faalden."
  exit 1
fi
echo "Alle gevallen van poort.mjs goed."
