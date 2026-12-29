#!/bin/bash
# Test de controles uit pnpm controle op wat ze moeten weigeren (LES-0003: een groene controle
# bewijst alleen wat hij uitvoert). Per controle een kleine, synthetische map die goed is, en
# varianten met precies één fout. Elke controle krijgt die map via CONTROLE_ROOT; de echte
# repository wordt niet aangeraakt. Vereist node en kubectl.
set -euo pipefail
cd "$(dirname "$0")/../.."
repo=$(pwd)
command -v kubectl >/dev/null || { echo "FOUT: kubectl vereist" >&2; exit 1; }

tmp="${TMPDIR:-/tmp}"
werk=$(mktemp -d "${tmp%/}/controles.XXXXXX")
trap 'rm -rf "$werk"' EXIT
fouten=0
map=

nieuw() { map=$(mktemp -d "$werk/geval.XXXXXX"); } # een lege map voor het volgende geval
schrijf() { mkdir -p "$(dirname "$map/$1")"; cat >"$map/$1"; } # pad; inhoud op stdin
geval() { # omschrijving, verwacht (ok|fout), [tekst die in de melding moet staan], controle...
  local omschrijving="$1" verwacht="$2" melding="$3" uitkomst=fout uit
  shift 3
  if uit=$(cd "$repo" && CONTROLE_ROOT="$map" "$@" 2>&1); then uitkomst=ok; fi
  if [ "$uitkomst" != "$verwacht" ]; then
    echo "FOUT: $omschrijving: $uitkomst, verwacht $verwacht"; echo "$uit" | sed 's/^/    /'; fouten=$((fouten + 1))
  elif [ -n "$melding" ] && ! grep -qF -- "$melding" <<<"$uit"; then
    echo "FOUT: $omschrijving: melding mist \"$melding\""; echo "$uit" | sed 's/^/    /'; fouten=$((fouten + 1))
  else
    echo "ok: $omschrijving: $uitkomst"
  fi
}

echo "== Lockfile legt de pnpm uit packageManager vast (LES-0002)"
lockfile() { # versie in packageManager, versie in de lockfile (leeg: geen blok)
  nieuw
  echo "{\"packageManager\": \"pnpm@$1+sha512.abc\"}" | schrijf package.json
  if [ -n "$2" ]; then
    printf "lockfileVersion: '9.0'\n\npackageManagerDependencies:\n  pnpm:\n    specifier: %s\n    version: %s\n" "$2" "$2" | schrijf pnpm-lock.yaml
  else
    printf "lockfileVersion: '9.0'\n" | schrijf pnpm-lock.yaml
  fi
}
lockfile 12.11.2 12.11.2
geval "zelfde versie" ok "" bash scripts/ci/lockfile-pnpm-versie.sh
lockfile 12.11.2 12.10.0
geval "andere versie in de lockfile" fout "legt pnpm 12.11.2 niet vast" bash scripts/ci/lockfile-pnpm-versie.sh
lockfile 12.11.2 ""
geval "geen packageManagerDependencies (via de versiewissel)" fout "legt pnpm 12.11.2 niet vast" bash scripts/ci/lockfile-pnpm-versie.sh

echo "== Node in de distroless-images (ADR-0022, aanvulling 2026-12-05)"
# Synthetische releases: Node 24 met een beveiligingsrelease 24.2.1 op 2026-12-01, en Node 22 met een nieuwere.
releases() {
  nieuw
  schrijf releases.json <<'JSON'
[
  {"version": "v24.3.0", "date": "2026-12-03", "security": false},
  {"version": "v24.2.1", "date": "2026-12-01", "security": true},
  {"version": "v24.2.0", "date": "2026-11-20", "security": false},
  {"version": "v22.9.9", "date": "2026-12-01", "security": true}
]
JSON
}
node_versie() { # vandaag, image=versie ...
  local vandaag="$1"
  shift
  env NODE_RELEASES="$map/releases.json" CONTROLE_VANDAAG="$vandaag" node scripts/ci/controleer-node-versie.mjs "$@"
}
releases
geval "de beveiligingsrelease zit erin" ok "" node_versie 2026-12-20 api=v24.2.1 bff=v24.3.0
geval "een release zonder security mist, dat geeft niets" ok "" node_versie 2026-12-20 api=v24.2.1
geval "beveiligingsrelease mist, binnen 7 dagen: waarschuwing" ok "let op: api: Node v24.2.0 mist beveiligingsrelease v24.2.1" node_versie 2026-12-08 api=v24.2.0
geval "beveiligingsrelease mist, na 7 dagen" fout "api: Node v24.2.0 mist beveiligingsrelease v24.2.1 van 2026-12-01 (8 dagen geleden)" node_versie 2026-12-09 api=v24.2.0 bff=v24.2.1
geval "een nieuwere hoofdversie telt niet: Node 22 met de laatste fix van 22" ok "" node_versie 2026-12-20 api=v22.9.9
schrijf releases.json <<'JSON'
[
  {"version": "v24.3.1", "date": "2026-12-04", "security": true},
  {"version": "v24.2.1", "date": "2026-11-01", "security": true}
]
JSON
geval "twee missen: de oudste telt, een nieuwe release start de termijn niet opnieuw" fout "api: Node v24.2.0 mist beveiligingsrelease v24.2.1 van 2026-11-01 (en nog 1 nieuwere) (34 dagen geleden)" node_versie 2026-12-05 api=v24.2.0
geval "de oudste zit erin, de nieuwste mist nog binnen de termijn" ok "let op: api: Node v24.2.1 mist beveiligingsrelease v24.3.1" node_versie 2026-12-05 api=v24.2.1
releases
geval "geen versie" fout "bff: \"onbekend\" is geen versie van Node" node_versie 2026-12-20 bff=onbekend
schrijf releases.json <<<'niet te lezen'
geval "releases niet te lezen" fout "de releases van Node zijn niet te lezen" node_versie 2026-12-20 api=v24.2.1

echo "== Realm-exports (dreigingsmodel M1 en M2)"
# De controle toetst de inwoners in een realm tegen de tabel met testinwoners (plan-testgegevens-brp-v.md, stap B2).
# Hier een tabel met twee verzonnen inwoners en synthetische nummers die de elfproef niet halen.
tabel="export const TESTINWONERS = {
  proef: { gemeente: 'proef', bsn: '111111111' },
  elders: { gemeente: 'elders', bsn: '333333333' },
};"
realm() { # extra velden in JSON, extra client in JSON (of leeg)
  nieuw
  echo "{\"realm\": \"proef\", \"bruteForceProtected\": true, \"permanentLockout\": false,
    \"adminEventsEnabled\": true, \"adminEventsDetailsEnabled\": true, $1
    \"clients\": [{\"clientId\": \"werkplek\", \"directAccessGrantsEnabled\": false}${2:+, $2}]}" |
    schrijf infra/keycloak/realms/proef.json
  echo "$tabel" | schrijf apps/api/src/personen/adapters/testinwoners.ts
}
realm "" ""
geval "goede realm" ok "" node scripts/ci/controleer-realms.mjs
realm "" '{"clientId": "testclient"}'
geval "testclient in de export" fout "de testclient hoort niet in de realm-export" node scripts/ci/controleer-realms.mjs
realm "" '{"clientId": "ander", "directAccessGrantsEnabled": true}'
geval "client met de wachtwoordgrant" fout "staat de wachtwoordgrant toe" node scripts/ci/controleer-realms.mjs
realm '"bruteForceProtected": false,' ""
geval "brute-forcebescherming uit" fout "bruteForceProtected staat niet aan" node scripts/ci/controleer-realms.mjs
realm '"permanentLockout": true,' ""
geval "permanent blokkeren" fout "permanentLockout hoort uit te staan" node scripts/ci/controleer-realms.mjs
realm '"adminEventsEnabled": false,' ""
geval "beheergebeurtenissen niet bewaard" fout "bewaart niet wie een account of rol wijzigde" node scripts/ci/controleer-realms.mjs
realm '"adminEventsDetailsEnabled": false,' ""
geval "beheergebeurtenissen zonder de rol" fout "bewaart niet welke rol iemand kreeg" node scripts/ci/controleer-realms.mjs
nieuw
echo '{"realm": "proef", "bruteForceProtected": true}' | schrijf infra/keycloak/realms/proef.json
echo "$tabel" | schrijf apps/api/src/personen/adapters/testinwoners.ts
geval "geen instelling voor beheergebeurtenissen" fout "bewaart niet wie een account of rol wijzigde" node scripts/ci/controleer-realms.mjs
inwoner() { # rollen, BSN's, [gebruikersnaam]
  realm "\"users\": [{\"username\": \"${3:-proef}\", \"realmRoles\": $1, \"attributes\": {\"bsn\": $2}}]," ""
}
inwoner '["inwoner"]' '["111111111"]'
geval "inwoner uit de tabel, met het eigen nummer" ok "" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner", "consulent"]' '["111111111"]'
geval "inwoner en medewerker" fout "is inwoner en medewerker" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder"]}],' ""
geval "beheerder zonder andere rol" ok "" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder", "teamleider"]}],' ""
geval "beheerder en teamleider" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder", "goedkeurder"]}],' ""
geval "beheerder en goedkeurder" ok "" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["goedkeurder"]}],' ""
geval "goedkeurder zonder andere rol" ok "" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["goedkeurder", "besluitvormer"]}],' ""
geval "goedkeurder en besluitvormer" fout "proef is goedkeurder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner", "goedkeurder"]' '["111111111"]'
geval "goedkeurder en inwoner" fout "proef is goedkeurder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder", "besluitvormer"]}],' ""
geval "beheerder en besluitvormer" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder", "toetser"]}],' ""
geval "beheerder en toetser" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["teamleider", "toetser", "besluitvormer"]}],' ""
geval "teamleider, toetser en besluitvormer" ok "" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner", "besluitvormer"]' '["111111111"]'
geval "inwoner en besluitvormer" fout "is inwoner en medewerker" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner", "toetser"]' '["111111111"]'
geval "inwoner en toetser" fout "is inwoner en medewerker" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner", "jeugdconsulent"]' '["111111111"]'
geval "inwoner en jeugdconsulent" fout "is inwoner en medewerker" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["beheerder", "jeugdteamleider"]}],' ""
geval "beheerder en jeugdteamleider" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
realm '"users": [{"username": "proef", "realmRoles": ["consulent", "jeugdconsulent"]}],' ""
geval "consulent en jeugdconsulent" ok "" node scripts/ci/controleer-realms.mjs
for rol in inkomensconsulent inkomensteamleider inkomensbesluitvormer uitkeringsadministrateur; do
  inwoner "[\"inwoner\", \"$rol\"]" '["111111111"]'
  geval "inwoner en $rol" fout "is inwoner en medewerker" node scripts/ci/controleer-realms.mjs
  realm "\"users\": [{\"username\": \"proef\", \"realmRoles\": [\"beheerder\", \"$rol\"]}]," ""
  geval "beheerder en $rol" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
done
inwoner '["inwoner", "beheerder"]' '["111111111"]'
geval "beheerder en inwoner" fout "proef is beheerder en heeft een andere rol" node scripts/ci/controleer-realms.mjs
inwoner '["consulent"]' '["111111111"]'
geval "BSN bij een medewerker" fout "heeft een BSN maar is geen inwoner" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '[]'
geval "inwoner zonder BSN" fout "heeft niet precies één BSN" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '["222222222"]'
geval "een nummer dat niet in de tabel staat" fout "heeft een ander nummer dan in de tabel" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '["333333333"]'
geval "het nummer van een andere testinwoner" fout "heeft een ander nummer dan in de tabel" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '["111111111"]' onbekend
geval "inwoner die niet in de tabel staat" fout "staat niet in de tabel met testinwoners" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '["333333333"]' elders
geval "testinwoner van een andere gemeente" fout "hoort volgens de tabel bij een andere gemeente" node scripts/ci/controleer-realms.mjs
inwoner '["inwoner"]' '["111111111"]'
rm "$map/apps/api/src/personen/adapters/testinwoners.ts"
geval "geen tabel met testinwoners" fout "de tabel met testinwoners is niet te lezen" node scripts/ci/controleer-realms.mjs
bsnmapper='"protocolMappers": [{"name": "x", "config": {"user.attribute": "bsn", "claim.name": "bsn"}}]'
realm "" "{\"clientId\": \"portaal\", $bsnmapper}"
geval "BSN-mapper in de client portaal" ok "" node scripts/ci/controleer-realms.mjs
realm "" "{\"clientId\": \"werkplek2\", $bsnmapper}"
geval "BSN-mapper in een andere client" fout "client werkplek2 zet het BSN in een token" node scripts/ci/controleer-realms.mjs
realm '"clientScopes": [{"name": "profiel", "protocolMappers": [{"name": "x", "config": {"claim.name": "BSN"}}]}],' ""
geval "BSN-mapper in een clientscope" fout "clientscope profiel zet het BSN in een token" node scripts/ci/controleer-realms.mjs

echo "== Images in infra/k8s gelijk aan compose (ADR-0021, ADR-0023)"
images() { # image in infra/compose, image in infra/kind/x, image in base, image in een overlay
  nieuw
  printf 'services:\n  db:\n    image: %s\n' "$1" | schrijf infra/compose/docker-compose.yml
  printf 'services:\n  door:\n    image: %s\n' "$2" | schrijf infra/kind/x/compose.yml
  printf 'spec:\n  containers:\n    - image: %s\n' "$3" | schrijf infra/k8s/base/basis/db.yaml
  printf 'patch:\n  value:\n    image: %s\n' "$4" | schrijf infra/k8s/overlays/lokaal/x/kustomization.yaml
}
pg=postgres:18.6@sha256:aaaa
socat=alpine/socat:1.8.1.1@sha256:bbbb
images "$pg" "$socat" "$pg" "$socat"
geval "gelijk" ok "" node scripts/ci/controleer-k8s-images.mjs
images "$pg" "$socat" postgres:18.5@sha256:cccc "$socat"
geval "base op een andere versie" fout "wijkt af van infra/compose/docker-compose.yml" node scripts/ci/controleer-k8s-images.mjs
images "$pg" "$socat" "$pg" alpine/socat:1.8.0.3@sha256:dddd
geval "overlay op een andere versie dan infra/kind" fout "wijkt af van infra/kind/x/compose.yml" node scripts/ci/controleer-k8s-images.mjs
images "$pg" "$pg" "$pg" "$socat"
nieuw
printf 'services:\n  a:\n    image: %s\n' "$pg" | schrijf infra/compose/docker-compose.yml
printf 'services:\n  b:\n    image: %s\n' postgres:18.5@sha256:cccc | schrijf infra/kind/x/compose.yml
printf 'spec:\n  containers:\n    - image: %s\n' "$pg" | schrijf infra/k8s/base/db.yaml
geval "twee compose-bestanden met een andere versie" fout "wijkt af van infra/compose/docker-compose.yml" node scripts/ci/controleer-k8s-images.mjs

echo "== Dependabot werkt een image in compose en infra/k8s samen bij (LES-0013)"
dependabot() { # items onder updates (met \n), groepen bovenaan (met \n, of leeg)
  nieuw
  printf 'services:\n  db:\n    image: %s\n' "$pg" | schrijf infra/compose/docker-compose.yml
  printf 'services:\n  door:\n    image: %s\n' "$socat" | schrijf infra/kind/sigstore/compose.yml
  printf 'apiVersion: apps/v1\nkind: Deployment\nspec:\n  containers:\n    - image: %s\n' "$pg" | schrijf infra/k8s/base/basis/db.yaml
  printf 'patches:\n  - patch: |-\n      - value:\n          image: %s\n' "$socat" | schrijf infra/k8s/overlays/lokaal/beleid/kustomization.yaml
  printf "version: 2\n${2:+multi-ecosystem-groups:\\n$2}updates:\n$1" | schrijf .github/dependabot.yml
}
groep='  anderen:\n    schedule:\n      interval: weekly\n'
item() { # ecosysteem, map, groep (of leeg), patterns (of leeg)
  printf '  - package-ecosystem: %s\\n    directories:\\n      - %s\\n' "$1" "$2"
  if [ -n "$3" ]; then printf '    multi-ecosystem-group: %s\\n' "$3"; fi
  if [ -n "$4" ]; then printf '    patterns: [%s]\\n' "$4"; fi
}
compose_in=$(item docker-compose /infra/compose anderen "'*'")
k8s_in=$(item docker '/infra/k8s/base/*' anderen "'*'")
dependabot "$compose_in$k8s_in" "$groep"
geval "compose en k8s in één groep" ok "met de hand: infra/k8s/overlays/lokaal/beleid/kustomization.yaml" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$(item docker-compose /infra/compose "" "")" ""
geval "alleen compose (de opzet van voor LES-0013)" fout "niet bij in dezelfde multi-ecosystem-group" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$compose_in$(item docker /infra/k8s/base/basis ander "'*'")" "$groep  ander:\n    schedule:\n      interval: weekly\n"
geval "k8s in een andere groep" fout "infra/k8s/base/basis/db.yaml: postgres staat ook in infra/compose" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$compose_in$(item docker /infra/k8s/base anderen "'*'")" "$groep"
geval "k8s-map niet gedekt" fout "werkt /infra/k8s/base/basis (docker)" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$(item docker-compose /infra/compose anderen "")$k8s_in" "$groep"
geval "groep zonder patterns" fout "patterns ontbreekt" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$compose_in$k8s_in" ""
geval "groep niet bovenaan" fout "multi-ecosystem-group anderen staat niet bovenaan" node scripts/ci/controleer-dependabot-images.mjs
dependabot "$compose_in$k8s_in" "$groep"
printf 'patches: []\n' | schrijf infra/k8s/overlays/lokaal/beleid/kustomization.yaml
geval "met de hand zonder image uit compose" fout "heeft geen image uit compose meer" node scripts/ci/controleer-dependabot-images.mjs

echo "== Images van anderen uit infra/k8s/base/basis (ADR-0022)"
anderen() { # image in basis/db.yaml, image in basis/tweede.yaml (of leeg)
  nieuw
  printf 'spec:\n  containers:\n    - image: %s\n' "$1" | schrijf infra/k8s/base/basis/db.yaml
  if [ -n "$2" ]; then printf 'spec:\n  containers:\n    - name: b\n      image: %s\n' "$2" | schrijf infra/k8s/base/basis/tweede.yaml; fi
  # Gereedschap voor het lokale cluster, buiten base/basis: hoort niet in de lijst.
  printf 'spec:\n  containers:\n    - image: %s\n' "$socat" | schrijf infra/k8s/overlays/lokaal/x/pod.yaml
}
anderen "$pg" "$pg"
geval "zelfde image twee keer, de overlay niet" ok "ok: 1 image(s) van anderen" node scripts/ci/images-van-anderen.mjs lijst
anderen "$pg" quay.io/keycloak/keycloak:26.8.2
geval "image zonder digest" fout "quay.io/keycloak/keycloak:26.8.2: zonder digest" node scripts/ci/images-van-anderen.mjs lijst
anderen "$pg" postgres:18.5@sha256:cccc
geval "twee versies van hetzelfde image" fout "twee versies van postgres" node scripts/ci/images-van-anderen.mjs lijst
nieuw
printf 'kind: Namespace\n' | schrijf infra/k8s/base/basis/namespace.yaml
geval "geen images in base/basis" fout "geen images gevonden in infra/k8s/base/basis" node scripts/ci/images-van-anderen.mjs lijst

echo "== Uitzonderingen voor de images van anderen: reden en einddatum (ADR-0022)"
trivy() { # versie van het image, nagekeken versie (leeg: geen regel)
  printf "${2:+# nagekeken: $2\\n}services:\n  trivy:\n    image: aquasec/trivy:$1@sha256:aaaa\n" | schrijf scripts/ci/trivy/compose.yml
}
uitzondering() { # inhoud, met \n
  nieuw
  trivy 0.77.0 0.77.0
  printf '%b' "$1" | schrijf scripts/ci/trivy/uitzonderingen-images.yaml
}
controle_uitz=(node scripts/ci/controleer-uitzonderingen-images.mjs)
kop='# proef\nvulnerabilities:\n  - id: CVE-2026-0001\n    purls:\n      - pkg:deb/debian/libproef\n'
reden='    statement: >-\n      Nog geen fix; de functie wordt niet gebruikt. Akkoord 2026-11-12.\n'
# Datums vanaf vandaag (UTC), zoals de controle rekent; node, want date -d kent macOS niet.
over() { node -e 'console.log(new Date(Date.now() + Number(process.argv[1]) * 864e5).toISOString().slice(0, 10))' "$1"; }
d14=$(over 14); d15=$(over 15); d30=$(over 30); d31=$(over 31)
eigen='vulnerabilities:\n  # Eigen images: api en bff\n  - id: CVE-2026-0001\n    purls:\n      - pkg:deb/debian/libproef\n'
uitzondering 'vulnerabilities: []\n'
geval "lege lijst" ok "" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: $d30\n"
geval "met reden en einddatum, 30 dagen" ok "" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: $d31\n"
geval "31 dagen na vandaag" fout "CVE-2026-0001: einddatum $d31 ligt verder dan 30 dagen na vandaag" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: 2099-12-31\n"
geval "einddatum ver weg" fout "einddatum 2099-12-31 ligt verder dan 30 dagen na vandaag" "${controle_uitz[@]}"
uitzondering "${eigen}${reden}    expired_at: $d14\n"
geval "eigen image, 14 dagen" ok "" "${controle_uitz[@]}"
uitzondering "${eigen}${reden}    expired_at: $d15\n"
geval "eigen image, 15 dagen" fout "CVE-2026-0001: einddatum $d15 ligt verder dan 14 dagen na vandaag (eigen image)" "${controle_uitz[@]}"
uitzondering "${eigen}${reden}    expired_at: $d14\n  # postgres:18.7\n  - id: CVE-2026-0003\n    purls:\n      - pkg:deb/debian/libproef\n${reden}    expired_at: $d30\n"
geval "na een nieuwe kop weer 30 dagen" ok "" "${controle_uitz[@]}"
uitzondering "${kop}    expired_at: $d30\n"
geval "zonder reden" fout "CVE-2026-0001: geen reden (statement)" "${controle_uitz[@]}"
uitzondering "${kop}    statement: >-\n    expired_at: $d30\n"
geval "lege reden" fout "CVE-2026-0001: geen reden (statement)" "${controle_uitz[@]}"
uitzondering "${kop}${reden}"
geval "zonder einddatum" fout "CVE-2026-0001: geen einddatum (expired_at)" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: 2020-01-01\n"
geval "verlopen" fout "CVE-2026-0001: verlopen op 2020-01-01" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: \"2099-12-31\"\n"
geval "einddatum tussen aanhalingstekens" fout "CVE-2026-0001: einddatum \"2099-12-31\" is geen datum (jjjj-mm-dd)" "${controle_uitz[@]}"
uitzondering "${kop}${reden}    expired_at: 2099-02-30\n"
geval "einddatum die niet bestaat" fout "CVE-2026-0001: einddatum 2099-02-30 is geen datum (jjjj-mm-dd)" "${controle_uitz[@]}"
uitzondering "vulnerabilities: []\nmisconfigurations:\n  - id: KSV-0114\n"
geval "andere soort dan vulnerabilities" fout "alleen vulnerabilities" "${controle_uitz[@]}"
uitzondering "vulnerabilities:\n  - statement: reden\n    id: CVE-2026-0001\n    expired_at: $d30\n"
geval "uitzondering die niet met id begint" fout "begint niet met id" "${controle_uitz[@]}"
nieuw
geval "geen bestand" fout "scripts/ci/trivy/uitzonderingen-images.yaml ontbreekt" "${controle_uitz[@]}"

echo "== Een nieuwe Trivy is nagekeken op de uitzonderingen (ADR-0022, aanvulling 2026-12-29)"
uitzondering 'vulnerabilities: []\n'
trivy 0.78.0 0.77.0
geval "Trivy opgehoogd, niet nagekeken" fout "Trivy 0.78.0 is niet nagekeken (nagekeken: 0.77.0)" "${controle_uitz[@]}"
trivy 0.77.0 ""
geval "geen regel nagekeken" fout "Trivy 0.77.0 is niet nagekeken (nagekeken: geen)" "${controle_uitz[@]}"
printf 'services: {}\n' | schrijf scripts/ci/trivy/compose.yml
geval "geen versie van Trivy" fout "geen image aquasec/trivy met een versie" "${controle_uitz[@]}"
rm "$map/scripts/ci/trivy/compose.yml"
geval "geen compose-bestand van Trivy" fout "scripts/ci/trivy/compose.yml ontbreekt" "${controle_uitz[@]}"

echo "== Uitslag van de scan van de images van anderen (ADR-0022)"
uitslag() { # Trivy-JSON voor postgres (of leeg: geen uitslag)
  nieuw
  printf 'spec:\n  containers:\n    - image: %s\n' "$pg" | schrijf infra/k8s/base/basis/db.yaml
  mkdir -p "$map/uitslag"
  if [ -n "$1" ]; then printf '%s' "$1" | schrijf uitslag/postgres.json; fi
}
kwetsbaarheid() { # ernst, versie met de fix (leeg: nog geen fix), [status]
  printf '{"Results":[{"Target":"proef","Vulnerabilities":[{"VulnerabilityID":"CVE-2026-0002","PkgName":"libproef","InstalledVersion":"1.0","FixedVersion":"%s","Severity":"%s"%s}]}]}' \
    "$2" "$1" "${3:+,\"Status\":\"$3\"}"
}
rapport_tonen() { # het rapport van de dagelijkse run, op stdout
  node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag" --uitvoer "$map/rapport.md" && cat "$map/rapport.md"
}
uitslag '{"Results":[{"Target":"proef"}]}'
geval "geen bevindingen" ok "" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid HIGH 1.1 fixed)"
geval "HIGH met een fix blokkeert" fout "$pg: CVE-2026-0002 (HIGH) in libproef 1.0, opgelost in 1.1" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid CRITICAL 1.1)"
geval "CRITICAL met een fix blokkeert" fout "CVE-2026-0002 (CRITICAL)" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid HIGH "" fixed)"
geval "HIGH met status fixed maar zonder versie blokkeert (bij twijfel)" fout "CVE-2026-0002 (HIGH)" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid HIGH "" affected)"
geval "HIGH zonder fix blokkeert niet op een pull request" ok "zonder fix, blokkeert niet: $pg: CVE-2026-0002 (HIGH)" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid HIGH "" affected)"
geval "HIGH zonder fix staat wel in het rapport" ok "| CVE-2026-0002 | HIGH | libproef | 1.0 | nee |" rapport_tonen
uitslag "$(kwetsbaarheid HIGH 1.1 fixed)"
geval "HIGH met een fix in het rapport" ok "| CVE-2026-0002 | HIGH | libproef | 1.0 | ja: 1.1 |" rapport_tonen
uitslag "$(kwetsbaarheid MEDIUM 1.1)"
geval "MEDIUM blokkeert niet" ok "" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"
uitslag "$(kwetsbaarheid HIGH 1.1)"
geval "HIGH met een rapport: niet blokkerend" ok "1 bevinding(en), waarvan 1 met een fix" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag" --uitvoer "$map/rapport.md"
uitslag ""
geval "uitslag van een image ontbreekt" fout "geen uitslag voor postgres" node scripts/ci/images-van-anderen.mjs rapport "$map/uitslag"

echo "== Moet de scan van de images van anderen draaien op een pull request (ADR-0022)"
nodig() { printf '%b' "$1" | bash scripts/ci/images-van-anderen-nodig.sh; } # gewijzigde paden, met \n
nodig_kort() { nodig "$1" 2>/dev/null; } # alleen het antwoord op stdout
geval "compose gewijzigd" ok "images-van-anderen-nodig: ja: infra/compose/docker-compose.yml" nodig 'apps/api/x.ts\ninfra/compose/docker-compose.yml\n'
geval "een manifest in base/basis" ok "images-van-anderen-nodig: ja: infra/k8s/base/basis/postgres/x.yaml" nodig 'infra/k8s/base/basis/postgres/x.yaml\n'
geval "de uitzonderingen" ok "ja: scripts/ci/trivy/uitzonderingen-images.yaml" nodig 'scripts/ci/trivy/uitzonderingen-images.yaml\n'
geval "de scan zelf" ok "ja: scripts/ci/images-van-anderen.sh" nodig 'scripts/ci/images-van-anderen.sh\n'
geval "de workflow" ok "ja: .github/workflows/images-van-anderen.yml" nodig '.github/workflows/images-van-anderen.yml\n'
geval "ci.yml, waar de scan op een pull request draait" ok "ja: .github/workflows/ci.yml" nodig '.github/workflows/ci.yml\n'
geval "een andere workflow" ok "images-van-anderen-nodig: nee" nodig '.github/workflows/ander.yml\n'
geval "de handtekening" ok "ja: scripts/ci/images-van-anderen-handtekening.sh" nodig 'scripts/ci/images-van-anderen-handtekening.sh\n'
geval "cosign uit cluster-tools.sh" ok "ja: scripts/ci/cluster-tools.sh" nodig 'scripts/ci/cluster-tools.sh\n'
geval "andere paden" ok "images-van-anderen-nodig: nee" nodig 'apps/api/x.ts\ninfra/k8s/base/platform/api.yaml\ninfra/compose/ander.yml\n'
geval "andere paden: precies nee op stdout" ok "nee" nodig_kort 'apps/api/x.ts\n'
geval "lege invoer: bij twijfel ja" ok "images-van-anderen-nodig: ja: geen enkel pad" nodig ''
geval "pad met ..: bij twijfel ja" ok "images-van-anderen-nodig: ja: geen gewoon pad" nodig 'apps/../infra/compose/docker-compose.yml\n'
geval "pad door git gequote: bij twijfel ja" ok "images-van-anderen-nodig: ja: geen gewoon pad" nodig '"apps/\\303\\251.ts"\n'

echo "== Issue van de dagelijkse scan: één open issue, geen dubbele (ADR-0022)"
# Een nep-gh die elke aanroep op stderr zet en antwoordt uit $CONTROLE_ROOT/nummer en /body. Een
# tweede issue naast een open issue is een fout.
issue() { # nummer van het open issue (of leeg), vingerafdruk in dat issue
  nieuw
  cat <<'EOF' | schrijf bin/gh
#!/bin/bash
echo "gh $*" >&2
case "$1 $2" in
  "issue list") cat "$CONTROLE_ROOT/nummer" 2>/dev/null || true ;;
  "issue view") cat "$CONTROLE_ROOT/body" ;;
  "issue create") if [ -s "$CONTROLE_ROOT/nummer" ]; then echo "FOUT: tweede issue" >&2; exit 1; fi ;;
esac
EOF
  chmod +x "$map/bin/gh"
  if [ -n "$1" ]; then echo "$1" >"$map/nummer"; fi
  printf 'oud rapport\n<!-- vingerafdruk: %s -->\n' "$2" >"$map/body"
}
issue_script() { # bevindingen, vingerafdruk in het nieuwe rapport
  env PATH="$map/bin:$PATH" BEVINDINGEN="$1" RAPPORT_TEKST="$(printf 'rapport\n<!-- vingerafdruk: %s -->' "$2")" \
    RUN_URL=https://example.org/run bash scripts/ci/issue-images-van-anderen.sh
}
issue "" ""
geval "bevinding zonder open issue: nieuw issue" ok "gh issue create" issue_script 1 aaaa
issue 7 aaaa
geval "zelfde bevindingen: niets nieuws" ok "issue #7 ongewijzigd" issue_script 1 aaaa
issue 7 aaaa
geval "andere bevindingen: issue bijwerken, niet een tweede" ok "gh issue edit 7" issue_script 2 bbbb
issue 7 aaaa
geval "geen bevindingen meer: melden in het issue" ok "geen HIGH of CRITICAL meer" issue_script 0 cccc
issue "" ""
geval "geen bevindingen, geen issue: niets" ok "geen bevindingen en geen open issue" issue_script 0 cccc

echo "== Pods zonder service links, gerenderd (LES-0004)"
pods() { # extra regel in de pod-spec
  nieuw
  printf 'resources:\n  - pod.yaml\n' | schrijf infra/k8s/overlays/lokaal/x/kustomization.yaml
  cat <<EOF | schrijf infra/k8s/overlays/lokaal/x/pod.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: proef
spec:
  selector:
    matchLabels: { app: proef }
  template:
    metadata:
      labels: { app: proef }
    spec:
      $1
      containers:
        - name: proef
          image: proef@sha256:eeee
EOF
}
pods "enableServiceLinks: false"
geval "met enableServiceLinks: false" ok "" node scripts/ci/controleer-k8s-pods.mjs
pods "automountServiceAccountToken: false"
geval "zonder enableServiceLinks" fout "Deployment proef zonder enableServiceLinks: false" node scripts/ci/controleer-k8s-pods.mjs
pods "enableServiceLinks: true"
geval "enableServiceLinks: true" fout "Deployment proef zonder enableServiceLinks: false" node scripts/ci/controleer-k8s-pods.mjs

echo "== curl met --retry heeft --max-time (LES-0005)"
# Geen pipe naar een functie die nieuw aanroept: die draait dan in een subshell. De opdracht staat
# in $c, anders vindt de controle zelf deze regels in dit script.
c=curl
curl_script() { nieuw; printf '%b' "$1" | schrijf scripts/proef.sh; } # inhoud, met \n
curl_script "$c -sSf --retry 3 --max-time 5 https://example.org\n"
geval "met --max-time" ok "" node scripts/ci/controleer-curl.mjs
curl_script "$c -sSf --retry 3 https://example.org\n"
geval "zonder --max-time" fout "curl met --retry zonder --max-time" node scripts/ci/controleer-curl.mjs
curl_script "$c -sSf \\\\\n  --retry 3 \\\\\n  https://example.org\n"
geval "zonder --max-time, over meer regels" fout "curl met --retry zonder --max-time" node scripts/ci/controleer-curl.mjs
curl_script "# $c --retry 3 https://example.org\n"
geval "alleen in een commentaar" ok "" node scripts/ci/controleer-curl.mjs

echo "== Dekking van de scenario's (ADR-0016)"
scenarios() { # scenario's in de feature, UITGEVOERD, UITGESTELD, ALLEEN_VIA_DE_API, [IN_HET_CLUSTER] (als TypeScript)
  # Zonder vijfde argument staat het scenario `een` in de selectie voor het cluster.
  local in_het_cluster="['een']"
  [ $# -lt 5 ] || in_het_cluster="$5"
  nieuw
  { echo "Functionaliteit: proef"; for s in $1; do echo "  Scenario: $s"; done; } | schrijf tests/specificaties/proef.feature
  printf 'export const UITGEVOERD = %s;\nexport const UITGESTELD = %s;\nexport const ALLEEN_VIA_DE_API = %s;\nexport const IN_HET_CLUSTER = %s;\n' \
    "$2" "$3" "$4" "$in_het_cluster" | schrijf tests/scenarios.ts
}
scenarios "een twee" "['een']" "{ twee: 'wacht op het scherm' }" "{}"
geval "uitgevoerd en uitgesteld met reden" ok "" node tests/controleer-scenarios.ts
scenarios "een twee" "['een']" "{}" "{}"
geval "scenario in geen van de lijsten" fout 'scenario staat niet in scenarios.ts: "twee"' node tests/controleer-scenarios.ts
scenarios "een twee" "['een']" "{ twee: ' ' }" "{}"
geval "uitgesteld zonder reden" fout 'uitgesteld scenario zonder reden: "twee"' node tests/controleer-scenarios.ts
scenarios "een" "['een', 'drie']" "{}" "{}"
geval "lijst noemt een scenario dat niet bestaat" fout 'scenarios.ts noemt een scenario dat niet bestaat: "drie"' node tests/controleer-scenarios.ts
scenarios "een twee" "['een']" "{ twee: 'later' }" "{ twee: 'alleen API' }"
geval "alleen via de API, maar niet uitgevoerd" fout 'scenario alleen via de API staat niet bij uitgevoerd: "twee"' node tests/controleer-scenarios.ts
# De selectie voor het cluster (ADR-0021, aanvulling 2026-12-12).
scenarios "een twee drie" "['een', 'twee', 'drie']" "{}" "{ drie: 'alleen API' }" "['een', 'twee']"
geval "twee van de specificatie in het cluster" ok "" node tests/controleer-scenarios.ts
scenarios "een" "['een']" "{}" "{ een: 'alleen API' }" "[]"
geval "een specificatie zonder scenario via de browser hoeft niet in het cluster" ok "" node tests/controleer-scenarios.ts
scenarios "een twee" "['een', 'twee']" "{}" "{}" "[]"
geval "specificatie zonder scenario in het cluster" fout 'proef.feature heeft geen scenario in IN_HET_CLUSTER' node tests/controleer-scenarios.ts
scenarios "een twee drie" "['een', 'twee', 'drie']" "{}" "{}" "['een', 'twee', 'drie']"
geval "meer dan twee van een specificatie in het cluster" fout "proef.feature heeft 3 scenario's in IN_HET_CLUSTER, hoogstens 2" node tests/controleer-scenarios.ts
scenarios "een twee" "['een', 'twee']" "{}" "{ twee: 'alleen API' }" "['een', 'twee']"
geval "in het cluster, maar alleen via de API" fout 'scenario in IN_HET_CLUSTER loopt alleen via de API en draait dus nooit in het cluster: "twee"' node tests/controleer-scenarios.ts
scenarios "een twee" "['een']" "{ twee: 'later' }" "{}" "['een', 'twee']"
geval "in het cluster, maar uitgesteld" fout 'scenario in IN_HET_CLUSTER staat niet bij uitgevoerd: "twee"' node tests/controleer-scenarios.ts
scenarios "een" "['een']" "{}" "{}" "['een', 'vier']"
geval "het cluster noemt een scenario dat niet bestaat" fout 'IN_HET_CLUSTER noemt een scenario dat niet bestaat: "vier"' node tests/controleer-scenarios.ts
scenarios "een" "['een']" "{}" "{}" "['een', 'een']"
geval "dubbel in het cluster" fout 'scenario staat dubbel in IN_HET_CLUSTER: "een"' node tests/controleer-scenarios.ts
nieuw
{ echo "Functionaliteit: proef"; echo "  Scenario: een"; } | schrijf tests/specificaties/proef.feature
printf "export const UITGEVOERD = ['een'];\nexport const UITGESTELD = {};\nexport const ALLEEN_VIA_DE_API = {};\n" | schrijf tests/scenarios.ts
geval "scenarios.ts zonder de lijst voor het cluster" fout 'tests/scenarios.ts heeft geen lijst IN_HET_CLUSTER' node tests/controleer-scenarios.ts

echo "== Status in de ADR-tabel gelijk aan het ADR-bestand (#99)"
adrs() { # status in de tabel, status in het bestand, extra rij in de tabel (of leeg), extra bestand (of leeg)
  nieuw
  { echo "# ADR's"; echo; echo "| ADR | Onderwerp | Status |"; echo "| --- | --- | --- |"
    echo "| [0001](0001-proef.md) | Proef | $1 |"; if [ -n "$3" ]; then echo "$3"; fi; } | schrijf docs/adr/README.md
  printf '# ADR-0001: Proef\n\n- Status: %s\n- Datum: 2026-01-01\n' "$2" | schrijf docs/adr/0001-proef.md
  printf '# ADR-NNNN: Titel\n\n- Status: voorgesteld | besloten\n' | schrijf docs/adr/0000-sjabloon.md
  if [ -n "$4" ]; then printf '# ADR\n\n- Status: besloten\n' | schrijf "docs/adr/$4"; fi
}
adrs besloten besloten "" ""
geval "zelfde status" ok "" node scripts/ci/controleer-adr-status.mjs
adrs voorgesteld besloten "" ""
geval "andere status in de tabel" fout 'status "besloten", maar docs/adr/README.md zegt "voorgesteld"' node scripts/ci/controleer-adr-status.mjs
adrs besloten besloten "" 0002-zonder-rij.md
geval "ADR-bestand zonder rij" fout "0002-zonder-rij.md: staat niet in de tabel" node scripts/ci/controleer-adr-status.mjs
adrs besloten besloten "| [0003](0003-weg.md) | Weg | besloten |" ""
geval "rij zonder bestand" fout "rij voor 0003-weg.md, maar dat bestand bestaat niet" node scripts/ci/controleer-adr-status.mjs

echo "== Feestdagentabel op tijd aangevuld (#505)"
tabel() { # inhoud van GEDEKTE_JAREN
  nieuw
  printf 'export const GEDEKTE_JAREN: readonly number[] = %s;\n' "$1" | schrijf apps/api/src/kalender/domain/feestdagen.ts
}
feestdagen() { # vandaag, [vlag]
  env CONTROLE_VANDAAG="$1" GITHUB_OUTPUT="$map/uit" node scripts/ci/controleer-feestdagentabel.mjs "${@:2}"
}
tabel '[2026, 2027, 2028]'
geval "ruim op tijd" ok "ok: de feestdagentabel loopt tot en met 2028-12-31" feestdagen 2028-07-02
geval "vanaf 26 weken voor het einde: een waarschuwing" ok "let op: de feestdagentabel loopt tot en met 2028-12-31" feestdagen 2028-07-03
geval "acht weken voor het einde nog net niet" ok "let op:" feestdagen 2028-11-05
geval "minder dan acht weken voor het einde" fout "vul de tabel aan" feestdagen 2028-11-06
geval "na het einde van de tabel" fout "vul de tabel aan" feestdagen 2029-02-01
geval "een datum die er geen is" fout '"morgen" is geen datum' feestdagen morgen
geval "rapport: nog geen issue nodig" ok "opraken=nee" feestdagen 2028-07-02 --rapport
geval "rapport: opraken geeft geen fout, wel een issue" ok "opraken=ja" feestdagen 2028-11-06 --rapport
if [ "$(tail -n 2 "$map/uit" | tr '\n' ' ')" = "opraken=ja jaar=2029 " ]; then
  echo "ok: het rapport geeft opraken en het jaar door aan de workflow"
else
  echo "FOUT: het rapport geeft opraken of het jaar niet door"; fouten=$((fouten + 1))
fi
tabel '[2027, 2028, 2029]'
geval "het eerste jaar is uit de tabel gehaald" fout "2026 ontbreekt in GEDEKTE_JAREN" feestdagen 2028-01-01
tabel '[2026, 2028]'
geval "een gat in de tabel" fout "2027 ontbreekt in GEDEKTE_JAREN" feestdagen 2026-06-01
tabel 'jarenUit(tabel)'
geval "de jaren zijn niet te lezen" fout "GEDEKTE_JAREN niet te lezen" feestdagen 2026-06-01

# Het issue, met een nagebootste gh die elke aanroep opschrijft.
nieuw
schrijf bin/gh <<'GH'
#!/bin/bash
echo "$1 $2" >>"$GH_LOG"
if [ "$1 $2" = "issue list" ]; then echo "$GH_OPEN"; fi
if [ "$1 $2" = "issue create" ]; then echo "gemaakt: $4"; fi
GH
chmod +x "$map/bin/gh"
issue() { # jaar, nummer van het open issue (of leeg)
  env PATH="$map/bin:$PATH" GH_LOG="$map/log" GH_OPEN="$2" JAAR="$1" bash scripts/ci/issue-feestdagentabel.sh
}
geval "geen open issue: een nieuw issue" ok "gemaakt: Feestdagentabel aanvullen met 2029" issue 2029 ""
: >"$map/log"
geval "er staat al een issue open: niets" ok "issue #7 staat al open" issue 2029 7
if grep -q "issue create" "$map/log"; then echo "FOUT: een tweede issue"; fouten=$((fouten + 1)); fi
geval "zonder jaartal geen issue" fout "JAAR is geen jaartal" issue "" ""

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten geval(len) mislukt."; exit 1; fi
echo "Alle controles weigeren wat ze moeten weigeren."
