# Images van API, BFF, werkplek en portaal (ADR-0022, ADR-0026). Eén Dockerfile met een target per image; de
# buildcontext is de root van de repository:
#   docker build -f infra/images/Dockerfile --target api .
# Basisimages op tag plus digest; Dependabot houdt beide bij.

# Bouwen met dezelfde Node en pnpm als lokaal en in CI. Corepack haalt de pnpm uit
# packageManager zelf, zonder versiewissel (LES-0002).
FROM node:24.22.2-alpine3.24@sha256:a34ab6d7f6f4813f4d0c5469d74685604b962fbdbf5793a7bc7b4998ecb867c8 AS bouw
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
RUN pnpm --filter "./apps/**" run build
# Per Node-app een map met alleen de productie-dependencies.
RUN pnpm --filter @uitvoeringsplatform/api deploy --prod /uit/api \
  && pnpm --filter @uitvoeringsplatform/bff deploy --prod /uit/bff

# Distroless: alleen Node, geen shell of pakketbeheer; draait als nonroot (uid 65532).
# Trivy ziet de Node-runtime hierin niet als pakket; een nieuwe Node 24 komt mee met de
# digest die Dependabot bijwerkt.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:675c532423b908f9e56f9d60a4e62309b63cd2a3175acb90a46b96f7ee68e121 AS api
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=bouw /uit/api/package.json ./
COPY --from=bouw /uit/api/node_modules node_modules
COPY --from=bouw /bron/apps/api/dist dist
USER nonroot
EXPOSE 3000
# De migraties en de kennisgever (ADR-0031) draaien met hetzelfde image: CMD ["dist/database/migreer-cli.js"]
# en CMD ["dist/kennisgever/main.js"].
CMD ["dist/main.js"]

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:675c532423b908f9e56f9d60a4e62309b63cd2a3175acb90a46b96f7ee68e121 AS bff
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
# Tijdelijk: CVE-2026-111497 in brotli-libs (HIGH), gefixt in 1.2.1-r0, CVE-2026-92392 in curl
# en libcurl (HIGH), gefixt in 8.23.0-r0, en CVE-2026-117610 en CVE-2026-118370 in libexpat (HIGH),
# gefixt in 2.10.0-r0. Daarnaast (2026-11-12) CVE-2026-125350, CVE-2026-87636 en CVE-2026-9947 in
# libxslt (HIGH), gefixt in 1.1.43-r4, CVE-2026-107891 in musl en musl-utils (HIGH), gefixt in
# 1.2.6-r3, en CVE-2026-85091 in zlib (HIGH), gefixt in 1.3.2-r1. Het basisimage heeft nog
# 1.2.0-r1, 8.22.0-r0, 2.9.0-r0, 1.1.43-r3, 1.2.6-r2 en 1.3.2-r0. Daarnaast (2026-11-24) CVE-2026-86144
# in libxml2 (HIGH), gefixt in 2.13.9-r3 (Alpine), en zes CVE's in nginx 1.30.6 (CVE-2026-113425,
# CVE-2026-121810, CVE-2026-123007 en CVE-2026-123633 CRITICAL; CVE-2026-118899 en CVE-2026-123634 HIGH),
# gefixt in 1.30.7. nginx en zijn modules komen van nginx.org, zoals in het basisimage; apk toetst ze met de
# sleutel die het basisimage al heeft (/etc/apk/keys/nginx_signing.rsa.pub). Vast op 1.30.8, de nieuwste
# stabiele versie, en alle modules mee: ze horen bij precies één versie van nginx. Daarnaast (2026-12-01)
# CVE-2026-124709 in libcrypto3 en libssl3 (HIGH), gefixt in 3.5.9-r2 (Alpine); het basisimage heeft 3.5.9-r0.
# Daarnaast (2026-12-02) CVE-2026-140044 in busybox, busybox-binsh en ssl_client (HIGH), gefixt in 1.37.0-r32
# (Alpine); het basisimage heeft 1.37.0-r31. Weg zodra Dependabot een digest met de fixes brengt.
USER root
RUN apk upgrade --no-cache brotli-libs busybox busybox-binsh curl libcrypto3 libcurl libexpat libssl3 libxml2 libxslt \
      musl musl-utils ssl_client zlib \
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
# Tijdelijk: CVE-2026-111497 in brotli-libs (HIGH), gefixt in 1.2.1-r0, CVE-2026-92392 in curl
# en libcurl (HIGH), gefixt in 8.23.0-r0, en CVE-2026-117610 en CVE-2026-118370 in libexpat (HIGH),
# gefixt in 2.10.0-r0. Daarnaast (2026-11-12) CVE-2026-125350, CVE-2026-87636 en CVE-2026-9947 in
# libxslt (HIGH), gefixt in 1.1.43-r4, CVE-2026-107891 in musl en musl-utils (HIGH), gefixt in
# 1.2.6-r3, en CVE-2026-85091 in zlib (HIGH), gefixt in 1.3.2-r1. Het basisimage heeft nog
# 1.2.0-r1, 8.22.0-r0, 2.9.0-r0, 1.1.43-r3, 1.2.6-r2 en 1.3.2-r0. Daarnaast (2026-11-24) CVE-2026-86144
# in libxml2 (HIGH), gefixt in 2.13.9-r3 (Alpine), en zes CVE's in nginx 1.30.6 (CVE-2026-113425,
# CVE-2026-121810, CVE-2026-123007 en CVE-2026-123633 CRITICAL; CVE-2026-118899 en CVE-2026-123634 HIGH),
# gefixt in 1.30.7. nginx en zijn modules komen van nginx.org, zoals in het basisimage; apk toetst ze met de
# sleutel die het basisimage al heeft (/etc/apk/keys/nginx_signing.rsa.pub). Vast op 1.30.8, de nieuwste
# stabiele versie, en alle modules mee: ze horen bij precies één versie van nginx. Daarnaast (2026-12-01)
# CVE-2026-124709 in libcrypto3 en libssl3 (HIGH), gefixt in 3.5.9-r2 (Alpine); het basisimage heeft 3.5.9-r0.
# Daarnaast (2026-12-02) CVE-2026-140044 in busybox, busybox-binsh en ssl_client (HIGH), gefixt in 1.37.0-r32
# (Alpine); het basisimage heeft 1.37.0-r31. Weg zodra Dependabot een digest met de fixes brengt.
USER root
RUN apk upgrade --no-cache brotli-libs busybox busybox-binsh curl libcrypto3 libcurl libexpat libssl3 libxml2 libxslt \
      musl musl-utils ssl_client zlib \
 && apk add --no-cache -X https://nginx.org/packages/alpine/v3.24/main \
      nginx=1.30.8-r1 nginx-module-geoip=1.30.8-r1 nginx-module-image-filter=1.30.8-r1 \
      nginx-module-njs=1.30.8.1.0.2-r1 nginx-module-xslt=1.30.8-r1
USER 101
COPY infra/images/werkplek/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=bouw /bron/apps/portaal/dist /usr/share/nginx/html
ENV BFF_URL=http://bff-portaal:3001
USER 101
EXPOSE 8443
