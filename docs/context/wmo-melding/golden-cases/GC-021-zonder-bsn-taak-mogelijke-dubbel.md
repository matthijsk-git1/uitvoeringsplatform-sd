# GC-021: Melding zonder BSN: nieuwe persoon en een taak, geen koppeling op naam

- Regel: R-006 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P2 en P4; Q5 optie A; besluiten K1, K3, K4 en K5. B-001 art. 5.2.9 lid 6 noemt de vast te leggen gegevens voor iemand aan wie geen BSN is toegekend; zie de toelichting voor wat die bron wel en niet dekt.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat precies één persoon: P-1 met `BSN-A`, achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2512CK en huisnummer 13. Melding M-1 in domein `wmo` heeft nog geen betrokkenheid met rol `cliënt`. Voor de cliënt van M-1 is geen BSN ontvangen. De melding bevat invoer INVOER-1 met achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2516BA en huisnummer 7B. De systeemactor voert voor M-1 de stap koppelen uit (handeling `koppelen`, doel `persoon koppelen`).
- Verwacht:
  - Er komt precies één persoon bij, P-2, zonder BSN, met achternaam Prins, voornamen Paula, geboortedatum 1962-05-28, postcode 2516BA en huisnummer 7B, elk met herkomst INVOER-1. Geen van deze gegevens is gemarkeerd als afkomstig uit BRP of DigiD.
  - M-1 krijgt precies één betrokkenheid met rol `cliënt`, en die verwijst naar P-2. M-1 wordt niet aan P-1 gekoppeld.
  - P-1 en P-2 worden niet samengevoegd. P-1 blijft ongewijzigd.
  - Er komt precies één medewerkerstaak bij, TAAK-1: beoordeel een mogelijke dubbele persoon. TAAK-1 verwijst naar M-1, P-2 en kandidaat P-1. TAAK-1 bevat geen BSN.
  - Het verschil in postcode en huisnummer houdt TAAK-1 niet tegen.
  - In de audittrail van Vlietdorp komen door deze stap bij, beide met objecttype `persoon`, object P-2, actor de systeemactor en doel `persoon koppelen`:
    - precies één regel met handeling `persoon aanmaken`;
    - precies één regel met handeling `koppelen`.
  - Geen URL, applicatielog, taak of auditregel die door deze stap ontstaat bevat `BSN-A`.
- Toelichting: P4: zonder BSN legt het systeem deze vijf gegevens vast, en bij gelijkenis maakt het een taak in plaats van zelf op naam te koppelen. Q5 optie A (besloten 2026-10-21): "lijkt op" betekent exact dezelfde achternaam en geboortedatum; adres telt niet mee, omdat mensen verhuizen. De vergelijking is hier exact; normalisatie van namen is open punt V8. K5 (besloten 2026-10-21): een melding waarin het BSN ontbreekt of onbekend is, volgt dezelfde route. Een wettelijke basis claimen we alleen voor "geen BSN toegekend" (B-001 art. 5.2.9 lid 6), niet voor "ontbreekt" of "onbekend". K1 en K4 (besloten 2026-10-21): de systeemactor koppelt, en het aanmaken krijgt een eigen regel. Niet getoetst: of het aanmaken van TAAK-1 een auditregel krijgt, aan wie TAAK-1 wordt toegewezen en wie de gegevens van kandidaat P-1 mag zien (V7).
- Opgesteld door / datum: Matthijs / 2026-10-21
