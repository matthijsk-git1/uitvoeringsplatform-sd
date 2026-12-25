# GC-220: Een straatnaam die niet in het bericht aan de aanbieder past

- Regel: R-028, R-031
- Bron: B-056, de XSD van iWmo 3.2: een straatnaam in het toewijzingsbericht heeft hoogstens 24 posities [F]. Dat het systeem al bij het
  aanbieden een proef van het bericht maakt en dan weigert, is een eigen productregel [P] (AUD-024, akkoord van Matthijs op 2026-12-24).
- Peildatum: 2027-02-09 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, melding `M-1` met de aanvraag `A-1` en een volledig concept van Fatima (`C-15`), versie 1. De toewijzing gaat
  via het berichtenverkeer. De BRP geeft voor de cliënt een synthetische straatnaam van (a) 24 tekens, (b) 25 tekens.
- Verwacht:
  1. (a) Aanbieden slaagt: de stand is `wacht op toets`. Er is nog geen toewijzing en geen bericht.
  2. (b) Aanbieden wordt geweigerd met de reden `bericht niet geldig`. Er komt geen aanbieding, en er is een auditregel `beschikking voorbereiden
     geweigerd` met objecttype `beschikking` en doel `besluit voorbereiden`.
- Toelichting: zo ziet de consulent het vóór de toets, en niet pas de besluitvormer terwijl de beslistermijn loopt. Verhuist de cliënt na
  het aanbieden, dan weigert het vaststellen met dezelfde reden. [Q] Wat de gemeente bij een langere straatnaam stuurt, staat in geen
  gelezen bron (R-031).
- Opgesteld door / datum: Claude Code / 2026-12-24
