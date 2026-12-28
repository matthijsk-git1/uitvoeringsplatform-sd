# GC-252: Een akkoord dat is gegeven terwijl de toekenning nog liep, telt ook na de einddatum niet

- Regel: R-035; R-036
- Bron: B-001, Wmo 2015 art. 5.3.4 lid 1 [F]; dat een akkoord van tijdens de toekenning niet telt, is een productregel [P] (ADR-0041, aanvulling
  2026-12-24, met de verduidelijking van 2026-12-26; AUD-085).
- Peildatum: 2047-07-01 (maandag)
- Gegeven: [A] gemeente Vlietdorp en melding `M-1` zoals in GC-227: toegekend tot en met 2047-06-30, met een akkoord van Tara op 2042-02-17. Er is
  sindsdien niets bij de zaak vastgelegd. Het commando draait op 2047-07-01, de dag na de toekenning.
- Verwacht:
  1. `M-1` wordt niet vernietigd. Het commando noemt `M-1` met de reden `geen akkoord`, met een auditregel `vernietigen geweigerd`.
  2. `M-1` staat op de lijst van Tara met de stand `wacht op controle`.
  3. Geeft Tara op 2047-07-01 opnieuw akkoord, dan vernietigt het commando `M-1` wel.
- Toelichting: het akkoord viel toen de zaak niet op de lijst hoorde te staan, en Tara zag de einddatum niet. Het einde van een toekenning is geen
  vastlegging bij de zaak, dus de vergelijking met de laatste wijziging (GC-185) ving dit niet.
- Opgesteld door / datum: Claude Code / 2026-12-26
