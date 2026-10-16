# Bronregister

Elke domeinregel, elk begrip en elke golden case verwijst naar een bron in dit register.
Er zijn twee soorten bronnen (ADR-0013):

- `B-NNN`: openbare bronnen. Wat de wet eist, rust altijd op een openbare bron.
- `I-NNN`: interne documentatie van Centric. Genoeg voor praktijk, randgevallen en
  productkeuzes, niet voor een wettelijke eis. Het document zelf staat nooit in deze
  repository; hier staat alleen waar het te vinden is en wat eruit is overgenomen, in eigen
  woorden.

Een bron zonder datum van verificatie geldt als niet geverifieerd.

## Openbare bronnen

| ID | Bron | Vindplaats | Versie | Geverifieerd op | Status |
| --- | --- | --- | --- | --- | --- |
| B-001 | Wet maatschappelijke ondersteuning 2015 (Wmo 2015) | [wetten.overheid.nl/BWBR0035362](https://wetten.overheid.nl/BWBR0035362) | Geldend vanaf 2026-07-01; art. 2.3.2 woordelijk gelijk aan de versie van 2026-01-01 | 2026-10-16 | Geverifieerd (art. 2.3.2 lid 1, 7 en 9 nagelezen) |
| B-002 | iStandaarden iWmo | [informatiemodel.istandaarden.nl](https://informatiemodel.istandaarden.nl) | Nog vast te stellen | | Niet geverifieerd |
| B-003 | GEMMA, gemeentelijke referentiearchitectuur | [gemmaonline.nl](https://www.gemmaonline.nl) | Nog vast te stellen | | Niet geverifieerd |
| B-004 | NL Design System | [nldesignsystem.nl](https://nldesignsystem.nl) | Nog vast te stellen | | Niet geverifieerd |
| B-005 | Haven, standaard voor platformonafhankelijke hosting | [vng.nl/projecten/haven](https://vng.nl/projecten/haven) | Nog vast te stellen | | Niet geverifieerd |
| B-006 | Algemene termijnenwet (Atw) | [wetten.overheid.nl/BWBR0002448](https://wetten.overheid.nl/BWBR0002448) | Geldend vanaf 2010-10-10 | 2026-10-16 | Geverifieerd (art. 1 lid 1, art. 3 lid 1–2, art. 4 onder a nagelezen) |
| B-007 | Algemene wet bestuursrecht (Awb) | [wetten.overheid.nl/BWBR0005537](https://wetten.overheid.nl/BWBR0005537) | Geldend vanaf 2026-08-15 | 2026-10-16 | Voorstel uit bronnenonderzoek; alleen art. 4:13–4:15, 4:17 en 6:8 gelezen; review nodig |
| B-008 | Memorie van toelichting Wmo 2015, Kamerstukken II 2013/14, 33 841, nr. 3 | [zoek.officielebekendmakingen.nl/kst-33841-3.html](https://zoek.officielebekendmakingen.nl/kst-33841-3.html) | Gepubliceerd 2014-01-15 | 2026-10-16 | Voorstel uit bronnenonderzoek; toelichting bij art. 2.3.2, 2.3.3 en 2.3.5; review nodig |
| B-009 | Besluit gelijkstelling feestdagen 2026–2028 (Atw art. 3 lid 3), Stcrt. 2025, 24713 | [zoek.officielebekendmakingen.nl/stcrt-2025-24713.html](https://zoek.officielebekendmakingen.nl/stcrt-2025-24713.html) | Besluit van 2025-07-01 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |
| B-010 | CRvB 4 juli 2018, systematiek melding en aanvraag | [ECLI:NL:CRVB:2018:2013](https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:CRVB:2018:2013) | Uitspraak 2018-07-04 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |
| B-011 | CRvB 12 december 2018, einde onderzoekstermijn bij melding op 7 april 2015 | [ECLI:NL:CRVB:2018:3972](https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:CRVB:2018:3972) | Uitspraak 2018-12-12 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |
| B-012 | CRvB 26 augustus 2020, melding is geen aanvraag | [ECLI:NL:CRVB:2020:2007](https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:CRVB:2020:2007) | Uitspraak 2020-08-26 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |
| B-013 | CRvB 2 februari 2023, ingebrekestelling vóór aanvraag te vroeg | [ECLI:NL:CRVB:2023:247](https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:CRVB:2023:247) | Uitspraak 2023-02-02 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |
| B-014 | CRvB 30 augustus 2011, Atw toegepast op beslistermijn van een college | [ECLI:NL:CRVB:2011:BR7002](https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:CRVB:2011:BR7002) | Uitspraak 2011-08-30 | 2026-10-16 | Voorstel uit bronnenonderzoek; review nodig |

## Interne bronnen

Soort overname: wettelijk (het document noemt een wetsbron; die bron hoort dan ook als
`B-`bron in dit register), productkeuze (een keuze van Centric), klantspecifiek of onduidelijk.

| ID | Document | Vindplaats binnen Centric | Versie of datum | Gelezen door / op | Overgenomen, in eigen woorden | Soort |
| --- | --- | --- | --- | --- | --- | --- |
| | Nog geen interne bronnen | | | | | |

## Gebruikte artikelen

| Bron | Artikel | Inhoud in eigen woorden | Gebruikt in |
| --- | --- | --- | --- |
| B-001 | Art. 2.3.2 lid 1 | Na een melding voert het college zo spoedig mogelijk, uiterlijk binnen zes weken, een onderzoek uit en bevestigt het de ontvangst van de melding | `docs/context/wmo-melding/regels.md` R-001 |
| B-001 | Art. 2.3.2 lid 7 | De cliënt levert de gegevens en bescheiden die voor het onderzoek nodig zijn; een gevolg voor de termijn is niet geregeld | R-001 (open vraag opschorting) |
| B-001 | Art. 2.3.2 lid 9 | Een aanvraag kan pas na het onderzoek, tenzij het onderzoek niet binnen de termijn van lid 1 is uitgevoerd | R-001; woordenlijst "Aanvraag" |
| B-001 | Art. 2.3.3 | Bij spoed verstrekt het college onverwijld een tijdelijke maatwerkvoorziening, los van de onderzoekstermijn | R-001 (afbakening) |
| B-001 | Art. 2.3.5 lid 2 | Het college geeft de beschikking binnen twee weken na ontvangst van de aanvraag | `docs/context/wmo-melding/woordenlijst.md` "Beslistermijn" (eerder ten onrechte bij R-002 genoemd; R-002 is een eigen productregel) |
| B-006 | Art. 1 lid 1, art. 3 lid 1–3, art. 4 onder a | Een termijn die op een zaterdag, zondag of algemeen erkende feestdag eindigt, schuift naar de eerstvolgende dag die dat niet is; lijst van feestdagen; geldt niet voor termijnen van meer dan twaalf weken | R-001 (open vraag weekend en feestdagen) |
| B-007 | Art. 4:15, art. 6:8 lid 1 | Opschorting is alleen geregeld voor de termijn voor een beschikking op aanvraag; elders telt de Awb vanaf de dag na de gebeurtenis | R-001 (analogie bij open vragen) |
| B-008 | Toelichting art. 2.3.2 lid 1 en lid 6 (nu lid 9) | Kan het onderzoek niet binnen zes weken klaar, dan ligt overleg met de cliënt in de rede; instemming met een langere duur is niet per definitie nadelig; een aanvraag als de cliënt niet langer wil wachten | R-001 (open vraag opschorting) |
| B-009 | Art. 1 | Gelijkgestelde dagen: 2 januari 2026, 15 mei 2026, 7 mei 2027, 28 april 2028 en 26 mei 2028 | R-001 (open vraag weekend en feestdagen) |
| B-010 – B-014 | – | Jurisprudentie over melding, aanvraag, einde van de termijn en toepassing van de Atw; zie de rijen hierboven | R-001 (open vragen) |
