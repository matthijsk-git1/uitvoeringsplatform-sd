# Regels: Wmo-melding

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één golden case.
Code verwijst naar het regel-ID.

## R-001 Onderzoekstermijn

- Bron: B-001, Wmo 2015 art. 2.3.2 lid 1 [F]
- Geldig: vanaf 2015-01-01, geverifieerd tegen de versie geldig vanaf 2026-01-01
- Regel: de onderzoekstermijn eindigt zes weken na de datum van de melding.
- Uitleg aan de gebruiker: "Het onderzoek moet uiterlijk op [datum] klaar zijn:
  zes weken na de melding van [datum] (Wmo 2015, art. 2.3.2)."
- Open vragen:
  - [Q] Geldt de dag van melding als dag nul of dag één?
  - [Q] Effect van de Algemene termijnenwet bij een einddatum op een weekend of feestdag.
  - [Q] Opschorting met instemming van de inwoner: bestaat die, en hoe leg je die vast?
- Golden cases: GC-001 tot en met GC-003 (nog door een mens op te stellen)

## R-002 Termijnrisico in de werkvoorraad

- Bron: eigen productregel [P], geen wettelijke regel
- Regel: een melding krijgt een termijnstatus op basis van de resterende dagen tot het
  einde van de onderzoekstermijn op de peildatum:
  - `ruim`: meer dan 14 dagen
  - `let op`: 1 tot en met 14 dagen
  - `vandaag`: 0 dagen
  - `verstreken`: minder dan 0 dagen
- De grenzen zijn een voorstel en worden later per gemeente configureerbaar binnen kaders.
- Golden cases: GC-004 tot en met GC-007 (nog door een mens op te stellen)

## R-003 Sortering werkvoorraad

- Bron: eigen productregel [P]
- Regel: de werkvoorraad sorteert op einddatum onderzoekstermijn, oudste eerst; bij
  gelijke einddatum op meldingsdatum, oudste eerst.
