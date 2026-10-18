# Gedeeld door de scripts in scripts/cluster (ADR-0021). Alleen het lokale kind-cluster: elke
# kubectl gaat via k() met de context kind-uitvoeringsplatform, en die moet naar 127.0.0.1 wijzen.
# shellcheck shell=bash

NAAM=uitvoeringsplatform
CONTEXT="kind-$NAAM"
NS=uitvoeringsplatform
tmp="${TMPDIR:-/tmp}"
STAAT="${STAAT:-${tmp%/}/uitvoeringsplatform-cluster}"

fout() { echo "FOUT: $1" >&2; exit 1; }
k() { kubectl --context "$CONTEXT" "$@"; }

controleer_context() {
  local server
  server=$(kubectl config view -o jsonpath="{.clusters[?(@.name==\"$CONTEXT\")].cluster.server}")
  [[ "$server" == https://127.0.0.1:* ]] || fout "context $CONTEXT wijst niet naar het lokale cluster: ${server:-onbekend}"
}

# Een commando in de postgres-pod, als beheerrol via de socket (ADR-0012). in_postgres_invoer
# geeft stdin door (pg_restore, psql met SQL).
in_postgres() { k -n "$NS" exec postgres-0 -c postgres -- "$@"; }
in_postgres_invoer() { k -n "$NS" exec -i postgres-0 -c postgres -- "$@"; }

controleer_gemeente() { # naam; na de regex veilig in SQL
  [[ "$1" =~ ^[a-z][a-z0-9_]*$ ]] || fout "ongeldige gemeente: $1"
  in_postgres sh -c "psql -U \"\$POSTGRES_USER\" -d beheer -tAc \"select 1 from pg_database where datname = 'gemeente_$1'\"" |
    grep -qx 1 || fout "geen database voor gemeente $1"
}
