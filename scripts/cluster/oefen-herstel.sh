#!/bin/bash
# Oefent back-up en herstel van één gemeente in het lokale cluster (ADR-0021): een melding met een
# synthetische persoon als cliënt als merkteken (zodat ook betrokkenheid, persoon en herkomst en hun
# foreign keys meedoen, LES-0010), back-up, een auditregel van na de back-up, gegevensverlies nabootsen, eerst een
# kapotte back-up en dan de echte terugzetten, en controleren dat
#   - een kapotte back-up niets verandert;
#   - het merkteken, alle meldingen en alle betrokkenheden terug zijn;
#   - de audittrail alleen gegroeid is: de regels van na de back-up blijven, ook een met actortype
#     `inlog` (ADR-0025, aanvulling 2026-11-12), met een regel voor de back-up en een voor het herstel
#     (security.md: append-only), en een auditregel die sinds de back-up is veranderd, gemeld wordt;
#   - een hele Jeugdzaak en een hele zaak van Inkomen terug zijn, met dezelfde rijen in elke tabel die aan jeugdaanvraag of
#     inkomensaanvraag hangt. Komt er zo'n tabel bij en
#     raakt de oefening haar niet, dan faalt de oefening nog vóór de back-up (AUD-040, LES-0010; herstelzaken.sh);
#   - een voorkeur voor de kennisgeving per e-mail die na de back-up veranderde, gemeld wordt met het
#     persoons-ID en zonder adres; het herstel zet de voorkeur uit de back-up terug, maar de persoon krijgt een
#     bericht in het portaal en de kennisgever mailt niet: "niet verstuurd" met de reden "opnieuw instellen". Na het
#     opnieuw instellen geldt dat niet meer (ADR-0031, aanvulling 2026-11-14; KG9). Het tonen van het persoons-ID
#     schrijft een auditregel raadplegen (besluit B8, LES-0009);
#   - de app-rol van de gemeente weer bij de tabellen kan en auditregels kan schrijven, en een medewerker met een
#     weergavenaam terug is en door de app-rol te lezen (ADR-0034; de tabel heeft geen foreign key naar melding,
#     dus het merkteken zet er zelf een rij in, LES-0010), en de geschiedenis van die medewerker staat zoals in de
#     back-up terwijl de audit ook het verwijderen van na de back-up houdt (ADR-0035, migratie 0026);
#   - een document bij het merkteken terug is en de inhoud ervan nog op te halen is, met dezelfde versie
#     en hetzelfde SHA-256, en dat de objectopslag niets verloor (ADR-0030: herstel zet alleen de database
#     terug; objecten worden nooit verwijderd);
#   - vernietigd blijft vernietigd (R-036, ST7; ADR-0041, opties 4A, 5A en 6A; golden case GC-189): een tweede zaak,
#     van vijftien jaar oud met een akkoord en een document met een echt object, staat in de back-up en wordt daarna
#     met vernietig.sh vernietigd (eerst een proef, die niets verandert). Dat is de eerste echte vernietiging in het
#     cluster, op een zaak die de oefening zelf maakt. Het object is dan weg uit de objectopslag en de verklaring
#     compleet; na het herstel is de zaak er niet, staat de verklaring er nog en heeft de audit een regel van het
#     opnieuw vernietigen;
#   - hetzelfde geldt voor een dossier bijzondere bijstand (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27), met zijn betaling, zijn
#     persoon en een document met een echt object in de bucket van Inkomen;
#   - de back-up alleen voor de eigenaar is: het bestand 600, de map 700 (dreigingsmodel verslag, VS3);
#   - de andere gemeenten niets gemerkt hebben.
# Meldt hoe lang het herstel duurde. Gebruik: bash scripts/cluster/oefen-herstel.sh [gemeente]
# Met OEFEN_AUDITREGELS=<aantal> zet de oefening er eerst zoveel synthetische auditregels bij, om het herstel onder de echte
# geheugenlimiet van de herstelpod en van postgres te toetsen (AUD-006). Die regels blijven staan, want de audittrail groeit alleen.
# De job cluster doet dat; lokaal staat het uit.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh
. scripts/cluster/herstelzaken.sh

gemeente="${1:-vlietdorp}"
controleer_context
controleer_gemeente "$gemeente"
merkteken="OEFEN-HERSTEL-$(date +%Y%m%d%H%M%S)"
auditregels="${OEFEN_AUDITREGELS:-0}"
[[ "$auditregels" =~ ^[0-9]+$ ]] || fout "OEFEN_AUDITREGELS is geen aantal: $auditregels"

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
in_api() { # JavaScript in de pod van de API: de eigen module en de eigen sleutel van de gemeente (ADR-0030)
  k -n "$NS" exec deploy/api -c api -- /nodejs/bin/node --input-type=module -e "$1" "$gemeente" "${@:2}"
}
opslag_js="const { Objectopslag } = await import('/app/dist/objectopslag/objectopslag.js');
  const { leesObjectopslagConfiguratie } = await import('/app/dist/objectopslag/configuratie.js');
  const opslag = new Objectopslag(leesObjectopslagConfiguratie(process.env, process.env.GEMEENTEN.split(',')));
  const gemeente = process.argv[1];"
voorkeur_js="const { leesConfiguratie } = await import('/app/dist/gemeente/configuratie.js');
  const { GemeenteDatabases } = await import('/app/dist/gemeente/gemeente-databases.js');
  const { BerichtOpslag } = await import('/app/dist/wmo-melding/adapters/database/bericht-opslag.js');
  const { Berichten } = await import('/app/dist/wmo-melding/application/berichten.js');
  const [gemeente, persoon, wil, adres] = process.argv.slice(1);
  const databases = new GemeenteDatabases(leesConfiguratie(process.env));
  const portaal = { persoonMetBsn: async () => persoon };
  const berichten = new Berichten(portaal, new BerichtOpslag(databases), () => new Date().toISOString());
  try {
    await berichten.stelIn({ id: 'oefen-herstel', gemeente, rollen: ['inwoner'], bsn: '' },
      { adres: adres || null, wilKennisgeving: wil === 'aan' });
  } finally { await databases.onModuleDestroy(); }"
voorkeur() { # aan|uit, [adres]: de persoon van het merkteken stelt de kennisgeving in, zoals PUT /portaal/kennisgeving
  # De use case achter die route, met de opslag van de API, als app-rol: dezelfde rij en dezelfde auditregel
  # (ADR-0031). De persoon van het merkteken heeft geen BSN; het opzoeken op BSN valt dus weg. Zo laat de
  # oefening de voorkeur van de gedeelde testinwoners ongemoeid (LES-0011).
  in_api "$voorkeur_js" "$merkteken-P" "$1" "${2:-}" >/dev/null || fout "voorkeur ($1) niet in te stellen via de API"
}
hervat_js="const { leesInkomenConfiguratie } = await import('/app/dist/gemeente/configuratie.js');
  const { GemeenteDatabases } = await import('/app/dist/gemeente/gemeente-databases.js');
  const { InkomenswerkOpslag } = await import('/app/dist/inkomen/adapters/database/inkomenswerk-opslag.js');
  const { BetalenHervatten } = await import('/app/dist/inkomen/application/betalen-hervatten.js');
  const [gemeente] = process.argv.slice(1);
  const databases = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  const hervatten = new BetalenHervatten(new InkomenswerkOpslag(databases), () => new Date().toISOString());
  const wie = { id: 'oefen-herstel', gemeente, rollen: ['uitkeringsadministrateur'] };
  try {
    const stil = await hervatten.inzien(wie);
    if (stil === null) console.log('het betalen loopt');
    else {
      for (const b of stil.betalingen) if (b.zonderBesluit && !b.nagegaan) await hervatten.gaNa(wie, stil.stop, b.kenmerk);
      if (stil.wachtOp === 'nog niet vergeleken') console.log(stil.wachtOp);
      else { await hervatten.hervat(wie, stil.stop); console.log('hervat'); }
    }
  } finally { await databases.onModuleDestroy(); }"
laatste_voorkeur() { # aan of uit voor de persoon van het merkteken; nooit het adres
  sql "gemeente_$gemeente" "select case when wil_kennisgeving then 'aan' else 'uit' end from kennisgevingvoorkeur
    where persoon = '$merkteken-P' order by tijdstip desc, id desc limit 1"
}
moet_opnieuw() { # t of f: moet de persoon van het merkteken de voorkeur opnieuw instellen? Dezelfde regel als de API
  # (opnieuw-instellen.ts): een markering bij de laatste voorkeur.
  sql "gemeente_$gemeente" "select exists (select 1 from kennisgeving_opnieuw_instellen o
    where o.persoon = '$merkteken-P' and o.voorkeur is not distinct from (select v.id from kennisgevingvoorkeur v
      where v.persoon = '$merkteken-P' order by v.tijdstip desc, v.id desc limit 1))"
}
inkomensopslag_js="const { Objectopslag } = await import('/app/dist/objectopslag/objectopslag.js');
  const { leesInkomensopslagConfiguratie } = await import('/app/dist/objectopslag/configuratie.js');
  const opslag = new Objectopslag(leesInkomensopslagConfiguratie(process.env, process.env.GEMEENTEN.split(',')));
  const gemeente = process.argv[1];"
versies() { # het aantal versies en delete-markers in de bucket van de gemeente
  in_api "$opslag_js
    const { ListObjectVersionsCommand } = await import('@aws-sdk/client-s3');
    const { maakS3Client } = await import('/app/dist/objectopslag/s3-client.js');
    const { bucketVan } = await import('/app/dist/objectopslag/configuratie.js');
    const g = leesObjectopslagConfiguratie(process.env, process.env.GEMEENTEN.split(',')).gemeenten.find((x) => x.gemeente === gemeente);
    const c = maakS3Client(process.env.OBJECTOPSLAG_URL, g.sleutel, g.geheim);
    let aantal = 0, marker, versie;
    do {
      const r = await c.send(new ListObjectVersionsCommand({ Bucket: bucketVan(gemeente), KeyMarker: marker, VersionIdMarker: versie }));
      aantal += (r.Versions ?? []).length + (r.DeleteMarkers ?? []).length;
      marker = r.NextKeyMarker; versie = r.NextVersionIdMarker;
      if (!r.IsTruncated) break;
    } while (true);
    console.log(aantal); c.destroy(); opslag.sluit();"
}

echo "== Merkteken $merkteken in gemeente_$gemeente"
# Een synthetische persoon zonder BSN (R-006, koppelgrond zonder BSN), met een eigen herkomst.
sql "gemeente_$gemeente" "insert into herkomst (id, soort) values ('$merkteken-H', 'invoer');
  insert into persoon (id, achternaam, gegevens_herkomst) values ('$merkteken-P', 'Oefenpersoon', '$merkteken-H');
  insert into melding (id, meldingsdatum, toegewezen_aan, status, team)
    values ('$merkteken', current_date, null, 'nieuw', 'standaard');
  insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
    values ('$merkteken', '$merkteken-P', 'cliënt', 'zonder BSN', '$merkteken-H');
  insert into medewerker (id, weergavenaam) values ('$merkteken-M', 'Oefenmedewerker Synthetisch')" >/dev/null
# Een document met een echt object in de objectopslag, bewaard zoals de API het doet.
set -- $(in_api "$opslag_js
  const b = await opslag.bewaar(gemeente, new TextEncoder().encode('%PDF-1.7 oefen-herstel ' + Date.now()), 'application/pdf');
  console.log([b.sleutel, b.versie, b.sha256, b.grootte].join(' ')); opslag.sluit();")
[ "$#" = 4 ] || fout "geen object in de objectopslag gezet"
object_sleutel=$1 object_versie=$2 object_sha=$3 object_grootte=$4
sql "gemeente_$gemeente" "insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256,
    objectsleutel, objectversie, toegevoegd_door, toegevoegd_op)
  values ('$merkteken-D', '$merkteken', 'overig', 'consulent', 'oefen-herstel', 'application/pdf', $object_grootte,
    '$object_sha', '$object_sleutel', '$object_versie', 'oefen-herstel', now())" >/dev/null
# Een Jeugdzaak met een rij in elke tabel onder jeugdaanvraag, bij een aanbieder die de gemeente al heeft.
aanbieder=$(sql "gemeente_$gemeente" "select id from aanbieder order by id limit 1")
[ -n "$aanbieder" ] || fout "gemeente_$gemeente heeft geen aanbieder voor de Jeugdzaak van het merkteken"
sql "gemeente_$gemeente" "$(jeugdzaak_sql "$merkteken" "$aanbieder")" >/dev/null
jeugd_voor=$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" jeugdaanvraag)")
ongedekt=$(ongedekte_tabellen "$jeugd_voor")
[ -z "$ongedekt" ] || fout "de oefening mist een tabel van Jeugd; vul jeugdzaak_sql in scripts/cluster/herstelzaken.sh aan:
$ongedekt"
jeugdtabellen=$(wc -l <<<"$jeugd_voor" | tr -d ' ')
echo "   ok: de Jeugdzaak van het merkteken staat in alle $jeugdtabellen tabellen onder jeugdaanvraag"
# Idem een zaak van Inkomen, met een rij in elke tabel onder inkomensaanvraag.
sql "gemeente_$gemeente" "$(inkomenszaak_sql "$merkteken")" >/dev/null
inkomen_voor=$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" inkomensaanvraag)")
ongedekt=$(ongedekte_tabellen "$inkomen_voor")
[ -z "$ongedekt" ] || fout "de oefening mist een tabel van Inkomen; vul inkomenszaak_sql in scripts/cluster/herstelzaken.sh aan:
$ongedekt"
inkomenstabellen=$(wc -l <<<"$inkomen_voor" | tr -d ' ')
echo "   ok: de zaak van Inkomen van het merkteken staat in alle $inkomenstabellen tabellen onder inkomensaanvraag"
# De kennisgeving per e-mail aan, met een synthetisch adres (example.org). Er is geen bericht voor deze
# persoon, dus de kennisgever stuurt niets.
voorkeur aan oefen-herstel@example.org
[ "$(laatste_voorkeur)" = aan ] || fout "de kennisgeving van het merkteken staat niet aan"
meldingen_voor=$(telling melding)
betrokkenheden_voor=$(telling betrokkenheid)
jeugdaanvragen_voor=$(telling jeugdaanvraag)
inkomensaanvragen_voor=$(telling inkomensaanvraag)
anderen_voor=$(tellingen | grep -v "^$gemeente " || true)

echo "== Een zaak om te vernietigen: $merkteken-V, bekendgemaakt in 2011, met een akkoord"
# Na de tellingen hierboven: deze zaak is na het herstel weer weg en telt dus niet mee bij "alle meldingen terug".
# Het commando toetst op de echte klok; de zaak en haar auditregels krijgen daarom een tijdstip van vijftien jaar
# terug, zoals in vernietigen.integratie.test.ts. Synthetisch, zonder BSN.
set -- $(in_api "$opslag_js
  const b = await opslag.bewaar(gemeente, new TextEncoder().encode('%PDF-1.7 oefen-vernietigen ' + Date.now()), 'application/pdf');
  console.log([b.sleutel, b.versie, b.sha256, b.grootte].join(' ')); opslag.sluit();")
[ "$#" = 4 ] || fout "geen object in de objectopslag gezet voor de zaak om te vernietigen"
v_sleutel=$1 v_versie=$2 v_sha=$3 v_grootte=$4
sql "gemeente_$gemeente" "insert into herkomst (id, soort) values ('$merkteken-VH', 'invoer');
  insert into persoon (id, achternaam, gegevens_herkomst) values ('$merkteken-VP', 'Oefenpersoon', '$merkteken-VH');
  insert into melding (id, meldingsdatum, toegewezen_aan, status, team)
    values ('$merkteken-V', '2011-01-11', 'oefen-herstel', 'afgerond', 'standaard');
  insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
    values ('$merkteken-V', '$merkteken-VP', 'cliënt', 'zonder BSN', '$merkteken-VH');
  insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values ('$merkteken-VA', '$merkteken-V', 'begeleiding', '2011-02-08', 'portaal', '2011-02-08T09:15:00Z');
  insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
    values ('$merkteken-VA', 1, 'oefen-herstel', '2011-02-15T10:00:00Z');
  insert into aanbieding (aanvraag, volgnummer, aangeboden_door, aangeboden_op)
    values ('$merkteken-VA', 1, 'oefen-herstel', '2011-02-15T10:00:00Z');
  insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, dagtekening, bekendgemaakt_op,
      vastgesteld_door)
    values ('$merkteken-VA', 1, jsonb_build_object('synthetisch', true), 'oefen', 'nooit', '2011-02-15',
      '2011-02-15T10:00:00Z', 'oefen-herstel');
  insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel,
      objectversie, toegevoegd_door, toegevoegd_op)
    values ('$merkteken-VD', '$merkteken-V', 'overig', 'consulent', 'oefen-vernietigen', 'application/pdf',
      $v_grootte, '$v_sha', '$v_sleutel', '$v_versie', 'oefen-herstel', '2011-02-10T09:00:00Z');
  insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel) values
    ('2011-01-11T08:00:00Z', '$gemeente', 'oefen-herstel', 'medewerker', 'melding indienen', 'melding',
      '$merkteken-V', 'besluit nemen'),
    ('2011-02-15T10:00:00Z', '$gemeente', 'oefen-herstel', 'medewerker', 'vaststellen', 'beschikking',
      '$merkteken-VA', 'besluit nemen');
  insert into vernietigingsoordeel (zaak, oordeel, door, tijdstip, laatste_wijziging)
    values ('$merkteken-V', 'akkoord', 'oefen-herstel', now(), '2011-02-15')" >/dev/null

echo "== Een dossier bijzondere bijstand om te vernietigen: $merkteken-W-IA, gesloten in 2011, met een akkoord"
# Ook na de tellingen, en met een rij in elke tabel van Inkomen behalve de terugvordering (die houdt het vernietigen tegen). De bewaartermijn alleen als de
# gemeente haar nog niet heeft; dan gaat ze aan het eind weer weg.
eigen_bewaartermijn=$(sql "gemeente_$gemeente" "$(bewaartermijn_inkomen_sql)")
sql "gemeente_$gemeente" "$(oud_inkomensdossier_sql "$merkteken-W")" >/dev/null
set -- $(in_api "$inkomensopslag_js
  const b = await opslag.bewaar(gemeente, new TextEncoder().encode('%PDF-1.7 oefen-vernietigen inkomen ' + Date.now()), 'application/pdf');
  console.log([b.sleutel, b.versie, b.sha256, b.grootte].join(' ')); opslag.sluit();")
[ "$#" = 4 ] || fout "geen object in de bucket van Inkomen gezet"
w_sleutel=$1 w_versie=$2 w_sha=$3
sql "gemeente_$gemeente" "update inkomensdocument set objectsleutel = '$1', objectversie = '$2', sha256 = '$3', grootte = $4
  where id = '$merkteken-W-ID'" >/dev/null
dossier_w() { # de tabellen met nog een rij van het dossier
  sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken-W")" | grep -v ' 0 ' | cut -d' ' -f1 | tr '\n' ' '
}
for tabel in inkomensaanvraag betaalopdracht persoon inkomensdocument; do
  [[ " $(dossier_w)" == *" $tabel "* ]] || fout "het dossier om te vernietigen heeft geen rij in $tabel"
done

audit_oefening() { # aantal en vingerafdruk van de auditregels van OEFEN_AUDITREGELS, op volgorde van id
  sql "gemeente_$gemeente" "select count(*) || ' ' || coalesce(md5(string_agg(md5(a::text), '' order by id)), '-')
    from audit a where actor = '$merkteken-A'"
}
if [ "$auditregels" != 0 ]; then
  echo "== $auditregels synthetische auditregels erbij"
  sql "gemeente_$gemeente" "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
    select '$gemeente', '$merkteken-A', 'raadplegen', 'melding', md5(n::text), 'oefening met veel auditregels'
    from generate_series(1, $auditregels) n" >/dev/null
fi
audit_oefening_voor=$(audit_oefening)

echo "== Back-up"
stand_db=$(sql "gemeente_$gemeente" "select max(name) from kysely_migration")
bestand=$(bash scripts/cluster/back-up.sh "$gemeente")
naam=$(basename "$bestand")
# back-up.sh zet de naam en de stand in de handeling, met het doel gegevens veiligstellen (ADR-0035, BH7).
handeling_back_up="back-up naar $naam, stand $stand_db"
echo "   $bestand ($(wc -c <"$bestand" | tr -d ' ') bytes, stand $stand_db)"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = '$handeling_back_up' and objecttype = 'database' and doel = 'gegevens veiligstellen'")" = 1 ] ||
  fout "geen auditregel voor de back-up"
# Alleen voor de eigenaar (dreigingsmodel verslag, VS3 stap 1): het bestand 600, de map 700, van jou.
[[ "$(rechten "$bestand")" =~ ^-rw-------\.?\ $(id -u)$ ]] || fout "de back-up is niet 600 van jou: $(rechten "$bestand")"
[[ "$(rechten "$(dirname "$bestand")")" =~ ^drwx------\.?\ $(id -u)$ ]] ||
  fout "de map van de back-up is niet 700 van jou: $(rechten "$(dirname "$bestand")")"
echo "   ok: de back-up is 600 en de map 700, van jou"

echo "== Na de back-up: een raadpleging en een met actortype inlog (auditregels als app-rol), een veranderde auditregel en een afmelding"
als_app "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$gemeente', 'oefen-herstel', 'raadplegen', 'melding', '$merkteken', 'oefening na de back-up')" >/dev/null
# Zoals een inwoner die nog geen persoon is in de gemeente (migratie 0019).
als_app "insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
  values ('$gemeente', 'oefen-herstel-inlog', 'inlog', 'raadplegen geweigerd', 'melding', '$merkteken',
    'oefening na de back-up, inlog')" >/dev/null
sql "gemeente_$gemeente" "update audit set doel = 'veranderd na de back-up' where handeling = '$handeling_back_up'" >/dev/null
# De persoon van het merkteken zet de kennisgeving per e-mail uit (KG9). Na het herstel staat ze weer aan, maar is
# de persoon gemarkeerd: geen mail tot de voorkeur opnieuw is ingesteld.
voorkeur uit
[ "$(laatste_voorkeur)" = uit ] || fout "de afmelding van het merkteken staat er niet"

echo "== Vernietigen na de back-up: eerst een proef, dan echt (R-036)"
proef=$(bash scripts/cluster/vernietig.sh "$gemeente" "--zaak=$merkteken-V") || { echo "$proef"; fout "de proef van vernietig.sh faalde"; }
echo "$proef" | grep -qxF "$gemeente: zou vernietigen $merkteken-V" ||
  { echo "$proef"; fout "de proef noemt de zaak niet als te vernietigen"; }
[ "$(sql "gemeente_$gemeente" "select (select count(*) from melding where id = '$merkteken-V')
  || ' ' || (select count(*) from vernietigingsverklaring where zaak = '$merkteken-V')")" = "1 0" ] ||
  fout "de proef veranderde iets aan de zaak"
echo "   ok: de proef noemt de zaak en verandert niets"
versies_voor_vernietigen=$(versies)
vernietigd=$(bash scripts/cluster/vernietig.sh "$gemeente" --voer-uit "--zaak=$merkteken-V") ||
  { echo "$vernietigd"; fout "vernietig.sh faalde"; }
echo "$vernietigd" | sed 's/^/   /'
echo "$vernietigd" | grep -qxF "$gemeente: vernietigd $merkteken-V" || fout "vernietig.sh noemt de zaak niet als vernietigd"
[ "$(sql "gemeente_$gemeente" "select (select count(*) from melding where id = '$merkteken-V')
  + (select count(*) from document where id = '$merkteken-VD') + (select count(*) from aanvraag where id = '$merkteken-VA')
  + (select count(*) from persoon where id = '$merkteken-VP') + (select count(*) from herkomst where id = '$merkteken-VH')")" = 0 ] ||
  fout "de vernietigde zaak, haar document, haar aanvraag of haar persoon staat nog in de database"
[ "$(sql "gemeente_$gemeente" "select aantal_documenten || ' ' || (objecten_verwijderd_op is not null) || ' ' || akkoord_door
  from vernietigingsverklaring where zaak = '$merkteken-V'")" = "1 true oefen-herstel" ] ||
  fout "de verklaring van vernietiging ontbreekt of is niet compleet"
[ "$(sql "gemeente_$gemeente" "select count(*) from te_vernietigen_object where zaak = '$merkteken-V'")" = 0 ] ||
  fout "er wacht nog een object van de vernietigde zaak"
[ "$(sql "gemeente_$gemeente" "select string_agg(handeling, ',' order by id) from audit where object_id = '$merkteken-V'
  and actortype = 'beheer' and actor = 'vernietiger_$gemeente' and doel = 'bewaartermijn bewaken'")" = "raadplegen,vernietigen,objecten vernietigen" ] ||
  fout "de auditregels van de proef, het vernietigen en de objecten staan er niet zo"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where object_id = '$merkteken-V' and handeling = 'melding indienen'")" = 1 ] ||
  fout "de auditregels van de vernietigde zaak zelf zijn weg"
# Het dossier bijzondere bijstand, met hetzelfde commando.
vernietigd=$(bash scripts/cluster/vernietig.sh "$gemeente" --voer-uit "--zaak=$merkteken-W-IA") ||
  { echo "$vernietigd"; fout "vernietig.sh faalde bij het dossier bijzondere bijstand"; }
echo "$vernietigd" | sed 's/^/   /'
echo "$vernietigd" | grep -qxF "$gemeente: vernietigd $merkteken-W-IA" || fout "vernietig.sh noemt het dossier bijzondere bijstand niet als vernietigd"
# Wat blijft: de audit, het akkoord, de verklaring en het team (dat is van de gemeente, niet van het dossier).
w_over=$(dossier_w)
[ "$w_over" = "audit inkomensvernietigingsoordeel team team_geschiedenis vernietigingsverklaring " ] ||
  fout "van het vernietigde dossier staat er iets anders dan de audit, het akkoord, de verklaring en het team: $w_over"
[ "$(sql "gemeente_$gemeente" "select domein || ' ' || aantal_documenten || ' ' || (objecten_verwijderd_op is not null) from vernietigingsverklaring
  where zaak = '$merkteken-W-IA'")" = "inkomen 1 true" ] || fout "de verklaring van het dossier bijzondere bijstand ontbreekt of is niet compleet"
if in_api "$inkomensopslag_js
  await opslag.haal(gemeente, { sleutel: process.argv[2], versie: process.argv[3], sha256: process.argv[4] });
  opslag.sluit();" "$w_sleutel" "$w_versie" "$w_sha" >/dev/null 2>&1; then
  fout "de inhoud van het document van het vernietigde dossier is nog op te halen"
fi
echo "   ok: het dossier bijzondere bijstand is weg, met zijn betaling, zijn persoon en de inhoud van zijn document"
# Het vernietigingsregister (AUD-038; ADR-0041, aanvulling 2026-12-24), gelezen zoals herstel.sh dat na het verlies van een
# database doet: in de herstelpod, met de sleutel die alleen het register leest. Het beleid van de verse pod kan even op zich
# laten wachten, dus hoogstens vijf pogingen. Het herstel zelf in een lege database toetst scripts/ci/test-herstel-register.sh.
register_pod="herstel-register-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')"
register_js='const dist = "file:///app/dist/";
  const { ObjectRegisteropslag } = await import(dist + "archief/adapters/objectopslag/registeropslag.js");
  const { leesObjectopslagRegister } = await import(dist + "objectopslag/configuratie.js");
  const [gemeente, ...zaken] = process.argv.slice(1);
  const opslag = new ObjectRegisteropslag(leesObjectopslagRegister(process.env), gemeente);
  for (let poging = 1; ; poging += 1) {
    try {
      const r = await opslag.lees(gemeente);
      console.log("register " + r?.volledig + " " + zaken.every((zaak) => r?.verklaringen.some((v) => v.zaak === zaak)));
      break;
    } catch (fout) {
      if (poging === 5) throw fout;
      await new Promise((klaar) => setTimeout(klaar, 1000));
    }
  }'
register_uitvoer=$(pod_uitvoer "$register_pod" "$(herstelpod_overrides "$register_pod" "$(api_image)" \
  "$(jq -cn --arg js "$register_js" --arg g "$gemeente" --arg z "$merkteken-V" --arg w "$merkteken-W-IA" \
    '["--input-type=module", "-e", $js, $g, $z, $w]')")")
grep -qx "register true true" <<<"$register_uitvoer" ||
  { echo "$register_uitvoer"; fout "het vernietigingsregister kent een vernietigde zaak niet, of de herstelpod kan het niet lezen"; }
echo "   ok: de herstelpod leest het vernietigingsregister, met beide vernietigde zaken erin"
[ "$(versies)" = "$((versies_voor_vernietigen - 1))" ] ||
  fout "de objectopslag heeft na het vernietigen $(versies) versies, verwacht $((versies_voor_vernietigen - 1))"
if in_api "$opslag_js
  await opslag.haal(gemeente, { sleutel: process.argv[2], versie: process.argv[3], sha256: process.argv[4] });
  opslag.sluit();" "$v_sleutel" "$v_versie" "$v_sha" >/dev/null 2>&1; then
  fout "de inhoud van het document van de vernietigde zaak is nog op te halen"
fi
echo "   ok: de zaak, haar persoon en de inhoud van haar document zijn weg; de verklaring is compleet en de audit staat er"

echo "== Gegevensverlies nabootsen: alle meldingen, aanvragen jeugdhulp en aanvragen bijstand van $gemeente weg, met alles wat ernaar verwijst"
# cascade volgt elke foreign key naar melding, jeugdaanvraag en inkomensaanvraag, ook van tabellen die er later bij komen (LES-0010).
sql "gemeente_$gemeente" "truncate melding, jeugdaanvraag, inkomensaanvraag cascade" >/dev/null
# De medewerker van het merkteken ook: die tabel hangt niet aan melding (ADR-0034).
sql "gemeente_$gemeente" "delete from medewerker where id = '$merkteken-M'" >/dev/null
[ "$(telling melding)" = 0 ] || fout "meldingen niet weg"
[ "$(telling betrokkenheid)" = 0 ] || fout "betrokkenheden niet weg"
[ "$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" jeugdaanvraag)" | grep -c ' 0 ')" = "$jeugdtabellen" ] ||
  fout "de Jeugdzaak van het merkteken is niet overal weg"
[ "$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" inkomensaanvraag)" | grep -c ' 0 ')" = "$inkomenstabellen" ] ||
  fout "de zaak van Inkomen van het merkteken is niet overal weg"
voor_herstel=$(stand)
[ "$(telling document)" = 0 ] || fout "documenten niet weg"
versies_voor=$(versies)

echo "== Een kapotte back-up terugzetten"
kapot="$bestand.kapot"
# Ook de kapotte back-up alleen voor de eigenaar: hij bevat de helft van de gegevens.
(umask 077 && head -c "$(($(wc -c <"$bestand") / 2))" "$bestand" >"$kapot")
if bash scripts/cluster/herstel.sh "$gemeente" "$kapot" >/dev/null 2>&1; then
  rm -f "$kapot"; fout "herstel van een kapotte back-up meldde geen fout"
fi
rm -f "$kapot"
[ "$(stand)" = "$voor_herstel" ] || fout "een kapotte back-up veranderde de database: $voor_herstel -> $(stand)"
echo "   ok: geweigerd, niets veranderd"

echo "== Herstel"
max_voor=$(echo "$voor_herstel" | cut -d' ' -f3)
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
jeugd_na=$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" jeugdaanvraag)")
[ "$jeugd_na" = "$jeugd_voor" ] || fout "de Jeugdzaak van het merkteken is niet terug zoals ze was (tabel, aantal, vingerafdruk):
$(diff <(echo "$jeugd_voor") <(echo "$jeugd_na") || true)"
[ "$(telling jeugdaanvraag)" = "$jeugdaanvragen_voor" ] ||
  fout "aanvragen jeugdhulp na herstel: $(telling jeugdaanvraag), verwacht $jeugdaanvragen_voor"
echo "   ok: alle $jeugdaanvragen_voor aanvragen jeugdhulp terug, en de Jeugdzaak van het merkteken met dezelfde rijen in alle $jeugdtabellen tabellen"
inkomen_na=$(sql "gemeente_$gemeente" "$(rijen_per_tabel_sql "$merkteken" inkomensaanvraag)")
[ "$inkomen_na" = "$inkomen_voor" ] || fout "de zaak van Inkomen van het merkteken is niet terug zoals ze was (tabel, aantal, vingerafdruk):
$(diff <(echo "$inkomen_voor") <(echo "$inkomen_na") || true)"
[ "$(telling inkomensaanvraag)" = "$inkomensaanvragen_voor" ] ||
  fout "aanvragen bijstand na herstel: $(telling inkomensaanvraag), verwacht $inkomensaanvragen_voor"
echo "   ok: alle $inkomensaanvragen_voor aanvragen bijstand terug, en de zaak van Inkomen van het merkteken met dezelfde rijen in alle $inkomenstabellen tabellen"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where object_id = '$merkteken' and doel = 'oefening na de back-up'")" = 1 ] ||
  fout "de auditregel van na de back-up is weg"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where object_id = '$merkteken' and actortype = 'inlog'
  and doel = 'oefening na de back-up, inlog'")" = 1 ] || fout "de auditregel met actortype inlog van na de back-up is weg"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = 'herstel uit $naam, stand $stand_db' and objecttype = 'database'
  and doel = 'gegevens veiligstellen'")" = 1 ] ||
  fout "geen auditregel voor het herstel"
# Het herstel schrijft ook een auditregel per bericht aan wie de voorkeur opnieuw moet instellen (KG9). De kennisgever,
# de ketenverzender en het betaalproces draaien intussen door en schrijven hun eigen regels; die tellen hier niet mee.
gevraagd=$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor
  and handeling = 'voorkeur opnieuw instellen gevraagd' and actortype = 'beheer'")
[ "$gevraagd" -ge 1 ] || fout "geen auditregel voor een bericht aan wie de voorkeur opnieuw moet instellen"
# En een auditregel raadplegen per persoon die het herstel toont (besluit B8, LES-0009); ook die van het merkteken.
getoond=$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor
  and handeling = 'raadplegen' and objecttype = 'kennisgeving' and actortype = 'beheer'")
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor and handeling = 'raadplegen'
  and objecttype = 'kennisgeving' and object_id = '$merkteken-P' and actortype = 'beheer'
  and doel = 'gegevens veiligstellen'")" = 1 ] ||
  fout "geen auditregel voor het tonen van de persoon van het merkteken"
# En een regel per zaak die het herstel opnieuw vernietigde (ADR-0041, optie 5A): hier de zaak van de oefening.
opnieuw_vernietigd=$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor
  and handeling = 'opnieuw vernietigen na herstel' and actortype = 'beheer'")
audit_verwacht=$(($(echo "$voor_herstel" | cut -d' ' -f2) + 1 + gevraagd + getoond + opnieuw_vernietigd))
audit_na=$(sql "gemeente_$gemeente" "select count(*) from audit where not (id > $max_voor and actor in ('kennisgever', 'ketenverzender', 'betaler'))")
[ "$audit_na" = "$audit_verwacht" ] || fout "auditregels na herstel: $audit_na, verwacht $audit_verwacht"
echo "   ok: audittrail alleen gegroeid ($audit_verwacht regels zonder de kennisgever, de ketenverzender en het betaalproces): de regel van na de back-up staat er nog, plus het herstel, $gevraagd regel(s) per bericht en $getoond per getoonde persoon"
[ "$(audit_oefening)" = "$audit_oefening_voor" ] || fout "de auditregels van de oefening zijn veranderd door het herstel"
if [ "$auditregels" != 0 ]; then
  limiet=$(k -n "$NS" get job migratie -o jsonpath='{.spec.template.spec.containers[0].resources.limits.memory}')
  echo "   ok: $auditregels auditregels teruggezet met dezelfde inhoud en volgorde, in ${duur}s, in een herstelpod met een limiet van $limiet"
fi
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = '$handeling_back_up' and doel = 'gegevens veiligstellen'")" = 1 ] ||
  fout "de veranderde auditregel staat niet weer zoals in de back-up"
echo "$uitvoer" | grep -q "1 auditregel(s) wijken af van de back-up" || fout "herstel meldt de veranderde auditregel niet"
echo "   ok: de veranderde auditregel staat weer zoals in de back-up, en het herstel meldt het"
# Ook anderen kunnen na de back-up hun voorkeur veranderd hebben. De oefening eist alleen dat de eigen
# persoon in de lijst staat, niet dat ze de enige is (LES-0011).
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where handeling = 'kennisgeving instellen'
  and objecttype = 'kennisgeving' and object_id = '$merkteken-P'")" = 2 ] ||
  fout "de auditregels van de voorkeur van het merkteken staan er niet allebei"
echo "$uitvoer" | grep -q "veranderden na de back-up hun voorkeur" ||
  fout "herstel meldt de voorkeur die na de back-up veranderde niet"
echo "$uitvoer" | grep -qxF -- "  - $merkteken-P" || fout "herstel noemt de persoon van het merkteken niet bij de voorkeuren"
if echo "$uitvoer" | grep -q @; then fout "herstel toont een e-mailadres"; fi
[ "$(laatste_voorkeur)" = aan ] || fout "na het herstel verwacht: de voorkeur uit de back-up (aan)"
echo "   ok: de afmelding van na de back-up is gemeld met het persoons-ID, zonder adres; nu staat weer de voorkeur uit de back-up"
# KG9: een bericht in het portaal, een markering, en de kennisgever mailt niet.
herstelbericht=$(sql "gemeente_$gemeente" "select id from bericht where persoon = '$merkteken-P'
  and soort = 'voorkeur opnieuw instellen' and melding is null")
[ -n "$herstelbericht" ] || fout "geen bericht in het portaal voor de persoon van het merkteken"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor and object_id = '$herstelbericht'
  and handeling = 'voorkeur opnieuw instellen gevraagd' and actortype = 'beheer'")" = 1 ] ||
  fout "geen auditregel bij het bericht aan de persoon van het merkteken"
[ "$(moet_opnieuw)" = t ] || fout "de persoon van het merkteken is niet gemarkeerd"
# De kennisgever draait elke 15 seconden; wacht hoogstens 90 seconden op zijn poging bij het bericht.
poging=""
for _ in $(seq 1 45); do
  poging=$(sql "gemeente_$gemeente" "select uitkomst || ', ' || coalesce(reden, '') from kennisgevingverzending
    where bericht = '$herstelbericht' order by tijdstip limit 1")
  [ -z "$poging" ] || break
  sleep 2
done
[ "$poging" = "niet verstuurd, opnieuw instellen" ] ||
  fout "de kennisgever deed bij het bericht: '${poging:-niets}', verwacht 'niet verstuurd, opnieuw instellen'"
[ "$(sql "gemeente_$gemeente" "select count(*) from kennisgevingverzending where bericht = '$herstelbericht'
  and uitkomst = 'verstuurd'")" = 0 ] || fout "de kennisgever mailde toch"
echo "   ok: een bericht in het portaal en een auditregel; de kennisgever mailt niet (niet verstuurd, opnieuw instellen)"
# De persoon stelt de voorkeur opnieuw in, zoals PUT /portaal/kennisgeving: de markering geldt niet meer.
voorkeur uit
[ "$(moet_opnieuw)" = f ] || fout "na het opnieuw instellen is de persoon nog steeds gemarkeerd"
echo "   ok: na het opnieuw instellen geldt de markering niet meer"
# Het betalen van bijzondere bijstand staat stil tot de uitkeringsadministrateur het weer aanzet (ADR-0049), hier via de use case achter
# POST /inkomen/betaalstop/:stop/hervatten. Het betaalproces vergelijkt eerst wat nog openstaat; wacht hoogstens 90 seconden op zijn ronde.
stil="select count(*) from betaalstop s where not exists (select 1 from betaalhervatting h where h.stop = s.id)"
[ "$(sql "gemeente_$gemeente" "$stil")" -ge 1 ] || fout "het betalen van bijzondere bijstand staat na het herstel niet stil"
echo "$uitvoer" | grep -q "het betalen van bijzondere bijstand staat voor $gemeente stil" || fout "herstel meldt niet dat het betalen stilstaat"
for _ in $(seq 1 45); do
  hervat=$(in_api "$hervat_js" || true)
  [ "$hervat" = "nog niet vergeleken" ] || break
  sleep 2
done
if [ "$hervat" != hervat ] || [ "$(sql "gemeente_$gemeente" "$stil")" != 0 ]; then fout "het betalen is na het nagaan niet weer aan: ${hervat:-geen antwoord}"; fi
echo "   ok: het betalen van bijzondere bijstand stond stil, en is na het nagaan weer aangezet"
als_app "select count(*) from melding" >/dev/null || fout "app_$gemeente kan na herstel niet bij melding"
als_app "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$gemeente', 'oefen-herstel', 'raadplegen', 'melding', '$merkteken', 'oefening na het herstel')" >/dev/null ||
  fout "app_$gemeente kan na herstel geen auditregel schrijven"
echo "   ok: app_$gemeente kan weer bij de meldingen en schrijft auditregels"
[ "$(als_app "select weergavenaam from medewerker where id = '$merkteken-M'")" = "Oefenmedewerker Synthetisch" ] ||
  fout "de medewerker van het merkteken is niet terug, of app_$gemeente kan de tabel medewerker niet lezen"
if als_app "insert into medewerker (id, weergavenaam) values ('$merkteken-X', 'Indringer Synthetisch')" >/dev/null 2>&1; then
  fout "app_$gemeente kan na herstel een medewerker toevoegen; de tabel is alleen-lezen voor de app (ADR-0034)"
fi
echo "   ok: de medewerker van het merkteken is terug, app_$gemeente leest de tabel medewerker en schrijft er niet in"
# De geschiedenis staat weer zoals in de back-up: het toevoegen van de medewerker, niet het verwijderen van na de
# back-up. De audit houdt beide (alleen gegroeid). Het terugzetten zelf schreef geen geschiedenis: pg_dump zet de
# triggers na de gegevens (ADR-0035, migratie 0026; LES-0009, LES-0014).
[ "$(sql "gemeente_$gemeente" "select string_agg(soort, ',' order by id) from medewerker_geschiedenis
  where medewerker = '$merkteken-M'")" = toevoegen ] ||
  fout "de geschiedenis van de medewerker van het merkteken staat niet zoals in de back-up"
[ "$(sql "gemeente_$gemeente" "select string_agg(handeling, ',' order by id) from audit
  where objecttype = 'medewerker' and object_id = '$merkteken-M'")" = toevoegen,verwijderen ] ||
  fout "de auditregels over de medewerker van het merkteken staan er niet allebei"
[ "$(sql "gemeente_$gemeente" "select count(*) from pg_trigger
  where tgname in ('team_vastleggen', 'teamlid_vastleggen', 'medewerker_vastleggen')")" = 3 ] ||
  fout "de triggers op team, teamlid en medewerker zijn na het herstel niet terug"
echo "   ok: de geschiedenis van de medewerker staat zoals in de back-up, de audit houdt ook het verwijderen, de triggers zijn terug"
rij=$(sql "gemeente_$gemeente" "select objectsleutel || ' ' || objectversie || ' ' || sha256 from document where id = '$merkteken-D'")
[ "$rij" = "$object_sleutel $object_versie $object_sha" ] || fout "het document van het merkteken is niet terug, of anders"
in_api "$opslag_js
  await opslag.haal(gemeente, { sleutel: process.argv[2], versie: process.argv[3], sha256: process.argv[4] });
  opslag.sluit();" "$object_sleutel" "$object_versie" "$object_sha" >/dev/null ||
  fout "de inhoud van het document is na het herstel niet op te halen met de versie en het SHA-256 uit de database"
[ "$(versies)" = "$versies_voor" ] || fout "de objectopslag veranderde door het herstel: $versies_voor -> $(versies) versies"
echo "   ok: het document is terug, de inhoud is op te halen met dezelfde versie en hetzelfde SHA-256, de objectopslag verloor niets"
# GC-189: de back-up bevatte de vernietigde zaak; na het herstel is ze er niet, en de verklaring staat er nog.
[ "$(sql "gemeente_$gemeente" "select (select count(*) from melding where id = '$merkteken-V')
  + (select count(*) from document where id = '$merkteken-VD') + (select count(*) from aanvraag where id = '$merkteken-VA')
  + (select count(*) from persoon where id = '$merkteken-VP') + (select count(*) from herkomst where id = '$merkteken-VH')")" = 0 ] ||
  fout "het herstel bracht de vernietigde zaak, haar document, haar aanvraag of haar persoon terug"
[ "$(sql "gemeente_$gemeente" "select count(*) from vernietigingsverklaring where zaak = '$merkteken-V'
  and objecten_verwijderd_op is not null")" = 1 ] || fout "de verklaring van vernietiging is na het herstel weg of onvolledig"
[ "$(sql "gemeente_$gemeente" "select count(*) from vernietigingsoordeel where zaak = '$merkteken-V'")" = 1 ] ||
  fout "het akkoord op de vernietigde zaak staat er na het herstel niet één keer"
[ "$(sql "gemeente_$gemeente" "select count(*) from te_vernietigen_object where zaak = '$merkteken-V'")" = 0 ] ||
  fout "na het herstel wacht er weer een object van de vernietigde zaak"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor and object_id = '$merkteken-V'
  and handeling = 'opnieuw vernietigen na herstel' and actortype = 'beheer' and doel = 'bewaartermijn bewaken'")" = 1 ] ||
  fout "geen auditregel voor het opnieuw vernietigen van de zaak"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where object_id = '$merkteken-V' and handeling = 'vernietigen'")" = 1 ] ||
  fout "de auditregel van de vernietiging zelf is na het herstel weg"
echo "$uitvoer" | grep -q "zaak/zaken die daarna zijn vernietigd" || fout "herstel meldt de opnieuw vernietigde zaak niet"
echo "   ok: de vernietigde zaak is niet terug; de verklaring, het akkoord en de auditregels staan er, met een regel van het opnieuw vernietigen"
[ "$(dossier_w)" = "$w_over" ] || fout "het herstel bracht iets terug van het vernietigde dossier bijzondere bijstand: $(dossier_w)"
[ "$(sql "gemeente_$gemeente" "select count(*) from audit where id > $max_voor and object_id = '$merkteken-W-IA'
  and handeling = 'opnieuw vernietigen na herstel' and actortype = 'beheer' and objecttype = 'inkomensaanvraag'
  and doel = 'bewaartermijn inkomen bewaken'")" = 1 ] || fout "geen auditregel voor het opnieuw vernietigen van het dossier bijzondere bijstand"
echo "   ok: ook het vernietigde dossier bijzondere bijstand is niet terug, en zijn betaling evenmin"
anderen_na=$(tellingen | grep -v "^$gemeente " || true)
[ "$anderen_voor" = "$anderen_na" ] || fout "andere gemeenten veranderd:
voor:
$anderen_voor
na:
$anderen_na"
echo "   ok: andere gemeenten ongemoeid"

# De auditregels van de oefening blijven staan (append-only); alleen het merkteken gaat weg. Het object
# blijft in de objectopslag: Object Lock (ADR-0030).
sql "gemeente_$gemeente" "delete from document where melding = '$merkteken';
  delete from betrokkenheid where melding = '$merkteken';
  delete from toewijzing where melding = '$merkteken';
  delete from signaal where melding = '$merkteken';
  delete from melding where id = '$merkteken';
  delete from kennisgeving_opnieuw_instellen where persoon = '$merkteken-P';
  delete from kennisgevingverzending where bericht in (select id from bericht where persoon = '$merkteken-P');
  delete from bericht where persoon = '$merkteken-P';
  delete from kennisgevingvoorkeur where persoon = '$merkteken-P';
  delete from medewerker where id = '$merkteken-M';
  delete from persoon where id = '$merkteken-P';
  delete from herkomst where id = '$merkteken-H'" >/dev/null
sql "gemeente_$gemeente" "$(jeugdzaak_weg_sql "$merkteken")" >/dev/null
sql "gemeente_$gemeente" "$(inkomenszaak_weg_sql "$merkteken")" >/dev/null
sql "gemeente_$gemeente" "$(inkomenszaak_weg_sql "$merkteken-W")" >/dev/null
if grep -qx 8.1 <<<"$eigen_bewaartermijn"; then
  sql "gemeente_$gemeente" "delete from bewaarcategorie where domein = 'inkomen' and nummer = '8.1'" >/dev/null
fi
echo
echo "Herstel van gemeente_$gemeente geoefend; herstel duurde ${duur}s. Back-up: $bestand"
