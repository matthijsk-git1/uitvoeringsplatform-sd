#!/bin/bash
# Oefent back-up en herstel van één gemeente in het lokale cluster (ADR-0021): een melding met een
# synthetische persoon als cliënt als merkteken (zodat ook betrokkenheid, persoon en herkomst en hun
# foreign keys meedoen, LES-0010), back-up, een auditregel van na de back-up, gegevensverlies nabootsen, eerst een
# kapotte back-up en dan de echte terugzetten, en controleren dat
#   - een kapotte back-up niets verandert;
#   - het merkteken, alle meldingen en alle betrokkenheden terug zijn;
#   - de audittrail alleen gegroeid is: de regels van na de back-up blijven, met een regel voor
#     de back-up en een voor het herstel (security.md: append-only), en een auditregel die sinds
#     de back-up is veranderd, gemeld wordt;
#   - de app-rol van de gemeente weer bij de tabellen kan en auditregels kan schrijven;
#   - de andere gemeenten niets gemerkt hebben.
# Meldt hoe lang het herstel duurde. Gebruik: bash scripts/cluster/oefen-herstel.sh [gemeente]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-vlietdorp}"
controleer_context
controleer_gemeente "$gemeente"
merkteken="OEFEN-HERSTEL-$(date +%Y%m%d%H%M%S)"

sql() { # database, SQL; als beheerrol
  in_postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -tAc "$2"' _ "$1" "$2"
}
tellingen() { # per gemeente: aantal meldingen en auditregels
  local g
  for g in $(sql beheer "select substr(datname, 10) from pg_database where datname like 'gemeente\_%' order by 1"); do
    echo "$g $(sql "gemeente_$g" "select (select count(*) from melding) || ' ' || (select count(*) from audit)")"
  done
}

als_app() { # SQL als app_<gemeente>, zoals de API (via de socket; de grants bepalen wat mag)
  in_postgres psql -v ON_ERROR_STOP=1 -U "app_$gemeente" -d "gemeente_$gemeente" -tAc "$1"
}
stand() { # meldingen, auditregels en hoogste audit-ID van de gemeente
  sql "gemeente_$gemeente" "select (select count(*) from melding) || ' ' || (select count(*) from audit) || ' ' || (select coalesce(max(id), 0) from audit)"
}
telling() { sql "gemeente_$gemeente" "select count(*) from $1"; }

echo "== Merkteken $merkteken in gemeente_$gemeente"
# Een synthetische persoon zonder BSN (R-006, koppelgrond zonder BSN), met een eigen herkomst.
sql "gemeente_$gemeente" "insert into herkomst (id, soort) values ('$merkteken-H', 'invoer');
  insert into persoon (id, achternaam, gegevens_herkomst) values ('$merkteken-P', 'Oefenpersoon', '$merkteken-H');
  insert into melding (id, meldingsdatum, toegewezen_aan, status, team)
    values ('$merkteken', current_date, null, 'nieuw', 'standaard');
  insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
    values ('$merkteken', '$merkteken-P', 'cliënt', 'zonder BSN', '$merkteken-H')" >/dev/null
meldingen_voor=$(telling melding)
betrokkenheden_voor=$(telling betrokkenheid)
anderen_voor=$(tellingen | grep -v "^$gemeente " || true)

echo "== Back-up"
bestand=$(bash scripts/cluster/back-up.sh "$gemeente")
naam=$(basename "$bestand")
echo "   $bestand ($(wc -c <"$bestand" | tr -d ' ') bytes)"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = 'raadplegen' and objecttype = 'database' and doel = 'back-up naar $naam'")" = 1 ] ||
  fout "geen auditregel voor de back-up"

echo "== Na de back-up: een raadpleging (auditregel als app-rol) en een veranderde auditregel"
als_app "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$gemeente', 'oefen-herstel', 'raadplegen', 'melding', '$merkteken', 'oefening na de back-up')" >/dev/null
sql "gemeente_$gemeente" "update audit set doel = 'veranderd na de back-up' where doel = 'back-up naar $naam'" >/dev/null

echo "== Gegevensverlies nabootsen: alle meldingen van $gemeente weg, met alles wat ernaar verwijst"
# cascade volgt elke foreign key naar melding, ook van tabellen die er later bij komen (LES-0010).
sql "gemeente_$gemeente" "truncate melding cascade" >/dev/null
[ "$(telling melding)" = 0 ] || fout "meldingen niet weg"
[ "$(telling betrokkenheid)" = 0 ] || fout "betrokkenheden niet weg"
voor_herstel=$(stand)

echo "== Een kapotte back-up terugzetten"
kapot="$bestand.kapot"
head -c "$(($(wc -c <"$bestand") / 2))" "$bestand" >"$kapot"
if bash scripts/cluster/herstel.sh "$gemeente" "$kapot" >/dev/null 2>&1; then
  rm -f "$kapot"; fout "herstel van een kapotte back-up meldde geen fout"
fi
rm -f "$kapot"
[ "$(stand)" = "$voor_herstel" ] || fout "een kapotte back-up veranderde de database: $voor_herstel -> $(stand)"
echo "   ok: geweigerd, niets veranderd"

echo "== Herstel"
begin=$(date +%s)
uitvoer=$(bash scripts/cluster/herstel.sh "$gemeente" "$bestand")
duur=$(($(date +%s) - begin))
echo "$uitvoer" | sed 's/^/   /'

echo "== Controle"
[ "$(sql "gemeente_$gemeente" "select count(*) from melding where id = '$merkteken'")" = 1 ] ||
  fout "merkteken $merkteken niet terug"
[ "$(telling melding)" = "$meldingen_voor" ] || fout "meldingen na herstel: $(telling melding), verwacht $meldingen_voor"
[ "$(telling betrokkenheid)" = "$betrokkenheden_voor" ] ||
  fout "betrokkenheden na herstel: $(telling betrokkenheid), verwacht $betrokkenheden_voor"
[ "$(sql "gemeente_$gemeente" "select count(*) from betrokkenheid where melding = '$merkteken' and persoon = '$merkteken-P'")" = 1 ] ||
  fout "de betrokkenheid van het merkteken is niet terug"
echo "   ok: merkteken, alle $meldingen_voor meldingen en alle $betrokkenheden_voor betrokkenheden terug"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where object_id = '$merkteken' and doel = 'oefening na de back-up'")" = 1 ] ||
  fout "de auditregel van na de back-up is weg"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = 'wijzigen' and objecttype = 'database' and doel = 'herstel uit $naam'")" = 1 ] ||
  fout "geen auditregel voor het herstel"
audit_verwacht=$(($(echo "$voor_herstel" | cut -d' ' -f2) + 1))
[ "$(telling audit)" = "$audit_verwacht" ] || fout "auditregels na herstel: $(telling audit), verwacht $audit_verwacht"
echo "   ok: audittrail alleen gegroeid ($audit_verwacht regels): de regel van na de back-up staat er nog, plus het herstel"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where doel = 'back-up naar $naam'")" = 1 ] ||
  fout "de veranderde auditregel staat niet weer zoals in de back-up"
echo "$uitvoer" | grep -q "1 auditregel(s) wijken af van de back-up" || fout "herstel meldt de veranderde auditregel niet"
echo "   ok: de veranderde auditregel staat weer zoals in de back-up, en het herstel meldt het"
als_app "select count(*) from melding" >/dev/null || fout "app_$gemeente kan na herstel niet bij melding"
als_app "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$gemeente', 'oefen-herstel', 'raadplegen', 'melding', '$merkteken', 'oefening na het herstel')" >/dev/null ||
  fout "app_$gemeente kan na herstel geen auditregel schrijven"
echo "   ok: app_$gemeente kan weer bij de meldingen en schrijft auditregels"
anderen_na=$(tellingen | grep -v "^$gemeente " || true)
[ "$anderen_voor" = "$anderen_na" ] || fout "andere gemeenten veranderd:
voor:
$anderen_voor
na:
$anderen_na"
echo "   ok: andere gemeenten ongemoeid"

# De auditregels van de oefening blijven staan (append-only); alleen het merkteken gaat weg.
sql "gemeente_$gemeente" "delete from betrokkenheid where melding = '$merkteken';
  delete from toewijzing where melding = '$merkteken';
  delete from signaal where melding = '$merkteken';
  delete from melding where id = '$merkteken';
  delete from persoon where id = '$merkteken-P';
  delete from herkomst where id = '$merkteken-H'" >/dev/null
echo
echo "Herstel van gemeente_$gemeente geoefend; herstel duurde ${duur}s. Back-up: $bestand"
