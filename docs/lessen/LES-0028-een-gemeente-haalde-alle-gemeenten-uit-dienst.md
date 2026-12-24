# LES-0028: Een controle over alle gemeenten maakte van één storing een storing voor iedereen

- Context: gereedheid van de API (ADR-0014; `GET /gereed`, `infra/k8s/base/platform/api.yaml`)
- Categorie: architectuur
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

De API was pas gereed als de database van elke gemeente antwoordde. Viel er één weg, dan haalde Kubernetes de API uit dienst en was ook
elke andere gemeente onbereikbaar. De gegevens zijn per gemeente gescheiden, de beschikbaarheid was dat niet.

## Hoe ontdekt

In de platformaudit (AUD-007). Nagespeeld met een database die wegviel: een rechtstreeks verzoek voor de andere gemeente gaf 28 van de 28
keer 200, langs een nagebootste Service was ze na vijftien seconden weg.

## Oorzaak

De controle beantwoordde de vraag "is alles in orde?", terwijl Kubernetes vraagt "heeft het zin om verkeer naar deze pod te sturen?". De
tests keken alleen naar het antwoord van `/gereed`, niet naar wat dat voor de andere gemeente betekende.

## Oplossing

Gereed zolang één gemeente te bedienen is. De gemeente met de storing krijgt zelf 503, en de log noemt haar.

## Les

Een gezondheidscontrole over meer gemeenten bepaalt wie er meelijdt met een storing. Vraag bij elke gedeelde controle, pool of ronde wat er
met gemeente B gebeurt als A wegvalt of hangt, en toets dat langs de weg die een medewerker neemt.

## Borging

- Gekozen borging: test of invariant.
- Waar: `uitval-van-een-gemeente.integratie.test.ts` en, in de job `cluster`, `scripts/cluster/oefen-uitval.sh`.
- Niet geborgd: de kennisgever en de ketenverzender, die de gemeenten na elkaar doen (AUD-049).
