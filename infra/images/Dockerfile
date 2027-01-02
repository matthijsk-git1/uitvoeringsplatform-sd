# Images van API, BFF, werkplek en portaal (ADR-0022, ADR-0026). Eén Dockerfile met een target per image; de
# buildcontext is de root van de repository:
#   docker build -f infra/images/Dockerfile --target api .
# Basisimages op tag plus digest; Dependabot houdt beide bij.

# Bouwen met dezelfde Node en pnpm als lokaal en in CI. Corepack haalt de pnpm uit
# packageManager zelf, zonder versiewissel (LES-0002).
FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS bouw
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /bron
# Eerst alleen de manifests, zodat de dependencies in een eigen laag blijven.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/bff/package.json apps/bff/
COPY apps/werkplek/package.json apps/werkplek/
COPY apps/portaal/package.json apps/portaal/
COPY packages/design-system/package.json packages/design-system/
RUN pnpm install --frozen-lockfile --filter "./apps/**" --filter "./packages/**"
COPY tsconfig.base.json ./
# vite.config.ts leest de securityheaders uit het nginx-template (LES-0006).
COPY infra/images/werkplek/default.conf.template infra/images/werkplek/
COPY apps apps
COPY packages packages
# De XSD's van iWmo en iJw staan niet in de repository (ADR-0039, ADR-0044): scripts/ci/iwmo-xsd.sh en ijw-xsd.sh halen ze
# op, op checksum, vóór de bouw (scripts/ci/images.sh doet dat). De API toetst bij de start elk bestand nog eens op zijn checksum.
RUN for b in Basisschema.xsd WMO301.xsd WMO302.xsd; do \
      test -f "apps/api/iwmo-xsd/$b" || { echo "FOUT: apps/api/iwmo-xsd/$b ontbreekt:" \
        "draai eerst bash scripts/ci/iwmo-xsd.sh (ADR-0039)" >&2; exit 1; }; \
    done; \
    for b in basisschema.xsd JW301.xsd JW302.xsd JW315.xsd JW316.xsd; do \
      test -f "apps/api/ijw-xsd/$b" || { echo "FOUT: apps/api/ijw-xsd/$b ontbreekt:" \
        "draai eerst bash scripts/ci/ijw-xsd.sh (ADR-0044)" >&2; exit 1; }; \
    done
RUN pnpm --filter "./apps/**" run build
# Per Node-app een map met alleen de productie-dependencies.
RUN pnpm --filter @uitvoeringsplatform/api deploy --prod /uit/api \
  && pnpm --filter @uitvoeringsplatform/bff deploy --prod /uit/bff

# Distroless: alleen Node, geen shell of pakketbeheer; draait als nonroot (uid 65532).
# Trivy ziet de Node-runtime hierin niet als pakket; een nieuwe Node 24 komt mee met de
# digest. Dependabot werkt die bij, in de groep distroless (ADR-0022, aanvulling 2026-12-29);
# scripts/ci/controleer-node-versie.mjs faalt als een beveiligingsrelease na zeven dagen nog mist.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe AS api
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=bouw /uit/api/package.json ./
COPY --from=bouw /uit/api/node_modules node_modules
COPY --from=bouw /bron/apps/api/dist dist
COPY --from=bouw /bron/apps/api/iwmo-xsd iwmo-xsd
COPY --from=bouw /bron/apps/api/ijw-xsd ijw-xsd
USER nonroot
EXPOSE 3000
# De commit waarvan dit image is gebouwd; de API legt hem vast bij elk besluit (ADR-0037, aanvulling 2026-12-25). images.sh geeft hem mee.
# Als laatste, zodat een nieuwe commit de lagen hierboven niet opnieuw bouwt.
ARG PROGRAMMAVERSIE=onbekend
ENV PROGRAMMAVERSIE=$PROGRAMMAVERSIE
# De migraties en de kennisgever (ADR-0031) draaien met hetzelfde image: CMD ["dist/database/migreer-cli.js"]
# en CMD ["dist/kennisgever/main.js"]; de ketenverzender (ADR-0038) met CMD ["dist/ketenverzender/main.js"].
# Het betaalproces en het nagebootste financiële systeem (ADR-0049) met CMD ["dist/betaler/main.js"] en CMD ["dist/financieel-nagebootst/main.js"].
CMD ["dist/main.js"]

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe AS bff
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 BFF_PORT=3001
COPY --from=bouw /uit/bff/package.json ./
COPY --from=bouw /uit/bff/node_modules node_modules
COPY --from=bouw /bron/apps/bff/dist dist
USER nonroot
EXPOSE 3001
CMD ["dist/main.js"]

# nginx zonder root (uid 101), alleen https: serveert de build, zet /auth en /api door naar de
# BFF en zet de securityheaders (M3). BFF_URL vult het template bij de start in; certificaat en
# sleutel komen in /etc/nginx/tls.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS werkplek
# Elke bouw werkt alle pakketten van Alpine bij (ADR-0022, aanvulling 2026-12-02): een fix die Alpine uitbrengt, zit
# zo in de volgende bouw, zonder dat iemand een lijst aanvult. Welke versies erin zitten, staat in de SBOM van die
# bouw. Daarnaast nginx zelf: zes CVE's in 1.30.6 (CVE-2026-113425, CVE-2026-121810, CVE-2026-123007 en
# CVE-2026-123633 CRITICAL; CVE-2026-118899 en CVE-2026-123634 HIGH), gefixt in 1.30.7. nginx en zijn modules komen
# van nginx.org, zoals in het basisimage; apk toetst ze met de sleutel die het basisimage al heeft
# (/etc/apk/keys/nginx_signing.rsa.pub). Vast op 1.30.8, de nieuwste stabiele versie, en alle modules mee: ze horen
# bij precies één versie van nginx. De vaste versie kan weg zodra Dependabot een digest met die fix brengt.
# Alleen ophogen, nooit terug (#296): heeft het basisimage al nginx 1.30.8-r1 of nieuwer, dan zou apk add nginx en
# de modules stil terugzetten. Dan faalt de bouw, met de vraag de vaste versie weg te halen (ADR-0022, aanvulling
# 2026-12-04). Getoetst vóór apk upgrade, op de nginx van het basisimage zelf.
USER root
RUN huidig="$(apk list -I nginx | awk 'NR==1 { sub(/^nginx-/, "", $1); print $1 }')" \
 && if [ -z "$huidig" ] || [ "$(apk version -t "$huidig" 1.30.8-r1)" != "<" ]; then \
      echo "FOUT: nginx in het basisimage is ${huidig:-onbekend}, niet ouder dan 1.30.8-r1:" \
        "haal de vaste versie van nginx weg (ADR-0022)" >&2; exit 1; \
    fi \
 && apk upgrade --no-cache \
 && apk add --no-cache -X https://nginx.org/packages/alpine/v3.24/main \
      nginx=1.30.8-r1 nginx-module-geoip=1.30.8-r1 nginx-module-image-filter=1.30.8-r1 \
      nginx-module-njs=1.30.8.1.0.2-r1 nginx-module-xslt=1.30.8-r1
USER 101
COPY infra/images/werkplek/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=bouw /bron/apps/werkplek/dist /usr/share/nginx/html
ENV BFF_URL=http://bff:3001
USER 101
EXPOSE 8443

# Het portaal van de inwoner (ADR-0026): hetzelfde nginx en hetzelfde template als de werkplek,
# met de BFF van het portaal achter /auth en /api.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS portaal
# Elke bouw werkt alle pakketten van Alpine bij (ADR-0022, aanvulling 2026-12-02): een fix die Alpine uitbrengt, zit
# zo in de volgende bouw, zonder dat iemand een lijst aanvult. Welke versies erin zitten, staat in de SBOM van die
# bouw. Daarnaast nginx zelf: zes CVE's in 1.30.6 (CVE-2026-113425, CVE-2026-121810, CVE-2026-123007 en
# CVE-2026-123633 CRITICAL; CVE-2026-118899 en CVE-2026-123634 HIGH), gefixt in 1.30.7. nginx en zijn modules komen
# van nginx.org, zoals in het basisimage; apk toetst ze met de sleutel die het basisimage al heeft
# (/etc/apk/keys/nginx_signing.rsa.pub). Vast op 1.30.8, de nieuwste stabiele versie, en alle modules mee: ze horen
# bij precies één versie van nginx. De vaste versie kan weg zodra Dependabot een digest met die fix brengt.
# Alleen ophogen, nooit terug (#296): heeft het basisimage al nginx 1.30.8-r1 of nieuwer, dan zou apk add nginx en
# de modules stil terugzetten. Dan faalt de bouw, met de vraag de vaste versie weg te halen (ADR-0022, aanvulling
# 2026-12-04). Getoetst vóór apk upgrade, op de nginx van het basisimage zelf.
USER root
RUN huidig="$(apk list -I nginx | awk 'NR==1 { sub(/^nginx-/, "", $1); print $1 }')" \
 && if [ -z "$huidig" ] || [ "$(apk version -t "$huidig" 1.30.8-r1)" != "<" ]; then \
      echo "FOUT: nginx in het basisimage is ${huidig:-onbekend}, niet ouder dan 1.30.8-r1:" \
        "haal de vaste versie van nginx weg (ADR-0022)" >&2; exit 1; \
    fi \
 && apk upgrade --no-cache \
 && apk add --no-cache -X https://nginx.org/packages/alpine/v3.24/main \
      nginx=1.30.8-r1 nginx-module-geoip=1.30.8-r1 nginx-module-image-filter=1.30.8-r1 \
      nginx-module-njs=1.30.8.1.0.2-r1 nginx-module-xslt=1.30.8-r1
USER 101
COPY infra/images/werkplek/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=bouw /bron/apps/portaal/dist /usr/share/nginx/html
ENV BFF_URL=http://bff-portaal:3001
USER 101
EXPOSE 8443
