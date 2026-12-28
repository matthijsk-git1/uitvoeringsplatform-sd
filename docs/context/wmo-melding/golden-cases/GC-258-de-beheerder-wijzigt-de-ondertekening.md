# GC-258: De beheerder wijzigt wie er ondertekent

- Regel: R-074
- Bron: eigen productregel [P], geen wettelijke regel (R-074). Akkoord van Matthijs op 2026-12-28; ADR-0052.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Vlietdorp tekent voor de Wmo de teammanager Wmo, onder het Mandaatbesluit 2026. Dat stond er al toen het platform de
  ondertekening ging bijhouden. Er wachten drie aangeboden besluiten van de Wmo op een antwoord: twee met deze ondertekening, en één met een oudere.
- Verwacht:
  1. Beheerder Bram opent de ondertekening van de Wmo. Hij ziet de `teammanager Wmo`, geen geplande wijziging, en dat `2` aangeboden besluiten deze
     ondertekening hebben.
  2. Hij laat vanaf 2027-03-01 de `afdelingsmanager Zorg` tekenen. Vandaag tekent nog steeds de `teammanager Wmo`, en de wijziging staat bij gepland.
  3. Hij trekt die wijziging in. Er staat niets meer gepland.
  4. Hij laat de `afdelingsmanager Zorg` toch vandaag al tekenen. Dat geldt meteen.
  5. In de geschiedenis staan vier regels, de laatste eerst: `vastgelegd`, `ingetrokken`, `vastgelegd`, en `beginstand` zonder datum en zonder naam. De
     eerste drie staan op naam van `Bram Synthetisch`.
  6. Een ingangsdag van gisteren weigert het systeem: `dag in het verleden`. Nog een keer hetzelfde vastleggen ook: `niets veranderd`. En iets intrekken
     wat niet gepland staat: `geen geplande wijziging`.
- Toelichting:
  - Een aangeboden besluit met de vorige ondertekening vervalt op de ingangsdag; de consulent biedt het opnieuw aan (R-028 van wmo-aanvraag). Bram ziet
    hoeveel het er zijn, niet van wie.
  - Terugzetten is een gewone wijziging, met de vorige waarden.
- Opgesteld door / datum: Claude Code / 2026-12-28
