# V-20: Een correctie verwerken terwijl het concept intussen elders is opgeslagen, wordt geweigerd

- Regel: R-017 (correctie van het verslag), voorlopig; R-005
- Bron: verwerken noemt het tijdstip van het concept zoals de consulent het zag, zoals verstrekken;
  is het concept daarna opgeslagen, dan `409` met de reden `concept veranderd` en een auditregel
  `corrigeren geweigerd`, en er is niets verwerkt: R-017, productkeuze [P], besluit B5 van
  Matthijs (2026-12-03, #257); ADR-0028, aanvulling 2026-12-04. De taak hoort bij de consulent
  aan wie de melding is toegewezen: R-017, ADR-0029 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-10-30 (vrijdag)
- Gegeven: [A] de eindtoestand van GC-058. Gemeente Vlietdorp, melding `M-1` van persoon
  `P-1`, toegewezen aan `C-15`, status `in behandeling`; `P-1` heeft ingestemd met berichten
  via het portaal. Verslag `V-1` versie 1 is op 2026-10-26 (maandag) verstrekt, met in
  onderwerp `a` "woont alleen". Correctieverzoek `CV-1` staat `open`, met een taak van type
  `correctieverzoek`. Op 2026-10-30 opent `C-15` het verslag; het concept is dan laatst
  opgeslagen op tijdstip `T1`. Daarna slaat `C-15` het concept in een ander venster opnieuw op.
  Dan verwerkt `C-15` `CV-1` met onderwerp `a` "woont samen", zoals geopend, dus met tijdstip
  `T1`.
- Verwacht:
  - het antwoord is `409` met reden `concept veranderd`;
  - `V-1` heeft alleen versie 1, ongewijzigd, met status `verstrekt`;
  - `CV-1` heeft nog status `open`, zonder afhandeling;
  - de taak voor `CV-1` heeft nog status `open`, met eigenaar `C-15`;
  - het concept is zoals `C-15` het in het andere venster opsloeg;
  - `P-1` leest in het portaal nog versie 1;
  - in de audittrail van Vlietdorp komt bij het verwerken precies één regel bij: handeling
    `corrigeren geweigerd`, objecttype `verslag`, object `V-1`, actor `C-15`, doel
    `onderzoek`.
- Toelichting:
  - Al afgehandeld gaat voor: is `CV-1` al afgehandeld, dan `409` zonder reden (R-017). Dat
    toetst deze case niet. Niet overnemen vraagt geen tijdstip van het concept.
  - `T1` is een tijdstip, geen datum: het concept is na de verstrekking van 2026-10-26
    opgeslagen; welk tijdstip precies, doet er niet toe, zolang het daarna verandert.
  - Gebouwd [F]: `CorrectieVerwerken` (`correctie-afhandelen.ts`) en `zelfdeBijgewerkt`
    (`concept-veranderd.ts`). Getoetst in `application/concept-veranderd.test.ts` ("na opslaan
    in een ander tabblad: 409 concept veranderd, corrigeren geweigerd, niets verwerkt") en in
    `correctie.integratie.test.ts` ("het concept is intussen opgeslagen (ander tabblad): 409
    concept veranderd, een auditregel, niets verwerkt (B5)").
  - Scenario: "Een correctie verwerken terwijl het concept intussen elders is opgeslagen, kan
    niet" in `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
