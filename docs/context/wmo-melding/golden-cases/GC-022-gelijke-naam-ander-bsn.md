# GC-022: Gelijke naam en geboortedatum, ander BSN: twee personen, geen taak

- Regel: R-006 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P1 en P4; Q6; besluiten K1, K3 en K4.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat precies één persoon: P-1 met `BSN-A`, naam Paula Prins, geboortedatum 1962-05-28 en adres Looijerstraat 13, 2512CK 's-Gravenhage. Niemand in Vlietdorp heeft `BSN-B`. Melding M-1 in domein `wmo` heeft nog geen betrokkenheid met rol `cliënt`. Voor de cliënt van M-1 is `BSN-B` ontvangen, met herkomst gesimuleerde DigiD-respons DIGID-1. De gesimuleerde BRP-bevraging BRP-1 levert voor `BSN-B`: naam Paula Prins, geboortedatum 1962-05-28, adres Binckhorstlaan 7B, 2516BA 's-Gravenhage. De systeemactor voert voor M-1 de stap koppelen uit (handeling `koppelen`, doel `persoon koppelen`).
- Verwacht:
  - Er komt precies één persoon bij, P-2, met `BSN-B` (herkomst DIGID-1) en naam Paula Prins, geboortedatum 1962-05-28 en adres Binckhorstlaan 7B, 2516BA 's-Gravenhage (elk met herkomst BRP-1).
  - M-1 krijgt precies één betrokkenheid met rol `cliënt`, en die verwijst naar P-2. M-1 wordt niet aan P-1 gekoppeld.
  - P-1 en P-2 worden niet samengevoegd. P-1 blijft ongewijzigd.
  - Er komt geen medewerkerstaak bij.
  - In de audittrail van Vlietdorp komen door deze stap bij, alle met objecttype `persoon`, object P-2, actor de systeemactor en doel `persoon koppelen`:
    - precies één regel met handeling `raadplegen` (de BRP-bevraging BRP-1);
    - precies één regel met handeling `persoon aanmaken`;
    - precies één regel met handeling `koppelen`.
  - Geen URL, applicatielog of auditregel die door deze stap ontstaat bevat `BSN-A` of `BSN-B`.
- Toelichting: Q6 (besloten 2026-10-21): het BSN beslist. Twee verschillende BSN's zijn twee personen, ook bij gelijke naam en geboortedatum, en er komt geen taak. Dat past bij P4 ("koppelen gebeurt alleen op het BSN") en voorkomt veel onnodige taken bij veelvoorkomende namen. De gelijkenisregel van Q5 geldt alleen als er geen BSN is. De case gaat uit van een BSN met geaccepteerde herkomst (DigiD of BRP); een BSN dat alleen door een melder is ingetypt, is randgeval RG10. K1, K3 en K4 (besloten 2026-10-21): systeemactor, handelingnamen en eigen regels voor aanmaken en BRP-bevraging, zoals in GC-020.
- Opgesteld door / datum: Matthijs / 2026-10-21
