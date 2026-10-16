# Golden cases: Wmo-melding

Gezaghebbende voorbeeldcasussen met de juiste uitkomst. Alleen een mens schrijft en
wijzigt deze bestanden. De agent leest ze en zet ze om in tests.

Eén bestand per casus: `GC-NNN-korte-titel.md`, met dit formaat:

```markdown
# GC-001: Melding midden in de week

- Regel: R-001
- Bron: B-001, Wmo 2015 art. 2.3.2 lid 1
- Peildatum: 2026-11-02
- Gegeven: een melding ontvangen op 2026-11-02
- Verwacht: einde onderzoekstermijn op [datum]
- Toelichting: waarom dit de juiste uitkomst is
- Opgesteld door / datum: naam, datum
```

Voor R-001 zijn de open vragen (dag nul of dag één, weekend en feestdagen) eerst te
beantwoorden. Tot die tijd geen golden case voor de randgevallen; wel voor een gewone
doordeweekse melding, met de gekozen telwijze expliciet in de toelichting.
