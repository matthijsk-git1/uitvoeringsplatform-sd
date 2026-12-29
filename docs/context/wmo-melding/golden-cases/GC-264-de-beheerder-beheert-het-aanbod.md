# GC-264: De beheerder beheert het aanbod

- Regel: R-075
- Bron: eigen productregel [P], geen wettelijke regel (R-075). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-28.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Vlietdorp levert Aanbieder Vlietdorp de begeleiding, met categorie 02 en code `VB01`. Dat stond er al toen het platform dit ging
  bijhouden. Er wachten drie aangeboden besluiten voor begeleiding op een antwoord. Bij twee gaat de hulp in op 2027-03-15, bij één op 2027-02-22. Voor vijf
  aanvragen om begeleiding is nog geen besluit.
- Verwacht:
  1. Beheerder Bram voegt `Aanbieder Noord (synthetisch)` toe, met AGB-code 00000077. Dezelfde AGB-code nog een keer weigert het systeem: `agb-code bestaat al`.
  2. Hij wil dat Aanbieder Noord de begeleiding vanaf 2027-03-01 levert, met code `NB01`. Vooraf ziet hij dat er `2` aangeboden besluiten vervallen, en dat er
     voor `5` aanvragen nog geen besluit is.
  3. Hij legt het vast. Vandaag levert nog steeds Aanbieder Vlietdorp, met code `VB01`, en de wijziging staat bij gepland.
  4. Hij trekt de wijziging in. Er staat niets meer gepland.
  5. Hij geeft het product van vandaag de laatste dag `2027-03-31`. Hulp die op die dag of eerder ingaat, kan nog.
  6. Hij voegt de voorziening `dagbesteding` toe, die Aanbieder Noord vanaf 2027-04-01 levert. Ze staat meteen in de lijst waar een inwoner uit kiest.
  7. De naam van begeleiding wijzigen weigert het systeem: `voorziening al aangevraagd`. Die van dagbesteding mag nog wel.
  8. Een ingangsdag van gisteren weigert het systeem: `dag in het verleden`. Hetzelfde nog een keer vastleggen ook: `niets veranderd`.
  9. In de laatste wijzigingen staat wat hij deed, op naam van `Bram Synthetisch`, en onderaan de `beginstand` zonder datum en zonder naam.
- Toelichting:
  - Bram ziet hoeveel besluiten er vervallen, niet van wie.
  - Er gaat niets weg. Wat niet meer nodig is, krijgt een laatste dag.
- Opgesteld door / datum: Claude Code / 2026-12-28
