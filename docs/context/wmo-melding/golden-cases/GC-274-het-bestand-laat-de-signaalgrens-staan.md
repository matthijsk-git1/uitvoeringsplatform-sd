# GC-274: Het inrichtingsbestand laat de signaalgrens van de gemeente staan

- Regel: R-077 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-077). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29, deel 2.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Polderveen koos de beheerder "let op" vanaf 21 dagen voor het onderzoek van de Wmo. Voor beslissen Wmo en beslissen Jeugd stelde de
  gemeente nooit iets in. In het inrichtingsbestand staat 14 dagen voor het onderzoek, 7 voor beslissen Wmo en 14 voor beslissen Jeugd. De leverancier voert het
  bestand uit.
- Verwacht:
  1. Aan het onderzoek van de Wmo verandert niets. Het verslag noemt het verschil: nu `21`, in het bestand `14`.
  2. Beslissen Wmo krijgt 7 dagen, vanaf `2027-02-15`.
  3. Voor beslissen Jeugd komt er niets bij: 14 dagen geldt al zonder instelling.
  4. Voert de leverancier het bestand uit als noodgeval, dan geldt voor het onderzoek vanaf `2027-02-15` weer 14 dagen.
- Toelichting: een noodgeval vraagt een eigen vlag, zoals bij de verdeelregel (GC-271).
- Opgesteld door / datum: Claude Code / 2026-12-29
