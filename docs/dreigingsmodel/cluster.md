# Dreigingsmodel: het lokale cluster

Stand 2026-12-05, op `main` na #368 (spoor 1, stap 2 van `docs/ontwerp/plan-vervolg-in-sporen.md`; punt K uit
`docs/voortgang/review-week-4.md`). Het lokale kind-cluster van `pnpm cluster:op` (ADR-0021, ADR-0022, ADR-0023), met
wat er sindsdien bij kwam: de objectopslag (ADR-0030), Mailpit en de kennisgever (ADR-0031), en de route `GET /gereed`
en de probe van de kennisgever (#361). Bijgewerkt op 2026-12-29 (#473 punt 5) met de processen die daarna in het cluster
kwamen: de ketenverzender (ADR-0038, `ketenbericht.md`), het betaalproces met het nagebootste financiële systeem (ADR-0049,
`inkomen.md`) en de databaserollen die erbij horen; de rest is toen niet opnieuw nagelopen. Methode: STRIDE per onderdeel, op wat er nu in de manifests en scripts staat.
Alleen synthetische data. Verwijzingen staan op naam (een bestand, resource of functie), niet op regelnummer.
Labels: [F] feit (staat in de repo of is getest), [P] voorstel, [A] aanname, [Q] open vraag.

Het cluster is een wegwerpomgeving op één machine: alles bindt aan 127.0.0.1, en wie `pnpm cluster:op` draait, is
ook beheerder van het cluster. Dit model zegt daarom per dreiging ook wanneer de maatregel moet veranderen: **nu**,
**vóór echte gegevens** of **na de PoC**. Besluit 1 van het plan geldt: niets wat de documenten uitstellen, wordt
hier naar voren gehaald (Keycloak in productiemodus, GitOps vanaf een gedeelde Git-server, TLS tussen BFF en API,
back-up van de objectopslag, de back-up versleutelen, Haven).

## Wat er beschermd wordt

- Wat de app-modellen al beschermen (`werkvoorraad.md`, `portaal.md`, `verslag.md`, `documenten.md`,
  `kennisgeving.md`): de gegevens per gemeente, de scheiding tussen gemeenten en de audittrail.
- Wat er in het cluster draait: alleen eigen images met een attestatie van de bouwidentiteit, en images van anderen
  op hun digest (ADR-0023).
- De sleutels die dat bewijzen: de CA van het cluster, de CA van Fulcio, de sleutel van de TSA en het client-secret
  van de bouwidentiteit.
- De wegwerpgeheimen: databasewachtwoorden, client-secrets, de beheersleutel van de objectopslag, het
  beheerwachtwoord van Keycloak.

## Onderdelen en grenzen

| ID | Onderdeel | Hoe bereikbaar | Waar het staat |
| --- | --- | --- | --- |
| G1 | De host: `$STAAT` (standaard `$TMPDIR/uitvoeringsplatform-cluster`, map 700) met sleutels, certificaten en SBOM's | Alleen de eigenaar van de map | `scripts/cluster/op.sh`; weg met `pnpm cluster:af` (`af.sh`), behalve de back-ups in `back-ups/` (I7 in `verslag.md`) |
| G2 | Registry `registry:3.1.2` op digest | `127.0.0.1:5001`, http, zonder authenticatie; in het Docker-netwerk `kind` als `uitvoeringsplatform-registry:5000` | `infra/kind/registry/compose.yml`; containerd via `hosts.toml` in `op.sh` |
| G3 | Fulcio en de TSA | `127.0.0.1:5555` en `127.0.0.1:3004`, http; ook op het netwerk `kind` | `infra/kind/sigstore/compose.yml`; ADR-0023, aanvulling 2026-10-20 |
| G4 | Flux (source- en kustomize-controller) | Haalt een OCI-artefact van `infra/` uit de registry (`insecure: true`, interval 1 minuut, op een tag) | `infra/flux/lokaal-basis.yaml`, `lokaal-platform.yaml` |
| G5 | Policy-controller in `cosign-system` | Webhook voor de namespace `uitvoeringsplatform` (`failurePolicy: Fail`) | `infra/k8s/base/beleid/`, `overlays/lokaal/beleid-regels/` |
| G6 | De rand: werkplek 5173, portaal 5174, Keycloak 8443 | NodePort naar `127.0.0.1`, https met de CA van het cluster | `infra/kind/cluster.yaml`; `overlays/lokaal/` |
| G7 | Binnen `uitvoeringsplatform` | NetworkPolicies: `standaard-weigeren` plus per verbinding een regel | `infra/k8s/base/basis/netwerkbeleid.yaml`; getest in `controleer-afscherming.sh` en `netwerkcontroles.sh` |
| G8 | De Kubernetes-API | `https://127.0.0.1:<poort>`; de kubeconfig van kind is clusterbeheerder | `controleer_context` in `scripts/cluster/gedeeld.sh` (LES-0007) |

## Dreigingen en maatregelen

### S: vervalsen van identiteit

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL1 | Een image laten ondertekenen als de bouwidentiteit | Fulcio geeft alleen certificaten op een token van `…/realms/bouw` met audience `sigstore`; de ClusterImagePolicy `eigen-images` eist daarnaast het subject `bouw@uitvoeringsplatform.test`. `controleer-afscherming.sh` toetst dat een andere identiteit in dezelfde realm (`ander@…`), een gewone sleutel en een image zonder attestatie geweigerd worden | [F] gedekt in het cluster. [F] De controle maakt de client `ander` in de realm `bouw` en haalt hem sinds #374 weer weg, ook als ze eerder stopt; een eigen controle toetst dat hij weg is (CLA1). [A] Wie beheer heeft over Keycloak, heeft ook de bouwidentiteit: het secret opnieuw zetten kan via de beheer-API | Vóór echte gegevens (CLA4) |
| CL2 | De rand nadoen (werkplek, portaal of Keycloak) | https met een eigen CA per cluster, 30 dagen geldig; Chromium in de tests vertrouwt precies die certificaten (`infra/k8s/README.md`, "Specificaties tegen het cluster") | [F] gedekt voor de PoC. [A] De browser van een mens vertrouwt de eigen CA niet vanzelf; zo hoort het | – |
| CL3 | Een pod doet zich voor als een andere bij de database, de objectopslag of Mailpit | Per app een eigen rol en wachtwoord: de API met `database-gemeenten`, `database-teambeheer`, `database-inkomen` en `objectopslag-gemeenten`, de kennisgever met `database-kennisgever`, de ketenverzender met `database-ketenverzender`, het betaalproces met `database-betaler`, en de pod van `vernietig.sh` met alleen het wachtwoord van de ene gemeente uit `database-vernietiger`; TLS met `verify-full` naar postgres, https naar de objectopslag, SMTP met TLS naar Mailpit; NetworkPolicies laten alleen de bedoelde pods erbij. De ketenverzender mag alleen naar postgres, het betaalproces alleen naar postgres en het nagebootste financiële systeem | [F] gedekt (I8 in `werkvoorraad.md`, DOC3, KG2, KG4, KB-I2 in `ketenbericht.md` en IN-I11 in `inkomen.md`). [A] Binnen het cluster tussen nginx, BFF en API nog http (M5), en ook tussen het betaalproces en het nagebootste financiële systeem; een echte koppeling vraagt TLS en een eigen besluit (ADR-0049) | Bij een gedeeld cluster (M5) |

### T: knoeien

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL4 | Een ander artefact van `infra/` in de registry zetten, zodat Flux andere manifests uitrolt, ook de regels van de policy-controller (`beleid-regels`) | De apps staan op digest (`images:` in `lokaal-platform.yaml`); de registry luistert alleen op 127.0.0.1. Flux controleert het artefact **niet**: geen `verify` op de `OCIRepository`, en het artefact is niet ondertekend. Wie onder dezelfde tag pusht, verandert binnen een minuut wat er draait, met `prune: true` | [A] Op één machine kan alleen de eigenaar pushen, en die is al clusterbeheerder (G8): het geeft geen nieuwe rechten. Ook containers op het netwerk `kind` bereiken de registry. [P] Flux laat het artefact ondertekenen door de bouwidentiteit en controleert dat (`verify` met cosign), samen met een registry met https en authenticatie | Vóór echte gegevens (CLA2, CLA3) |
| CL5 | Een eigen image vervangen in de registry | De policy-controller laat een eigen image alleen toe met een CycloneDX-attestatie van de bouwidentiteit, met een tijdstempel van de TSA; de manifests noemen de digest | [F] gedekt (E5 in `werkvoorraad.md`; negen gevallen in `controleer-afscherming.sh`) | – |
| CL6 | Een image van anderen (postgres, Keycloak, SeaweedFS, Mailpit) vervangen | `static: pass` alleen op de digest uit de manifests (ClusterImagePolicy `anderen-op-vaste-digest`); de handtekening van SeaweedFS toetst de workflow `images-van-anderen` op de pull request | [F] gedekt. [A] Een image dat buiten een pull request om in `base/basis` komt, krijgt geen controle van de handtekening (ADR-0023, aanvulling 2026-11-13) | – |
| CL7 | De sleutels in `$STAAT` stelen of gebruiken: de CA van het cluster (onversleuteld), de sleutel van de TSA (onversleuteld), de CA-sleutel van Fulcio (versleuteld, maar met het wachtwoord in dezelfde map) en het client-secret van de bouwidentiteit | De map is 700 en van de eigenaar; alles geldt 30 dagen en gaat weg met `pnpm cluster:af`; de sleutel van de root van de TSA gooit het script meteen weg | [A] Voldoende voor een wegwerpcluster op één machine: wie de map kan lezen, is de eigenaar. [P] Bij productie een HSM of KMS voor de CA's en de TSA (ADR-0023, "Bij productie") | Vóór echte gegevens (CLA4) |
| CL8 | Een tijdstempel of certificaat onderweg veranderen tussen cosign en Fulcio of de TSA | http, alleen op 127.0.0.1; de handtekening zelf rust op de keten in `trusted_root.json`, niet op het transport | [A] Lokaal voldoende; bij productie https (ADR-0023, aanvulling 2026-10-20) | Vóór echte gegevens (CLA4) |
| CL9 | Knoeien met de audittrail of de gegevens als beheerrol (back-up, herstel, migratie) | Herstel en back-up schrijven een auditregel; herstel laat de audit alleen groeien (LES-0009); de herstelpod heeft dezelfde securityContext als de migratie, zonder de beheersleutel van de objectopslag | [F] gedekt voor het herstel. [Q] Integriteit van de audit tegen de beheerrol blijft M6 in `werkvoorraad.md` | Na de PoC (M6) |

### R: ontkennen

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL10 | Niet kunnen nagaan wie wat uitrolde of ondertekende | De attestatie draagt identiteit en tijdstempel; de bouw zet de digests in `beleid-waarden`. Er is geen Rekor en geen CT-log (ADR-0023) | [A] Voor een wegwerpcluster voldoende: wat draait, is de digest uit de bouw van die run. [P] Een eigen Rekor als ondertekenen controleerbaar moet zijn voor anderen (ADR-0023, "Bij productie") | Na de PoC |
| CL11 | Niet kunnen nagaan wie met kubectl iets veranderde | Geen auditlog van de Kubernetes-API ingesteld in `infra/kind/cluster.yaml` | [A] Eén beheerder op één machine. [P] Een auditbeleid voor de API-server in een gedeeld cluster | Vóór echte gegevens (CLA5) |

### I: uitlekken

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL12 | Geheimen uit de Secrets lezen | Wegwerpwaarden (`openssl rand`), per cluster gemaakt door `op.sh`; nooit in git. Geen versleuteling van Secrets in etcd ingesteld (`infra/kind/cluster.yaml`); SOPS pas bij een blijvende omgeving (ADR-0021). Pods krijgen geen token van een serviceaccount (`automountServiceAccountToken: false`) | [A] Wie etcd of de node kan lezen, is clusterbeheerder. [P] Versleutelde Secrets en een sleutelbeheer bij een blijvende omgeving | Vóór echte gegevens (CLA6) |
| CL13 | Wachtwoorden van testgebruikers en het beheerwachtwoord van Keycloak in een log | Testwachtwoorden alleen op de terminal, niet in CI; het beheerwachtwoord van Keycloak komt niet op het scherm (Secret `keycloak-beheer`) | [F] gedekt voor CI. [A] De terminal van de ontwikkelaar is geen log | – |
| CL14 | Mail in Mailpit lezen | Alleen de kennisgever bereikt Mailpit, alleen op SMTP met TLS; de webinterface (8025) heeft geen Service en is alleen te zien met `kubectl port-forward` | [F] gedekt (KG7). [A] `port-forward` gaat via de kubelet, buiten de NetworkPolicies om; dat vraagt clusterbeheer | – |
| CL15 | Wat `GET /gereed` verraadt | Zonder token, alleen `gereed` of `niet gereed`, zonder gemeente (ADR-0014, aanvullingen 2026-12-05 en 2026-12-23) | [F] De aanvulling zegt dat `/gereed` in het cluster niet door nginx komt. Dat klopt voor een bezoeker zonder sessie. [F] Met een sessie van de werkplek wel: de BFF van de werkplek zet elk pad behalve `/api/portaal/*` door (`padPastBijApp` in `apps/bff/src/app-soort.ts`), dus `/api/gereed` komt bij de API. [A] Dat leert een ingelogde medewerker niets meer dan de aanvulling al noemt [F] Dat één gemeente een storing heeft, staat niet in het antwoord, alleen in de log. De 503 van die gemeente krijgt alleen wie een token van die gemeente heeft, zonder reden | – |
| CL16 | Een volume van postgres of de objectopslag lezen | PVC's op de schijf van de kind-node; geen versleuteling | [A] Acceptabel met synthetische data. [Q] Versleuteling van het databasevolume en de back-up, en waar een back-up mag staan (VS3 in `verslag.md`) | Vóór echte gegevens (VS3) |
| CL17 | Een nieuwe pod verbindt naar buiten vóór zijn netwerkbeleid actief is | Geen enkele regel laat egress naar internet toe; de herstelpod herhaalt zijn sonde tot het beleid actief is (ADR-0021, aanvulling 2026-12-02) | [A] Er is een kort venster na de start zonder beleid voor uitgaand verkeer. [Q] Geldt dat venster ook buiten kind? Niet onderzocht (ADR-0021) | Vóór echte gegevens (CLA7) |

### D: onbereikbaar maken

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL18 | De policy-controller valt uit: geen nieuwe pod start meer | `failurePolicy: Fail`, één replica | [F] Bewust: liever niets dan iets ongetoetsts (ADR-0023). [P] Twee replica's bij productie (ADR-0023) | Vóór echte gegevens (CLA4) |
| CL19 | Eén pod gebruikt alle CPU van de node | Alleen geheugenlimieten, geen CPU-limieten in de manifests | [A] Eén node, één gebruiker. [P] CPU-limieten of een ResourceQuota in een gedeeld cluster | Na de PoC |
| CL20 | Keycloak start opnieuw en verliest zijn toestand | Dev-modus met opslag in de pod (`emptyDir`): de realms komen opnieuw uit de export, maar de secrets van de clients, de wachtwoorden en de realm `bouw` zijn weg | [A] Bekend (`infra/k8s/README.md`); dan `cluster:af` en `cluster:op`. Keycloak in productiemodus is uitgesteld (besluit 1) | Vóór echte gegevens (CLA8) |
| CL21 | Een API die geen database bereikt, krijgt toch verkeer; een kennisgever, ketenverzender of betaalproces dat vastloopt, blijft staan | De readinessProbe van de API op `/gereed` haalt de API uit de Service als geen enkele gemeente te bedienen is (ADR-0014, aanvulling 2026-12-23); de kennisgever heeft een exec-probe op zijn hartslag (`dist/kennisgever/probe.js`, ADR-0031, aanvulling 2026-12-05), en de ketenverzender (KB-D2 in `ketenbericht.md`) en het betaalproces hebben er net zo een (`dist/ketenverzender/probe.js`, `dist/betaler/probe.js`) | [F] gedekt (#361); `cluster:op` toetst bij de ketenverzender en het betaalproces de probe en de laatste rondes (`proces_controleren` in `op.sh`). [A] De marge van de hartslag (drie keer het interval plus twee minuten) is niet gemeten | – |
| CL26 | De storing of het te oude schema van één gemeente legt alle gemeenten plat, of een gemeente werkt half | De API blijft gereed zolang één gemeente te bedienen is; de gemeente met de storing krijgt 503, en een gemeente met een schema dat ouder is dan de code wordt niet bediend (`Beschikbaarheid`, AUD-007 en AUD-048) | [F] gedekt; getest in `oefen-uitval.sh` langs nginx, BFF en Service. [F] Eén postgres voor alle gemeenten blijft één punt van uitval. [Q] Wie krijgt bericht van de logregel (AUD-009)? | Vóór echte gegevens |

### E: meer rechten krijgen

| ID | Dreiging | Maatregel | Stand | Moment |
| --- | --- | --- | --- | --- |
| CL22 | Een pod breekt uit naar de node | Pod Security `restricted` op de namespace; elke pod `runAsNonRoot`, seccomp `RuntimeDefault`, alle capabilities weg, `readOnlyRootFilesystem`, geen serviceaccounttoken, `enableServiceLinks: false` (LES-0004). `controleer-afscherming.sh` toetst dat een pod met `--privileged` geweigerd wordt | [F] gedekt in `uitvoeringsplatform` | – |
| CL23 | Via een namespace buiten het beleid toch een image starten | De policy-controller kijkt alleen naar namespaces met het label `policy.sigstore.dev/include=true`, en dat heeft alleen `uitvoeringsplatform` | [A] `kube-system`, `flux-system` en `cosign-system` vallen erbuiten; wie daar iets kan starten, is clusterbeheerder (E5 in `werkvoorraad.md`). [F] De policy-controller zelf mag de Secrets in `cosign-system` lezen en de eigen webhooks wijzigen (uitzondering KSV-0114) | Na de PoC (CLA9) |
| CL24 | Ingress op werkplek, portaal en Keycloak van elke pod, ook uit andere namespaces | De regels voor 8443 hebben geen `from`: in kind komt verkeer van buiten via de NodePort als een adres binnen het cluster (LES-0008) | [A] In één lokaal cluster zonder andere apps voldoende. [P] In een gedeeld cluster alleen de ingress-controller toelaten | Vóór echte gegevens (CLA10) |
| CL25 | kubectl wijst per ongeluk naar een ander cluster | `controleer_context`: alleen de context `kind-uitvoeringsplatform`, naar `https://127.0.0.1:<poort>`, zonder proxy; getest in `scripts/ci/test-contextcontrole.sh` | [F] gedekt (LES-0007) | – |

## De [A]'s uit de andere modellen nagelopen (LES-0008)

Bij elke [A] die over de uitrol gaat: klopt ze in het cluster?

| Model en rij | De [A] | In het cluster |
| --- | --- | --- |
| `werkvoorraad.md` G3 | Alleen de BFF hoort de API aan te roepen | [F] Klopt: de NetworkPolicy van de API laat alleen `bff` en `bff-portaal` toe op 3000; de herstelpod en de migratie gaan naar postgres, niet naar de API |
| `werkvoorraad.md` S3 | Productie draait op https | [F] Het cluster draait de rand op https (`WERKPLEK_URL` en `PORTAAL_URL` in `overlays/lokaal/platform/`), dus de sessiecookie krijgt `Secure` (`#secure` in `auth.controller.ts`) |
| `werkvoorraad.md` I6 | De devserver is alleen voor ontwikkelen | [F] Het cluster draait nginx met de securityheaders; de devserver komt er niet in |
| `werkvoorraad.md` I8, M5 | Binnen één lokaal cluster met NetworkPolicies voldoende | [F] Klopt zolang elke BFF alleen van de eigen app bereikbaar is; `controleer-afscherming.sh` toetst dat. Blijft een [A] voor een gedeeld cluster (CL3, CL24) |
| `werkvoorraad.md` D1 | Wie 1000 pogingen openzet, blokkeert het inloggen | [F] Achter nginx telt het adres dat nginx doorgeeft (`VERTROUWDE_PROXY_HOPS=1`), getest in `controleer-inloglimiet.sh`. De [Q] over een loadbalancer vóór nginx blijft |
| `werkvoorraad.md` E5 | `kube-system`, `flux-system`, `cosign-system` vallen erbuiten; kubectl-beheer kan alles | [F] Klopt; zie CL23. Ook Flux kan de regels vervangen, via het artefact (CL4) |
| `werkvoorraad.md`, "Buiten dit model" | Een beheerder van Keycloak of de database kan alles | [F] Klopt, en in het cluster is de beheerder van Keycloak ook de beheerder van de bouwidentiteit (CL1) |
| `documenten.md` DOC2 | De beheersleutel kan de lock omzeilen | [F] In het cluster hebben alleen de migratie en, bij een echte run, de pod van `vernietig.sh` de beheersleutel (Secret `objectopslag-beheer`); de herstelpod niet: die heeft een sleutel die alleen het vernietigingsregister leest |
| `documenten.md` DOC3 | Lokaal (compose) S3 zonder TLS | [F] In het cluster https op 8443; de poort zonder TLS (8333) luistert in de pod, maar de NetworkPolicy laat alleen 8443 door |
| `documenten.md` DOC4 | In het cluster begrenst nginx de body al | [F] Klopt (`client_max_body_size`), getest met `vol-verslag` in `cluster:specificaties` |
| `kennisgeving.md` KG4, KG7 | Lokaal (compose) zonder TLS en zonder wachtwoord | [F] In het cluster SMTP alleen met TLS; de webinterface alleen via `port-forward` (CL14) |
| `kennisgeving.md` KG8 | Herstelt beheer een back-up, dan kan een mail dubbel gaan | [F] Geldt ook in het cluster: herstel is daar `cluster:herstel` |
| `portaal.md` | Keycloak logt geen tokeninhoud | [A] Niet nagegaan voor de dev-modus in het cluster. Hoort bij Keycloak in productiemodus (CLA8) |
| `verslag.md` VS3 | Acceptabel met synthetische data | [F] Ook in het cluster niet versleuteld (CL16) |
| ADR-0014, aanvulling 2026-12-05 | `/gereed` komt niet door nginx | [F] Niet helemaal: met een sessie van de werkplek wel, via de BFF (CL15) |
| ADR-0021, aanvulling 2026-12-02 | Een verse pod heeft kort geen beleid voor uitgaand verkeer | [A] Blijft; zie CL17 |
| ADR-0031, aanvulling 2026-12-05 | De marge van de hartslag is een schatting | [A] Blijft; zie CL21 |

## Acties

| ID | Actie | Moment |
| --- | --- | --- |
| CLA1 | ~~`controleer-afscherming.sh` haalt de client `ander` aan het eind weer uit de realm `bouw` (CL1)~~ Gedaan in #374 (2026-12-06); getest in de job `cluster` | – |
| CLA2 | Flux controleert het artefact van `infra/`: ondertekend door de bouwidentiteit, `verify` op de `OCIRepository` (CL4) | Vóór echte gegevens |
| CLA3 | Een registry met https en authenticatie (CL4; ADR-0023, "Bij productie") | Vóór echte gegevens |
| CLA4 | Fulcio en de TSA met https, de CA's en de TSA-sleutel in een HSM of KMS, en twee replica's van de policy-controller (CL1, CL7, CL8, CL18; ADR-0023, "Bij productie") | Vóór echte gegevens |
| CLA5 | Een auditbeleid voor de Kubernetes-API (CL11) | Vóór echte gegevens |
| CLA6 | Secrets versleuteld in etcd, en een sleutelbeheer (SOPS, ADR-0021) bij een blijvende omgeving (CL12) | Vóór echte gegevens |
| CLA7 | Nagaan of een verse pod buiten kind ook een venster zonder egress-beleid heeft (CL17; de [Q] in ADR-0021) | Vóór echte gegevens |
| CLA8 | Keycloak in productiemodus, met een eigen database (CL20); uitgesteld volgens besluit 1 | Vóór echte gegevens |
| CLA9 | De policy-controller ook voor de andere namespaces, of een andere afscherming daarvan (CL23) | Na de PoC |
| CLA10 | In een gedeeld cluster alleen de ingress-controller bij werkplek, portaal en Keycloak (CL24) | Vóór echte gegevens |

## Buiten dit model

- De Haven-standaard (B-005): niet getoetst (ADR-0021). Haven is uitgesteld (besluit 1).
- De CI-runner en GitHub zelf: wie op `main` kan pushen, bepaalt wat er gebouwd wordt. Het Git-platform staat in
  ADR-0008; de verplichte checks in ADR-0021 en ADR-0022.
- De machine van de ontwikkelaar: wie die beheert, beheert ook het cluster (G1, G8).
