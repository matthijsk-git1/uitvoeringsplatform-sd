# GC-222: Melden namens een ander in een gemeente die dat niet aanzette

- Regel: R-007, R-005
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0024, aanvulling 2026-12-24; AUD-031). B-001 art. 1.1.1 [F]: de cliënt is
  degene door of namens wie een melding is gedaan. Hoe iemand aantoont namens een ander te mogen melden, is een [Q] in R-007.
- Peildatum: 2026-10-20
- Gegeven: [A] een gemeente waar melden namens een ander uit staat, zoals Heuvelstad. Marieke logt in als inwoner en dient een melding in namens een
  ander, met het BSN van die ander: (a) een BSN dat de gemeente kent, (b) een BSN dat de BRP niet kent.
- Verwacht:
  1. Beide keren wordt het geweigerd met HTTP 422 en dezelfde reden. Er is geen melding en geen betrokkenheid.
  2. Er is per poging één auditregel: handeling `melding indienen geweigerd`, objecttype `melding`, actortype `inlog`, doel `melden`. Het BSN
     staat er niet in.
  3. Voor zichzelf melden kan gewoon.
- Toelichting: de weigering komt vóór het zoeken in de BRP. Het verschil tussen (a) en (b) verraadt dus niet of een BSN bestaat.
- Opgesteld door / datum: Claude Code / 2026-12-24
