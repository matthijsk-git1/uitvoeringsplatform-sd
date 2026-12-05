# V-19: Na opnieuw openen verstrekt de consulent het verslag zoals het nu is

- Regel: R-014 (verstrekken en het verslag in het portaal), voorlopig; R-013, R-005
- Bron: verstrekken noemt het tijdstip van het concept zoals de consulent het zag: R-014,
  productkeuze [P], besluit B5 van Matthijs (2026-12-03, #257); ADR-0028, aanvulling 2026-12-04.
  Verstrekken legt versie 1 vast met de zeven onderwerpen: R-014; B-001 art. 2.3.2 lid 4 en 8
  [F]. Uitgevoerd is de dag van de eerste verstrekking: R-013 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-10-26 (maandag)
- Gegeven: [A] de eindtoestand van V-18. Gemeente Vlietdorp, melding `M-1` van persoon `P-1`,
  toegewezen aan `C-15`, status `in behandeling`; `P-1` heeft ingestemd met berichten via het
  portaal. Het concept van verslag `V-1` is laatst opgeslagen om 2026-10-26T09:10:00Z, met alle
  zeven onderwerpen ingevuld; er is geen verstrekte versie. Om 2026-10-26T09:20:00Z opent `C-15`
  het verslag opnieuw en verstrekt het, met het tijdstip 2026-10-26T09:10:00Z.
- Verwacht:
  - `V-1` versie 1 heeft status `verstrekt`, verstrekt aan `P-1` op 2026-10-26 (maandag), met
    de zeven onderwerpen zoals opgeslagen om 2026-10-26T09:10:00Z;
  - bij `M-1` staat: onderzoek uitgevoerd op 2026-10-26 (maandag);
  - `P-1` leest in het portaal versie 1 met de zeven onderwerpen en de dag van verstrekken;
  - in de audittrail van Vlietdorp komt bij dit verstrekken precies één regel bij: handeling
    `verstrekken`, objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`; de
    regel `verstrekken geweigerd` van V-18 blijft staan.
- Toelichting:
  - Zo werkt de werkplek na de weigering: het scherm haalt het verslag opnieuw op en de
    consulent ziet het concept zoals het nu is (`VerslagScherm.tsx`).
  - GC-054 toetst het verstrekken zelf; deze case alleen dat het na de weigering lukt met het
    concept van nu.
  - Gebouwd [F]: `VerslagVerstrekken` (`verslag-verstrekken.ts`). Getoetst in
    `application/concept-veranderd.test.ts` ("niets gezien (null) terwijl er een concept is:
    409; met het concept zoals het nu is: verstrekt"), met een andere aanleiding voor de eerste
    weigering.
  - Scenario: "Na opnieuw openen verstrekt de consulent het verslag zoals het nu is" in
    `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
