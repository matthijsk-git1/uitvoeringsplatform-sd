# GC-233: Het e-mailadres bij de eerste melding

- Regel: R-021, R-007
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0031, aanvulling 2026-12-25; AUD-046). B-007 art. 2:10 lid 1 [F]: binnen 48
  uur een kennisgeving, tenzij de inwoner liet weten die niet te willen. Art. 2:8 [F]: alleen elektronisch als de inwoner uitdrukkelijk liet
  weten zo bereikbaar te zijn.
- Peildatum: 2026-10-20
- Gegeven: Kees (persoon `P-1`) koos nog nooit voor of tegen de mail. Hij meldt voor zichzelf (`M-1`), stemt in met berichten via het
  portaal en vult het adres `kees@voorbeeld.example` in.
- Verwacht:
  1. Er is één voorkeur: adres `kees@voorbeeld.example`, kennisgeving gewenst, met het tijdstip van ontvangst van de melding.
  2. De ontvangstbevestiging staat als bericht klaar, dus de kennisgever kan er meteen over mailen.
  3. Er is een auditregel met handeling `kennisgeving instellen`, objecttype `kennisgeving`, object `P-1` en doel `eigen zaak volgen`, naast de
     regel `melding indienen`. Het adres staat in geen van beide.
- Toelichting: koos Kees al eerder, ook als dat "geen e-mail" was, dan blijft die keuze gelden. Heeft het adres geen geldige vorm, dan ontstaat er
  geen melding (HTTP 422), zodat Kees het kan verbeteren.
- Opgesteld door / datum: Claude Code / 2026-12-25
