# De NetworkPolicy-controles van controleer-afscherming.sh: per verbinding open of dicht, gezien
# vanuit de bron-pod. Ook ok, nok en verwacht, die de rest van dat script gebruikt, en herstelpod_uitkomst,
# die de uitvoer van de sonde in de herstelpod leest. Vereist k en NS uit gedeeld.sh en een teller fouten.
# Getest zonder cluster, met een nep-kubectl, in scripts/ci/test-netwerkcontroles.sh.
#
# Een controle op "dicht" wacht tot de time-out van 3 seconden. Daarom per bron-pod één taak op de
# achtergrond, met de controles van die pod na elkaar: hoogstens één exec per pod tegelijk, en
# zoveel taken als er bron-pods zijn. De uitkomsten komen daarna in de vaste volgorde van de lijst.
# De time-out blijft 3 seconden: een trage verbinding die open is, telt nooit als dicht.
#
# De sonde in de pod zegt zelf open of dicht. Mislukt de exec zelf (pod weg, API-server weigert),
# dan is er geen uitkomst; ook geen "dicht". Na één herhaling telt dat als fout.
# shellcheck shell=bash

ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fouten=$((fouten + 1)); }
verwacht() { # wat, verwacht, gekregen
  if [ "$2" = "$3" ]; then ok "$1: $3"; else nok "$1: $3, verwacht $2"; fi
}

# De uitkomst van de sonde in de herstelpod (herstel-sonde.mjs), uit de uitvoer van kubectl run: een regel
# "sonde <open of dicht per doel>" en een regel "rondes <aantal>". Zonder regel "sonde" is er geen uitkomst; dan
# volgen de laatste regels van kubectl en de pod, want anders is de oorzaak niet te vinden (de pod geweigerd, het
# image niet te halen, de sonde gestopt met een fout). Daar staan geen gegevens in: de sonde schrijft alleen open,
# dicht en het aantal rondes, en kubectl en node noemen bij een fout geen omgeving van de pod. Na meer dan één ronde
# staat dat erbij; de oorzaak alleen als vermoeden en alleen als de uitkomst klopt (ADR-0021, aanvulling 2026-12-02).
herstelpod_uitkomst() { # wat, verwacht, uitvoer van kubectl run
  local uit rondes
  uit=$(sed -n 's/^sonde //p' <<<"$3")
  rondes=$(sed -n 's/^rondes //p' <<<"$3")
  verwacht "$1" "$2" "${uit:-geen uitkomst van de sonde}"
  if [ -z "$uit" ]; then
    echo "   de laatste regels van kubectl en de pod:"
    if [ -n "$3" ]; then tail -n 20 <<<"$3" | sed 's/^/     /'; else echo "     (geen uitvoer)"; fi
  elif [ "${rondes:-1}" != 1 ]; then
    if [ "$uit" = "$2" ]; then
      echo "   de sonde had $rondes rondes nodig; vermoedelijk was het beleid van de verse pod niet meteen actief (ADR-0021, [A])"
    else
      echo "   de sonde had $rondes rondes nodig; de uitkomst bleef anders dan verwacht"
    fi
  fi
}

# Van werkplek en portaal (alpine, met nc) en van API, BFF's, kennisgever, ketenverzender, betaalproces en het nagebootste financiële systeem (distroless: alleen node).
# Elke sonde schrijft open of dicht; verder niets.
vanuit_nginx() { # deployment, host, poort
  k -n "$NS" exec "deploy/$1" -c "$1" -- sh -c \
    'if nc -z -w 3 "$1" "$2" >/dev/null 2>&1; then echo open; else echo dicht; fi' sonde "$2" "$3"
}
vanuit_node() { # deployment, host, poort; de container van bff-portaal heet ook bff
  local container=$1
  [ "$1" = bff-portaal ] && container=bff
  k -n "$NS" exec "deploy/$1" -c "$container" -- /nodejs/bin/node -e '
    const s = require("net").connect(Number(process.argv[2]), process.argv[1]);
    s.setTimeout(3000);
    s.on("connect", () => { console.log("open"); process.exit(0); });
    for (const e of ["timeout", "error"]) s.on(e, () => { console.log("dicht"); process.exit(0); });
  ' "$2" "$3"
}
vanuit_postgres() { # host, poort; postgres (Debian) heeft bash, maar geen nc
  in_postgres bash -c \
    'if timeout 3 bash -c "</dev/tcp/$1/$2" >/dev/null 2>&1; then echo open; else echo dicht; fi' sonde "$1" "$2"
}
vanuit_objectopslag() { # host, poort; busybox nc in het image
  k -n "$NS" exec statefulset/objectopslag -c objectopslag -- sh -c \
    'if nc -w 3 "$1" "$2" </dev/null >/dev/null 2>&1; then echo open; else echo dicht; fi' sonde "$1" "$2"
}
vanuit_mailpit() { # host, poort; busybox nc in het image (Alpine)
  k -n "$NS" exec deploy/mailpit -c mailpit -- sh -c \
    'if nc -w 3 "$1" "$2" </dev/null >/dev/null 2>&1; then echo open; else echo dicht; fi' sonde "$1" "$2"
}
sonde_exec() { # bron, host, poort
  local bron=$1
  shift
  if [ "$bron" = werkplek ] || [ "$bron" = portaal ]; then
    vanuit_nginx "$bron" "$@"
  elif [ "$bron" = postgres ]; then
    vanuit_postgres "$@"
  elif [ "$bron" = objectopslag ]; then
    vanuit_objectopslag "$@"
  elif [ "$bron" = mailpit ]; then
    vanuit_mailpit "$@"
  else
    vanuit_node "$bron" "$@"
  fi
}
sonde() { # bron, host, poort: open, dicht, of geen uitkomst als de exec twee keer mislukt
  local uit poging
  for poging in 1 2; do
    if uit=$(sonde_exec "$@" 2>/dev/null) && { [ "$uit" = open ] || [ "$uit" = dicht ]; }; then
      echo "$uit"
      return 0
    fi
  done
  echo "geen uitkomst (exec mislukt)"
}

# De lijst, in de volgorde van de uitvoer. Per controle: wat, verwacht, bron, host, poort.
netwerk_wat=()
netwerk_verwacht=()
netwerk_bron=()
netwerk_host=()
netwerk_poort=()
controle() {
  netwerk_wat+=("$1")
  netwerk_verwacht+=("$2")
  netwerk_bron+=("$3")
  netwerk_host+=("$4")
  netwerk_poort+=("$5")
}
controle "werkplek -> bff:3001" open werkplek bff 3001
controle "werkplek -> api:3000" dicht werkplek api 3000
controle "werkplek -> postgres:5432" dicht werkplek postgres 5432
controle "werkplek -> keycloak:8443" dicht werkplek keycloak 8443
controle "werkplek -> internet (1.1.1.1:443)" dicht werkplek 1.1.1.1 443
controle "werkplek -> bff-portaal:3001" dicht werkplek bff-portaal 3001
controle "portaal -> bff-portaal:3001" open portaal bff-portaal 3001
controle "portaal -> bff:3001" dicht portaal bff 3001
controle "portaal -> api:3000" dicht portaal api 3000
controle "portaal -> postgres:5432" dicht portaal postgres 5432
controle "portaal -> keycloak:8443" dicht portaal keycloak 8443
controle "portaal -> internet (1.1.1.1:443)" dicht portaal 1.1.1.1 443
controle "bff -> api:3000" open bff api 3000
controle "bff -> keycloak:8443" open bff keycloak 8443
controle "bff -> postgres:5432" dicht bff postgres 5432
controle "bff -> internet (1.1.1.1:443)" dicht bff 1.1.1.1 443
controle "bff-portaal -> api:3000" open bff-portaal api 3000
controle "bff-portaal -> keycloak:8443" open bff-portaal keycloak 8443
controle "bff-portaal -> postgres:5432" dicht bff-portaal postgres 5432
controle "bff-portaal -> internet (1.1.1.1:443)" dicht bff-portaal 1.1.1.1 443
controle "api -> postgres:5432" open api postgres 5432
controle "api -> keycloak:8443" open api keycloak 8443
controle "api -> bff:3001" dicht api bff 3001
controle "api -> internet (1.1.1.1:443)" dicht api 1.1.1.1 443
# Alleen de werkplek bij de BFF en het portaal bij de BFF van het portaal: daarop rust
# VERTROUWDE_PROXY_HOPS=1 (dreigingsmodel D1).
controle "postgres -> bff:3001" dicht postgres bff 3001
controle "postgres -> bff-portaal:3001" dicht postgres bff-portaal 3001
controle "api -> bff-portaal:3001" dicht api bff-portaal 3001
# De objectopslag (ADR-0030): alleen de API (en de migratie), alleen S3 over https. 8333 en 18333
# luisteren wel op de pod; de NetworkPolicy houdt ze dicht.
controle "api -> objectopslag:8443" open api objectopslag 8443
controle "api -> objectopslag:8333 (S3 zonder TLS)" dicht api objectopslag 8333
controle "api -> objectopslag:18333 (gRPC van S3)" dicht api objectopslag 18333
controle "bff -> objectopslag:8443" dicht bff objectopslag 8443
controle "bff-portaal -> objectopslag:8443" dicht bff-portaal objectopslag 8443
controle "werkplek -> objectopslag:8443" dicht werkplek objectopslag 8443
controle "portaal -> objectopslag:8443" dicht portaal objectopslag 8443
controle "postgres -> objectopslag:8443" dicht postgres objectopslag 8443
controle "objectopslag -> internet (1.1.1.1:443)" dicht objectopslag 1.1.1.1 443
controle "objectopslag -> postgres:5432" dicht objectopslag postgres 5432
# De kennisgever en Mailpit (ADR-0031): de kennisgever is de enige met een weg naar een mailserver, en
# kan verder alleen bij postgres (als de eigen rol). Niemand anders bij Mailpit, en 8025 (de mail in de
# browser en de HTTP-API) voor niemand.
controle "kennisgever -> mailpit:1025" open kennisgever mailpit 1025
controle "kennisgever -> postgres:5432" open kennisgever postgres 5432
controle "kennisgever -> mailpit:8025" dicht kennisgever mailpit 8025
controle "kennisgever -> api:3000" dicht kennisgever api 3000
controle "kennisgever -> keycloak:8443" dicht kennisgever keycloak 8443
controle "kennisgever -> objectopslag:8443" dicht kennisgever objectopslag 8443
controle "kennisgever -> internet (1.1.1.1:443)" dicht kennisgever 1.1.1.1 443
controle "kennisgever -> internet (1.1.1.1:25, SMTP)" dicht kennisgever 1.1.1.1 25
# De ketenverzender (ADR-0038): alleen naar postgres (als de eigen rol). De keten is nagebootst in het proces zelf,
# dus geen weg naar buiten, en ook niet naar de API, Keycloak, de objectopslag of Mailpit.
controle "ketenverzender -> postgres:5432" open ketenverzender postgres 5432
controle "ketenverzender -> api:3000" dicht ketenverzender api 3000
controle "ketenverzender -> keycloak:8443" dicht ketenverzender keycloak 8443
controle "ketenverzender -> objectopslag:8443" dicht ketenverzender objectopslag 8443
controle "ketenverzender -> mailpit:1025" dicht ketenverzender mailpit 1025
controle "ketenverzender -> internet (1.1.1.1:443)" dicht ketenverzender 1.1.1.1 443
# Het betaalproces en het nagebootste financiële systeem (ADR-0049): het betaalproces gaat alleen naar postgres en dat systeem, en niemand anders komt
# bij dat systeem.
controle "betaler -> postgres:5432" open betaler postgres 5432
controle "betaler -> financieel-nagebootst:3004" open betaler financieel-nagebootst 3004
controle "betaler -> api:3000" dicht betaler api 3000
controle "betaler -> keycloak:8443" dicht betaler keycloak 8443
controle "betaler -> objectopslag:8443" dicht betaler objectopslag 8443
controle "betaler -> mailpit:1025" dicht betaler mailpit 1025
controle "betaler -> internet (1.1.1.1:443)" dicht betaler 1.1.1.1 443
controle "financieel-nagebootst -> postgres:5432" open financieel-nagebootst postgres 5432
controle "financieel-nagebootst -> api:3000" dicht financieel-nagebootst api 3000
controle "financieel-nagebootst -> internet (1.1.1.1:443)" dicht financieel-nagebootst 1.1.1.1 443
controle "api -> financieel-nagebootst:3004" dicht api financieel-nagebootst 3004
controle "bff -> financieel-nagebootst:3004" dicht bff financieel-nagebootst 3004
controle "ketenverzender -> financieel-nagebootst:3004" dicht ketenverzender financieel-nagebootst 3004
controle "api -> mailpit:1025" dicht api mailpit 1025
controle "bff -> mailpit:1025" dicht bff mailpit 1025
controle "bff-portaal -> mailpit:1025" dicht bff-portaal mailpit 1025
controle "werkplek -> mailpit:1025" dicht werkplek mailpit 1025
controle "portaal -> mailpit:1025" dicht portaal mailpit 1025
controle "postgres -> mailpit:1025" dicht postgres mailpit 1025
controle "api -> mailpit:8025" dicht api mailpit 8025
controle "mailpit -> internet (1.1.1.1:443)" dicht mailpit 1.1.1.1 443
controle "mailpit -> internet (1.1.1.1:25, SMTP)" dicht mailpit 1.1.1.1 25
controle "mailpit -> postgres:5432" dicht mailpit postgres 5432

netwerk_werk=
netwerk_taak() { # bron: de controles vanuit die pod, na elkaar; elke uitkomst in een eigen bestand
  local i
  for i in "${!netwerk_bron[@]}"; do
    if [ "${netwerk_bron[$i]}" = "$1" ]; then
      sonde "$1" "${netwerk_host[$i]}" "${netwerk_poort[$i]}" >"$netwerk_werk/$i"
    fi
  done
}
netwerkcontroles() { # elke controle uit de lijst: per bron-pod een taak, de uitkomsten in volgorde
  local bron i bronnen=" " basis="${TMPDIR:-/tmp}"
  netwerk_werk=$(mktemp -d "${basis%/}/netwerkcontroles.XXXXXX")
  trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$netwerk_werk"' EXIT
  for bron in "${netwerk_bron[@]}"; do
    [[ "$bronnen" == *" $bron "* ]] || bronnen="$bronnen$bron "
  done
  for bron in $bronnen; do
    netwerk_taak "$bron" &
  done
  wait
  for i in "${!netwerk_wat[@]}"; do
    verwacht "${netwerk_wat[$i]}" "${netwerk_verwacht[$i]}" \
      "$(cat "$netwerk_werk/$i" 2>/dev/null || echo "geen uitkomst (taak mislukt)")"
  done
  rm -rf "$netwerk_werk"
  trap - EXIT
}
