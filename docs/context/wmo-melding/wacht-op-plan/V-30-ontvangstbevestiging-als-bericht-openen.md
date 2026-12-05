# V-30: De inwoner opent de ontvangstbevestiging bij de berichten

- Regel: R-021 (berichten en de kennisgeving), R-008; R-005
- Bron: een bericht in het portaal geldt als verzonden zodra het toegankelijk wordt: B-007
  art. 2:19 onder b [F]; het bestuursorgaan moet kunnen bewijzen wanneer: art. 2:25 [F], daarom een
  momentopname met het tijdstip. Alleen elektronisch na instemming: art. 2:8 [F]. De bevestiging als
  bericht, zonder de hulpvraag: R-021, eigen productregel R-VB1 [P]; ADR-0031. Wat de bevestiging
  noemt: R-008, B-001 art. 2.3.2 lid 1 en 2 [F]. Doel `eigen zaak volgen`, een auditregel
  `raadplegen` per bericht: R-021, R-005 [P].
- Peildatum: 2026-11-23 (maandag)
- Gegeven: [A] gemeente Vlietdorp. `P-1` heeft ingestemd met berichten via het portaal. `P-1`
  meldde voor zichzelf; melding `M-1` bereikte het systeem op 2026-11-20 (vrijdag) om 14:00
  Nederlandse tijd, met een synthetische hulpvraag. Daarbij ontstond bericht `BER-1` (een eigen ID,
  niet afgeleid van de melding: R-021, dreigingsmodel KG11), soort
  `ontvangstbevestiging`, voor `P-1`. `P-1` opent `BER-1` in het portaal.
- Verwacht:
  - het bericht heeft soort `ontvangstbevestiging`, hoort bij `M-1` en is toegankelijk sinds
    het moment van ontvangst van `M-1`;
  - het bericht noemt meldingsdatum 2026-11-20 (vrijdag), einde onderzoekstermijn 2027-01-04
    (maandag) en persoonlijk plan in elk geval tot en met 2026-11-27 (vrijdag): dezelfde datums
    als de ontvangstbevestiging na het melden (GC-027);
  - de hulpvraag staat niet in het bericht, en het bericht noemt de persoon niet;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `bericht`, object `BER-1`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - Het bericht is een momentopname van de bevestiging op het moment van melden; het
    verandert niet als er later iets met de melding gebeurt.
  - GC-051 verwachting 1 toetst dat het bericht er is; deze case wat de inwoner ziet als hij het
    opent.
  - Gebouwd [F]: het bericht ontstaat in `melding-indienen.ts`; `Berichten.inzien`
    (`berichten.ts`). Getoetst in `application/berichten.test.ts` (GC-051 (1), met dezelfde
    datums) en `berichten.integratie.test.ts` ("Kees ziet de ontvangstbevestiging als bericht,
    zonder de hulpvraag").
  - Scenario: "De inwoner opent de ontvangstbevestiging bij de berichten" in
    `docs/ontwerp/concept-specificaties/berichten-en-kennisgeving.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
