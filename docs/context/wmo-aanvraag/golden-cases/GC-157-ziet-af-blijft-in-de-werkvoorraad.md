# GC-157: Na "ziet af" blijft de melding in de werkvoorraad

- Regel: R-004; R-027; R-015; R-092
- Bron: besluit 4 [P]; B-001 art. 2.3.2 en 2.3.5 noemen geen termijn om aan te vragen [F].
- Peildatum: 2027-03-08 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-03 reageerde `P-1` op het verslag met: klopt, eens, ziet af van een
  aanvraag. Er is geen aanvraag. Fatima bekijkt de werkvoorraad op 2027-03-08.
- Verwacht:
  1. `M-1` staat nog in de werkvoorraad, met termijnstatus `onderzoek uitgevoerd` en status `in behandeling`. [P]
     besluit 4
  2. `M-1` gaat niet vanzelf dicht. Fatima kan de zaak wel sluiten, omdat Kees niet verder wil (GC-319).
  3. `P-1` kan op 2027-03-08 nog aanvragen: de handeling `aanvragen` slaagt en de beslistermijn eindigt dan op
     2027-03-22 (maandag). [F] geen termijn in de wet
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - `afgerond` is definitief (R-004); afronden op "ziet af" zou een latere aanvraag blokkeren. Sluiten (R-092) doet dat niet: vraagt Kees alsnog aan, dan gaat
    de zaak weer open.
  - Punt 2 is gewijzigd op 2027-01-01 (ADR-0055, stap 5). Eerst was er geen handeling om zo'n zaak uit de werkvoorraad te halen; dat was de open vraag bij
    besluit 4.
- Opgesteld door / datum: Matthijs / 2026-12-20
