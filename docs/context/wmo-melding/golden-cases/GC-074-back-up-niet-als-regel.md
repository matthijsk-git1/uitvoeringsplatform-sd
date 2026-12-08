# GC-074: Een back-up van de hele database staat niet als regel in de lijst

- Regel: R-024; R-005
- Bron: eigen productregel [P] (WZ7 B; besloten door Matthijs, 2026-12-07); de auditregel van de back-up: ADR-0012,
  aanvulling, en `scripts/cluster/back-up.sh` [F].
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: zoals GC-070. Daarnaast maakt de beheerder op 2026-11-10 (dinsdag) een back-up; de audittrail van
  Vlietdorp krijgt `raadplegen` op objecttype `database`, actortype `beheer`. Op 2026-11-18 om 15:00 opent Kees "Wie
  zag mijn gegevens?".
- Verwacht:
  1. Kees krijgt geen regel met datum 2026-11-10. De rest van de lijst is als in GC-070.
- Toelichting:
  - Een back-up is één handeling op alle gegevens, geen raadpleging van Kees in het bijzonder.
  - Onder de lijst staat in het portaal: "De gemeente maakt reservekopieën van alle gegevens; die staan ook niet in
    deze lijst." Die zin toetst de componenttest van het portaal.
  - De regels die een herstel per persoon schrijft (op `bericht` en `kennisgeving`), staan wel in de lijst, als
    `beheer`.
- Opgesteld door / datum: Matthijs / 2026-12-07
