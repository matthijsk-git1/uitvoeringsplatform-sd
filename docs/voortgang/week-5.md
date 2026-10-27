# Stand week 5: de walking skeleton

Stand 2026-10-24. Gemerged: PR #81 t/m #130 (44 PR's; #68 t/m #80 staan in
[review-week-4.md](review-week-4.md)). Het PoC-plan noemt na week 4 als eerste punt de scan, de
flows en de lo-fi ontwerpen voor de walking skeleton
([scan](../ontwerp/scan-walking-skeleton.md), [flows](../ontwerp/flows-walking-skeleton.md),
[lo-fi](../ontwerp/lofi-walking-skeleton.md)). Die zijn er (#84, #85, #88), en daarna is een groot
deel van de skeleton gebouwd. De stand hieronder volgt de tien stappen uit de flows.

**Kort:** stap 1 tot en met 7 werken in de API, en voor de inwoner ook in het portaal. Stap 8 en 9
(besluit en ketenbericht) zijn niet gebouwd. De werkplek van de consulent is niet meegegroeid: daar
staan alleen de werkvoorraad en de melding uit week 2.

| Stap | Stand |
| --- | --- |
| 1. Melden via het portaal, vooringevuld | Klaar. Portaal met gesimuleerde DigiD en BRP (ADR-0025, ADR-0026), melden in drie stappen en de ontvangstbevestiging met de plantermijn (R-008). Het scherm meldt alleen voor de inwoner zelf; melden namens een ander kan alleen via de API (actie P1 in het [dreigingsmodel van het portaal](../dreigingsmodel/portaal.md)) |
| 2. Koppelen aan een persoon | Klaar in de API: de systeemactor koppelt op het BSN (R-006, ADR-0024). Geen scherm om een koppeling te beoordelen (W3) |
| 3. Werkvoorraad, toewijzen op regels, termijn start | Klaar in de API: verdeelregels, herverdelen met reden en overdragen (ADR-0027, GC-038 t/m GC-049). Geen scherm voor de teamleider |
| 4. Werkplek met doelgebonden cliëntbeeld | Deels. De API geeft de hulpvraag, of het onderzoek is uitgevoerd en de taken met hun afgeleide eigenaar (R-011, R-013, ADR-0029); voorbereiden mag alleen bij de eigen melding (GC-052, GC-053). Lopende en eerdere zaken niet. De werkplek toont dit nog niet |
| 5. Verslag in een vast sjabloon | Klaar in de API en het portaal: concept, verstrekken met instemming (Awb 2:8), reageren en correctie (ADR-0028, ADR-0029, GC-054 t/m GC-066). Geen scherm in de werkplek (W4) |
| 6. Documenten | Klaar in de API en het portaal: objectopslag per gemeente met Object Lock (ADR-0030), vrijgeven aan de inwoner, het persoonlijk plan (R-020). Werkaantekeningen (GC-069) wachten op een toets. Geen scherm in de werkplek (W5) |
| 7. Termijnen bewaken | Klaar voor de onderzoekstermijn en de plantermijn (R-001, R-002, R-008). De beslistermijn hoort bij de aanvraag (briefing E) |
| 8. Besluit en conceptbeschikking | Niet gebouwd. Wacht op briefing E (de aanvraag) |
| 9. Ketenbericht iWmo | Niet gebouwd |
| 10. Audit met doel, bewaarmetadata | Audit met het doel als gesloten lijst (ADR-0024), ook voor de systeemactor en de kennisgever. Bewaarmetadata alleen voor documenten (Object Lock, 15 jaar); voor de rest [Q]. Het scherm "wie zag mijn gegevens" (P5) is niet gebouwd |

Daarnaast, buiten de tien stappen: het contactmoment (R-019, #120) en berichten in het portaal
met een kennisgeving per e-mail via Mailpit (R-021, ADR-0031, #123 t/m #126).

## In cijfers

- 8 nieuwe ADR's (ADR-0024 t/m ADR-0031), alle besloten. 3 nieuwe lessen (LES-0010 t/m LES-0012),
  alle goedgekeurd.
- 67 golden cases in `golden-cases/`, elk met een test op de verwachte uitkomst (#82). Twee wachten
  op een toets: GC-025 en GC-069.
- 23 scenario's in `tests/specificaties/`, net als in week 3. Ze gaan nog alleen over de
  werkvoorraad en de teamwerkvoorraad; 12 draaien alleen via de API.
- Unittests: API 638, BFF 119, werkplek 19, portaal 28. Integratietests: 17 bestanden in API en
  BFF.
- Job `cluster`: `cluster:op` in 5m37s tot 5m58s (doeltijd 15 minuten), de hele job ongeveer
  10 minuten (was 7,5). Het cluster heeft er de objectopslag, Mailpit, de kennisgever en de BFF
  van het portaal bij.
- Op `main` waren sinds 2026-10-20 4 van de 48 runs rood. Zie [review-week-5.md](review-week-5.md).

## Bewust nog niet gedaan

- Schermen in de werkplek voor wat er deze week bij kwam: koppeling, teamleider, verslag,
  documenten, taken en contactmoment (W3 t/m W8).
- Melden namens een ander in het portaal, en "wie zag mijn gegevens" (P5).
- Stap 8 en 9; die wachten op briefing E.
- Een virusscan op documenten (DOC5 en DOC9 in het
  [dreigingsmodel voor documenten](../dreigingsmodel/documenten.md)).

## Kanttekeningen

- Het tempo is nog hoger dan in week 4: 44 PR's in vijf dagen, waarvan 8 ADR's. Vrijwel alle
  domeinkeuzes zijn [P] of [A] op basis van één gemeente (I-004), in samenvattingen door Copilot
  die niet zelf zijn nagelezen.
- De nieuwe functies zijn getoetst met golden cases, integratietests en axe op het portaal, maar
  niet met specificaties. De acceptatielaag uit ADR-0016 dekt de walking skeleton dus niet.
- Twee fouten kwamen pas in het cluster boven: de kennisgever stopte bij een verbroken verbinding
  (LES-0012), en een hersteloefening die de nieuwe tabellen niet kende (LES-0010).
