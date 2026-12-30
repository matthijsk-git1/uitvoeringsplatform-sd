# GC-235: Een melding die niet verdeeld werd, alsnog verdelen

- Regel: R-009
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-045).
- Peildatum: 2026-11-16 (maandag), 10:00 Nederlandse tijd (09:00 UTC)
- Gegeven: team `T-V1` in Vlietdorp heeft verdeelregel `VR-V1` op aantal zaken, met `C-15` als enige consulent. In team `T-V2` geldt `VR-V2`, ook op aantal
  zaken, maar de enige consulent daar is afwezig. Bij de ontvangst mislukte het verdelen van deze meldingen
  door een storing: ze hebben status `nieuw`, geen consulent en geen regel in de geschiedenis van toewijzingen.
  - `M-1`, bij `T-V1`, ontvangen om 09:54 Nederlandse tijd;
  - `M-2`, bij `T-V1`, ontvangen om 09:56 Nederlandse tijd, dus nog geen vijf minuten geleden;
  - `M-3`, bij `T-V2`, ontvangen om 09:30 Nederlandse tijd.
  Bij `M-4`, ook bij `T-V2` en ontvangen om 09:20 Nederlandse tijd, zei de verdeelregel meteen al `niemand beschikbaar`.
- Verwacht:
  1. Na de ronde ligt `M-1` bij `C-15`, met `VR-V1` in de geschiedenis en één auditregel `toewijzen` van de systeemactor.
  2. `M-3` heeft geen consulent, met één signaal `niemand beschikbaar` voor de teamleider en één auditregel `toewijzen zonder consulent`.
  3. `M-2` en `M-4` zijn niet veranderd; `M-4` krijgt geen tweede signaal.
  4. Een ronde om 10:05 Nederlandse tijd verdeelt ook `M-2` en laat `M-1`, `M-3` en `M-4` met rust.
- Toelichting: blijft het verdelen van een melding mislukken, dan probeert elke volgende ronde het opnieuw en gaan de andere meldingen door
  (LES-0033). Wijst de teamleider haar zelf toe, dan stopt het proberen.
- Opgesteld door / datum: Claude Code / 2026-12-25 (aangepast op 2026-12-29: de reden `wijk onbekend` bestaat niet meer, R-082)
