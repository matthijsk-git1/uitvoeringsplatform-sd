# Feestdagen voor de Algemene termijnenwet

Bij R-001 (besluit B2): eindigt de onderzoekstermijn op een zaterdag, zondag of algemeen
erkende feestdag, dan loopt hij door tot en met de eerstvolgende dag die dat niet is
(B-006, Atw art. 1 lid 1). Deze tabel geeft de feestdagen als concrete datums, zodat de code
niet zelf Pasen uitrekent. Weekdagen nagerekend op 2026-10-16, en voor 2028 op 2026-12-06.

## Welke dagen

- Atw art. 3 lid 1 [F, B-006]: Nieuwjaarsdag, de tweede Paas- en Pinksterdag, beide
  Kerstdagen, Hemelvaartsdag, de dag waarop de verjaardag van de Koning wordt gevierd, en
  5 mei. Lid 2: Goede Vrijdag is gelijkgesteld.
- Atw art. 3 lid 3 [F, B-009]: dagen die bij besluit zijn gelijkgesteld.
- Koningsdag [F, B-018]: 27 april, "behoudens uitzonderingen in verband met zondagen". Valt
  27 april op een zondag, dan "wordt hieraan op de voorafgaande dag aandacht geschonken"
  (toelichting). In 2026 tot en met 2028 valt 27 april nooit op een zondag.
- De eerste Paas- en Pinksterdag staan niet in de Atw; het zijn zondagen.

## Tabel

| Datum | Dag | Feestdag | Bron |
| --- | --- | --- | --- |
| 2026-01-01 | do | Nieuwjaarsdag | B-006, B-017 |
| 2026-01-02 | vr | Gelijkgesteld | B-009 |
| 2026-04-03 | vr | Goede Vrijdag | B-006, B-017 |
| 2026-04-06 | ma | Tweede Paasdag | B-006, B-017 |
| 2026-04-27 | ma | Koningsdag | B-006, B-017, B-018 |
| 2026-05-05 | di | 5 mei | B-006, B-017 |
| 2026-05-14 | do | Hemelvaartsdag | B-006, B-017 |
| 2026-05-15 | vr | Gelijkgesteld | B-009 |
| 2026-05-25 | ma | Tweede Pinksterdag | B-006, B-017 |
| 2026-12-25 | vr | Eerste Kerstdag | B-006, B-017 |
| 2026-12-26 | za | Tweede Kerstdag | B-006, B-017 |
| 2027-01-01 | vr | Nieuwjaarsdag | B-006, B-017 |
| 2027-03-26 | vr | Goede Vrijdag | B-006, B-017 |
| 2027-03-29 | ma | Tweede Paasdag | B-006, B-017 |
| 2027-04-27 | di | Koningsdag | B-006, B-017, B-018 |
| 2027-05-05 | wo | 5 mei | B-006, B-017 |
| 2027-05-06 | do | Hemelvaartsdag | B-006, B-017 |
| 2027-05-07 | vr | Gelijkgesteld | B-009 |
| 2027-05-17 | ma | Tweede Pinksterdag | B-006, B-017 |
| 2027-12-25 | za | Eerste Kerstdag | B-006, B-017 |
| 2027-12-26 | zo | Tweede Kerstdag | B-006, B-017 |
| 2028-01-01 | za | Nieuwjaarsdag | B-006 |
| 2028-04-14 | vr | Goede Vrijdag | B-006, B-053 |
| 2028-04-17 | ma | Tweede Paasdag | B-006, B-053 |
| 2028-04-27 | do | Koningsdag | B-006, B-018 |
| 2028-04-28 | vr | Gelijkgesteld | B-009 |
| 2028-05-05 | vr | 5 mei | B-006 |
| 2028-05-25 | do | Hemelvaartsdag | B-006, B-053, B-054 |
| 2028-05-26 | vr | Gelijkgesteld | B-009 |
| 2028-06-05 | ma | Tweede Pinksterdag | B-006, B-053 |
| 2028-12-25 | ma | Eerste Kerstdag | B-006 |
| 2028-12-26 | di | Tweede Kerstdag | B-006 |

## 2028: de bron van de dagen die van Pasen afhangen

- [F] De Rijksoverheid-pagina (B-017) noemde op 2026-12-05 en 2026-12-06 alleen 2026 en 2027. Het besluit tot
  gelijkstelling (B-009) noemt voor 2028 alleen 28 april en 26 mei.
- [F] Goede Vrijdag, tweede Paasdag, Hemelvaartsdag en tweede Pinksterdag 2028 staan in Stcrt. 2026, 27574 (B-053):
  de cao voor het schilders- en afwerkingsbedrijf, die de minister van SZW algemeen verbindend verklaarde. Artikel 44
  lid 4 en bijlage 11 noemen dezelfde datums. Hemelvaartsdag 25 mei 2028 staat ook in het examenrooster 2028 van het
  College voor toetsen en examens (B-054). Beide gelezen op 2026-12-06 in de officiële publicatie.
- [F] Kanttekening bij B-053: het is de tekst van de cao-partijen, niet van de overheid, en artikel 44 lid 4 noemt
  Goede Vrijdag 2027 als 27 maart, waar bijlage 11 en B-017 26 maart noemen. Voor 2028 zeggen artikel en bijlage
  hetzelfde.
- [F] Matthijs koos op 2026-12-06 voor deze bron (optie B uit `docs/context/wmo-aanvraag/bronnen-briefing-e-stap-10.md`,
  onderdeel 6), in plaats van te wachten op B-017 of Pasen in code uit te rekenen.
- [A] De datums kloppen ook met de gregoriaanse paasformule, die voor 2026 en 2027 precies B-017 geeft. Dat is een
  controle, geen bron: de code rekent Pasen niet uit.
- [P] Zodra B-017 2028 noemt: de datums daar nalezen en de bron in tabel en code vervangen.

## Bijhouden

- Elk jaar: de Rijksoverheid-pagina (B-017) nalopen zodra het volgende jaar erop staat, en
  zoeken naar een nieuw besluit tot gelijkstelling (Atw art. 3 lid 3).
- Tabel en code wijzigen samen, in één pull request, met de bron erbij. Claude bereidt hem voor, Matthijs keurt hem
  goed (2026-12-21, #505).
- Een jaar gaat nooit uit de tabel: een zaak blijft langer dan haar termijn, en moet te openen blijven.
- `pnpm controle` faalt vanaf acht weken voor het einde van de tabel; de workflow `feestdagentabel` maakt vanaf 26 weken
  voor het einde een issue (ADR-0015, aanvulling 2026-12-22).
- [F] Stand op 2026-12-21: B-017 noemt 2028 en 2029 nog niet, en er is geen besluit tot gelijkstelling voor 2029
  gevonden. De vorige besluiten verschenen op 2016-10-31 (Stcrt. 2016, 58653), 2019-10-01 (Stcrt. 2019, 53179),
  2022-03-23 (Stcrt. 2022, 7812) en 2025-07-21 (B-009), elk voor drie jaar.
