# V-9: Een consulent kan geen werk overdragen

- Regel: R-010 (herverdelen en overdragen), voorlopig; R-005
- Bron: alleen de teamleider van het team draagt over: R-010 [P]. Zonder de rol `teamleider` is
  overdragen `403` zonder auditregel, zoals de teamwerkvoorraad: R-010; T6 in
  `besluiten-teamleider.md`; ADR-0027, aanvulling 2026-11-12 [P]. Een `403` op een route voor een
  team verraadt niets over een melding: T6 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. `C-20` heeft
  alleen de rol `consulent` in het token en is consulent in `T-V1`. Melding `M-1` van persoon
  `P-1` ligt bij `T-V1`, met status `in behandeling`, en is toegewezen aan `C-15`. Er is geen
  taak voor `M-1`. `C-20` draagt het werk van `C-15` in `T-V1` over aan `C-20`, met reden
  `afwezig`.
- Verwacht:
  - het antwoord is `403`, zonder gegevens van `T-V1`, `M-1` of `P-1`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders, met status `in behandeling`;
  - er is geen taak voor `M-1` en er komt geen toewijzing in de geschiedenis bij;
  - er komt in de audittrail van Vlietdorp geen regel bij met actor `C-20` en object `T-V1`, en
    geen regel met een handeling die met `overdragen` begint.
- Toelichting:
  - Anders dan bij herverdelen: daar is het zonder de rol teamleider `404` met een auditregel
    `herverdelen geweigerd`, zoals elke route voor één melding (R-010).
  - `C-20` is consulent in `T-V1`, zodat de weigering uit de rol komt en niet uit het
    lidmaatschap.
  - Gebouwd [F]: de route `POST /teams/:team/overdragen` eist de rol vooraf
    (`@Rollen('teamleider')` in `werkvoorraad.controller.ts`); de use case wordt dan niet
    aangeroepen. Getoetst in `herverdelen.integratie.test.ts` ("zonder rol teamleider: 403
    zonder auditregel, zoals de teamwerkvoorraad (T6, ADR-0027)"), met de testgebruiker die
    consulent is.
  - Scenario: "Een consulent kan geen werk overdragen" in
    `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
