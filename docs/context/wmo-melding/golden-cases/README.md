# Golden cases: Wmo-melding

Gezaghebbende voorbeeldcasussen met de juiste uitkomst. Claude Code schrijft ze ook en zet ze om in
tests; de merge door Matthijs is de goedkeuring. Wijzigt of vervalt een bestaande casus, dan staat dat
met de reden bovenaan de pull request, en nooit alleen om een test groen te krijgen (ADR-0006,
aanvulling 2026-12-22). Dit geldt voor de golden cases van elke context. In oudere casussen staat nog
"De golden case schrijft Matthijs"; dat gaat over hoe ze toen ontstonden.

Eén bestand per casus: `GC-NNN-korte-titel.md`, met dit formaat:

```markdown
# GC-001: Melding midden in de week

- Regel: R-001
- Bron: B-001, Wmo 2015 art. 2.3.2 lid 1
- Peildatum: 2026-11-02
- Gegeven: een melding ontvangen op 2026-11-02
- Verwacht: einde onderzoekstermijn op [datum]
- Toelichting: waarom dit de juiste uitkomst is
- Opgesteld door / datum: naam / JJJJ-MM-DD (Claude Code mag ook)
```

Voor R-001 zijn de open vragen (dag nul of dag één, weekend en feestdagen) eerst te
beantwoorden. Tot die tijd geen golden case voor de randgevallen; wel voor een gewone
doordeweekse melding, met de gekozen telwijze expliciet in de toelichting.
