# V-KG3: Na registreren als melding een bericht, als de cliënt al instemde (concept)

- Regel: R-019 (contactmoment), R-021 (berichten en de kennisgeving), R-008 (ontvangstbevestiging)
- Bron: B-007 art. 2:8 (alleen elektronisch als de inwoner uitdrukkelijk liet weten zo bereikbaar te zijn), art. 2:19
  onder b en art. 2:25 [F]; B-001 art. 2.3.2 lid 1 en 2 [F]; besluit 10 (Matthijs, 2026-12-05: een bericht als de
  cliënt al instemde met berichten via het portaal, anders niets) [P]; #274.
- Peildatum: 2026-11-23 (maandag)
- Gegeven: inwoner Kees de Hoop (P-1, `BSN-A`) is bij gemeente Vlietdorp bekend. Hij stemde eerder, bij een melding in
  het portaal, in met berichten via het portaal. Op vrijdag 2026-11-20 om 14:00 Nederlandse tijd belt hij; consulent
  Fatima (C-15) legt het vast als contactmoment K-1 bij P-1. Op maandag 2026-11-23 om 09:00 registreert consulent C-20
  K-1 als melding M-1. Handeling: `registreren als melding`.
- Verwacht:
  1. M-1 heeft meldingsdatum 2026-11-20, zoals GC-034. [F] R-019, besluit B4
  2. Voor P-1 staat de ontvangstbevestiging van M-1 als bericht in het portaal, toegankelijk op 2026-11-23 om 09:00
     (het moment van registreren). Het bericht noemt het onderzoek uiterlijk op 2027-01-04 klaar en het persoonlijk plan
     in elk geval tot en met 2026-11-27, zoals de bevestiging die de API bij het registreren al teruggeeft. [F] B-007
     art. 2:8 en 2:19 onder b; [P] besluit 10
  3. Het bericht krijgt een eigen, willekeurig ID, niet afgeleid van M-1 (KG11). [P] ADR-0031
  4. Het bericht hoort bij de handeling `registreren als melding`: er komt geen eigen auditregel bij, zoals bij `melding
     indienen` (R-021). [P]
  5. Binnen 48 uur na 2026-11-23 09:00 volgt de kennisgeving per e-mail, zoals bij elk bericht. [F] B-007 art. 2:10
     lid 1
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - [P] Toegankelijk op het moment van registreren, niet op het tijdstip van het contactmoment: pas dan bestaat het
    bericht (art. 2:19 onder b). De datums in het bericht volgen de meldingsdatum van het contactmoment (besluit B4).
  - [Q] Registreert de consulent later dan zeven dagen na het contactmoment, dan noemt het bericht een datum voor het
    persoonlijk plan die al voorbij is ("in elk geval tot en met"). Een later plan wordt nooit geweigerd (R-VB3), maar
    de zin leest vreemd. De API geeft die bevestiging nu al terug; het bericht volgt haar. Niet opgelost in dit spoor.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 8, 2026-12-06)
