# GC-295: Hoeveel zaken er per stap liggen, per team

- Regel: R-083
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] een teamleider van Team Noord. Bij Team Noord liggen:
  - `2027-000001`, in onderzoek sinds 2027-03-01;
  - `2027-000002`, in onderzoek sinds 2027-02-01;
  - `2027-000003`, wacht sinds 2027-03-30 op een consulent.

  Bij Team Zuid, waarvan een ander de teamleider is, ligt `2027-000004`, in onderzoek sinds 2027-01-04.
- Verwacht:
  1. In `toewijzen` ligt 1 zaak, de langst wachtende 1 dag.
  2. In `onderzoek` liggen 2 zaken, de langst wachtende 58 dagen.
  3. In elke andere stap ligt niets.
  4. Opent de teamleider `onderzoek`, dan staan daar `2027-000002` en dan `2027-000001`. De langst wachtende staat bovenaan.
  5. Van Team Zuid ziet de teamleider niets, ook geen aantal.
- Toelichting:
  - Bij een zaak staan alleen het zaaknummer, het aantal dagen en de termijn die loopt. De naam van de consulent staat er niet bij: het gaat over de stap, niet over een medewerker.
  - De aantallen openen geeft één auditregel per team. Een stap openen geeft één auditregel per getoonde zaak.
  - Een zaak telt bij het team waar ze nu ligt, ook voor de dagen bij een vorig team.
  - De stap `toetsen` staat er alleen als de gemeente toetst of als er nog iets in ligt.
- Opgesteld door / datum: Claude Code / 2026-12-30
