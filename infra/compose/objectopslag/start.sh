#!/bin/sh
# Start de objectopslag (SeaweedFS, ADR-0030), gedeeld door compose en infra/k8s. Alleen
# synthetische data.
#
# Identiteiten, zoals de rollen in postgres (ADR-0012):
#   - beheer (Admin): maakt de buckets met Object Lock; alleen de migratie gebruikt hem;
#   - app_<gemeente>: lezen, schrijven en de lijst, alleen in de eigen bucket gemeente-<gemeente>;
#     geen Admin en geen BypassGovernanceRetention.
# De geheimen komen uit OBJECTOPSLAG_BEHEER_PASSWORD en OBJECTOPSLAG_APP_<GEMEENTE>_PASSWORD. Zonder
# configuratie is SeaweedFS open voor iedereen; daarom start het hier niet zonder.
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

geldig "${OBJECTOPSLAG_BEHEER_PASSWORD:-}" OBJECTOPSLAG_BEHEER_PASSWORD
config=/tmp/s3.json
gemeenten=0
{
  printf '{"identities":[{"name":"beheer","credentials":[{"accessKey":"beheer","secretKey":"%s"}],"actions":["Admin"]}' \
    "$OBJECTOPSLAG_BEHEER_PASSWORD"
  for variabele in $(env | sed -n 's/^\(OBJECTOPSLAG_APP_[A-Z0-9_]*_PASSWORD\)=.*/\1/p'); do
    naam=$(echo "$variabele" | sed 's/^OBJECTOPSLAG_APP_//; s/_PASSWORD$//' | tr 'A-Z' 'a-z')
    eval "geheim=\${$variabele}"
    geldig "$geheim" "$variabele"
    # Een bucketnaam kent geen underscore.
    bucket="gemeente-$(echo "$naam" | tr '_' '-')"
    printf ',{"name":"app_%s","credentials":[{"accessKey":"app_%s","secretKey":"%s"}],"actions":["Read:%s","Write:%s","List:%s"]}' \
      "$naam" "$naam" "$geheim" "$bucket" "$bucket" "$bucket"
    gemeenten=$((gemeenten + 1))
  done
  printf ']}\n'
} >"$config"
[ "$gemeenten" -gt 0 ] || { echo "objectopslag: geen OBJECTOPSLAG_APP_<GEMEENTE>_PASSWORD" >&2; exit 1; }
chmod 600 "$config"

set -- server -dir=/data -ip=127.0.0.1 -ip.bind=127.0.0.1 -master.telemetry=false -volume.max=20 \
  -filer -filer.disableHttp \
  -s3 -s3.ip.bind=0.0.0.0 -s3.config="$config" -s3.iam=false -s3.port.iceberg=0 -s3.port.lance=0 \
  -s3.autoCreateBucket=false -s3.allowDeleteBucketNotEmpty=false
if [ -f /tls/tls.crt ]; then
  set -- "$@" -s3.port.https=8443 -s3.cert.file=/tls/tls.crt -s3.key.file=/tls/tls.key
fi
echo "objectopslag: $gemeenten gemeente(n), beheer, $([ -f /tls/tls.crt ] && echo 'met' || echo 'zonder') TLS"
exec weed "$@"
