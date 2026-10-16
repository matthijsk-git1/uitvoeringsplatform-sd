# Feestdagen voor de Algemene termijnenwet

Bij R-001 (besluit B2): eindigt de onderzoekstermijn op een zaterdag, zondag of algemeen
erkende feestdag, dan loopt hij door tot en met de eerstvolgende dag die dat niet is
(B-006, Atw art. 1 lid 1). Deze tabel geeft de feestdagen als concrete datums, zodat de code
niet zelf Pasen uitrekent. Weekdagen nagerekend op 2026-10-16.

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

## 2028: nog niet volledig

Vast staan, met bron:

| Datum | Dag | Feestdag | Bron |
| --- | --- | --- | --- |
| 2028-01-01 | za | Nieuwjaarsdag | B-006 |
| 2028-04-27 | do | Koningsdag | B-006, B-018 |
| 2028-04-28 | vr | Gelijkgesteld | B-009 |
| 2028-05-05 | vr | 5 mei | B-006 |
| 2028-05-26 | vr | Gelijkgesteld | B-009 |
| 2028-12-25 | ma | Eerste Kerstdag | B-006 |
| 2028-12-26 | di | Tweede Kerstdag | B-006 |

- [Q] De dagen die van Pasen afhangen, staan voor 2028 nog in geen officiële bron: de
  Rijksoverheid-pagina (B-017) noemt alleen 2026 en 2027.
- [A] Afgeleid, niet als bron te gebruiken: Goede Vrijdag 2028-04-14, tweede Paasdag
  2028-04-17, Hemelvaartsdag 2028-05-25, tweede Pinksterdag 2028-06-05. Dat Hemelvaartsdag op
  donderdag 25 mei valt, past bij de gelijkstelling van vrijdag 26 mei 2028 (B-009).
- [P] Tot er een bron is, weigert de code een termijn te berekenen waarvan het einde in een
  jaar valt dat deze tabel niet volledig dekt. Liever een duidelijke fout dan een stille
  verkeerde einddatum.

## Bijhouden

- Elk jaar: de Rijksoverheid-pagina (B-017) nalopen zodra het volgende jaar erop staat, en
  zoeken naar een nieuw besluit tot gelijkstelling (Atw art. 3 lid 3).
- Tabel en code wijzigen samen, in één pull request, met de bron erbij.
