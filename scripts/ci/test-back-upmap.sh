#!/bin/bash
# Test controleer_back_upmap uit scripts/cluster/gedeeld.sh (dreigingsmodel verslag, VS3 stap 1): de map
# voor een back-up is van de gebruiker en niet ruimer dan 700. Vooral wat geweigerd moet worden
# (LES-0007). Elk geval in een tijdelijke map; geen cluster. Vereist alleen bash.
set -euo pipefail
cd "$(dirname "$0")/../.."

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/back-upmap.XXXXXX")
trap 'rm -rf "$map"' EXIT
fouten=0

geval() { # omschrijving, verwacht (toegelaten|geweigerd), map, [uid die id -u geeft]
  local uitkomst=geweigerd
  if (
    if [ -n "${4:-}" ]; then id() { echo "$4"; }; fi
    umask 022
    . scripts/cluster/gedeeld.sh
    controleer_back_upmap "$3"
  ) >/dev/null 2>&1; then
    uitkomst=toegelaten
  fi
  if [ "$uitkomst" = "$2" ]; then echo "ok: $1: $uitkomst"; else echo "FOUT: $1: $uitkomst, verwacht $2"; fouten=$((fouten + 1)); fi
}
modus() { ls -ldn -- "$1" | awk '{ print $1 }'; }

geval "nieuwe map, ook met umask 022" toegelaten "$map/nieuw/back-ups"
# Een punt (SELinux) of een @ (macOS, extended attributes) achter de modus.
if [[ "$(modus "$map/nieuw/back-ups")" =~ ^drwx------[.@]?$ ]]; then
  echo "ok: nieuwe map is 700"
else
  echo "FOUT: nieuwe map is $(modus "$map/nieuw/back-ups"), verwacht 700"; fouten=$((fouten + 1))
fi
mkdir -m 700 "$map/eigen"
geval "bestaande map 700" toegelaten "$map/eigen"
mkdir -m 755 "$map/755"
geval "bestaande map 755" geweigerd "$map/755"
mkdir -m 750 "$map/750"
geval "bestaande map 750 (groep leest)" geweigerd "$map/750"
mkdir -m 701 "$map/701"
geval "bestaande map 701 (anderen gaan erin)" geweigerd "$map/701"
mkdir -m 1777 "$map/tmp"
geval "map zoals /tmp (1777)" geweigerd "$map/tmp"
ln -s "$map/eigen" "$map/link"
geval "symlink naar een map 700" geweigerd "$map/link"
geval "map 700 van een andere gebruiker" geweigerd "$map/eigen" 99999
touch "$map/bestand"
geval "een bestand in plaats van een map" geweigerd "$map/bestand"

# Extended attributes en ACL's. macOS toont bij allebei alleen de @; de + van de ACL valt dan weg. Krijgt een map hier
# vanzelf com.apple.provenance, dan toetst ook het geval met alleen een ACL die verborgen +.
if [ "$(uname)" = Darwin ]; then
  mkdir -m 700 "$map/xattr"
  xattr -w nl.uitvoeringsplatform.test ja "$map/xattr"
  geval "map 700 met een extended attribute (@)" toegelaten "$map/xattr"
  mkdir -m 700 "$map/acl"
  chmod +a "everyone allow list" "$map/acl"
  geval "map 700 met een ACL (+)" geweigerd "$map/acl"
  mkdir -m 700 "$map/beide"
  xattr -w nl.uitvoeringsplatform.test ja "$map/beide"
  chmod +a "everyone allow list" "$map/beide"
  geval "map 700 met een extended attribute en een ACL (alleen de @ te zien)" geweigerd "$map/beide"
elif command -v setfacl >/dev/null; then
  # Een ACL-regel zonder rechten: het masker wordt ---, dus de modus blijft 700 en alleen de + verraadt de ACL.
  mkdir -m 700 "$map/acl"
  setfacl -m u:nobody:--- "$map/acl"
  geval "map 700 met een ACL (+)" geweigerd "$map/acl"
else
  echo "overgeslagen: een map met een ACL (geen setfacl)"
fi

[ "$fouten" = 0 ] || exit 1
