# GC-293: De teller bij een open taak, terugsturen en een andere consulent

- Regel: R-083
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] de melding van GC-292, ontvangen op 2027-02-01, met de eerste consulent op 2027-02-03.
- Verwacht:
  1. Tijdens het onderzoek komt er op 2027-02-20 een andere consulent, met een taak om de overdracht te bekijken: `onderzoek`, nog steeds 56 dagen.
  2. De teamleider brengt de melding op 2027-03-21 naar een ander team, en daar heeft ze nog geen consulent: `toewijzen`, 10 dagen.
  3. Het verslag is verstrekt op 2027-03-01, en op 2027-03-15 vraagt de inwoner een correctie: `taak`, 16 dagen. De zaak wacht nu op de consulent, niet op de inwoner.
  4. De consulent verwerkt de correctie en verstrekt op 2027-03-18 een nieuwe versie: `aanvraag`, 13 dagen.
  5. De toetser stuurt het besluit op 2027-03-25 terug: `voorbereiden`, 6 dagen.
  6. Een aangeboden besluit van 2027-03-20 geldt niet meer, omdat er een nieuwe versie van het verslag is: `voorbereiden`, 11 dagen.
- Toelichting:
  - Voor de inwoner wacht een zaak gewoon door als er een andere consulent komt. Daarom begint de teller dan niet opnieuw.
  - Bij 2 wacht de zaak pas sinds die dag weer op een teamleider. Daarna loopt `onderzoek` door vanaf de eerste consulent.
  - Een taak telt alleen als eigen stap als de zaak anders op iemand anders zou wachten. Bij 1 lag ze al bij de consulent.
  - Bij 6 is niet bekend op welke dag de aanbieding verviel. Het systeem telt dan vanaf de dag van aanbieden (R-028 van wmo-aanvraag).
- Opgesteld door / datum: Claude Code / 2026-12-30
