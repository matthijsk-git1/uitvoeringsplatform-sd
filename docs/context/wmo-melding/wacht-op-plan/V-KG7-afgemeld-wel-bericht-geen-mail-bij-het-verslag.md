# V-KG7: Wie de kennisgeving uitzette, krijgt het bericht bij het verslag wel en de mail niet (concept)

- Regel: R-021 (berichten en de kennisgeving), R-014
- Bron: B-007 art. 2:10 lid 1 ("tenzij de geadresseerde heeft laten weten een dergelijke kennisgeving niet te willen
  ontvangen") en art. 2:19 onder b [F]; voorstel `docs/ontwerp/voorstel-bericht-bij-het-verslag.md` [P], nog niet
  besloten; ADR-0031.
- Peildatum: 2027-01-12 (dinsdag)
- Gegeven: zoals V-KG5, maar P-1 heeft in het portaal bij "E-mail als er een bericht klaarstaat" gekozen voor geen
  e-mail (zijn laatste voorkeur: afgemeld). Op dinsdag 2027-01-12 om 11:00 verstrekt C-15 V-1.
- Verwacht:
  1. Verstrekken lukt zoals in V-KG5: de voorkeur voor de kennisgeving is geen voorwaarde. [F] R-014 (de voorwaarde is
     de instemming met berichten via het portaal, niet de kennisgeving)
  2. Voor P-1 staat het bericht van soort `verslag` in het portaal, toegankelijk op 2027-01-12 om 11:00. [P] voorstel,
     punt 1
  3. De kennisgever stuurt geen e-mail. Hij legt bij dat bericht één poging `niet verstuurd` vast met de reden
     `afgemeld`, met een auditregel `kennisgeving niet sturen` (actor `kennisgever`, doel `kennisgeving sturen`), en
     doet daarna niets meer. [F] B-007 art. 2:10 lid 1; R-021, zoals V-34 bij de ontvangstbevestiging
  4. Het adres staat niet in de audit of de log. [F] R-021, KG3
- Toelichting:
  - Concept bij het voorstel van 2026-12-06, opgesteld door Claude Code voor de eigenaar. De golden case schrijft
    Matthijs.
  - Nieuw is alleen de soort; de kennisgever beslist voor elke soort op dezelfde manier (`besluit` in
    `domain/kennisgeving.ts`).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, voorstel bericht bij het verslag, 2026-12-06)
