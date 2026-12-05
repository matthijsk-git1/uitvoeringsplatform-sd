# V-18: Verstrekken wat intussen elders is opgeslagen, wordt geweigerd

- Regel: R-014 (verstrekken en het verslag in het portaal), voorlopig; R-005
- Bron: verstrekken noemt het tijdstip van het concept zoals de consulent het zag; is het concept
  daarna opgeslagen, dan `409` met de reden `concept veranderd` en een auditregel
  `verstrekken geweigerd`, en er is niets verstrekt: R-014, productkeuze [P], besluit B5 van
  Matthijs (2026-12-03, #257); ADR-0028, aanvulling 2026-12-04. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-10-26 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. `P-1` heeft ingestemd met berichten via het
  portaal. Van verslag `V-1` zijn alle zeven onderwerpen ingevuld in het concept, laatst
  opgeslagen om 2026-10-26T09:00:00Z; er is geen verstrekte versie. `C-15` opent het verslag
  en ziet dat concept. Om 2026-10-26T09:10:00Z slaat `C-15` het concept in een ander venster
  opnieuw op. Om 2026-10-26T09:15:00Z verstrekt `C-15` het verslag zoals geopend, dus met het
  tijdstip 2026-10-26T09:00:00Z.
- Verwacht:
  - het antwoord is `409` met reden `concept veranderd`;
  - `V-1` heeft geen verstrekte versie; het concept is zoals het om 2026-10-26T09:10:00Z is
    opgeslagen;
  - `P-1` kan in het portaal geen verslag bij `M-1` lezen;
  - in de audittrail van Vlietdorp komt bij het verstrekken precies één regel bij: handeling
    `verstrekken geweigerd`, objecttype `verslag`, object `V-1`, actor `C-15`, doel
    `onderzoek`.
- Toelichting:
  - Zo verstrekt niemand iets wat hij niet heeft gezien: de inwoner krijgt precies wat de
    consulent nalas (`verslag-versies.feature`, de functionaliteit).
  - Al verstrekt gaat voor: is er al een versie, dan `409` zonder reden (R-014). Dat toetst
    deze case niet.
  - Het tijdstip telt als moment, niet als tekst: `2026-10-26T11:00:00+02:00` is hetzelfde
    als `2026-10-26T09:00:00Z` (`zelfdeBijgewerkt`).
  - Gebouwd [F]: `VerslagVerstrekken` (`verslag-verstrekken.ts`) en `zelfdeBijgewerkt`
    (`concept-veranderd.ts`). Getoetst in `application/concept-veranderd.test.ts` ("na opslaan
    in een ander tabblad: 409 concept veranderd, verstrekken geweigerd, geen versie").
  - Scenario: "Verstrekken wat intussen elders is opgeslagen, kan niet" in
    `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
