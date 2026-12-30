#!/bin/bash
# Toetst het herstel uit een back-up van vóór een migratie (ADR-0021, aanvulling 2026-11-14; LES-0014, variant B),
# met herstel-cli en de echte migraties, op een wegwerpgemeente (scripts/ci/herstel-proef.sh):
#   1. back-up op de één-na-laatste migratie, dan de laatste, dan per actortype uit de check op audit een
#      auditregel via de auditopslag van de API (en `beheer` via de standaardwaarde), en een voorkeur voor de
#      kennisgeving; herstel. Verwacht: elke regel van na de back-up staat er nog met dezelfde inhoud, het schema is
#      gelijk aan ervoor, de stand is de laatste migratie, de app-rol kan lezen en auditregels schrijven, het herstel
#      staat in de audit en de voorkeur wordt gemeld. Ook KG9 (ADR-0031, aanvulling 2026-11-14): de persoon van wie de
#      voorkeur na de back-up veranderde, is gemarkeerd en heeft een bericht met de vaste tekst, met één auditregel
#      per bericht, en de audit is alleen gegroeid; een persoon die pas na de back-up ontstond, wordt overgeslagen. De
#      kennisgever (als kennisgever_<gemeente>) mailt niet en legt "niet verstuurd" vast met de reden; na het opnieuw
#      instellen (de use case van PUT /portaal/kennisgeving, als app-rol) geldt de markering niet meer. Per getoonde
#      persoon een auditregel raadplegen (besluit B8);
#   2. hetzelfde met een back-up van vóór migratie 0006 (audit had toen nog geen actortype);
#   6. een back-up op de laatste migratie, met de trigger op teams (ADR-0035, migratie 0026) en die op de inrichting (ADR-0051, GC-211): het terugzetten schrijft
#      geen geschiedenis en geen audit, de geschiedenis staat zoals in de back-up, de auditregels van na de back-up
#      blijven, en de trigger werkt daarna weer (de gevallen 1 en 2 toetsen de beginstand bij een oudere back-up). Ook
#      de aanvraag met haar conceptbeschikking en de instelling van de gemeente (ADR-0037, migratie 0029) staan er
#      zoals in de back-up, met de grants van de app-rol;
#   7. vernietigd blijft vernietigd (R-036, ST7; ADR-0041, optie 5A; GC-189): een zaak die na de back-up is
#      vernietigd, komt niet terug, ook niet bij een tweede herstel; de oordelen, de verklaringen en de lijst van objecten staan zoals
#      vóór het herstel; de audit is alleen gegroeid, met een regel per zaak die opnieuw wegging;
#   8. geen betaling gaat twee keer weg (R-069 van inkomen; ADR-0049; V-I10, V-I21): het betaaljournaal blijft, het betalen staat stil tot een mens het
#      aanzet, en het financiële systeem telt nog steeds één opdracht; ook als de hele database weg was;
#   3. een migratie die binnen het herstel faalt (een testprovider): het herstel faalt en niets is veranderd;
#   4. een back-up met COPY (van vóór --inserts): herstel-cli weigert hem met een melding, en niets is veranderd;
#   5. een back-up van een andere gemeente (#281), met en zonder grants (--no-acl): herstel-cli weigert hem met de
#      melding "de back-up is van een andere gemeente", en niets is veranderd.
# Ruimt de wegwerpgemeente op. In de job omgeving tegen postgres in compose (PG_COMMANDO, DB_HOST, DB_PORT,
# POSTGRES_ADMIN_USER en _PASSWORD; scripts/ci/test-omgeving.sh). Zonder DB_HOST start het een wegwerp-postgres.
# Vereist de gebouwde API (pnpm build).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/cluster/herstelzaken.sh

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
map=$(mktemp -d "${TMPDIR:-/tmp}/herstel-schema.XXXXXX")
andere_gemeente=""
ruim_andere_op() { # de wegwerpgemeente van wie de back-up in geval 5 is
  [ -n "$andere_gemeente" ] || return 0
  local huidige="${proef_gemeente:-}"
  proef_gemeente="$andere_gemeente"
  proef_ruim_gemeente_op
  proef_gemeente="$huidige"
  andere_gemeente=""
}
opruimen() {
  proef_ruim_gemeente_op
  ruim_andere_op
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
          handeling: 'raadplegen', objecttype: 'melding', objectId: merkteken, doel: 'onderzoek',
          // Een ouder handelt namens een kind (ADR-0043, migratie 0043): ook die waarde overleeft het herstel.
          ...(actortype === 'persoon' && { namens: merkteken + '-KIND' }) });
      }
    } finally { await databases.onModuleDestroy(); }" "$PWD/apps/api/dist" "$proef_gemeente" "$@"
}
# De kennisgever, als kennisgever_<gemeente>, met een mailer die alleen telt. Geeft "mails <n> niet-verstuurd <n>".
kennisgever_ronde() {
  node --input-type=module -e "
    const dist = process.argv[1];
    const { leesKennisgeverConfiguratie } = await import(dist + '/gemeente/configuratie.js');
    const { GemeenteDatabases } = await import(dist + '/gemeente/gemeente-databases.js');
    const { KennisgevingOpslag } = await import(dist + '/wmo-melding/adapters/database/kennisgeving-opslag.js');
    const { Kennisgever } = await import(dist + '/kennisgeving/application/kennisgever.js');
    const configuratie = leesKennisgeverConfiguratie(process.env);
    const databases = new GemeenteDatabases(configuratie);
    const mails = [];
    try {
      const mailer = { verstuur: async (mail) => void mails.push(mail) };
      const kennisgever = new Kennisgever([new KennisgevingOpslag(databases)], mailer, () => 'Proef',
        'https://portaal.example');
      const verslag = await kennisgever.ronde(configuratie.gemeenten[0].gemeente, new Date().toISOString());
      console.log('mails ' + mails.length + ' niet-verstuurd ' + verslag.nietVerstuurd);
    } finally { await databases.onModuleDestroy(); }" "$PWD/apps/api/dist"
}
# De voorkeur van een persoon via de use case achter GET en PUT /portaal/kennisgeving, als app-rol, zoals de API.
# Het opzoeken op BSN valt weg: de proefpersoon heeft geen BSN. Geeft opnieuwInstellen (true of false).
voorkeur_via_api() { # persoon, lees|aan
  node --input-type=module -e "
    const dist = process.argv[1];
    const [persoon, actie] = process.argv.slice(2);
    const { leesConfiguratie } = await import(dist + '/gemeente/configuratie.js');
    const { GemeenteDatabases } = await import(dist + '/gemeente/gemeente-databases.js');
    const { BerichtOpslag } = await import(dist + '/wmo-melding/adapters/database/bericht-opslag.js');
    const { Berichten } = await import(dist + '/wmo-melding/application/berichten.js');
    const configuratie = leesConfiguratie(process.env);
    const databases = new GemeenteDatabases(configuratie);
    const berichten = new Berichten({ persoonMetBsn: async () => persoon }, new BerichtOpslag(databases),
      () => new Date().toISOString());
    const inwoner = { id: 'proef', gemeente: configuratie.gemeenten[0].gemeente, rollen: ['inwoner'], bsn: '' };
    try {
      const uitkomst = actie === 'aan'
        ? await berichten.stelIn(inwoner, { adres: 'proef-nieuw@example.org', wilKennisgeving: true })
        : await berichten.voorkeur(inwoner);
      console.log(uitkomst.opnieuwInstellen);
    } finally { await databases.onModuleDestroy(); }" "$PWD/apps/api/dist" "$1" "$2"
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
    values ('$proef_gemeente', 'proef', 'raadplegen', 'melding', '$merkteken', 'voor de back-up');
    insert into herkomst (id, soort) values ('$merkteken-H', 'invoer');
    insert into persoon (id, achternaam, gegevens_herkomst) values ('$merkteken-P', 'Proefpersoon', '$merkteken-H')"
  # Een voorkeur in de back-up, als de tabel er al is (KG9): na het herstel wijst de markering ernaar.
  local voorkeur_back_up=""
  if [ "$(sql_proef "select to_regclass('public.kennisgevingvoorkeur') is not null")" = t ]; then
    voorkeur_back_up="$merkteken-V"
    sql_proef "insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
      values ('$voorkeur_back_up', '$merkteken-P', 'proef-oud@example.org', true, now())"
  fi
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
  # Een voorkeur voor de kennisgeving die na de back-up veranderde (ADR-0031, KG9): een afmelding van P, die het
  # herstel kwijtraakt. En Q, die pas na de back-up ontstond en een voorkeur instelde.
  sql_proef "insert into kennisgevingvoorkeur (persoon, adres, wil_kennisgeving, tijdstip)
      values ('$merkteken-P', null, false, now());
    insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', '$merkteken-P', 'persoon', 'kennisgeving instellen', 'kennisgeving', '$merkteken-P',
      'kennisgeving');
    insert into persoon (id, achternaam, gegevens_herkomst) values ('$merkteken-Q', 'Nieuw', '$merkteken-H');
    insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', '$merkteken-Q', 'persoon', 'kennisgeving instellen', 'kennisgeving', '$merkteken-Q',
      'kennisgeving')"
  local max_na regels_voor schema_voor aantal aantal_voor
  max_na=$(sql_proef "select max(id) from audit")
  aantal_voor=$(sql_proef "select count(*) from audit")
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
  geval "de regel met namens staat er nog, met het kind" \
    "$(sql_proef "select count(*) from audit where namens = '$merkteken-KIND' and actor = 'proef-persoon'")" 1
  geval "herstel meldt de bewaarde regels" "$(echo "$uitvoer" | sed -n 's/^.*: bewaard //p')" "$aantal"
  geval "geen regel wijkt af" "$(echo "$uitvoer" | sed -n 's/^.*: afwijkend //p')" 0
  geval "herstel meldt de voorkeur" "$(echo "$uitvoer" | grep -c ": voorkeur $merkteken-P$")" 1
  geval "herstel meldt de persoon die pas na de back-up ontstond" "$(echo "$uitvoer" | grep -c ": voorkeur $merkteken-Q$")" 1

  # KG9: een bericht, een markering en een auditregel per bericht; de audit is alleen gegroeid.
  geval "herstel meldt één persoon die de voorkeur opnieuw moet instellen" \
    "$(echo "$uitvoer" | sed -n 's/^.*: opnieuw instellen //p')" 1
  geval "herstel slaat de persoon over die niet meer bestaat" "$(echo "$uitvoer" | sed -n 's/^.*: zonder persoon //p')" 1
  local bericht
  bericht=$(sql_proef "select id from bericht where persoon = '$merkteken-P' and soort = 'voorkeur opnieuw instellen'
    and melding is null and inhoud->>'tekst' like 'We hebben een back-up teruggezet. %'")
  geval "er staat een bericht met de vaste tekst, zonder melding" "$(echo "$bericht" | grep -c '^B-HERSTEL-')" 1
  geval "de persoon is gemarkeerd, bij de voorkeur uit de back-up" \
    "$(sql_proef "select coalesce(voorkeur, '') from kennisgeving_opnieuw_instellen
      where persoon = '$merkteken-P' and bericht = '$bericht'")" "$voorkeur_back_up"
  geval "geen markering voor wie niet meer bestaat" \
    "$(sql_proef "select count(*) from kennisgeving_opnieuw_instellen where persoon = '$merkteken-Q'")" 0
  geval "één auditregel per bericht, als beheer, met het doel gegevens veiligstellen" "$(sql_proef "select count(*) from audit
    where id > $max_na and handeling = 'voorkeur opnieuw instellen gevraagd' and objecttype = 'bericht'
    and object_id = '$bericht' and actortype = 'beheer' and actor = current_user
    and doel = 'gegevens veiligstellen'")" 1
  # B8: het herstel toont P en Q; per getoonde persoon een auditregel raadplegen, ook voor wie niet meer bestaat.
  local p_of_q
  for p_of_q in P Q; do
    geval "één auditregel raadplegen voor de getoonde persoon $p_of_q" "$(sql_proef "select count(*) from audit
      where id > $max_na and handeling = 'raadplegen' and objecttype = 'kennisgeving' and object_id = '$merkteken-$p_of_q'
      and actortype = 'beheer' and actor = current_user
      and doel = 'gegevens veiligstellen'")" 1
  done
  geval "de audit is alleen gegroeid: het herstel, één regel per bericht en één per getoonde persoon erbij" \
    "$(sql_proef "select count(*) from audit")" "$((aantal_voor + 4))"
  geval "geen adres in de uitvoer van het herstel" "$(echo "$uitvoer" | grep -c '@' || true)" 0
  geval "de voorkeur moet opnieuw worden ingesteld (GET /portaal/kennisgeving)" \
    "$(voorkeur_via_api "$merkteken-P" lees)" true
  geval "de kennisgever mailt niet en legt niet verstuurd vast" "$(kennisgever_ronde)" "mails 0 niet-verstuurd 1"
  geval "de poging heeft de reden opnieuw instellen" "$(sql_proef "select uitkomst || ', ' || reden
    from kennisgevingverzending where bericht = '$bericht'")" "niet verstuurd, opnieuw instellen"
  geval "na opnieuw instellen (PUT /portaal/kennisgeving) geldt de markering niet meer" \
    "$(voorkeur_via_api "$merkteken-P" aan)" false
  geval "en blijft dat zo" "$(voorkeur_via_api "$merkteken-P" lees)" false

  geval "het merkteken is terug" "$(sql_proef "select count(*) from team where id = '$merkteken'")" 1
  # Een back-up van vóór migratie 0026 had geen geschiedenis: het team krijgt een beginstand, zonder auditregel. Vanaf
  # 0026 schreef de trigger bij het aanmaken al een rij; die staat er zoals in de back-up.
  local soort_verwacht=toevoegen
  if [[ "$1" < 0026 ]]; then soort_verwacht=beginstand; fi
  geval "het team van het merkteken heeft één rij in de geschiedenis ($soort_verwacht)" \
    "$(sql_proef "select string_agg(soort, ',' order by id) from team_geschiedenis where team = '$merkteken'")" \
    "$soort_verwacht"
  geval "het schema is gelijk aan ervoor" "$(proef_schema)" "$schema_voor"
  geval "de stand is de laatste migratie" "$(proef_stand)" "$laatste"
  geval "het herstel staat in de audit" "$(sql_proef "select count(*) from audit where id > $max_na
    and handeling = 'herstel uit $(basename "$bestand"), stand $1, daarna gemigreerd tot $laatste'
    and objecttype = 'database' and actortype = 'beheer' and doel = 'gegevens veiligstellen'")" 1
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

echo "== Geval 6: back-up op de laatste migratie, met de trigger op teams (ADR-0035, migratie 0026)"
# Het terugzetten schrijft geen geschiedenis en geen audit: pg_dump zet de triggers na de gegevens. De geschiedenis
# staat weer zoals in de back-up; de auditregels van na de back-up blijven (LES-0009, LES-0014).
proef_maak_gemeente
proef_migreer_tot "$laatste"
merkteken="PROEF-$(proef_willekeurig)"
sql_proef "insert into team (id, naam) values ('$merkteken', 'Proefteam')"
# Een aanvraag met een conceptbeschikking in de back-up, en de instelling van de gemeente (ADR-0037, migratie 0029).
# Een wegwerpgemeente heeft geen instelling uit de migratie; de beheerrol zet haar.
aanvraag_met_concept() { # melding en aanvraag met dit ID
  sql_proef "insert into melding (id, meldingsdatum, team) values ('$1', '2027-01-11', '$merkteken');
    insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values ('$1', '$1', 'proefvoorziening', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z');
    insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
    values ('$1', 1, 'proef', '2027-02-09T09:00:00Z');
    insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
    values ('$1', 1, 2, 'proef', '2027-02-09T10:00:00Z')"
}
sql_proef "insert into gemeente_instelling (gemeentecode) values ('9991');
  insert into controle (controle, aan) values ('toets', true);
  insert into ondertekening (domein, functie) values ('wmo', 'proeffunctie');
  insert into voorziening (id, naam) values ('proefvoorziening', 'Proefvoorziening')"
aanvraag_met_concept "$merkteken-A"
# De reeksen van de toewijzing (ADR-0038, aanvulling C7; voor Jeugd ADR-0044): één nummer vóór de back-up, drie erna.
nummers="nextval('toewijzingsnummer_reeks'), nextval('berichtidentificatie_reeks'),
  nextval('jeugdtoewijzingsnummer_reeks'), nextval('jeugdberichtidentificatie_reeks'),
  nextval('inkomensbesluitkenmerk_reeks')"
sql_proef "select $nummers" >/dev/null
bestand="$map/$proef_gemeente.dump"
proef_back_up "$bestand"
sql_proef "select $nummers from generate_series(1, 3)" >/dev/null
sql_proef "update team set naam = 'Proefteam na de back-up' where id = '$merkteken';
  insert into team (id, naam) values ('$merkteken-NA', 'Proefteam van na de back-up');
  update gemeente_instelling set gemeentecode = '9992';
  insert into controle (controle, aan) values ('toets', false);
  insert into ondertekening (domein, functie) values ('wmo', 'van na de back-up')"
aanvraag_met_concept "$merkteken-A-NA"
# Het zaaknummer kent de inwoner (R-051): ook dat komt na het herstel niet bij een andere zaak terecht.
volgnummer_van() { sql_proef "select substring(zaaknummer from 6)::int from melding where id = '$1'"; }
volgnummer_na=$(volgnummer_van "$merkteken-A-NA")
# Wat de geschiedenis van de inrichting en de audit over een tabel zeggen (R-050; ADR-0051, migratie 0065).
inrichting_spoor() { # tabel
  sql_proef "select (select string_agg(concat_ws(' ', g.soort, g.oud->>'gemeentecode', g.nieuw->>'gemeentecode'), ', ' order by g.id)
      from inrichting_geschiedenis g where g.tabel = '$1')
    || ' | ' || (select string_agg(a.handeling || ' ' || a.actortype || ' ' || a.doel, ', ' order by a.id)
      from audit a where a.objecttype = '$1')"
}
geval "GC-211: een gewijzigde instelling laat een spoor na, met de waarde ervoor en erna, en een auditregel zonder de waarden" \
  "$(sql_proef "select (select count(*) from inrichting_geschiedenis where tabel = 'gemeente_instelling' and soort = 'wijzigen'
      and oud->>'gemeentecode' = '9991' and nieuw->>'gemeentecode' = '9992' and actor is not null and tijdstip is not null)
    || ' ' || (select count(*) from audit where objecttype = 'gemeente_instelling' and handeling = 'wijzigen'
      and doel = 'inrichting beheren' and (to_jsonb(audit) - 'tijdstip')::text not like '%9992%')")" "1 1"
geval "de geschiedenis en de audit noemen elke stap van de instelling" \
  "$(inrichting_spoor gemeente_instelling)" \
  "toevoegen 9991, wijzigen 9991 9992 | toevoegen beheer inrichting beheren, wijzigen beheer inrichting beheren"
aantal_voor=$(sql_proef "select count(*) from audit")
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "herstel lukt" mislukt gelukt; }
geval "de geschiedenis van de inrichting staat zoals in de back-up; de auditregel van de wijziging erna blijft" \
  "$(inrichting_spoor gemeente_instelling)" \
  "toevoegen 9991 | toevoegen beheer inrichting beheren, wijzigen beheer inrichting beheren"
geval "de geschiedenis staat zoals in de back-up" \
  "$(sql_proef "select string_agg(soort || ' ' || naam, ',' order by id) from team_geschiedenis where team = '$merkteken'")" \
  "toevoegen Proefteam"
geval "geen geschiedenis van het team van na de back-up" \
  "$(sql_proef "select count(*) from team_geschiedenis where team = '$merkteken-NA'")" 0
geval "de auditregels over het team, ook die van na de back-up, staan er" \
  "$(sql_proef "select string_agg(handeling, ',' order by id) from audit where objecttype = 'team' and object_id = '$merkteken'")" \
  "toevoegen,wijzigen"
geval "de audit is alleen gegroeid: alleen het herstel erbij, geen regel van het terugzetten" \
  "$(sql_proef "select count(*) from audit")" "$((aantal_voor + 1))"
geval "de aanvraag en haar conceptbeschikking uit de back-up staan er, die van na de back-up niet" \
  "$(sql_proef "select string_agg(a.id || ' ' || c.volgnummer, ',' order by a.id) from aanvraag a
    join conceptbeschikking c on c.aanvraag = a.id")" "$merkteken-A 1"
geval "de aanbieding uit de back-up houdt haar versie van het verslag (ADR-0037, migratie 0054)" \
  "$(sql_proef "select string_agg(aanvraag || ' ' || verslagversie, ',') from aanbieding")" "$merkteken-A 2"
geval "de instelling van de gemeente staat zoals in de back-up, als één rij, en de ondertekening en de controle ook (R-074 en R-078)" \
  "$(sql_proef "select (select string_agg(gemeentecode, ',') from gemeente_instelling) || ' ' || (select string_agg(functie, ',') from ondertekening)
    || ' ' || (select string_agg(controle || ' ' || aan, ',') from controle)")" \
  "9991 proeffunctie toets true"
geval "de app-rol voegt na het herstel toe aan aanvraag en leest de instelling, en schrijft die niet" \
  "$(pg psql -X -q -t -A -U "app_$proef_gemeente" -d "gemeente_$proef_gemeente" -c "select
    has_table_privilege('aanvraag', 'INSERT') and has_table_privilege('gemeente_instelling', 'SELECT')
    and not has_table_privilege('aanvraag', 'UPDATE') and not has_table_privilege('gemeente_instelling', 'UPDATE')" 2>&1)" t
geval "de reeksen van de toewijzing gaan niet terug: een nummer van na de back-up komt niet opnieuw" \
  "$(sql_proef "select concat_ws(' ', $nummers)")" "5 5 5 5 5"
sql_proef "insert into melding (id, meldingsdatum, team) values ('$merkteken-B', '2027-02-10', '$merkteken')"
geval "het zaaknummer van een zaak van na de back-up komt niet bij een andere zaak" \
  "$(volgnummer_van "$merkteken-B")" "$((volgnummer_na + 1))"
sql_proef "update team set naam = 'Proefteam na het herstel' where id = '$merkteken'"
geval "de trigger werkt na het herstel" \
  "$(sql_proef "select count(*) from team_geschiedenis where team = '$merkteken' and naam = 'Proefteam na het herstel'")" 1
sql_proef "insert into ondertekening (domein, functie) values ('wmo', 'na het herstel')"
geval "de trigger op de inrichting werkt na het herstel" \
  "$(sql_proef "select count(*) from inrichting_geschiedenis where soort = 'toevoegen' and nieuw->>'functie' = 'na het herstel'")" 1
proef_ruim_gemeente_op

echo "== Geval 7: vernietigd blijft vernietigd (R-036, ST7; ADR-0041, optie 5A; GC-189)"
# Zaak M-1 is in de back-up en wordt daarna vernietigd, met de datums van GC-189 (akkoord 2042-02-17, vernietigd
# 2042-02-18); zaak B blijft; zaak C was vóór de back-up al vernietigd, maar haar object ging pas daarna weg. De
# beheerrol zet de stand neer zoals het commando hem achterlaat (dat toetst vernietigen.integratie.test.ts); hier gaat
# het om wat het herstel ermee doet. Personen zonder BSN; de gemeente is een wegwerpgemeente, dus vaste ID's kunnen.
proef_maak_gemeente
proef_migreer_tot "$laatste"
merkteken="PROEF-$(proef_willekeurig)"
zaak_met_persoon() { # melding, persoon
  sql_proef "insert into herkomst (id, soort, tijdstip) values ('$2-H', 'invoer', '2027-01-11T08:00:00Z');
    insert into persoon (id, voornamen, achternaam, gegevens_herkomst) values ('$2', 'Synthetisch', 'Persoon', '$2-H');
    insert into melding (id, meldingsdatum, team, status) values ('$1', '2027-01-11', '$merkteken', 'afgerond');
    insert into herkomst (id, soort, tijdstip) values ('$1-KH', 'invoer', '2027-01-11T08:00:00Z');
    insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
    values ('$1', '$2', 'cliënt', 'zonder BSN', '$1-KH');
    insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel,
      objectversie, toegevoegd_door, toegevoegd_op)
    values ('$1-D', '$1', 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf', 10,
      repeat('a', 64), '$1-sleutel', 'v1', 'proef', '2027-01-12T09:00:00Z');
    insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ('$proef_gemeente', 'proef', 'medewerker', 'melding indienen', 'melding', '$1', 'melding behandelen')"
}
verklaring() { # zaak, tijdstip "objecten verwijderd" of null
  sql_proef "insert into vernietigingsverklaring (zaak, categorie, omschrijving, bewaartermijn_jaren, grondslag,
      laatste_wijziging, vroegste_dag, aanleiding, akkoord_door, akkoord_op, vernietigd_op, systeem, versie, wijze,
      aantal_documenten, objecten_verwijderd_op)
    values ('$1', '8.1.1', 'Wmo-voorziening verstrekt', 15, 'Wmo 2015, art. 5.3.4', '2011-02-15', '2026-02-15',
      'termijn verstreken', 'proef', now() - interval '2 hours', now() - interval '1 hour', 'proef', '$laatste',
      'verwijderd', 1, $2)"
}
akkoord() { # zaak
  sql_proef "insert into vernietigingsoordeel (zaak, oordeel, door, tijdstip, laatste_wijziging)
    values ('$1', 'akkoord', 'proef', now(), '2011-02-15')"
}
vernietig_met_de_hand() { # melding, persoon, tijdstip (standaard nu): wat het commando in de database doet
  local tijdstip="now()"
  if [ -n "${3:-}" ]; then tijdstip="'$3'::timestamptz"; fi
  sql_proef "insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ($tijdstip, '$proef_gemeente', 'vernietiger_$proef_gemeente', 'beheer', 'vernietigen', 'melding', '$1',
      'bewaartermijn bewaken');
    delete from document where melding = '$1'; delete from betrokkenheid where melding = '$1';
    delete from melding where id = '$1'; delete from persoon where id = '$2';
    delete from herkomst where id in ('$2-H', '$1-KH')"
}
sql_proef "insert into team (id, naam) values ('$merkteken', 'Proefteam')"
zaak_met_persoon M-1 P-1
zaak_met_persoon "$merkteken-B" "$merkteken-PB"
zaak_met_persoon "$merkteken-C" "$merkteken-PC"
sql_proef "insert into vernietigingsoordeel (zaak, oordeel, door, tijdstip, laatste_wijziging)
  values ('M-1', 'akkoord', 'proef', '2042-02-17T09:00:00+01:00', '2027-02-15')"
verklaring "$merkteken-C" null
sql_proef "insert into te_vernietigen_object (zaak, objectsleutel) values ('$merkteken-C', '$merkteken-C-sleutel')"
vernietig_met_de_hand "$merkteken-C" "$merkteken-PC"
bestand="$map/$proef_gemeente-vernietigd.dump"
proef_back_up "$bestand"
# Na de back-up: M-1 vernietigd op 2042-02-18 (het object wacht nog), een akkoord op B, en het object van C is weg.
sql_proef "insert into vernietigingsverklaring (zaak, categorie, omschrijving, bewaartermijn_jaren, grondslag,
    laatste_wijziging, vroegste_dag, aanleiding, akkoord_door, akkoord_op, vernietigd_op, systeem, versie, wijze,
    aantal_documenten)
  values ('M-1', '8.1.1', 'Wmo-voorziening verstrekt', 15, 'Wmo 2015, art. 5.3.4', '2027-02-15', '2042-02-15',
    'termijn verstreken', 'proef', '2042-02-17T09:00:00+01:00', '2042-02-18T10:00:00+01:00', 'proef', '$laatste',
    'verwijderd', 1)"
sql_proef "insert into te_vernietigen_object (zaak, objectsleutel) values ('M-1', 'M-1-sleutel')"
vernietig_met_de_hand M-1 P-1 '2042-02-18T10:00:00+01:00'
akkoord "$merkteken-B"
sql_proef "delete from te_vernietigen_object where zaak = '$merkteken-C';
  update vernietigingsverklaring set objecten_verwijderd_op = now() where zaak = '$merkteken-C'"
aantal_voor=$(sql_proef "select count(*) from audit")
verklaringen_voor=$(sql_proef "select string_agg(row_to_json(v)::text, E'\n' order by zaak) from vernietigingsverklaring v")
oordelen_voor=$(sql_proef "select string_agg(row_to_json(o)::text, E'\n' order by volgnummer) from vernietigingsoordeel o")
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "herstel lukt" mislukt gelukt; }
geval "het herstel meldt wat het bewaarde en opnieuw vernietigde" \
  "$(echo "$uitvoer" | grep -E ': (oordelen bewaard|verklaringen bewaard|opnieuw vernietigd) ' | sed 's/^[^:]*: //' | tr '\n' ',')" \
  "oordelen bewaard 1,verklaringen bewaard 1,opnieuw vernietigd 1,"
geval "GC-189: M-1 is niet terug; de verklaring en de auditregel 'vernietigen' van 2042-02-18 staan er, en die van het herstel" \
  "$(sql_proef "select (select count(*) from melding where id = 'M-1')
    || ' ' || (select count(*) from vernietigingsverklaring where zaak = 'M-1'
      and (vernietigd_op at time zone 'Europe/Amsterdam')::date = '2042-02-18')
    || ' ' || (select count(*) from audit where object_id = 'M-1' and handeling = 'vernietigen' and actortype = 'beheer'
      and (tijdstip at time zone 'Europe/Amsterdam')::date = '2042-02-18')
    || ' ' || (select count(*) from audit where objecttype = 'database' and handeling like 'herstel uit %')")" "0 1 1 1"
geval "de vernietigde zaak is niet terug, met haar document, haar persoon en de herkomsten" \
  "$(sql_proef "select (select count(*) from melding where id = 'M-1') + (select count(*) from document
    where melding = 'M-1') + (select count(*) from persoon where id = 'P-1') + (select count(*)
    from herkomst where id in ('P-1-H', 'M-1-KH'))")" 0
geval "de zaak die niet vernietigd is, staat er met haar persoon en haar document" \
  "$(sql_proef "select (select count(*) from melding where id = '$merkteken-B') + (select count(*) from document
    where melding = '$merkteken-B') + (select count(*) from persoon where id = '$merkteken-PB')")" 3
geval "de verklaringen staan er zoals vóór het herstel, ook het tijdstip 'objecten verwijderd' van na de back-up" \
  "$(sql_proef "select string_agg(row_to_json(v)::text, E'\n' order by zaak) from vernietigingsverklaring v")" \
  "$verklaringen_voor"
geval "de oordelen staan er zoals vóór het herstel, ook het akkoord van na de back-up" \
  "$(sql_proef "select string_agg(row_to_json(o)::text, E'\n' order by volgnummer) from vernietigingsoordeel o")" \
  "$oordelen_voor"
geval "de lijst van objecten die nog weg moeten, is die van vóór het herstel" \
  "$(sql_proef "select string_agg(zaak || ' ' || objectsleutel, ',' order by zaak) from te_vernietigen_object")" \
  "M-1 M-1-sleutel"
geval "de auditregels van de vernietigde zaak staan er, met een regel van het opnieuw vernietigen" \
  "$(sql_proef "select string_agg(actortype || ' ' || handeling || ' ' || doel, ',' order by id) from audit
    where objecttype = 'melding' and object_id = 'M-1'")" \
  "medewerker melding indienen melding behandelen,beheer vernietigen bewaartermijn bewaken,beheer opnieuw vernietigen na herstel bewaartermijn bewaken"
geval "de audit is alleen gegroeid: het herstel en het opnieuw vernietigen erbij" \
  "$(sql_proef "select count(*) from audit")" "$((aantal_voor + 2))"
akkoord "$merkteken-B"
geval "een nieuw oordeel na het herstel krijgt een nieuw volgnummer" \
  "$(sql_proef "select count(*) || ' ' || count(distinct volgnummer) from vernietigingsoordeel")" "3 3"
geval "de rol vernietiger heeft na het herstel haar rechten" \
  "$(sql_proef "select has_table_privilege('vernietiger_$proef_gemeente', 'melding', 'DELETE')
    and has_table_privilege('vernietiger_$proef_gemeente', 'vernietigingsverklaring', 'INSERT')
    and not has_table_privilege('vernietiger_$proef_gemeente', 'audit', 'DELETE')")" t
# Nog een keer uit dezelfde back-up: de zaak komt weer niet terug, en er is niets nieuws te bewaren.
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "het tweede herstel lukt" mislukt gelukt; }
geval "een tweede herstel uit dezelfde back-up vernietigt de zaak opnieuw" \
  "$(echo "$uitvoer" | grep -c ': opnieuw vernietigd 1$') $(sql_proef "select count(*) from melding where id = 'M-1'")" \
  "1 0"
proef_ruim_gemeente_op

echo "== Geval 7b: hetzelfde voor een dossier bijzondere bijstand (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27)"
# Dossier W heeft een rij in elke tabel en wordt na de back-up vernietigd, met zijn betaling. Dossier X kreeg na de back-up alleen een oordeel.
proef_maak_gemeente
proef_migreer_tot "$laatste"
merkteken="PROEF-$(proef_willekeurig)"
sql_proef "$(inkomenszaak_sql "$merkteken-W")" >/dev/null
sql_proef "$(inkomenszaak_sql "$merkteken-X")" >/dev/null
proef_back_up "$bestand"
sql_proef "insert into vernietigingsverklaring (zaak, domein, categorie, omschrijving, bewaartermijn_jaren, grondslag, laatste_wijziging, vroegste_dag,
    aanleiding, akkoord_door, akkoord_op, vernietigd_op, systeem, versie, wijze, aantal_documenten)
  values ('$merkteken-W-IA', 'inkomen', '8.1', 'Synthetisch', 10, 'Synthetisch', '2027-06-10', '2037-06-10', 'termijn verstreken', 'proef',
    '2037-06-11T09:00:00Z', '2037-06-12T09:00:00Z', 'proef', '$laatste', 'verwijderd', 1);
  insert into te_vernietigen_object (zaak, objectsleutel) values ('$merkteken-W-IA', '$merkteken-W-ID')"
oordeel_van_w=$(sql_proef "select row_to_json(o)::text from inkomensvernietigingsoordeel o where aanvraag = '$merkteken-W-IA'")
sql_proef "$(inkomenszaak_weg_sql "$merkteken-W")" >/dev/null
# inkomenszaak_weg_sql ruimt ook het oordeel en het team op; bij vernietigen blijven die.
sql_proef "insert into team (id, naam, domein) values ('$merkteken-W-IT', 'Proefteam Inkomen', 'inkomen');
  insert into inkomensvernietigingsoordeel overriding system value
    select * from json_populate_record(null::inkomensvernietigingsoordeel, '$oordeel_van_w'::json);
  insert into inkomensvernietigingsoordeel (aanvraag, oordeel, gesloten_op, geen_bezwaar, actor, tijdstip)
    values ('$merkteken-X-IA', 'akkoord', '2027-06-10T09:00:00Z', true, 'proef', '2037-06-12T10:00:00Z')"
inkomensoordelen() { sql_proef "select string_agg(row_to_json(o)::text, E'\n' order by volgnummer) from inkomensvernietigingsoordeel o"; }
inkomensoordelen_voor=$(inkomensoordelen)
x_voor=$(sql_proef "$(rijen_per_tabel_sql "$merkteken-X" inkomensaanvraag)")
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "het herstel met een vernietigd dossier van Inkomen lukt" mislukt gelukt; }
geval "het herstel telt het dossier mee, en het oordeel van na de back-up" \
  "$(echo "$uitvoer" | grep -E ': (oordelen bewaard|verklaringen bewaard|opnieuw vernietigd) ' | sed 's/^[^:]*: //' | tr '\n' ',')" \
  "oordelen bewaard 1,verklaringen bewaard 1,opnieuw vernietigd 1,"
geval "van het dossier van Inkomen is niets terug, ook geen betaling en geen persoon" \
  "$(sql_proef "$(rijen_per_tabel_sql "$merkteken-W")" | grep -v ' 0 ' | cut -d' ' -f1 | tr '\n' ' ')" \
  "audit inkomensvernietigingsoordeel te_vernietigen_object team team_geschiedenis vernietigingsverklaring "
geval "de auditregel van het opnieuw vernietigen staat bij Inkomen, met het eigen doel" \
  "$(sql_proef "select string_agg(actortype || ' ' || handeling || ' ' || objecttype || ' ' || doel, ',') from audit where object_id = '$merkteken-W-IA'")" \
  "beheer opnieuw vernietigen na herstel inkomensaanvraag bewaartermijn inkomen bewaken"
geval "de oordelen over dossiers van Inkomen staan er zoals vóór het herstel" "$(inkomensoordelen)" "$inkomensoordelen_voor"
geval "het andere dossier van Inkomen staat er nog helemaal" \
  "$(diff <(echo "$x_voor") <(sql_proef "$(rijen_per_tabel_sql "$merkteken-X" inkomensaanvraag)") || true)" ""
sql_proef "insert into inkomensvernietigingsoordeel (aanvraag, oordeel, gesloten_op, geen_bezwaar, actor, tijdstip)
  values ('$merkteken-X-IA', 'akkoord', '2027-06-10T09:00:00Z', true, 'proef', '2037-06-13T10:00:00Z')"
geval "een nieuw oordeel bij Inkomen krijgt na het herstel een nieuw volgnummer" \
  "$(sql_proef "select count(*) = count(distinct volgnummer) from inkomensvernietigingsoordeel")" t
proef_ruim_gemeente_op

echo "== Geval 8: geen betaling gaat twee keer weg (R-069 van inkomen; ADR-0049; V-I10, V-I21)"
# In de back-up is de opdracht van zaak A vrijgegeven en nog niet aangeboden. Daarna neemt het financiële systeem haar aan, geeft de inwoner een ander
# rekeningnummer door, en ontstaat zaak B met een uitgevoerde betaling. Zonder het journaal zou het proces A na het herstel nog een keer aanbieden.
proef_maak_gemeente
proef_migreer_tot "$laatste"
betaalgemeente=$proef_gemeente
financieel="$map/financieel.json" # wat het financiële systeem ontving; het staat buiten de database, dus buiten het herstel
betaalronde() { # [kenmerk van een betaling die al is uitgevoerd]: het echte betaalproces, als betaler_<gemeente>, tegen een financieel systeem dat telt.
  # Geeft het aantal opdrachten dat het systeem ooit ontving.
  node --input-type=module -e "
    const [dist, bestand, uitgevoerd] = process.argv.slice(1);
    const { existsSync, readFileSync, writeFileSync } = await import('node:fs');
    const { leesBetalerConfiguratie } = await import(dist + '/gemeente/configuratie.js');
    const { GemeenteDatabases } = await import(dist + '/gemeente/gemeente-databases.js');
    const { BetalerOpslag } = await import(dist + '/inkomen/adapters/database/betaler-opslag.js');
    const { Betaler } = await import(dist + '/inkomen/application/betaler.js');
    const ontvangen = existsSync(bestand) ? JSON.parse(readFileSync(bestand, 'utf8')) : [];
    if (uitgevoerd) ontvangen.push([uitgevoerd, 'uitgevoerd']);
    const standen = (kenmerk) => ontvangen.filter((o) => o[0] === kenmerk).slice(0, 1).map(([, stand]) => ({ stand, reden: null }));
    const systeem = {
      vraagNa: async (gemeente, kenmerk) => standen(kenmerk),
      ontvangenSinds: async () => ontvangen.map(([kenmerk]) => ({ kenmerk, naam: 'Nora Synthetisch', rekeningnummer: 'NL91ABNA0417164300',
        bedrag: 19600, ontvangenOp: new Date().toISOString(), standen: standen(kenmerk) })),
      biedAan: async (gemeente, { kenmerk }) => { ontvangen.push([kenmerk, 'aangenomen']); return standen(kenmerk); },
    };
    const configuratie = leesBetalerConfiguratie(process.env);
    const databases = new GemeenteDatabases(configuratie);
    try {
      const verslag = await new Betaler(new BetalerOpslag(databases), systeem, { navraagNaSeconden: 1 })
        .ronde(configuratie.gemeenten[0].gemeente, () => new Date().toISOString());
      if (verslag.onverwacht.length > 0) throw new Error('een onverwachte fout in de ronde');
      writeFileSync(bestand, JSON.stringify(ontvangen));
      console.log(ontvangen.length);
    } finally { await databases.onModuleDestroy(); }" "$PWD/apps/api/dist" "$financieel" "$@"
}
journaal() {
  local tabel
  for tabel in betaalopdracht betaalrekening betaalvrijgave betaalpoging betaalantwoord betaalbeslissing betaalafhandeling; do
    sql_proef "select '$tabel ' || row_to_json(t)::text from $tabel t order by 1"
  done
}
hervat() { # als rol van Inkomen; geeft 'gelukt' of de melding van de database
  local melding
  if melding=$(pg psql -X -q -t -A -v ON_ERROR_STOP=1 -U "inkomen_$proef_gemeente" -d "gemeente_$proef_gemeente" -c "insert into betaalhervatting
      (stop, actor, rol, tijdstip) select s.id, 'proef-udo', 'uitkeringsadministrateur', now() from betaalstop s
      where s.id not in (select stop from betaalhervatting)" 2>&1); then echo gelukt; return; fi
  grep -oE 'zonder besluit|zijn niet bekend|gevonden betaling|met het financiële systeem vergeleken' <<<"$melding" || echo "$melding"
}
zaak="PROEF-$(proef_willekeurig)"
sql_proef "$(inkomenszaak_sql "$zaak-A")" >/dev/null
sql_proef "delete from betaalantwoord; delete from betaalbeslissing; delete from betaalpoging;
  insert into audit (gemeente, actor, handeling, objecttype, object_id, doel) values ('$proef_gemeente', 'proef', 'proef', 'inkomensbetaling', 'proef', 'proef')"
moment=$(sql_proef "select max(tijdstip) from audit")
bestand="$map/$proef_gemeente.dump"
proef_back_up "$bestand"
geval "na de back-up neemt het financiële systeem de opdracht van A aan" "$(betaalronde)" 1
sql_proef "$(inkomenszaak_sql "$zaak-B" | grep -v "insert into parameter")" >/dev/null
sql_proef "insert into inkomensrekening (aanvraag, volgnummer, rekeningnummer, herkomst, vastgelegd_door, vastgelegd_op)
  values ('$zaak-A-IA', 2, 'NL20INGB0001234567', 'medewerker', 'proef-ivo', now())"
# Alleen om te zien dat de rij een herstel overleeft; bij een betaling die is uitgevoerd, weigert de trigger haar.
sql_proef "alter table betaalafhandeling disable trigger user;
  insert into betaalafhandeling (kenmerk, betaald_op, toelichting, actor, rol, tijdstip)
    values (md5('$zaak-B'), current_date, 'Synthetisch', 'proef-udo', 'uitkeringsadministrateur', now());
  alter table betaalafhandeling enable trigger user"
journaal_voor=$(journaal)
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "herstel lukt" mislukt gelukt; }
geval "het herstel meldt de bewaarde opdracht, en dat het journaal bekend is" \
  "$(echo "$uitvoer" | grep -E ': betaal' | sed 's/^[^:]*: //' | tr '\n' ',')" "betaalopdrachten bewaard 1,betaaljournaal bekend,"
geval "V-I10: het betaaljournaal staat er zoals vóór het herstel, ook de betaling van zaak B, die zelf weg is" \
  "$(diff <(echo "$journaal_voor") <(journaal) || true)$(sql_proef "select count(*) from inkomensaanvraag where id = '$zaak-B-IA'")" 0
geval "het andere rekeningnummer van zaak A staat er nog" \
  "$(sql_proef "select string_agg(rekeningnummer, ',' order by volgnummer) from inkomensrekening")" "NL91ABNA0417164300,NL20INGB0001234567"
geval "er is één betaalstop, met het laatste moment uit de back-up" \
  "$(sql_proef "select string_agg(journaal_bekend::text || ' ' || (sinds = '$moment')::text, ',') from betaalstop")" "true true"
geval "de triggers op het journaal werken weer" \
  "$(sql_proef "select count(*) from pg_trigger where tgrelid::regclass::text like 'betaal%' and not tgisinternal and tgenabled <> 'O'")" 0
geval "zonder vergelijking kan het betalen niet aan" "$(hervat)" "met het financiële systeem vergeleken"
geval "V-I10: na het herstel telt het financiële systeem nog steeds één opdracht van A en één van B" "$(betaalronde "$(sql_proef "select md5('$zaak-B')")")" 2
geval "het proces vergeleek de opdracht van A" "$(sql_proef "select string_agg(uitkomst, ',') from betaalvergelijking")" "gelijk"
geval "de betaling van zaak B moet een mens eerst nagaan" "$(hervat)" "zonder besluit"
sql_proef "insert into betaling_nagegaan (stop, kenmerk, actor, rol, tijdstip)
  select id, md5('$zaak-B'), 'proef-udo', 'uitkeringsadministrateur', now() from betaalstop"
geval "daarna kan het betalen weer aan" "$(hervat)" gelukt
geval "en gaat er nog steeds niets twee keer weg" "$(betaalronde)" 2
journaal_voor=$(journaal)
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "het tweede herstel lukt" mislukt gelukt; }
geval "een tweede herstel houdt het journaal, de eerste stop en wat een mens deed, en legt het betalen opnieuw stil" \
  "$(diff <(echo "$journaal_voor") <(journaal) || true)$(sql_proef "select (select count(*) from betaalstop) || ' '
    || (select count(*) from betaalhervatting) || ' ' || (select count(*) from betaling_nagegaan)")" "2 1 1"
geval "en weer gaat er niets twee keer weg" "$(betaalronde)" 2
# V-I21: de hele database is weg, en komt terug uit de back-up van vóór de betaling.
proef_ruim_gemeente_op
proef_maak_gemeente "$betaalgemeente"
proef_migreer_tot "$laatste"
uitvoer=$(proef_herstel "$bestand" --toegang-uit-back-up --zonder-volledig-register) || { echo "$uitvoer"; geval "herstel in een lege database lukt" mislukt gelukt; }
geval "V-I21: het herstel meldt dat het journaal niet bekend is" "$(echo "$uitvoer" | grep -c ': betaaljournaal niet bekend$')" 1
geval "V-I21: zonder de lijst uit het financiële systeem kan het betalen niet aan" "$(hervat)" "zijn niet bekend"
geval "V-I21: ook dan telt het financiële systeem nog steeds één opdracht van A en één van B" "$(betaalronde)" 2
geval "V-I21: het proces zag dat de opdracht van A al is aangenomen" "$(sql_proef "select string_agg(uitkomst, ',') from betaalvergelijking")" "nieuwe stand"
geval "V-I21: het las de betaling van zaak B, die hier niemand meer kent, uit het financiële systeem" \
  "$(sql_proef "select string_agg((kenmerk = md5('$zaak-B'))::text || ' ' || array_to_string(standen, ' '), ',') from gevonden_betaling")" "true uitgevoerd"
geval "V-I21: het betalen kan niet aan zolang niemand zei bij welke aanvraag die hoort" "$(hervat)" "gevonden betaling"
sql_proef "insert into gevonden_betaling_uitkomst (kenmerk, aanvraag, actor, rol, tijdstip)
  values (md5('$zaak-B'), null, 'proef-udo', 'uitkeringsadministrateur', now())"
geval "V-I21: daarna kan het betalen weer aan" "$(hervat)" gelukt
geval "V-I21: en gaat er nog steeds niets twee keer weg" "$(betaalronde)" 2
# De back-up is nog steeds die van vóór het lezen.
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "een volgend herstel lukt" mislukt gelukt; }
geval "een volgend herstel houdt de gelezen lijst en wat een mens erbij zei" "$(sql_proef "select (select count(*) from betaallijst) || ' '
  || (select count(*) from gevonden_betaling) || ' ' || (select count(*) from gevonden_betaling_uitkomst)")" "1 1 1"
proef_ruim_gemeente_op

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
  try {
    await herstel(db, { gemeente: g.gemeente, naam: 'proef.dump', sqlBackUp: process.stdin, provider });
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

echo "== Geval 5: een back-up van een andere gemeente (#281)"
proef_maak_gemeente
proef_migreer_tot "$laatste"
andere_gemeente="$proef_gemeente"
sql_proef "insert into team (id, naam) values ('PROEF-ANDERE', 'Team van een andere gemeente');
  insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$proef_gemeente', 'proef', 'raadplegen', 'melding', 'PROEF-ANDERE', 'voor de back-up')"
met_grants="$map/andere-gemeente.dump"
zonder_grants="$map/andere-gemeente-zonder-grants.dump"
proef_back_up "$met_grants"
pg pg_dump -Fc --inserts "$proef_rijen" --no-acl -d "gemeente_$proef_gemeente" >"$zonder_grants" ||
  proef_fout "pg_dump zonder grants"
proef_gemeente="" # de andere gemeente blijft staan tot ruim_andere_op
proef_maak_gemeente
proef_migreer_tot "$laatste"
audit_voor=$(alles)
schema_voor=$(proef_schema)
uitvoer=$(proef_herstel "$met_grants") && geval "herstel weigert een back-up van een andere gemeente" gelukt geweigerd
geval "herstel meldt de andere gemeente, op de grants" "$(echo "$uitvoer" |
  grep -c ": herstel geweigerd, niets veranderd: de back-up is van een andere gemeente: een grant aan [a-z]*_$andere_gemeente$")" 1
uitvoer=$(proef_herstel "$zonder_grants") &&
  geval "herstel weigert een back-up van een andere gemeente zonder grants" gelukt geweigerd
geval "herstel meldt de andere gemeente, op de audit" "$(echo "$uitvoer" |
  grep -c ": herstel geweigerd, niets veranderd: de back-up is van een andere gemeente: de audit noemt een andere gemeente$")" 1
geval "de audit is niet veranderd" "$(alles)" "$audit_voor"
geval "het schema is niet veranderd" "$(proef_schema)" "$schema_voor"
geval "geen gegevens van de andere gemeente" "$(sql_proef "select count(*) from team where id = 'PROEF-ANDERE'")" 0
proef_ruim_gemeente_op
ruim_andere_op

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Herstel uit een back-up van vóór een migratie lukt; een migratie die faalt en een back-up van een andere gemeente veranderen niets."
