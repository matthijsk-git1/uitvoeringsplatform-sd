# Verbruik van GitHub Actions, 2026-11-09 tot 2026-12-09

Repository matthijsk-git1/uitvoeringsplatform-sd, gemaakt op 2026-12-09 met `scripts/ci/actions-verbruik.mjs`. De minuten zijn nagerekend uit de begin- en eindtijd van elke job, per job naar boven afgerond; de factuur is leidend. De runs zijn geteld op de datum waarop ze zijn gemaakt (UTC); 2026-12-09 telt niet mee.

Niet meegeteld: 85 eigen runs van Dependabot (niet gefactureerd).

## Per workflow en gebeurtenis

| Workflow | Gebeurtenis | Runs | Minuten | Kosten | Aandeel |
| --- | --- | --- | --- | --- | --- |
| ci | pull_request | 542 | 10.924 | $65,50 | 64,0% |
| ci | push | 187 | 5.422 | $32,52 | 31,8% |
| images van anderen | pull_request | 424 | 504 | $3,02 | 3,0% |
| ci | schedule | 5 | 134 | $0,80 | 0,8% |
| images van anderen | schedule | 24 | 72 | $0,43 | 0,4% |

| | Runs | Minuten | Kosten | Aandeel |
| --- | --- | --- | --- | --- |
| Totaal | 1.182 | 17.056 | $102,28 | 100,0% |

## Per job

Gedraaid: de job kostte minuten. De gemiddelde duur is van de keren dat hij draaide.

| Workflow | Job | Gebeurtenis | Gedraaid | Overgeslagen | Minuten | Gemiddelde duur (s) | Aandeel |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ci | omgeving | pull_request | 506 | 0 | 3.590 | 395 | 21,0% |
| ci | cluster | pull_request | 284 | 205 | 2.719 | 544 | 15,9% |
| ci | cluster | push | 187 | 0 | 2.125 | 653 | 12,5% |
| ci | omgeving | push | 187 | 0 | 1.523 | 460 | 8,9% |
| ci | controles | pull_request | 508 | 0 | 1.474 | 145 | 8,6% |
| ci | images | pull_request | 506 | 0 | 1.077 | 103 | 6,3% |
| ci | controles | push | 187 | 0 | 588 | 162 | 3,4% |
| ci | sast | pull_request | 507 | 0 | 577 | 53 | 3,4% |
| ci | kwetsbaarheden | pull_request | 507 | 0 | 515 | 34 | 3,0% |
| ci | geheimen | pull_request | 508 | 0 | 512 | 13 | 3,0% |
| ci | wijzigingen | pull_request | 450 | 0 | 450 | 9 | 2,6% |
| images van anderen | nodig | pull_request | 420 | 0 | 420 | 9 | 2,5% |
| ci | images | push | 187 | 0 | 418 | 111 | 2,5% |
| ci | sast | push | 187 | 0 | 221 | 55 | 1,3% |
| ci | geheimen | push | 187 | 0 | 187 | 12 | 1,1% |
| ci | kwetsbaarheden | push | 187 | 0 | 187 | 34 | 1,1% |
| ci | wijzigingen | push | 173 | 0 | 173 | 9 | 1,0% |
| images van anderen | scan | pull_request | 42 | 381 | 84 | 88 | 0,5% |
| images van anderen | scan | schedule | 24 | 0 | 48 | 86 | 0,3% |
| ci | cluster | schedule | 5 | 0 | 43 | 487 | 0,3% |
| ci | omgeving | schedule | 5 | 0 | 41 | 468 | 0,2% |
| images van anderen | issue | schedule | 24 | 0 | 24 | 12 | 0,1% |
| ci | controles | schedule | 5 | 0 | 18 | 182 | 0,1% |
| ci | images | schedule | 5 | 0 | 11 | 102 | 0,1% |
| ci | images-van-anderen | pull_request | 5 | 4 | 10 | 88 | 0,1% |
| ci | sast | schedule | 5 | 0 | 7 | 60 | 0,0% |
| ci | geheimen | schedule | 5 | 0 | 5 | 12 | 0,0% |
| ci | kwetsbaarheden | schedule | 5 | 0 | 5 | 33 | 0,0% |
| ci | wijzigingen | schedule | 4 | 0 | 4 | 13 | 0,0% |
| ci | images-van-anderen | push | 0 | 3 | 0 | - | 0,0% |
| images van anderen | issue | pull_request | 0 | 417 | 0 | - | 0,0% |
| images van anderen | nodig | schedule | 0 | 24 | 0 | - | 0,0% |

## Afgebroken en mislukte runs

| Uitslag van de run | Runs | Minuten | Aandeel |
| --- | --- | --- | --- |
| Afgebroken | 150 | 1.626 | 9,5% |
| Mislukt | 58 | 1.225 | 7,2% |

## Maten uit het kostenplan

Per gemergde pull request, zodat meer of minder bouwen het beeld niet vertekent.

| Maat | Waarde |
| --- | --- |
| Gemergde pull requests | 187 |
| Minuten per gemergde pull request | 91,2 |
| Aandeel van de runs op main in de minuten | 31,8% |
| Runs van `ci` op een pull request, per gemergde pull request | 2,9 |
| Runs van `omgeving` op een pull request, per gemergde pull request | 2,7 |
| Duur van `omgeving`, gemiddeld over de geslaagde runs | 442 s |
| Minuten per run van een pull request waarin `omgeving` oversloeg | - |
| Afgebroken runs, aandeel in de minuten | 9,5% |
| Kosten in de periode, zonder het tegoed van het abonnement | $102,28 |
