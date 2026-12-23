# LES-0010: De hersteloefening kende de nieuwe tabellen niet

- Context: lokaal cluster (scripts/cluster), personen en betrokkenheid (ADR-0024, ADR-0025)
- Categorie: ontbrekende-test
- Herhaling van: nee; verwant aan LES-0003 (een groene check bewijst alleen wat hij uitvoert)
- Status: goedgekeurd

## Wat ging er mis

`oefen-herstel.sh` bootste gegevensverlies na met `delete from melding`. Sinds migratie 0005
(PR #89) verwijzen `betrokkenheid`, `taak` en `verslag` met een foreign key naar `melding`. Zodra
er in het cluster één melding met een betrokkenheid was, weigerde postgres die delete en faalde de
oefening, nog vóór het herstel. `herstel.sh` zelf was in orde; alleen de oefening klopte niet meer.

## Hoe ontdekt

Lokaal met `bash scripts/ci/cluster.sh`, bij het portaal in het cluster (ADR-0026). De axe-check
van het portaal doet in het cluster een echte melding, en dus een betrokkenheid. Daarvóór stonden
er in het cluster alleen meldingen zonder personen, en bleef de job `cluster` groen, ook na PR #89.

## Oorzaak

De oefening raakte alleen de tabellen die er waren toen ze geschreven werd. Een nieuwe tabel met
een foreign key naar `melding` deed pas mee als er toevallig gegevens in stonden. Een
schemawijziging gaf zo geen signaal in de oefening van de beheerscripts.

## Oplossing

In de pull request van het portaal in het cluster (ADR-0026, uitwerking):

- Het merkteken is een melding met een synthetische persoon zonder BSN als cliënt, met een eigen
  herkomst. Elke oefening raakt zo `melding`, `betrokkenheid`, `persoon` en `herkomst`.
- Het verlies gaat met `truncate melding cascade`: postgres volgt elke foreign key naar `melding`,
  ook van tabellen die er later bij komen.
- Na het herstel controleert de oefening ook dat alle betrokkenheden terug zijn, en die van het
  merkteken.

## Les

Een oefening van een beheerscript zet zelf de gegevens neer die het schema kan bevatten, en wacht
niet op wat er toevallig staat; anders ziet ze een schemawijziging pas als iemand die data maakt.

## Borging

- Gekozen borging: test (de hersteloefening in de CI-job `cluster` met een merkteken over de
  tabellen met foreign keys naar `melding`).
- Waar: `scripts/cluster/oefen-herstel.sh`
- [P] Voorstel voor later: bij een migratie die een tabel met een foreign key naar `melding` of
  `persoon` toevoegt, ook het merkteken uitbreiden; daar bestaat nog geen automatische controle.

## Aanvulling (2026-12-23, opnieuw gebeurd bij Jeugd)

- [F] Het voorstel hierboven bleef liggen, en het patroon kwam terug: Jeugd bracht 24 tabellen onder `jeugdaanvraag`, en
  geen herstelproef zette daar een rij in (platformaudit, AUD-040). Het herstel van Jeugd werkte wel; niets bewees het.
- [F] De controle die ontbrak, is er nu. `scripts/ci/test-herstel-zaken.sh` (in `pnpm controle`) zet van elk domein een
  zaak neer met een rij in elke tabel en vergelijkt per tabel de inhoud na het herstel. Een tabel zonder rij die niet met een
  reden is uitgezonderd, laat hem falen. Hij kijkt naar het hele schema, niet alleen naar foreign keys: een tabel als
  `medewerker` verwijst nergens naar en werd eerder ook gemist.
- [F] `oefen-herstel.sh` zet dezelfde Jeugdzaak neer en weigert vóór de back-up als er een tabel onder `jeugdaanvraag`
  ontbreekt.
- Aangescherpte les: een lijst die iemand moet bijhouden, is geen borging. Laat de proef zelf aan het schema vragen welke
  tabellen er zijn.
