#!/bin/bash
# Toetst het herstel uit een back-up van vóór een migratie (ADR-0021, aanvulling 2026-11-14; LES-0014, variant B),
# met herstel-cli en de echte migraties, op een wegwerpgemeente (scripts/ci/herstel-proef.sh):
#   1. back-up op de één-na-laatste migratie, dan de laatste, dan per actortype uit de check op audit een
#      auditregel via de auditopslag van de API (en `beheer` via de standaardwaarde), en een voorkeur voor de
#      kennisgeving; herstel. Verwacht: elke regel van na de back-up staat er nog met dezelfde inhoud, het schema is
#      gelijk aan ervoor, de stand is de laatste migratie, de app-rol kan lezen en auditregels schrijven, het herstel
#      staat in de audit en de voorkeur wordt gemeld;
#   2. hetzelfde met een back-up van vóór migratie 0006 (audit had toen nog geen actortype);
#   3. een migratie die binnen het herstel faalt (een testprovider): het herstel faalt en niets is veranderd;
#   4. een back-up met COPY (van vóór --inserts): herstel-cli weigert hem met een melding, en niets is veranderd.
# Ruimt de wegwerpgemeente op. In de job omgeving tegen postgres in compose (PG_COMMANDO, DB_HOST, DB_PORT,
# POSTGRES_ADMIN_USER en _PASSWORD; scripts/ci/test-omgeving.sh). Zonder DB_HOST start het een wegwerp-postgres.
# Vereist de gebouwde API (pnpm build).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
map=$(mktemp -d "${TMPDIR:-/tmp}/herstel-schema.XXXXXX")
opruimen() {
  proef_ruim_gemeente_op
  proef_wegwerp_stop
  rm -rf "$map"
}
trap opruimen EXIT
if [ -z "${DB_HOST:-}" ]; then proef_wegwerp_postgres; fi

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: $2, verwacht $3"; fouten=$((fouten + 1)); fi
}

migraties=$(proef_migraties)
laatste=$(echo "$migraties" | tail -1)
een_na_laatste=$(echo "$migraties" | tail -2 | head -1)

# De actortypes uit de check op audit, niet met de hand (LES-0014): een nieuw actortype toetst zichzelf.
actortypes() {
  sql_proef "select pg_get_constraintdef(oid) from pg_constraint
    where conrelid = 'public.audit'::regclass and conname = 'audit_actortype_geldig'" | grep -o "'[a-z]*'" | tr -d "'"
}
# Auditregels via de auditopslag van de API, als app-rol, zoals de API ze schrijft.
schrijf_via_api() { # merkteken, actortypes...
  node --input-type=module -e "
    const dist = process.argv[1];
    const { leesConfiguratie } = await import(dist + '/gemeente/configuratie.js');
    const { GemeenteDatabases } = await import(dist + '/gemeente/gemeente-databases.js');
    const { Audittrail } = await import(dist + '/audit/audittrail.js');
    const databases = new GemeenteDatabases(leesConfiguratie(process.env));
    const [gemeente, merkteken, ...soorten] = process.argv.slice(2);
    try {
      for (const actortype of soorten) {
        await new Audittrail(databases).schrijf(gemeente, { actor: 'proef-' + actortype, actortype,
          handeling: 'raadplegen', objecttype: 'melding', objectId: merkteken, doel: 'onderzoek' });
      }
    } finally { await databases.onModuleDestroy(); }" "$PWD/apps/api/dist" "$proef_gemeente" "$@"
}
regels_na() { # hoogste ID van de back-up, hoogste ID om mee te nemen
  sql_proef "select string_agg(row_to_json(a)::text, E'\n' order by id) from audit a where id > $1 and id <= $2"
}

# Back-up op stand $1, dan de laatste migratie, dan regels van na de back-up, dan herstel.
herstel_vanaf() { # stand van de back-up, omschrijving
  echo "== $2: back-up op $1, herstel op $laatste"
  proef_maak_gemeente
  proef_migreer_tot "$1"
  local merkteken="PROEF-$(proef_willekeurig)"
  sql_proef "insert into team (id, naam) values ('$merkteken', 'Proefteam');
    insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', 'proef', 'raadplegen', 'melding', '$merkteken', 'voor de back-up')"
  local bestand="$map/$proef_gemeente.dump"
  proef_back_up "$bestand"
  local max_back_up
  max_back_up=$(sql_proef "select max(id) from audit")
  proef_migreer_tot "$laatste"

  local soorten api_soorten
  soorten=$(actortypes)
  api_soorten=$(echo "$soorten" | grep -vx beheer || true)
  # shellcheck disable=SC2086 # een actortype per argument
  schrijf_via_api "$merkteken" $api_soorten
  # beheer: alleen via de standaardwaarde, zoals de beheerscripts.
  sql_proef "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', current_user, 'raadplegen', 'melding', '$merkteken', 'na de back-up, beheer')"
  # Een voorkeur voor de kennisgeving die na de back-up veranderde (ADR-0031, KG9).
  sql_proef "insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', '$merkteken-P', 'persoon', 'kennisgeving instellen', 'kennisgeving', '$merkteken-P',
      'kennisgeving')"
  local max_na regels_voor schema_voor aantal
  max_na=$(sql_proef "select max(id) from audit")
  aantal=$((max_na - max_back_up))
  regels_voor=$(regels_na "$max_back_up" "$max_na")
  schema_voor=$(proef_schema)
  geval "elk actortype heeft een regel na de back-up" \
    "$(sql_proef "select count(distinct actortype) from audit where id > $max_back_up")" "$(echo "$soorten" | wc -l | tr -d ' ')"

  local uitvoer
  uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "herstel lukt" mislukt gelukt; return; }
  geval "herstel meldt klaar" "$(echo "$uitvoer" | grep -c ': herstel klaar$')" 1
  geval "herstel meldt de stand van de back-up" "$(echo "$uitvoer" | grep -c ": stand van de back-up $1$")" 1
  geval "elke regel van na de back-up staat er nog, met dezelfde inhoud" "$(regels_na "$max_back_up" "$max_na")" \
    "$regels_voor"
  geval "herstel meldt de bewaarde regels" "$(echo "$uitvoer" | sed -n 's/^.*: bewaard //p')" "$aantal"
  geval "geen regel wijkt af" "$(echo "$uitvoer" | sed -n 's/^.*: afwijkend //p')" 0
  geval "herstel meldt de voorkeur" "$(echo "$uitvoer" | grep -c ": voorkeur $merkteken-P$")" 1
  geval "het merkteken is terug" "$(sql_proef "select count(*) from team where id = '$merkteken'")" 1
  geval "het schema is gelijk aan ervoor" "$(proef_schema)" "$schema_voor"
  geval "de stand is de laatste migratie" "$(proef_stand)" "$laatste"
  geval "het herstel staat in de audit" "$(sql_proef "select count(*) from audit where id > $max_na
    and handeling = 'wijzigen' and objecttype = 'database' and actortype = 'beheer'
    and doel = 'herstel uit $(basename "$bestand"), stand $1, daarna gemigreerd tot $laatste'")" 1
  geval "de teller telt verder" "$(sql_proef "select nextval('audit_id_seq') > (select max(id) from audit)")" t
  geval "de app-rol kan lezen" "$(pg psql -X -q -t -A -U "app_$proef_gemeente" -d "gemeente_$proef_gemeente" \
    -c "select count(*) from team where id = '$merkteken'" 2>&1)" 1
  schrijf_via_api "$merkteken" medewerker
  geval "de app-rol kan auditregels schrijven" \
    "$(sql_proef "select count(*) from audit where id > $max_na and actor = 'proef-medewerker'")" 1
  proef_ruim_gemeente_op
}

herstel_vanaf "$een_na_laatste" "Geval 1: één migratie terug"
herstel_vanaf 0005-persoon-en-betrokkenheid "Geval 2: vóór migratie 0006 (audit zonder actortype)"

echo "== Geval 3: een migratie die binnen het herstel faalt"
proef_maak_gemeente
proef_migreer_tot "$een_na_laatste"
bestand="$map/$proef_gemeente.dump"
proef_back_up "$bestand"
proef_migreer_tot "$laatste"
sql_proef "insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
  values ('$proef_gemeente', 'proef', 'medewerker', 'raadplegen', 'melding', 'PROEF', 'na de back-up')"
alles() { sql_proef "select string_agg(row_to_json(a)::text, E'\n' order by id) from audit a"; }
audit_voor=$(alles)
schema_voor=$(proef_schema)
volgnummer_voor=$(sql_proef "select last_value from audit_id_seq")
# Dezelfde migraties, maar de laatste faalt. herstel() met die provider, zoals herstel-cli.
uitkomst=$(pg pg_restore -f - <"$bestand" | node --input-type=module -e "
  const dist = process.argv[1];
  const { herstel, MigratieMislukt } = await import(dist + '/database/herstel.js');
  const { migraties } = await import(dist + '/database/migraties/index.js');
  const { leesBeheerConfiguratie, leesConfiguratie } = await import(dist + '/gemeente/configuratie.js');
  const { maakPostgresDatabase } = await import(dist + '/gemeente/gemeente-databases.js');
  const alle = await migraties.getMigrations();
  const laatste = Object.keys(alle).sort().at(-1);
  const provider = { getMigrations: async () => ({ ...alle, [laatste]: { up: async () => { throw new Error('proef'); } } }) };
  const c = leesConfiguratie(process.env);
  const b = leesBeheerConfiguratie(process.env);
  const g = c.gemeenten[0];
  const db = maakPostgresDatabase({ host: c.host, poort: c.poort, database: g.database, gebruiker: b.gebruiker,
    wachtwoord: b.wachtwoord }, g.gemeente);
  const delen = [];
  for await (const d of process.stdin) delen.push(d);
  try {
    await herstel(db, { gemeente: g.gemeente, naam: 'proef.dump', sqlBackUp: Buffer.concat(delen).toString('utf8'), provider });
    console.log('gelukt');
  } catch (fout) {
    console.log(fout instanceof MigratieMislukt ? 'mislukt ' + fout.migratie : 'anders ' + fout.name);
  } finally { await db.destroy(); }" "$PWD/apps/api/dist" 2>&1)
geval "het herstel faalt op de migratie" "$uitkomst" "mislukt $laatste"
geval "de audit is niet veranderd" "$(alles)" "$audit_voor"
geval "het schema is niet veranderd" "$(proef_schema)" "$schema_voor"
geval "de stand is niet veranderd" "$(proef_stand)" "$laatste"
geval "de teller is niet veranderd" "$(sql_proef "select last_value from audit_id_seq")" "$volgnummer_voor"
proef_ruim_gemeente_op

echo "== Geval 4: een back-up met COPY, van vóór --inserts"
proef_maak_gemeente
proef_migreer_tot "$laatste"
bestand="$map/$proef_gemeente-copy.dump"
pg pg_dump -Fc -d "gemeente_$proef_gemeente" >"$bestand" || proef_fout "pg_dump zonder --inserts"
audit_voor=$(alles)
schema_voor=$(proef_schema)
uitvoer=$(proef_herstel "$bestand") && geval "herstel weigert een back-up met COPY" gelukt geweigerd
geval "herstel meldt dat een nieuwe back-up nodig is" "$(echo "$uitvoer" | grep -c 'bevat COPY.*nieuwe back-up')" 1
geval "de audit is niet veranderd" "$(alles)" "$audit_voor"
geval "het schema is niet veranderd" "$(proef_schema)" "$schema_voor"
proef_ruim_gemeente_op

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Herstel uit een back-up van vóór een migratie lukt, en een migratie die faalt verandert niets."
