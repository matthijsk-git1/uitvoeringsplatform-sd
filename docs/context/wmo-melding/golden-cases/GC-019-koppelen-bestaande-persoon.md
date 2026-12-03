# GC-019: Melding met bekend BSN wordt gekoppeld aan de bestaande persoon

- Regel: R-006 (voorlopig)
- Bron: eigen productregel [P]; ADR-0024 P1, P2 en P4; besluiten K1 en K3. B-001 art. 5.2.9 lid 3 en B-028 art. 10 zijn de grondslag van het doel `persoon koppelen` volgens P5; ze schrijven deze koppelregel niet voor.
- Peildatum: 2026-10-21
- Gegeven: [A] Lege testdatabase met alleen de genoemde objecten. In Vlietdorp bestaat precies één persoon: P-1 met `BSN-A` (herkomst gesimuleerde BRP-bevraging BRP-0), naam Kees de Hoop, geboortedatum 1967-04-19 en adres Groenewegje 135, 2515LR 's-Gravenhage. Melding M-1 in domein `wmo` heeft nog geen betrokkenheid met rol `cliënt`. Voor de cliënt van M-1 is `BSN-A` ontvangen, met herkomst gesimuleerde DigiD-respons DIGID-1. De systeemactor voert voor M-1 de stap koppelen uit (handeling `koppelen`, doel `persoon koppelen`).
- Verwacht:
  - M-1 krijgt precies één betrokkenheid met rol `cliënt`, en die verwijst naar P-1.
  - Er komt geen persoon bij; Vlietdorp heeft nog steeds precies één persoon met `BSN-A`.
  - Bij de koppeling van M-1 aan P-1 is vastgelegd waarop die rust: gelijk BSN, met DIGID-1 als herkomst. Die vastlegging bevat geen kopie van het BSN.
  - Naam, geboortedatum, adres en hun herkomst bij P-1 blijven ongewijzigd.
  - In de audittrail van Vlietdorp komt precies één regel met handeling `koppelen` bij: objecttype `persoon`, object P-1, actor de systeemactor, doel `persoon koppelen`.
  - Er komt geen regel met handeling `persoon aanmaken` bij.
  - Geen URL, applicatielog of auditregel die door deze stap ontstaat bevat `BSN-A`.
- Toelichting: P4: koppelen gebeurt alleen op BSN, met vastgelegd waarop de koppeling rust, en de audit gebruikt P-1 in plaats van het BSN. Dat koppelen bestaande persoonsgegevens niet stil bijwerkt, is een eigen productregel [P] in lijn met "nooit stil samenvoegen". K1 (besloten 2026-10-21): een vaste systeemactor koppelt, zonder gebruikerstoken; de inwoner krijgt het doel `persoon koppelen` niet. K3 (besloten 2026-10-21): handelingnaam `koppelen`, objecttype `persoon`. Of het systeem bij een bestaande persoon de BRP opnieuw bevraagt, valt buiten deze case. Hoe de auditregel naar M-1 verwijst, is open punt V9.
- Opgesteld door / datum: Matthijs / 2026-10-21
