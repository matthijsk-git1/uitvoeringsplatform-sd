# Images van API, BFF en werkplek (ADR-0022). Eén Dockerfile met een target per image; de
# buildcontext is de root van de repository:
#   docker build -f infra/images/Dockerfile --target api .
# Basisimages op tag plus digest; Dependabot houdt beide bij.

# Bouwen met dezelfde Node en pnpm als lokaal en in CI. Corepack haalt de pnpm uit
# packageManager zelf, zonder versiewissel (LES-0002).
FROM node:24.22.0-alpine3.24@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f AS bouw
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /bron
# Eerst alleen de manifests, zodat de dependencies in een eigen laag blijven.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/bff/package.json apps/bff/
COPY apps/werkplek/package.json apps/werkplek/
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
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:59c479c9b8c123e66047315c968aa2d35e31ae5149c856e4110a79c8b3563f0b AS api
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=bouw /uit/api/package.json ./
COPY --from=bouw /uit/api/node_modules node_modules
COPY --from=bouw /bron/apps/api/dist dist
USER nonroot
EXPOSE 3000
# De migraties draaien met hetzelfde image: CMD ["dist/database/migreer-cli.js"].
CMD ["dist/main.js"]

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:59c479c9b8c123e66047315c968aa2d35e31ae5149c856e4110a79c8b3563f0b AS bff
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
FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:782bb89768cc87b7f95c18b95baa1af250e5d451f26794f59363540161147c01 AS werkplek
# Tijdelijk: CVE-2026-77214 in libexpat (HIGH), gefixt in 2.9.0-r0. Het basisimage van
# 2026-10-14 heeft nog 2.8.5. Weg zodra Dependabot een digest met de fix brengt.
USER root
RUN apk upgrade --no-cache libexpat
USER 101
COPY infra/images/werkplek/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=bouw /bron/apps/werkplek/dist /usr/share/nginx/html
ENV BFF_URL=http://bff:3001
USER 101
EXPOSE 8443
