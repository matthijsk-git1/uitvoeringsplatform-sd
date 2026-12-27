#!/bin/sh
# Start de objectopslag (SeaweedFS, ADR-0030), gedeeld door compose en infra/k8s. Alleen
# synthetische data.
#
# Identiteiten, zoals de rollen in postgres (ADR-0012):
#   - beheer (Admin): maakt de buckets met Object Lock; alleen de migratie gebruikt hem;
#   - app_<gemeente>: lezen, schrijven en de lijst, alleen in de eigen bucket gemeente-<gemeente>;
#     geen Admin en geen BypassGovernanceRetention;
#   - inkomen_<gemeente>: hetzelfde, alleen in de bucket gemeente-<gemeente>-inkomen (ADR-0050, optie 3A). De sleutel van de app
#     komt daar niet, en deze niet bij de andere bucket;
#   - register: alleen lezen, alleen in de buckets register-<gemeente>, met het vernietigingsregister (ADR-0041,
#     aanvulling 2026-12-24). Het herstel gebruikt hem; schrijven doet het commando dat vernietigt, met beheer.
# De geheimen komen uit OBJECTOPSLAG_BEHEER_PASSWORD, OBJECTOPSLAG_REGISTER_PASSWORD,
# OBJECTOPSLAG_APP_<GEMEENTE>_PASSWORD en OBJECTOPSLAG_INKOMEN_<GEMEENTE>_PASSWORD. Zonder configuratie is SeaweedFS open voor iedereen; daarom start het hier niet zonder.
#
# Wat de configuratie regelt (uitkomst van de proef, ADR-0030): telemetrie uit; alles intern op
# 127.0.0.1, alleen S3 naar buiten; Iceberg, Lance, de filer over HTTP en de IAM-API uit; geen
# buckets vanzelf. Met een certificaat in /tls (in het cluster) ook S3 over https op 8443.
set -eu

geldig() { # alleen letters en cijfers: de waarde komt in JSON en mag niets anders openen
  case "$1" in
    '' | *[!A-Za-z0-9]*) echo "objectopslag: $2 ontbreekt of bevat meer dan letters en cijfers" >&2; exit 1 ;;
  esac
}

sleutel() { # naam, geheim, bucket: lezen, schrijven en de lijst, alleen in deze bucket
  printf ',{"name":"%s","credentials":[{"accessKey":"%s","secretKey":"%s"}],"actions":["Read:%s","Write:%s","List:%s"]}' \
    "$1" "$1" "$2" "$3" "$3" "$3"
}

geldig "${OBJECTOPSLAG_BEHEER_PASSWORD:-}" OBJECTOPSLAG_BEHEER_PASSWORD
geldig "${OBJECTOPSLAG_REGISTER_PASSWORD:-}" OBJECTOPSLAG_REGISTER_PASSWORD
config=/tmp/s3.json
gemeenten=0
register=""
{
  printf '{"identities":[{"name":"beheer","credentials":[{"accessKey":"beheer","secretKey":"%s"}],"actions":["Admin"]}' \
    "$OBJECTOPSLAG_BEHEER_PASSWORD"
  for variabele in $(env | sed -n 's/^\(OBJECTOPSLAG_APP_[A-Z0-9_]*_PASSWORD\)=.*/\1/p'); do
    naam=$(echo "$variabele" | sed 's/^OBJECTOPSLAG_APP_//; s/_PASSWORD$//' | tr 'A-Z' 'a-z')
    eval "geheim=\${$variabele}"
    geldig "$geheim" "$variabele"
    # Een bucketnaam kent geen underscore.
    streepjes=$(echo "$naam" | tr '_' '-')
    bucket="gemeente-$streepjes"
    register="$register${register:+,}\"Read:register-$streepjes\",\"List:register-$streepjes\""
    sleutel "app_$naam" "$geheim" "$bucket"
    variabele=$(echo "$variabele" | sed 's/^OBJECTOPSLAG_APP_/OBJECTOPSLAG_INKOMEN_/')
    eval "geheim=\${$variabele:-}"
    geldig "$geheim" "$variabele"
    sleutel "inkomen_$naam" "$geheim" "$bucket-inkomen"
    gemeenten=$((gemeenten + 1))
  done
  printf ',{"name":"register","credentials":[{"accessKey":"register","secretKey":"%s"}],"actions":[%s]}' \
    "$OBJECTOPSLAG_REGISTER_PASSWORD" "$register"
  printf ']}\n'
} >"$config"
[ "$gemeenten" -gt 0 ] || { echo "objectopslag: geen OBJECTOPSLAG_APP_<GEMEENTE>_PASSWORD" >&2; exit 1; }
chmod 600 "$config"

# Elke bucket krijgt eigen volumes (ADR-0030, aanvulling 2026-12-24); zeven per bucket, dus drie buckets per
# gemeente vragen er bij twee gemeenten 42.
set -- server -dir=/data -ip=127.0.0.1 -ip.bind=127.0.0.1 -master.telemetry=false -volume.max=60 \
  -filer -filer.disableHttp \
  -s3 -s3.ip.bind=0.0.0.0 -s3.config="$config" -s3.iam=false -s3.port.iceberg=0 -s3.port.lance=0 \
  -s3.autoCreateBucket=false -s3.allowDeleteBucketNotEmpty=false
if [ -f /tls/tls.crt ]; then
  set -- "$@" -s3.port.https=8443 -s3.cert.file=/tls/tls.crt -s3.key.file=/tls/tls.key
fi
echo "objectopslag: $gemeenten gemeente(n), beheer, register, $([ -f /tls/tls.crt ] && echo 'met' || echo 'zonder') TLS"
exec weed "$@"
