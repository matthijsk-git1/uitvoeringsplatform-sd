# GC-267: De teamleider ziet welke zaken zijn uitgezonderd, tot wanneer en waarom

- Regel: R-035
- Bron: B-022, Archiefwet 2026 art. 5.3 [F]: vernietigen als de bewaartermijn voorbij is. B-020 art. 5 lid 1 onder e [F]: niet langer bewaren dan nodig. Het
  overzicht en wie het ziet: eigen productregel [P], akkoord van Matthijs op 2026-12-28 (ADR-0041, aanvulling van die dag).
- Peildatum: 2042-03-03 (maandag)
- Gegeven: [A] gemeente Vlietdorp en melding `M-1` van Kees zoals in GC-183, met Tara als teamleider van `T-1`. De laatste wijziging is 2027-02-15 en de
  vroegste dag van vernietigen 2042-02-15. Tara zonderde `M-1` op 2042-02-17 (maandag) uit tot en met 2042-06-30 (maandag), met de reden `Er loopt een klacht`.
- Verwacht:
  1. `M-1` staat niet op de vernietigingslijst. Ze staat wel in het overzicht van uitgezonderde zaken: het zaaknummer, de laatste wijziging, tot en met
     2042-06-30, de reden, de naam van Tara en de dag 2042-02-17. Er staat geen naam van een inwoner en geen tekst uit de zaak bij.
  2. Er komt één auditregel `raadplegen` bij `M-1`, met het doel `bewaartermijn bewaken`.
  3. Met peildatum 2042-06-30 staat `M-1` nog in het overzicht. Met peildatum 2042-07-01 (dinsdag) niet meer, en dan staat ze weer op de lijst.
  4. Een teamleider van een ander team ziet `M-1` niet. Een consulent krijgt het overzicht niet.
  5. Komt er op 2042-03-02 nog een vastlegging bij `M-1`, dan begint de termijn opnieuw. `M-1` staat dan niet op de lijst en ook niet in het overzicht.
- Toelichting: de reden is vrije tekst van de teamleider en kan toch iets over de inwoner zeggen. Het scherm vraagt om dat niet te doen; het systeem kan het niet
  tegenhouden. Heeft de medewerker geen weergavenaam meer, dan zegt het scherm "Naam onbekend". De API
  weigert de consulent met 403; dat toetst `vernietigingslijst.controller.test.ts`.
- Opgesteld door / datum: Claude Code / 2026-12-28
