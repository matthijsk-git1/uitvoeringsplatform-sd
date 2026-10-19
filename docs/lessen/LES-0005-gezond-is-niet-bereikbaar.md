# LES-0005: Gezond in Kubernetes is nog niet bereikbaar, en een retry zonder grens hangt

- Context: lokaal cluster (scripts/cluster) en CI
- Categorie: aanname-zonder-bron
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

1. De job `cluster` was groen op PR #63 en rood op `main` (run #143): `cluster:op` vroeg een
   beheertoken bij Keycloak aan direct nadat `kubectl rollout status` Keycloak gezond meldde, en
   kreeg geen verbinding.
2. De eerste fix wachtte met `curl --retry 30` op Keycloak. Lokaal duurde `cluster:op` daarmee
   83 minuten in plaats van 6.

## Hoe ontdekt

1. Door de CI-run op `main` na de merge van #63 (de gebruiker zag de rode CI).
2. Door de tijdmeting van `cluster:op` zelf ("BOVEN de doeltijd") en de tijd per stap in de log.

## Oorzaak

- [F] Keycloak stond op 1/1 en 0 herstarts; de aanvraag kwam via de NodePort
  (`https://keycloak.localhost:8443`), dus via de regels van kube-proxy.
- [A] Een endpoint komt pas na de readiness van de pod in die regels; daartussen zit een korte
  tijd waarin de pod gezond is maar niet bereikbaar van buiten. Een race: soms groen, soms rood.
  Niet verder nagezocht in de code van kube-proxy of kindnet.
- [F] `curl --retry` herhaalt een mislukte poging, maar begrenst één poging niet. Zonder
  `--max-time` bleef elke poging ongeveer 2,5 minuut hangen; dertig pogingen samen ruim 75
  minuten. Bron: https://curl.se/docs/manpage.html (`--retry`, `--max-time`).
- Onderliggende aannames: "gezond in Kubernetes = bereikbaar van buiten", en "met een retry
  wacht je hoogstens ongeveer pogingen × vertraging".

## Oplossing

PR #64: na `rollout status` wacht `op.sh` tot de discovery van de master-realm van buiten
antwoordt, met hoogstens 10 seconden per poging (`--connect-timeout 5 --max-time 10`). Elke curl
in `op.sh` heeft een tijdsgrens en toont zijn fout (`-sS`). In deze PR kregen ook de bestaande
curl-aanroepen met `--retry` in `lokaal.sh`, `test-omgeving.sh` en `cluster-tools.sh` een
`--max-time`.

## Les

Wacht op wat je daarna echt gebruikt (de URL van buiten), niet op een tussenstatus; en geef elke
retry een grens per poging, anders is het totaal onbegrensd.

## Borging

- Gekozen borging: pipeline-controle. `pnpm controle` faalt als een curl met `--retry` in een
  script onder `scripts/` geen `--max-time` heeft (ook als het commando over meerdere regels
  loopt). Getest: op de code van vóór deze PR vond de controle vijf aanroepen zonder grens; na de
  fix slaagt hij.
- Niet geborgd: "wacht op wat je echt gebruikt". Dat is een ontwerpkeuze per script; de job
  `cluster` vangt het wel op als het misgaat, omdat hij het cluster echt opbouwt.
- Waar: `scripts/ci/controleer-curl.mjs`, aangeroepen vanuit `scripts/ci/alles.sh`.
