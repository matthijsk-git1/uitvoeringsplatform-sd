# GC-020: Melding met onbekend BSN leidt tot een nieuwe persoon

- Regel: R-006 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P1, P2 en P4; besluiten K1, K3 en K4. B-001 art. 5.2.9 lid 3 en B-028 art. 10 zijn de grondslag van het doel `persoon koppelen` volgens P5; ze schrijven deze koppelregel niet voor.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat precies één persoon: P-1 met `BSN-A`. Niemand in Vlietdorp heeft `BSN-B`. Melding M-1 in domein `wmo` heeft nog geen betrokkenheid met rol `cliënt`. Voor de cliënt van M-1 is `BSN-B` ontvangen, met herkomst gesimuleerde DigiD-respons DIGID-1. De gesimuleerde BRP-bevraging BRP-1 levert voor `BSN-B`: naam Marieke Zaal, geboortedatum 1962-05-20, adres Javastraat 219B, 2585AK 's-Gravenhage. De systeemactor voert voor M-1 de stap koppelen uit (handeling `koppelen`, doel `persoon koppelen`).
- Verwacht:
  - Er komt precies één persoon bij, P-2, met `BSN-B` (herkomst DIGID-1) en naam Marieke Zaal, geboortedatum 1962-05-20 en adres Javastraat 219B, 2585AK 's-Gravenhage (elk met herkomst BRP-1). Vlietdorp heeft daarna precies twee personen.
  - M-1 krijgt precies één betrokkenheid met rol `cliënt`, en die verwijst naar P-2. P-1 blijft ongewijzigd.
  - Bij de koppeling van M-1 aan P-2 is vastgelegd waarop die rust: geen bestaande persoon met dit BSN in Vlietdorp, met DIGID-1 als herkomst. Die vastlegging bevat geen kopie van het BSN.
  - In de audittrail van Vlietdorp komen door deze stap bij, alle met objecttype `persoon`, object P-2, actor de systeemactor en doel `persoon koppelen`:
    - precies één regel met handeling `raadplegen` (de BRP-bevraging BRP-1);
    - precies één regel met handeling `persoon aanmaken`;
    - precies één regel met handeling `koppelen`.
  - Geen URL, applicatielog of auditregel die door deze stap ontstaat bevat `BSN-A` of `BSN-B`.
- Toelichting: P4 en P1: één persoon per BSN per gemeente, nooit stil samenvoegen. P2: elk persoonsgegeven heeft een herkomst. K1 (besloten 2026-10-21): de systeemactor koppelt. K4 (besloten 2026-10-21): het aanmaken van een persoon is een wijziging van persoonsgegevens en krijgt een eigen regel; de BRP-bevraging is een raadpleging en krijgt ook een eigen regel. De BRP-regel staat op naam van P-2, de persoon die na de stap bestaat. K3: handelingnamen. Adres en postcode zijn synthetisch.
- Opgesteld door / datum: Matthijs / 2026-10-21
