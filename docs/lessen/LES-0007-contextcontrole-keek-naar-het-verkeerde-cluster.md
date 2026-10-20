# LES-0007: De contextcontrole keek naar het cluster met dezelfde naam, niet naar de context

- Context: lokaal cluster (scripts/cluster)
- Categorie: ontbrekende-test
- Herhaling van: nee (verwant aan LES-0003: een check bewijst alleen wat hij uitvoert)
- Status: goedgekeurd

## Wat ging er mis

`controleer_context` in `scripts/cluster/gedeeld.sh` bewaakt de harde regel "nooit `kubectl apply`
naar iets buiten de lokale omgeving". Hij liet vier soorten kubeconfig door die naar een ander
cluster leiden dan het lokale:

1. de context `kind-uitvoeringsplatform` wijst naar een ander cluster, terwijl het cluster met de
   naam `kind-uitvoeringsplatform` wel naar 127.0.0.1 wijst;
2. `https://127.0.0.1:6443@k8s.example.org`, waarin 127.0.0.1 alleen de gebruikersnaam is;
3. een pad achter de poort;
4. een `proxy-url` naar een andere machine.

Ook als de context ontbrak maar het cluster met die naam bestond, liet hij hem door; `kubectl`
faalt dan zelf. Er is nooit iets naar een verkeerd cluster gegaan: kind geeft het cluster en de
context dezelfde naam, en niemand had een andere kubeconfig.

## Hoe ontdekt

Bij beslispunt 6 van de review van week 4 ("de contextcontrole is nooit getest met een verkeerde
context"). Bij het schrijven van de test, door de code te lezen; de nieuwe test faalde daarna op
vijf van de negen gevallen.

## Oorzaak

- [F] `kubectl --context X` gebruikt het cluster waar de context X naar verwijst, niet een
  cluster dat toevallig ook X heet; een kubeconfig kan ook een proxy per cluster opgeven. Bron:
  https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/
- [F] In een URL staat alles vóór `@` in het authority-deel als gebruikersinformatie; de host
  komt erna. Bron: RFC 3986, paragraaf 3.2.1.
- [F] De controle vergeleek met het glob-patroon `https://127.0.0.1:*`, dat alles na de dubbele
  punt toelaat.
- De controle werd alleen positief gebruikt (met de echte kubeconfig van kind), dus niets liet
  zien wat hij zou weigeren.

## Oplossing

`controleer_context` leest de server en de `proxy-url` met
`kubectl --context kind-uitvoeringsplatform config view --minify`, dus van het cluster dat de
context echt gebruikt. De server moet precies `https://127.0.0.1:<poort>` zijn (reguliere
expressie, verankerd), en een proxy wordt geweigerd. Zie de pull request "test(cluster):
contextcontrole getest met nep-kubeconfigs".

## Les

Test een veiligheidscontrole vooral op wat hij moet weigeren, en controleer wat het commando
straks echt gebruikt (hier: de context), niet iets dat er alleen op lijkt (het cluster met
dezelfde naam).

## Borging

- Gekozen borging: test. `scripts/ci/test-contextcontrole.sh` maakt negen nep-kubeconfigs (twee
  die toegelaten moeten worden, zeven die geweigerd moeten worden) en draait in `pnpm controle`.
  Getest: op de code van vóór de fix faalden vijf gevallen; na de fix slagen alle negen.
- Waar: `scripts/ci/test-contextcontrole.sh`, aangeroepen vanuit `scripts/ci/alles.sh`.

## Herhaling (2026-10-20)

Bij de audit van de pipeline bleken zes andere controles in `pnpm controle` nooit getest op wat ze
moeten weigeren. De eerste test vond meteen een gat: de controle op images naast compose zag
`- image: ...` niet, de vorm waarin het image het eerste veld van een lijstitem is. Een image in die
vorm werd dus nooit vergeleken.

- Borging: `scripts/ci/test-controles.sh` (in `pnpm controle`) test elke controle op een
  synthetische opstelling die goed is, en op varianten met precies één fout. Elke controle leest
  daarvoor `CONTROLE_ROOT`.
