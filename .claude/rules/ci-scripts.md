---
paths:
  - "scripts/ci/**"
  - ".github/**"
---

# Scripts van de pipeline

- `bash scripts/ci/test-controles.sh`: test elke controle uit `pnpm controle` (lockfile, realms, images,
  pods, curl, scenario's) op een synthetische opstelling met precies één fout; de controle moet
  dan falen, met de juiste melding (LES-0003, LES-0007). Elke controle leest daarvoor
  `CONTROLE_ROOT`; in `pnpm controle`, vereist kubectl
- `node scripts/ci/controleer-feestdagentabel.mjs`: dekt de feestdagentabel (`feestdagen.md` en `feestdagen.ts`) nog
  minstens acht weken, en is er geen jaar uit gehaald (ADR-0015, aanvulling 2026-12-22, #505; in `pnpm controle`)? Raakt
  ze op, dan kan niemand meer melden, aanvragen of een besluit bekendmaken. De workflow `feestdagentabel` kijkt elke
  maandag en maakt vanaf 26 weken vooraf één issue (`scripts/ci/issue-feestdagentabel.sh`). Vereist node
- `bash scripts/ci/test-contextcontrole.sh`: test met nep-kubeconfigs dat de clusterscripts alleen de
  context `kind-uitvoeringsplatform` naar `https://127.0.0.1:<poort>` toelaten, zonder proxy
  (LES-0007; in `pnpm controle`, vereist kubectl)
- `bash scripts/ci/test-netwerkcontroles.sh`: test de NetworkPolicy-controles van `controleer-afscherming.sh`
  (`scripts/cluster/netwerkcontroles.sh`) met een nep-`kubectl`: open waar dicht moet, dicht waar open moet
  en een exec die mislukt laten hem falen; de controles lopen tegelijk, hoogstens één exec per bron-pod, en
  de uitkomsten komen in de vaste volgorde. Ook de uitkomst van de herstelpod (`herstelpod_uitkomst`): een doel dat
  open blijft of een pod zonder uitkomst faalt, en zonder uitkomst staat erbij wat kubectl en de pod zeiden
  (LES-0007; in `pnpm controle`, vereist node)
- `bash scripts/ci/test-overdracht.sh`: test `back-up.sh` en `herstel.sh` met een nep-`kubectl` die het einde van een overdracht
  weglaat en toch met 0 eindigt: een nieuwe poging, en na drie keer een fout, zonder halve back-up en zonder resten in de
  postgres-pod. En dat het commando in de pod wacht tot alles hier binnen is (`stroom_uit_postgres`). Ook dat `vers_wachtwoord` (`gedeeld.sh`) een verlopen beheertoken van Keycloak overleeft (LES-0029; in `pnpm
  controle`, vereist jq en openssl)
- `node scripts/ci/test-herstel-sonde.mjs`: test de sonde van de herstelpod uit `controleer-afscherming.sh`
  (`scripts/cluster/herstel-sonde.mjs`) tegen poorten op 127.0.0.1: ze herhaalt de ronde tot het netwerkbeleid van de
  verse pod actief is (na tien seconden geen nieuwe ronde meer; klaar na hoogstens ongeveer veertien), en meldt een
  doel dat open blijft, zodat de controle dan faalt (ADR-0021, aanvulling 2026-12-02; in `pnpm controle`, vereist node)
- `bash scripts/ci/test-herstel-zaken.sh`: zet in een wegwerpgemeente een hele zaak van de Wmo, van Jeugd en van Inkomen neer, met een
  rij in elke tabel, en toetst dat back-up en herstel ze met dezelfde inhoud terugbrengen. Een tabel die de proef niet raakt
  en niet met een reden is uitgezonderd, laat hem falen: een migratie met een nieuwe tabel vult dus ook de proefzaak aan,
  voor Jeugd en Inkomen in `scripts/cluster/herstelzaken.sh` (gedeeld met `cluster:oefen-herstel`), anders in `scripts/ci/proefzaken.sh`
  (LES-0010; in `pnpm controle`, vereist de binaries van postgres)
- `bash scripts/ci/test-herstel-toegang.sh`: toetst dat niemand na een herstel bij een zaak kan waar hij er vlak ervoor niet
  bij kon (AUD-005). Vraagt het aan de use cases van de API (`herstel-toegang-proef.mjs`), met een ouder die na de back-up is
  geblokkeerd, een beëindigd lidmaatschap en een overgedragen zaak. Komt er een nieuwe manier om toegang in te trekken, dan hoort
  ze ook hier en in `apps/api/src/database/herstel-toegang.ts` (LES-0025; in `pnpm controle`, vereist de binaries van postgres)
- `bash scripts/ci/test-herstel-register.sh`: vernietigt met het gebouwde commando, gooit de database weg en herstelt een oudere
  back-up, met een volledig, een onvolledig en zonder vernietigingsregister (AUD-038; GC-215, GC-216), ook met een dossier bijzondere bijstand en zijn betaling. De objectopslag is nagebootst
  (`nep-objectopslag.mjs`); in `pnpm controle`, vereist de binaries van postgres
- `bash scripts/ci/test-inrichten.sh`: richt met het gebouwde commando een derde, verzonnen gemeente in uit
  `infra/inrichting/polderveen.json` (AUD-050). Blijft een tabel met de geschiedenis van ADR-0051 of een kolom daarvan leeg, dan faalt hij: een
  migratie met een nieuwe tabel of kolom vult dus ook `inrichtingsbestand.ts` en het voorbeeld aan. Toetst daarna het commando `normen` met
  `infra/normen/inkomen.json`, `narekenen` met de rol van Inkomen (ADR-0048), en `wijken` met `infra/wijken/` (R-081) (in `pnpm controle`, vereist de binaries
  van postgres)
- `bash scripts/ci/test-rollen.sh`: voegt met het gebouwde commando `rollen` een databaserol toe aan een gevulde gemeente (ADR-0050, AUD-105) en
  toetst dat gegevens en wachtwoorden blijven, dat een tweede keer niets verandert en dat de rol alleen bij de eigen gemeente komt (in
  `pnpm controle`, vereist de binaries van postgres). De rollen staan in `infra/compose/init/rollen-per-gemeente.txt`; het init-script,
  `herstel-proef.sh`, `test-omgeving.sh` en `scripts/cluster/op.sh` lezen die lijst, en `databaserollen.test.ts` toetst de rest
- `bash scripts/ci/test-herstel-geheugen.sh [aantal]`: zet 500.000 auditregels terug binnen de geheugenlimiet van de herstelpod (uit
  `infra/k8s/base/platform/migratie.yaml`) en toetst dat een back-up die is afgebroken, een opdracht die faalt en een proces dat
  halverwege stopt niets veranderen (AUD-006). Op Linux een echte limiet (cgroup v1 als root, anders `systemd-run` via sudo), in CI
  verplicht; op macOS alleen gemeten. Met `5000000` duurt het ongeveer een kwartier (LES-0027; in `pnpm controle`, vereist de binaries
  van postgres)
- `bash scripts/ci/test-volume.sh [aantal]`: vult een wegwerpgemeente met 16.000 afgeronde zaken per domein en veel open werk, en toetst
  met de gebouwde API de lijsten, de vernietigingslijst, een back-up en herstel, en of de andere gemeente doorwerkt als deze uitvalt
  (AUD-051; ADR-0006). Niet in `pnpm controle` en niet op een PR, maar elke maandag in de workflow `volume`. Duurt ruim een minuut; met
  `160` ongeveer tien seconden. Geen PR laat zien dat hij breekt: draai hem zelf na een nieuwe tabel of kolom, en na een wijziging aan een lijst of aan het
  herstel (LES-0036). Vereist `pnpm build`, de XSD's, curl, jq en de binaries van postgres
- `bash scripts/ci/cluster.sh`: de CI-job `cluster`: `cluster:op`, `controleer-afscherming.sh`,
  `cluster:specificaties`, `controleer-inloglimiet.sh`, `cluster:oefen-herstel`, `cluster:oefen-uitval` en `cluster:af`; in CI met
  `scripts/ci/cluster-tools.sh` (kind, flux, cosign, kubectl als release-binary met vaste checksum).
  Op een PR draait de job alleen als `scripts/ci/cluster-nodig.sh` `ja` zegt of met het label
  `cluster`; op main als de PR hem oversloeg (niet na een push met alleen documentatie), en in de wekelijkse schedule en handmatig altijd (ADR-0021; getest in
  `scripts/ci/test-cluster-nodig.sh`, in `pnpm controle`)
- `bash scripts/ci/wijzigingen.sh`: de job `wijzigingen` van `ci.yml`: zegt per job `ja` of `nee`; elke job draait
  tenzij hij `nee` krijgt, en ook als `wijzigingen` faalt. Op een PR naar de paden (`cluster`: `cluster-nodig.sh`;
  `omgeving`, `omgeving-browser`, `schermenboek` en `images`: `zware-jobs-nodig.sh`, alleen `nee` als elk pad onder `docs/` valt of een `.md` in de root
  is; `images-van-anderen`: `images-van-anderen-nodig.sh`); `controles` en de scans draaien daar altijd. Daarna de poort
  (`scripts/ci/poort.mjs`): de zware jobs (`images`, `cluster`, `images-van-anderen`, `omgeving`, `omgeving-browser`, `schermenboek`) slaan over zolang de
  PR niet gemerged kan worden: een draft, of achter op main (live uit de API; bij twijfel open). Met het label
  `volle-run` draaien ze wel; `ci.yml` start ook op `ready_for_review`. Op main slaat
  een job over als hij op de PR al groen was op precies dezelfde inhoud (`scripts/ci/al-groen.mjs`: een merge van een
  bijgewerkte PR, dezelfde tree als de PR-head, de laatste uitslag van die job geslaagd en jonger dan 24 uur; een
  squash, een directe push of een API die niet antwoordt: alles draait); raakt de push alleen documentatie (de paden
  tussen `VOOR` en `SHA`, dezelfde regel als `zware-jobs-nodig.sh`), dan slaan `omgeving`, `omgeving-browser`, `schermenboek`, `images` en `cluster` ook
  over (aanvulling 2026-12-10). In de dagelijkse schedule (dinsdag tot en
  met zondag) alleen `kwetsbaarheden` en `images`; maandag en handmatig alles. Een nieuwe job in `ci.yml` krijgt
  dezelfde `needs` en `if`, een output en een regel in `JOBS`; de test bewaakt dat, en de cron. Geeft ook
  `cluster_scenarios` (`cluster` of `alle`): welke scenario's de job `cluster` draait. Een nieuw script in `scripts/cluster/`
  geeft `alle`, tenzij het pas na de scenario's draait en in `uitrol` en in de test staat (aanvulling 2026-12-25). Leest `GEBEURTENIS`,
  `BASE`, `HEAD`, `PR`, `REF`, `SHA`, `VOOR`, `SCHEMA` en `GH_TOKEN` (ADR-0021, aanvullingen 2026-12-08, 2026-12-09, 2026-12-10, 2026-12-12, 2026-12-21 en 2026-12-25;
  getest in `scripts/ci/test-wijzigingen.sh`, `test-al-groen.sh`, `test-poort.sh` en `test-zware-jobs-nodig.sh`, in
  `pnpm controle`; vereist git, node en `gh`)
- `node scripts/ci/test-axe-formaten.mjs`: axe controleert de werkplek op 320 pixels en op laptopformaat, en alleen
  `scripts/cluster/specificaties.sh` mag met `AXE_FORMATEN=laptop` de smalle breedte overslaan; anders controleerde niets haar
  meer (ADR-0021, aanvulling 2026-12-25; in `pnpm controle`)
- `node scripts/ci/actions-verbruik.mjs [--van JJJJ-MM-DD] [--tot JJJJ-MM-DD]`: het verbruik van GitHub Actions over
  een periode (standaard de laatste 30 dagen) als Markdown: per workflow, gebeurtenis en job de runs, minuten en
  kosten, de afgebroken en mislukte runs, en de maten uit `docs/github-actions-kostenplan.md` (hoofdstuk 7). Rekent
  de minuten na uit de jobs (per job naar boven afgerond); de factuur is leidend. Maandelijks, de uitkomst in
  `docs/reviews/` met de datum in de naam. Met `--bewaar <map>` en `--gegevens <map>` opnieuw rekenen zonder op te halen. Vereist een
  ingelogde `gh`; duurt enkele minuten (getest in `scripts/ci/test-actions-verbruik.mjs`, in `pnpm controle`)
- `bash scripts/ci/testclient.sh`: zet de testclient (wachtwoordgrant, alleen voor tests) in elke
  realm van een draaiende Keycloak; staat bewust niet in de realm-export (dreigingsmodel M2).
  Leest `KEYCLOAK_URL`, `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` en `GEMEENTEN`
- `bash scripts/ci/iwmo-xsd.sh`: haalt de XSD's van iWmo 3.2 op bij istandaarden.nl (B-056), toetst de sha256 van de
  zip en pakt `Basisschema.xsd`, `WMO301.xsd` en `WMO302.xsd` uit in `apps/api/iwmo-xsd/` (in `.gitignore`; de XSD's
  staan niet in de repository, ADR-0039). Nodig voor de unittests van `apps/api/src/wmo-aanvraag/adapters/iwmo/` (zonder
  de XSD's falen ze met deze aanwijzing), voor de API zelf (ze leest ze bij de start) en voor het image van de API; `pnpm controle` en `scripts/ci/images.sh` roepen
  het aan. Ligt de zip er al met de juiste checksum, dan haalt het niets op. Vereist curl en unzip (getest in
  `scripts/ci/test-iwmo-xsd.sh`, in `pnpm controle`)
- `bash scripts/ci/ijw-xsd.sh`: hetzelfde voor iJw 3.2 (B-062, ADR-0044): `basisschema.xsd`, `JW301.xsd` en `JW302.xsd` van
  repository.istandaarden.nl op een vaste tag, elk op checksum, in `apps/api/ijw-xsd/` (in `.gitignore`). Nodig voor de unittests van
  `apps/api/src/jeugd/adapters/ijw/`, de API, de ketenverzender en het image. Vereist curl (getest in `scripts/ci/test-ijw-xsd.sh`)
- `bash scripts/ci/sast.sh`: SAST met Semgrep CE (ADR-0017, CI-job `sast`); faalt op ernst
  ERROR, HIGH of CRITICAL; eigen regels in `scripts/ci/semgrep/regels/`; vereist Docker en jq
- `bash scripts/ci/images.sh`: bouwt de images van API, BFF, werkplek en portaal uit
  `infra/images/Dockerfile` (een target per image), maakt per image een SBOM (CycloneDX) en
  scant die met Trivy; faalt op HIGH of CRITICAL (ADR-0022, CI-job `images`), behalve een uitzondering met reden
  en einddatum in `scripts/ci/trivy/uitzonderingen-images.yaml` (aanvulling 2026-11-23). Daarna de Node-versie in
  `api` en `bff` tegen de beveiligingsreleases van Node, die Trivy in distroless niet ziet: na zeven dagen een fout
  (`scripts/ci/controleer-node-versie.mjs`, aanvulling 2026-12-05). Het image van de API krijgt de commit mee als `PROGRAMMAVERSIE` (ADR-0037, AUD-073). Optioneel
  `IMAGE_PREFIX`, `IMAGE_TAG` en `SBOM_MAP`; vereist Docker en node. De werkplek en het portaal draaien nginx met https op
  poort 8443 met de securityheaders (M3) en zetten `/auth` en `/api` door naar `BFF_URL` (in het
  portaal de BFF van het portaal)
- `bash scripts/ci/images-van-anderen.sh`: SBOM en Trivy-scan van de images van anderen uit
  `infra/k8s/base/basis/` (postgres, Keycloak, SeaweedFS, Mailpit; niet het gereedschap voor het lokale
  cluster), met de uitzonderingen uit `scripts/ci/trivy/uitzonderingen-images.yaml` (elk met reden en
  einddatum, hoogstens 30 dagen na vandaag, 14 onder de kop `# Eigen images`; `pnpm controle` toetst dat, en ook of de Trivy uit `scripts/ci/trivy/compose.yml` is nagekeken: bij een nieuwe versie
  eerst doen wat ADR-0022, aanvulling 2026-12-29 zegt, dan `# nagekeken:` bijwerken). Faalt op HIGH of CRITICAL met een fix (zonder fix alleen
  gemeld); met `RAPPORT=<bestand>` een rapport met alles en geen fout op een bevinding. Op een PR de job
  `images-van-anderen` in `ci.yml`: de job `wijzigingen` (`scripts/ci/images-van-anderen-nodig.sh`, bij twijfel ja)
  laat hem overslaan op een PR die `infra/compose/docker-compose.yml`, `infra/k8s/base/basis/` en de scan
  niet raakt (ADR-0022, aanvulling 2026-12-08). Workflow `images van anderen`: dagelijks op main met één issue
  (label `kwetsbaarheid-image`, ADR-0022). Optioneel
  `SBOM_MAP`; vereist Docker en node
