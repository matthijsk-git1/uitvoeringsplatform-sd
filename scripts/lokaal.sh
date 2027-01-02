#!/bin/bash
# Start het hele platform lokaal met één commando: postgres, Keycloak, de objectopslag (ADR-0030) en
# Mailpit (ADR-0031) in infra/compose, de migraties, synthetische demomeldingen, de API, de BFF en de
# werkplek in de devserver, de BFF en het portaal van de inwoner (ADR-0026), de kennisgever, de ketenverzender en het betaalproces.
# Ctrl-C stopt API, BFF's, werkplek, portaal, kennisgever, ketenverzender en betaalproces; de infra blijft draaien tot `pnpm infra:down`.
#
# Maakt `.env` aan met willekeurige wachtwoorden als die nog niet bestaat. Per start krijgen
# de clients werkplek (ADR-0018) en portaal (ADR-0026) en de testgebruikers een vers secret en
# wachtwoord via de Admin REST API van Keycloak; die staan alleen in het geheugen van dit proces en
# op het scherm, nooit in een bestand. Vereist Docker, jq, openssl en de poorten 3000, 3001, 3002,
# 5173 en 5174, en voor de infra 1025, 5432, 8025, 8080 en 8333.
set -euo pipefail
cd "$(dirname "$0")/.."

fout() { echo "FOUT: $1" >&2; exit 1; }
stap() { echo; echo "== $1"; }

docker info >/dev/null 2>&1 || fout "Docker draait niet."
for programma in jq openssl curl node pnpm; do
  command -v "$programma" >/dev/null || fout "$programma ontbreekt."
done
for poort in 3000 3001 3002 3004 5173 5174; do
  if curl -s -o /dev/null "http://localhost:$poort/"; then
    fout "poort $poort is bezet (draait er nog een API, BFF, devserver of betaalproces?)"
  fi
done

if [ ! -f .env ]; then
  stap ".env aanmaken met willekeurige wachtwoorden"
  while IFS= read -r regel || [ -n "$regel" ]; do
    case "$regel" in
      *_PASSWORD=* | *_GEHEIM=*) echo "${regel%%=*}=$(openssl rand -hex 16)" ;;
      *) echo "$regel" ;;
    esac
  done <.env.example >.env
else
  # Een bestaande .env van vóór een nieuwe variabele (zoals de objectopslag, ADR-0030): alleen wat
  # ontbreekt erbij, met een willekeurig wachtwoord; niets bestaands verandert.
  while IFS= read -r regel || [ -n "$regel" ]; do
    case "$regel" in
      [A-Z]*=*) ;;
      *) continue ;;
    esac
    grep -q "^${regel%%=*}=" .env && continue
    case "$regel" in
      *_PASSWORD=* | *_GEHEIM=*) echo "${regel%%=*}=$(openssl rand -hex 16)" ;;
      *) echo "$regel" ;;
    esac >>.env
    echo "toegevoegd aan .env: ${regel%%=*}"
  done <.env.example
fi
set -a
# shellcheck source=/dev/null
. ./.env
set +a
: "${DB_HOST:=127.0.0.1}" "${DB_PORT:=5432}" "${GEMEENTEN:=vlietdorp,heuvelstad}"
: "${KEYCLOAK_URL:=http://127.0.0.1:8080}" "${API_AUDIENCE:=uitvoeringsplatform-api}"
: "${OBJECTOPSLAG_URL:=http://127.0.0.1:8333}"
# Mailpit (ADR-0031): lokaal SMTP zonder TLS op 127.0.0.1, zoals postgres.
# Het financiële systeem is nagebootst (ADR-0049, optie 5A): een eigen proces op 127.0.0.1.
: "${FINANCIEEL_SYSTEEM:=nagebootst}" "${FINANCIEEL_SYSTEEM_URL:=http://127.0.0.1:3004}"
export FINANCIEEL_SYSTEEM FINANCIEEL_SYSTEEM_URL
: "${SMTP_HOST:=127.0.0.1}" "${SMTP_PORT:=1025}" "${SMTP_TLS:=nee}"
export DB_HOST DB_PORT GEMEENTEN KEYCLOAK_URL API_AUDIENCE OBJECTOPSLAG_URL SMTP_HOST SMTP_PORT SMTP_TLS
gemeenten=$(echo "$GEMEENTEN" | tr ',' ' ')
hoofdletters() { echo "$1" | tr '[:lower:]' '[:upper:]'; }

if [ ! -d node_modules ]; then
  stap "Dependencies installeren"
  pnpm install --frozen-lockfile
fi

stap "Postgres, Keycloak, de objectopslag en Mailpit starten"
pnpm --silent infra:up

stap "Databaserollen die in een ouder volume nog ontbreken (ADR-0050)"
pnpm --silent --filter @uitvoeringsplatform/api rollen --voer-uit

stap "Migraties per gemeente"
pnpm --silent --filter @uitvoeringsplatform/api migreer

# Een eigen database op dezelfde postgres: een herstel van een gemeente zet haar niet terug. Er gaat niets weg.
stap "Database van het nagebootste financiële systeem (ADR-0049)"
node apps/api/dist/financieel-nagebootst/inrichten-cli.js

stap "Landelijke bedragen van Inkomen (ADR-0048)"
pnpm --silent --filter @uitvoeringsplatform/api normen "$PWD/infra/normen/inkomen.json" --voer-uit

# Verzonnen wijken bij de adressen van de testpersonen (R-081); elke start leest dezelfde tabel opnieuw in. Heuvelstad krijgt er geen: daar zegt het
# scherm van de beheerder dat de tabel nog ontbreekt.
stap "Wijken en adressen van Vlietdorp (R-081)"
pnpm --silent --filter @uitvoeringsplatform/api wijken vlietdorp "$PWD/infra/wijken/voorbeeld-adressen.csv" "$PWD/infra/wijken/voorbeeld-wijken.csv" 2026-08-01 --voer-uit

# De API leest ze bij de start (ADR-0039); ze staan niet in de repository. Ligt de zip er al, dan haalt het niets op.
stap "XSD's van iWmo 3.2 (istandaarden.nl, op checksum)"
bash scripts/ci/iwmo-xsd.sh
bash scripts/ci/ijw-xsd.sh

stap "Keycloak: secrets van de clients werkplek en portaal en wachtwoorden van de testgebruikers"
beheertoken=$(curl -sf -X POST "$KEYCLOAK_URL/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli \
  --data-urlencode "username=$KEYCLOAK_ADMIN_USER" --data-urlencode "password=$KEYCLOAK_ADMIN_PASSWORD" |
  jq -r .access_token) || fout "aanmelden als Keycloak-beheerder"
kc() { curl -sf -H "Authorization: Bearer $beheertoken" -H 'Content-Type: application/json' "$@"; }

aanmeldgegevens=""
for gemeente in $gemeenten; do
  for app in werkplek portaal; do
    client=$(kc "$KEYCLOAK_URL/admin/realms/$gemeente/clients?clientId=$app" | jq -r '.[0].id // empty')
    [ -n "$client" ] || fout "client $app ontbreekt in realm $gemeente (na een realmwijziging eerst pnpm infra:down)"
    secret=$(kc -X POST "$KEYCLOAK_URL/admin/realms/$gemeente/clients/$client/client-secret" | jq -r '.value // empty')
    [ -n "$secret" ] || fout "secret van de client $app in $gemeente"
    export "$(hoofdletters "$app")_CLIENT_SECRET_$(hoofdletters "$gemeente")=$secret"
  done

  gebruikers=$(kc "$KEYCLOAK_URL/admin/realms/$gemeente/users?briefRepresentation=true" |
    jq -r '.[] | select(.username | startswith("service-account-") | not) |
      "\(.username) \(.id) \([.firstName, .lastName] | map(select(. != null and . != "")) | join(" "))"')
  while read -r gebruiker id naam; do
    [[ "$gebruiker" =~ ^[a-z]+$ && "$id" =~ ^[0-9a-f-]{36}$ ]] || fout "onverwachte gebruiker in $gemeente: $gebruiker $id"
    wachtwoord=$(openssl rand -base64 12 | tr -d '/+=')
    kc -X PUT "$KEYCLOAK_URL/admin/realms/$gemeente/users/$id/reset-password" \
      -d "{\"type\":\"password\",\"value\":\"$wachtwoord\",\"temporary\":false}" >/dev/null ||
      fout "wachtwoord zetten voor $gebruiker in $gemeente"
    aanmeldgegevens="$aanmeldgegevens$(printf '  %-12s %-10s %s' "$gemeente" "$gebruiker" "$wachtwoord")"$'\n'
    printf -v "ID_$(hoofdletters "$gebruiker")" '%s' "$id"
    # De synthetische naam uit de realm (firstName en lastName), voor de tabel medewerker (ADR-0034); pas
    # gecontroleerd waar hij in SQL komt (medewerkers hieronder).
    printf -v "NAAM_$(hoofdletters "$gebruiker")" '%s' "$naam"
  done <<<"$gebruikers"
done

# Synthetische demomeldingen, zodat de werkvoorraad niet leeg is. Een melding heeft hier alleen
# een ID, een meldingsdatum, een toewijzing, een status en een team (ADR-0020): geen
# persoonsgegevens. In Vlietdorp liggen ze bij het demoteam Team Noord, met Tara als teamleider en
# Fatima en Daan als consulent; in Heuvelstad bij het standaardteam. Het ID is DEMO-, de gemeente en een volgnummer;
# het zegt niet bij wie de melding ligt, want dat verandert (overdragen, herverdelen). Bij wie ze bij de start ligt, staat
# hieronder in de terminal; in de werkplek staat het in de kolom Toegewezen van de teamwerkvoorraad. De meldingsdata liggen relatief aan
# vandaag, verspreid over de termijnstatussen van R-002; de precieze status hangt af van de
# verschuiving uit R-001. Elke start verwijdert alle DEMO-meldingen en zet ze opnieuw neer, in
# hun begintoestand, net als de leden van het demoteam. Het team zelf blijft, want een wijk verwijst ernaar (R-082). Geschreven als beheerrol, buiten de API om, net als de database-driver van
# de acceptatietests; daarom zonder audit.
# Het standaardteam krijgt meldingen uit het portaal (ADR-0020). In de demo krijgt het per gemeente een teamleider en
# een verdeelregel (besluiten-briefing-c.md, punt 14; audit T-26), zodat een nieuwe portaalmelding ergens te zien
# is: in Heuvelstad op caseload naar Iris, in Vlietdorp niet automatisch. In Vlietdorp hoort de wijk Noord, waar Kees woont, bij Team Noord
# (R-082); de andere wijken hebben geen team. In beide teams krijgt Tara die melding als niet toegewezen in de teamwerkvoorraad. Fatima en Daan zijn in Vlietdorp
# consulent van het standaardteam (plan herverdelen en overdragen, besluit E), zodat Tara zo'n melding aan een van hen
# kan geven; de regel blijft niet automatisch, dus de melding zelf blijft eerst niet toegewezen. Ook dit gaat er bij elke
# start af en weer op. De verdeelregel blijft staan: een gebruikte versie ligt vast (ADR-0027, aanvulling 2026-12-25).
# Geldt er iets anders, dan komt er een versie boven de hoogste op het team bij. Koos een beheerder op het scherm een regel (R-076), dan blijft die staan.
demomelding() { # id, dagen geleden, ID van de consulent (gecontroleerd hierboven) of leeg, status, team
  local toewijzing="null"
  [ -n "$3" ] && toewijzing="'$3'"
  echo "('$1', current_date - $2, $toewijzing, '$4', '$5')"
}
lidmaatschap() { # team, ID van de medewerker (gecontroleerd hierboven), rol in het team
  echo "('$1', '$2', '$3')"
}
standaardteam() { # soort verdeelregel, dan per lid: ID van de medewerker (gecontroleerd hierboven) en rol
  local soort=$1 ids="" leden=""
  shift
  while [ $# -ge 2 ]; do
    ids="$ids${ids:+, }'$1'"
    leden="$leden${leden:+, }$(lidmaatschap standaard "$1" "$2")"
    shift 2
  done
  echo "delete from teamlid where team = 'standaard' and medewerker in ($ids);
    insert into teamlid (team, medewerker, rol) values $leden;
    insert into verdeelregel (id, versie, team, soort)
      select 'demo-standaard', coalesce(max(versie), 0) + 1, 'standaard', '$soort' from verdeelregel where team = 'standaard'
      having (select id || ' ' || soort from verdeelregel where team = 'standaard' order by versie desc limit 1)
        is distinct from 'demo-standaard $soort' and not coalesce(bool_or(geldt_van is not null), false);"
}
# Het Jeugdteam waar een aanvraag jeugdhulp uit het portaal terechtkomt (R-037 en R-041 van jeugd, ADR-0042). Het blijft
# staan als het er al is: aanvragen verwijzen ernaar, en het domein van een team verandert nooit (migratie 0044). De
# testmedewerkers van Jeugd gaan er bij elke start uit en weer in, zoals bij het standaardteam.
jeugdteam() { # per lid: ID van de medewerker (gecontroleerd hierboven) en rol
  local ids="" leden=""
  while [ $# -ge 2 ]; do
    ids="$ids${ids:+, }'$1'"
    leden="$leden${leden:+, }$(lidmaatschap jeugd "$1" "$2")"
    shift 2
  done
  echo "insert into team (id, naam, domein) values ('jeugd', 'Team Jeugd', 'jeugd') on conflict (id) do nothing;
    update gemeente_instelling set jeugdteam = 'jeugd';
    delete from teamlid where team = 'jeugd' and medewerker in ($ids);
    insert into teamlid (team, medewerker, rol) values $leden;"
}
# Het team waar een aanvraag voor bijzondere bijstand uit het portaal terechtkomt (R-060 en R-072 van inkomen), op dezelfde manier als het Jeugdteam, met de bewaartermijnen (R-071).
# De inkomensbesluitvormer en de uitkeringsadministrateur werken voor de hele gemeente en zitten in geen team (ADR-0050).
inkomensteam() { # per lid: ID van de medewerker (gecontroleerd hierboven) en rol
  local ids="" leden=""
  while [ $# -ge 2 ]; do
    ids="$ids${ids:+, }'$1'"
    leden="$leden${leden:+, }$(lidmaatschap inkomen "$1" "$2")"
    shift 2
  done
  echo "insert into team (id, naam, domein) values ('inkomen', 'Team Inkomen', 'inkomen') on conflict (id) do nothing;
    update gemeente_instelling set inkomensteam = 'inkomen';
    insert into ondertekening (domein, functie, mandaatbesluit)
      select 'inkomen', 'teammanager Inkomen', 'Mandaatbesluit Inkomen 2027 (synthetisch)'
      where not exists (select 1 from ondertekening where domein = 'inkomen');
    insert into bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, bewaartermijn_weken, grondslag, resultaat, domein) values
      ('8.1', 'Uitkering of inkomensvoorziening verstrekt', 10, null, 'Selectielijst gemeenten 2020, 8.1', 'verstrekt', 'inkomen'),
      ('8.2', 'Uitkering of inkomensvoorziening geweigerd', 5, null, 'Selectielijst gemeenten 2020, 8.2', 'afgewezen', 'inkomen'),
      ('8.4.1', 'Voorziening in het sociaal domein afgebroken', null, 6, 'Selectielijst gemeenten 2020, 8.4.1', 'afgebroken', 'inkomen')
      on conflict do nothing;
    delete from teamlid where team = 'inkomen' and medewerker in ($ids);
    insert into teamlid (team, medewerker, rol) values $leden;"
}
# Het beleid waar de berekening van bijzondere bijstand mee rekent (R-064 tot en met R-066 van inkomen, de tabel bij R-065): verzonnen, en per
# gemeente anders. Een bedrag verandert nooit (ADR-0048), dus alleen wat er nog niet staat, komt erbij. Zonder dit beleid rekent het systeem niet.
inkomensbeleid() { # vrijgesteld en draagkrachtpercentage in honderdste procent, drempel toepassen (1 of 0)
  echo "insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron)
    select naam, 'gemeente', eenheid, waarde, date '2027-01-01', date '2027-12-31', 'Beleidsregels bijzondere bijstand 2027 (synthetisch)'
    from (values ('vrijgesteld percentage', 'honderdste procent', $1), ('draagkrachtpercentage', 'honderdste procent', $2),
      ('draagkrachtperiode', 'maanden', 12), ('drempelbedrag toepassen', 'ja of nee', $3), ('aanvraagtermijn', 'maanden', 3))
      as beleid (naam, eenheid, waarde)
    where not exists (select 1 from parameter p where p.naam = beleid.naam);"
}
# De testmedewerkers met hun synthetische naam uit de realm in de tabel medewerker (ADR-0034), zodat een teamleider
# een collega op naam ziet (GET /mijn-teams). Een naam die er al staat, krijgt de naam uit de realm. Alleen letters,
# spaties en -, omdat de naam in SQL komt.
naampatroon='^[A-Za-z][A-Za-z -]{0,99}$'
# De beheerder en de goedkeurder horen er niet bij: hun naam komt uit de inlog zodra ze iets wijzigen (migratie 0127), en ze zijn geen teamlid.
# Ze tellen als iemand die ooit inlogde (AUD-018): anders kreeg in Heuvelstad niemand een portaalmelding voordat Iris inlogt.
medewerkers() { # gebruikersnamen (gecontroleerd hierboven)
  local gebruiker idvar naamvar waarden="" ids=""
  for gebruiker in "$@"; do
    idvar="ID_$(hoofdletters "$gebruiker")"
    naamvar="NAAM_$(hoofdletters "$gebruiker")"
    [ -n "${!idvar:-}" ] || fout "testgebruiker $gebruiker ontbreekt"
    [[ "${!naamvar:-}" =~ $naampatroon ]] || fout "geen bruikbare naam in de realm voor $gebruiker: '${!naamvar:-}'"
    waarden="$waarden${waarden:+, }('${!idvar}', '${!naamvar}')"
    ids="$ids${ids:+, }('${!idvar}')"
  done
  echo "insert into medewerker (id, weergavenaam) values $waarden
    on conflict (id) do update set weergavenaam = excluded.weergavenaam;
    insert into ooit_ingelogd (medewerker) values $ids on conflict do nothing;"
}
laad_demogegevens() { # gemeente, SQL voor het demoteam (of leeg), regels uit demomelding
  local waarden
  waarden=$(printf '%s,\n' "${@:3}" | sed '$ s/,$//')
  docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
    psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d "gemeente_$1" -c "
      delete from melding where id like 'DEMO-%';
      delete from teamlid where team like 'demo-%';
      $2
      insert into melding (id, meldingsdatum, toegewezen_aan, status, team) values
      $waarden"
}

stap "Synthetische demomeldingen"
verwachting=""
for gemeente in $gemeenten; do
  case "$gemeente" in
    vlietdorp)
      [ -n "${ID_TARA:-}" ] && [ -n "${ID_FATIMA:-}" ] && [ -n "${ID_DAAN:-}" ] ||
        fout "testgebruiker tara, fatima of daan ontbreekt in vlietdorp"
      [ -n "${ID_JOOST:-}" ] && [ -n "${ID_JASMIJN:-}" ] && [ -n "${ID_JELLE:-}" ] && [ -n "${ID_JAMILA:-}" ] ||
        fout "testgebruiker joost, jasmijn, jelle of jamila ontbreekt in vlietdorp (Keycloak heeft nog de oude realm: eerst pnpm infra:down)"
      [ -n "${ID_IMKE:-}" ] && [ -n "${ID_IVO:-}" ] && [ -n "${ID_ILONA:-}" ] && [ -n "${ID_INES:-}" ] && [ -n "${ID_UDO:-}" ] ||
        fout "testgebruiker imke, ivo, ilona, ines of udo ontbreekt in vlietdorp (Keycloak heeft nog de oude realm: eerst pnpm infra:down)"
      # Als toewijzing, zodat een fout in medewerkers het script stopt (set -e).
      namen=$(medewerkers tara fatima daan joost jasmijn jelle jamila imke ivo ilona ines udo)
      laad_demogegevens vlietdorp \
        "insert into team (id, naam) values ('demo-noord', 'Team Noord') on conflict (id) do nothing;
         insert into teamlid (team, medewerker, rol) values
         $(lidmaatschap demo-noord "$ID_TARA" teamleider),
         $(lidmaatschap demo-noord "$ID_FATIMA" consulent),
         $(lidmaatschap demo-noord "$ID_DAAN" consulent);
         $(standaardteam geen "$ID_TARA" teamleider "$ID_FATIMA" consulent "$ID_DAAN" consulent)
         insert into wijkteam (wijkcode, team) select '051890', 'demo-noord'
           where not exists (select 1 from wijkteam where wijkcode = '051890');
         $(jeugdteam "$ID_JOOST" jeugdteamleider "$ID_JASMIJN" jeugdconsulent "$ID_JELLE" jeugdconsulent)
         $(inkomensteam "$ID_IMKE" inkomensteamleider "$ID_IVO" inkomensconsulent "$ID_ILONA" inkomensconsulent)
         -- Het artikel uit de verordening waar een afwijzing op eigen mogelijkheden op steunt (R-093 van jeugd): verzonnen, en alleen in Vlietdorp.
         update gemeente_instelling set jeugd_verordening_artikel = 'Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5';
         $(inkomensbeleid 12000 5000 0)
         $namen" \
        "$(demomelding DEMO-VD-001 2 "${ID_FATIMA:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-002 12 "${ID_FATIMA:-}" 'in behandeling' demo-noord)" \
        "$(demomelding DEMO-VD-003 25 "${ID_FATIMA:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-004 33 "${ID_FATIMA:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-005 41 "${ID_FATIMA:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-006 50 "${ID_FATIMA:-}" 'in behandeling' demo-noord)" \
        "$(demomelding DEMO-VD-007 10 "${ID_DAAN:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-008 38 "${ID_DAAN:-}" nieuw demo-noord)" \
        "$(demomelding DEMO-VD-009 5 '' nieuw demo-noord)"
      # Zaken die klaar zijn, met een verleden, voor hoelang de stappen duurden (R-086); alleen in Vlietdorp, want Heuvelstad heeft geen teamleider bij Jeugd en Inkomen.
      docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
        psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d gemeente_vlietdorp <infra/demo/afgeronde-zaken.sql
      # Hoe vaak de schermen gebruikt zijn (R-087): het tellen aan, verzonnen aantallen, en genoeg consulenten om te tellen.
      docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
        psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d gemeente_vlietdorp <infra/demo/schermgebruik.sql
      # Een nagebootste aanbieder vraagt na een verwijzing door de huisarts hulp voor Esmee (R-110 van jeugd; testpersoon uit B-030). Eén keer per omgeving.
      docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
        psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d gemeente_vlietdorp <<SQL
insert into nagebootst_verzoekbericht (id, inhoud)
select 'DEMO00000001', replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    \$xml\$$(cat infra/demo/verzoek-jeugdhulp.xml)\$xml\$,
    '%AFZENDER%', a.agb_code), '%ONTVANGER%', g.gemeentecode), '%IDENTIFICATIE%', 'DEMO00000001'),
    '%DAGTEKENING%', to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM-DD')), '%BSN%', '999999941'), '%GEBOORTEDATUM%', '2020-05-01'),
    '%ACHTERNAAM%', 'Ederveen'), '%VOORNAMEN%', 'Esmee'), '%REFERENTIE%', 'DEMO-VERWIJZING-1'), '%CATEGORIE%', p.categorie), '%CODE%', p.code),
    '%INGANGSDATUM%', to_char(now() + interval '14 days', 'YYYY-MM-DD')), '%EINDDATUM%', to_char(now() + interval '194 days', 'YYYY-MM-DD'))
  from jeugdproduct p join aanbieder a on a.id = p.aanbieder cross join gemeente_instelling g
  where p.voorziening = 'jeugdhulp-ambulant' and a.agb_code is not null and g.gemeentecode is not null
    and not exists (select 1 from jeugdontvangenbericht where identificatie = 'DEMO00000001')
  order by p.id limit 1
  on conflict (id) do nothing;
SQL
      echo "ok: vlietdorp (Team Noord: fatima 6, daan 2, niet toegewezen 1; tara teamleider, met de wijk Noord; tara ook van het standaardteam, zonder automatisch verdelen, en fatima en daan als consulent; namen van tara, fatima en daan; Team Jeugd: joost teamleider, jasmijn en jelle als consulent; Team Inkomen: imke teamleider, ivo en ilona als consulent)"
      verwachting="$verwachting  vlietdorp    fatima     6 meldingen: DEMO-VD-001 tot en met 006
  vlietdorp    daan       2 meldingen: DEMO-VD-007 en 008
  vlietdorp    tara       teamleider van Team Noord en van het standaardteam: in de werkplek de teamwerkvoorraad,
                          herverdelen en werk overdragen (de demo: docs/demo/werkplek-en-portaal.md);
                          GET /api/teamwerkvoorraad geeft alle 9 DEMO-VD-*, ook DEMO-VD-009, en elke nieuwe
                          portaalmelding van Vlietdorp, aan niemand toegewezen (de teams verdelen niet automatisch): die van
                          kees bij Team Noord, door zijn wijk, en de andere bij het standaardteam;
                          GET /api/mijn-teams geeft het Standaardteam en Team Noord, elk met Daan en Fatima op naam;
                          ook toetser en besluitvormer (ADR-0037; Vlietdorp toetst elke beschikking), nog zonder scherm
  (DEMO-VD-009 is aan niemand toegewezen en hoort bij geen consulent te staan)
  vlietdorp    joost      teamleider van Team Jeugd: in de werkplek elke aanvraag voor jeugdhulp uit het portaal, zonder
                          de inhoud, om toe te wijzen of te herverdelen; geen melding van de Wmo; ook een zaak voor Esmee na
                          een verwijzing door de huisarts, die een nagebootste aanbieder stuurde (kort na de start)
  vlietdorp    jasmijn    jeugdconsulent in Team Jeugd: ziet een aanvraag pas als joost haar toewijst; jelle ook
  vlietdorp    jamila     jeugdbesluitvormer: stelt een besluit over jeugdhulp vast dat jasmijn of jelle aanbood; geen
                          beschikking van de Wmo
  vlietdorp    karolien   inwoner: in het portaal jeugdhulp aanvragen voor haar kind Kyona (zij heeft als enige het gezag)
  vlietdorp    karel      inwoner: ook ouder van Kyona, zonder gezag; ziet in het portaal geen kind en geen aanvraag
  vlietdorp    edwina     inwoner: heeft samen met ewald het gezag over Esmee; elk van beiden kan voor haar aanvragen, en de
                          consulent legt vast wat de andere ouder ervan vindt
  vlietdorp    imke       teamleider van Team Inkomen: in de werkplek elke aanvraag voor bijzondere bijstand, zonder de
                          inwoner of de bedragen, om toe te wijzen of te herverdelen
  vlietdorp    ivo        inkomensconsulent in Team Inkomen: ziet een aanvraag pas als imke haar toewijst; ilona ook
  vlietdorp    ines       inkomensbesluitvormer: stelt een besluit over bijzondere bijstand vast dat ivo of ilona aanbood
  vlietdorp    udo        uitkeringsadministrateur: nog zonder scherm
  vlietdorp    kees       inwoner: in het portaal melden, en vanaf 1 januari 2027 bijzondere bijstand aanvragen (de landelijke bedragen
                          beginnen dan)
  vlietdorp    bram       beheerder (ADR-0035): in de werkplek Teams en medewerkers (/beheer) en welk team een wijk heeft
                          (/beheer/inrichting/wijken) en hoe vaak de schermen gebruikt worden (/beheer/inrichting/gebruik), geen werkvoorraad
  vlietdorp    gijs       goedkeurder (ADR-0052): keurt een voorstel van bram goed of wijst het af (/beheer/goedkeuren)
" ;;
    heuvelstad)
      [ -n "${ID_HANNA:-}" ] && [ -n "${ID_IRIS:-}" ] || fout "testgebruiker hanna of iris ontbreekt in heuvelstad"
      [ -n "${ID_JORIEN:-}" ] || fout "testgebruiker jorien ontbreekt in heuvelstad (Keycloak heeft nog de oude realm: eerst pnpm infra:down)"
      [ -n "${ID_INGE:-}" ] || fout "testgebruiker inge ontbreekt in heuvelstad (Keycloak heeft nog de oude realm: eerst pnpm infra:down)"
      namen=$(medewerkers hanna iris jorien inge)
      laad_demogegevens heuvelstad \
        "$(standaardteam caseload "$ID_HANNA" teamleider "$ID_IRIS" consulent)
         $(jeugdteam "$ID_JORIEN" jeugdconsulent)
         $(inkomensteam "$ID_INGE" inkomensconsulent)
         $(inkomensbeleid 10000 3500 1)
         $namen" \
        "$(demomelding DEMO-HS-001 7 "${ID_IRIS:-}" nieuw standaard)" \
        "$(demomelding DEMO-HS-002 30 "${ID_IRIS:-}" nieuw standaard)" \
        "$(demomelding DEMO-HS-003 40 "${ID_IRIS:-}" 'in behandeling' standaard)" \
        "$(demomelding DEMO-HS-004 46 "${ID_IRIS:-}" nieuw standaard)"
      echo "ok: heuvelstad (iris 4; hanna teamleider van het standaardteam, met een regel op caseload; namen van hanna, iris, jorien en inge; Team Jeugd: jorien als consulent, nog zonder teamleider; Team Inkomen: inge als consulent, nog zonder teamleider)"
      verwachting="$verwachting  heuvelstad   iris       4 meldingen: DEMO-HS-001 tot en met 004, niets uit vlietdorp
  heuvelstad   iris       krijgt ook elke nieuwe portaalmelding van Heuvelstad (regel op caseload, de enige consulent)
  heuvelstad   hanna      teamleider van het standaardteam: GET /api/teamwerkvoorraad geeft de 4 DEMO-HS-*
                          en de portaalmeldingen van Heuvelstad; GET /api/mijn-teams het Standaardteam met Iris op naam;
                          ook besluitvormer (ADR-0037; Heuvelstad toetst niet), nog zonder scherm
  heuvelstad   jorien     jeugdconsulent in Team Jeugd, met een lege werkvoorraad: niets uit vlietdorp
  heuvelstad   inge       inkomensconsulent in Team Inkomen, met een lege werkvoorraad: niets uit vlietdorp
  heuvelstad   lotte      beheerder (ADR-0035): in de werkplek Teams en medewerkers (/beheer), geen werkvoorraad
  heuvelstad   greet      beheerder en goedkeurder (ADR-0052): keurt een voorstel van lotte goed, nooit een van zichzelf
" ;;
    *) echo "geen demomeldingen voor $gemeente" ;;
  esac
done

# Wat in deze omgeving blijft staan (#275). Meldingen uit het portaal die aan niemand zijn toegewezen, blijven in de
# teamwerkvoorraad van het standaardteam of van Team Noord, en de audit groeit bij elke weergave met een regel per rij. lokaal.sh gooit
# ze niet weg: het kunnen meldingen zijn die iemand in de demo met de hand maakte. Boven de grens zegt het hoe je
# schoon begint. Lidmaatschappen van teams uit testruns van vóór #275 tellen mee; de tests ruimen die nu zelf op.
GROEI_GRENS=25
groei=""
for gemeente in $gemeenten; do
  aantallen=$(docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
    psql -At -F ' ' -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d "gemeente_$gemeente" -c "
      select
        (select count(*) from melding where team in ('standaard', 'demo-noord') and toegewezen_aan is null
           and status <> 'afgerond' and id not like 'DEMO-%'),
        (select count(*) from teamlid where team <> 'standaard' and team not like 'demo-%')") ||
    fout "de omvang van de teamwerkvoorraad in $gemeente is niet te lezen"
  read -r open_meldingen testteamleden <<<"$aantallen"
  if [ "$open_meldingen" -gt "$GROEI_GRENS" ] || [ "$testteamleden" -gt 0 ]; then
    groei="$groei  $gemeente: $open_meldingen meldingen uit het portaal aan niemand toegewezen, $testteamleden lidmaatschappen van teams uit testruns
"
  fi
done

stap "API en BFF bouwen"
pnpm --silent --filter @uitvoeringsplatform/api build
pnpm --silent --filter @uitvoeringsplatform/bff build

logs=$(mktemp -d)
pids=""
stoppen() {
  trap - EXIT INT TERM
  echo; echo "API, BFF's, werkplek, portaal, kennisgever, ketenverzender en betaalproces stoppen. De infra draait door; weggooien met: pnpm infra:down"
  # shellcheck disable=SC2086
  [ -n "$pids" ] && kill $pids >/dev/null 2>&1
  wait 2>/dev/null
  exit 0
}
trap stoppen EXIT INT TERM
wacht_op() { # naam, url, logbestand
  curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "$2" ||
    { tail -20 "$3"; fout "$1 start niet"; }
  echo "ok: $1 op $2"
}

stap "API, BFF's, werkplek, portaal, kennisgever, ketenverzender en betaalproces starten (logs in $logs)"
# De verzoeken van aanbieders (R-110 van jeugd) elke 10 seconden, zoals de ketenverzender.
JEUGDVERZOEKEN_INTERVAL_SECONDEN=10 HOST=127.0.0.1 PORT=3000 node apps/api/dist/main.js >"$logs/api.log" 2>&1 &
pids="$pids $!"
wacht_op API http://127.0.0.1:3000/health "$logs/api.log"
HOST=127.0.0.1 BFF_PORT=3001 API_URL=http://127.0.0.1:3000 WERKPLEK_URL=http://localhost:5173 \
  node apps/bff/dist/main.js >"$logs/bff.log" 2>&1 &
pids="$pids $!"
wacht_op BFF http://127.0.0.1:3001/health "$logs/bff.log"
(cd apps/werkplek && BFF_PORT=3001 exec node node_modules/vite/bin/vite.js --logLevel warn) >"$logs/werkplek.log" 2>&1 &
pids="$pids $!"
wacht_op werkplek http://localhost:5173/ "$logs/werkplek.log"
HOST=127.0.0.1 BFF_PORT=3002 BFF_APP=portaal API_URL=http://127.0.0.1:3000 PORTAAL_URL=http://localhost:5174 \
  node apps/bff/dist/main.js >"$logs/bff-portaal.log" 2>&1 &
pids="$pids $!"
wacht_op "BFF van het portaal" http://127.0.0.1:3002/health "$logs/bff-portaal.log"
(cd apps/portaal && BFF_PORT=3002 exec node node_modules/vite/bin/vite.js --logLevel warn) >"$logs/portaal.log" 2>&1 &
pids="$pids $!"
wacht_op portaal http://localhost:5174/ "$logs/portaal.log"
# De kennisgever (ADR-0031) elke 10 seconden, zodat de mail in Mailpit snel te zien is.
KENNISGEVER_INTERVAL_SECONDEN=10 PORTAAL_URL=http://localhost:5174 \
  node apps/api/dist/kennisgever/main.js >"$logs/kennisgever.log" 2>&1 &
pids="$pids $!"
for _ in $(seq 1 30); do
  grep -q "eerste ronde klaar" "$logs/kennisgever.log" && break
  sleep 1
done
grep -q "eerste ronde klaar" "$logs/kennisgever.log" || { tail -20 "$logs/kennisgever.log"; fout "kennisgever start niet"; }
echo "ok: kennisgever, de mail in Mailpit op http://127.0.0.1:8025"
# De ketenverzender (ADR-0038) elke 10 seconden: de toewijzing gaat kort na het bekendmaken naar de nagebootste keten.
KETENVERZENDER_INTERVAL_SECONDEN=10 node apps/api/dist/ketenverzender/main.js >"$logs/ketenverzender.log" 2>&1 &
pids="$pids $!"
for _ in $(seq 1 30); do
  grep -q "eerste ronde klaar" "$logs/ketenverzender.log" && break
  sleep 1
done
grep -q "eerste ronde klaar" "$logs/ketenverzender.log" || { tail -20 "$logs/ketenverzender.log"; fout "ketenverzender start niet"; }
echo "ok: ketenverzender, de keten is nagebootst (er gaat niets naar buiten)"
# Het nagebootste financiële systeem en het betaalproces (ADR-0049), elke 10 seconden een ronde. Navragen ook, zodat `uitgevoerd` snel te zien is.
FINANCIEEL_NAGEBOOTST_HOST=127.0.0.1 FINANCIEEL_NAGEBOOTST_PORT=3004 \
  node apps/api/dist/financieel-nagebootst/main.js >"$logs/financieel-nagebootst.log" 2>&1 &
pids="$pids $!"
wacht_op "nagebootst financieel systeem" http://127.0.0.1:3004/health "$logs/financieel-nagebootst.log"
BETALER_INTERVAL_SECONDEN=10 BETALER_NAVRAAG_NA_SECONDEN=10 node apps/api/dist/betaler/main.js >"$logs/betaler.log" 2>&1 &
pids="$pids $!"
for _ in $(seq 1 30); do
  grep -q "eerste ronde klaar" "$logs/betaler.log" && break
  sleep 1
done
grep -q "eerste ronde klaar" "$logs/betaler.log" || { tail -20 "$logs/betaler.log"; fout "het betaalproces start niet"; }
echo "ok: betaalproces, het financiële systeem is nagebootst (er gaat geen geld ergens heen)"

cat <<EOT

Alles draait. Open http://localhost:5173 (werkplek) of http://localhost:5174 (portaal, als kees, marieke,
karolien, karel, edwina, ewald of anita) en kies een gemeente. De mail van de kennisgever staat in Mailpit: http://127.0.0.1:8025

Testgebruikers (wachtwoorden gelden tot de volgende start):
$aanmeldgegevens
Wat elke gebruiker in de werkvoorraad hoort te zien:
$verwachting${groei:+
Let op, deze omgeving is gegroeid; de teamwerkvoorraad toont dan meer dan hierboven staat:
$groei  Schoon beginnen: Ctrl-C, pnpm infra:down en opnieuw pnpm lokaal (dat gooit ook de audit weg).
}
Ctrl-C stopt API, BFF's, werkplek, portaal, kennisgever, ketenverzender en betaalproces.
EOT
wait
