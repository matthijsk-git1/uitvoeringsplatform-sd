# Architectuurbesluiten

Elk consequent ontwerpbesluit krijgt een ADR. Nieuwe ADR's maak je met de skill `adr`
op basis van `0000-sjabloon.md`. Status: voorgesteld, besloten of vervangen.

| ADR                                                     | Onderwerp                                                                                   | Status   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- |
| [0001](0001-architectuurstijl.md)                       | Modulaire monoliet met hexagonale grenzen                                                   | besloten |
| [0002](0002-stack.md)                                   | TypeScript met NestJS                                                                       | besloten |
| [0003](0003-tenancy.md)                                 | Database per gemeente, als hypothese                                                        | besloten |
| [0004](0004-identiteit.md)                              | Keycloak lokaal, gemeente en rollen in het token                                            | besloten |
| [0005](0005-infrastructure-as-code.md)                  | OpenTofu                                                                                    | besloten |
| [0006](0006-testarchitectuur.md)                        | Drie lagen en screenplay                                                                    | besloten |
| [0007](0007-design-system.md)                           | NL Design System, bron in de repository                                                     | besloten |
| [0008](0008-git-platform.md)                            | GitHub, verhuisbaar ingericht                                                               | besloten |
| [0009](0009-pnpm-versie.md)                             | pnpm 12, exact vastgelegd in packageManager                                                 | besloten |
| [0010](0010-lint-en-build-tooling.md)                   | ESLint, TypeScript 6.0 en Vite                                                              | besloten |
| [0011](0011-kysely-of-drizzle.md)                       | Getypte SQL: Kysely of Drizzle                                                              | besloten |
| [0012](0012-databasetoegang-per-gemeente.md)            | Databasetoegang per gemeente: rollen, migraties, audit                                      | besloten |
| [0013](0013-bronnenbeleid.md)                           | Bronnen: openbaar en intern, in eigen woorden                                               | besloten |
| [0014](0014-authenticatie-realm-per-gemeente.md)        | Authenticatie: realm per gemeente, gemeente uit de issuer                                   | besloten |
| [0015](0015-raadplegen-toewijzing-en-audit.md)          | Raadplegen: toewijzing, 404 bij weigeren, audit per melding                                 | besloten |
| [0016](0016-acceptatietests-cucumber-serenity.md)       | Acceptatietests: Cucumber, Serenity/JS en een API-driver                                    | besloten |
| [0017](0017-sast.md)                                    | SAST: Semgrep CE in een container                                                           | besloten |
| [0018](0018-inloggen-werkplek.md)                       | Inloggen in de werkplek: backend-for-frontend                                               | besloten |
| [0019](0019-formatter.md)                               | Formatter voor de code: Prettier                                                            | besloten |
| [0020](0020-autorisatie-teamleider.md)                  | Autorisatie teamleider: teams in de gemeentedatabase, 404 bij elke weigering op een melding | besloten |
| [0021](0021-lokaal-cluster-en-gitops.md)                | Lokaal cluster en GitOps: kind, Kustomize en Flux vanaf een OCI-artefact                    | besloten |
| [0022](0022-images-en-supply-chain.md)                  | Container-images en supply chain: distroless, Trivy-scan, SBOM en cosign                    | besloten |
| [0023](0023-handtekeningen-afdwingen-in-het-cluster.md) | Handtekeningen afdwingen in het cluster: keyless met een eigen Fulcio en TSA                | besloten |
| [0024](0024-personen-en-doelen.md)                      | Personen en doelen: één persoon per gemeente, een rol per zaak, het doel als gesloten lijst | besloten |
| [0025](0025-inwoner-digid-brp-en-actor.md)              | Inwoner inloggen: gesimuleerde DigiD en BRP, de actor in de audit                           | besloten |
| [0026](0026-portaal-voor-de-inwoner.md)                 | Portaal voor de inwoner: eigen app en eigen BFF-proces met de client portaal                | besloten |
| [0027](0027-verdeelregels-en-toewijzingen.md)           | Verdelen: verdeelregels en toewijzingsgeschiedenis in de gemeentedatabase                   | besloten |
| [0028](0028-verslag-van-het-onderzoek.md)               | Verslag: concept, verstrekte versies en instemming met het portaal                          | besloten |
| [0029](0029-afleiden-in-plaats-van-bijwerken.md)        | Taken, reacties en correcties: afleiden in plaats van bijwerken                             | besloten |
| [0030](0030-documenten-in-objectopslag.md)              | Documenten: inhoud in S3-compatibele objectopslag per gemeente                              | besloten |
| [0031](0031-berichten-en-kennisgeving.md)               | Berichten in het portaal en de kennisgeving per e-mail                                      | besloten |
| [0032](0032-contactmoment-op-rol-en-doel.md)            | Contactmoment: autorisatie op rol en doel, zonder toewijzing                                | besloten |
| [0033](0033-gelijktijdigheid-lock-op-de-melding.md)     | Gelijktijdigheid: lock op de melding                                                        | besloten |
| [0034](0034-medewerkers-en-mijn-teams.md) | Medewerkers met een weergavenaam, en de eigen teams met hun consulenten | besloten |
| [0035](0035-beheer-van-teams-en-medewerkers.md) | Beheer van teams en medewerkers: een rol beheerder, een geschiedenis en een trigger die elke wijziging audit | besloten |
| [0036](0036-wie-zag-mijn-gegevens.md) | Wie zag mijn gegevens: de raadplegingen afleiden uit de audit, zonder nieuwe kolom | besloten |
| [0037](0037-aanvraag-en-beschikking.md) | Aanvraag en beschikking: een eigen module, de rollen toetser en besluitvormer, en de regel in de audit | besloten |
| [0038](0038-toewijzing-en-uitgaande-wachtrij.md) | De toewijzing door de systeemactor en de uitgaande wachtrij | besloten |
| [0039](0039-xml-en-xsd-voor-iwmo.md) | XML en XSD voor iWmo: de dependency en waar de XSD's staan | besloten |
| [0040](0040-bewaren-categorie-en-termijn-afleiden.md) | Bewaren: de categorie en de bewaartermijn van een zaak afleiden | besloten |
| [0041](0041-vernietigen-proces-rollen-en-wat-blijft.md) | Vernietigen: het proces, de rollen en wat er blijft | besloten |
| [0042](0042-jeugd-als-eigen-context.md) | Jeugd als eigen context, met eigen rollen, doelen en teams | besloten |
| [0043](0043-bevoegdheid-om-voor-een-kind-te-handelen.md) | De bevoegdheid om voor een kind te handelen: bij elke handeling, en `namens` in de audit | besloten |
| [0044](0044-verzendproces-delen-en-ijw.md) | Het verzendproces delen, en iJw als tweede berichtenformaat | besloten |
| [0045](0045-een-aanvraag-intrekken.md) | Een aanvraag intrekken | besloten |
| [0046](0046-sleutel-per-inzending.md) | Een sleutel per inzending: opnieuw versturen geeft geen tweede zaak | besloten |
| [0047](0047-besluitenreeks-en-twee-data-bij-een-feit.md) | Inkomen: besluiten in een reeks, en twee data bij een feit | besloten |
| [0048](0048-normen-als-gegevens-regels-als-code.md) | Inkomen: normen als gegevens, rekenregels als code met een versie | besloten |
| [0049](0049-betaalopdracht-en-herstel.md) | Inkomen: de betaalopdracht, het betaaljournaal en herstel | besloten |
| [0050](0050-databaserollen-voor-inkomen.md) | Inkomen: eigen databaserollen voor het domein en voor het betaalproces | besloten |
| [0051](0051-geschiedenis-van-de-inrichting.md) | De inrichting van een gemeente heeft een geschiedenis | besloten |
| [0052](0052-de-gemeente-beheert-haar-inrichting.md) | De gemeente beheert zelf haar inrichting, met een ingangsdag | besloten |
| [0053](0053-waar-ligt-het-werk.md) | Waar ligt het werk, per stap en per team | besloten |
| [0054](0054-gebruik-van-schermen-tellen.md) | Tellen of schermen en formulieren gebruikt worden, zonder te volgen wie dat doet | besloten |
| [0055](0055-zaken-anders-laten-eindigen.md) | Een zaak anders laten eindigen dan met een toekenning | besloten |
| [0056](0056-bijstand-met-een-partner.md) | Inkomen: een aanvraag met een partner | besloten |
| [0058](0058-verzoek-van-een-aanbieder.md) | Jeugd: een verzoek van een aanbieder ontvangen, en een zaak zonder aanvrager | besloten |
| [0059](0059-hulp-voor-het-besluit.md) | Jeugd: spoedhulp die begint vóór het besluit | besloten |
| [0060](0060-persoonsgebonden-budget-jeugd.md) | Jeugd: een persoonsgebonden budget toekennen en melden bij de SVB | besloten |
| [0061](0061-werk-plan-besluit-en-evaluatie.md) | Werk: een plan met versies naast een reeks besluiten, en een evaluatie die terugkomt | besloten |
| [0062](0062-werk-als-eigen-context.md) | Werk als eigen context, met eigen rollen en een eigen databaserol | besloten |
