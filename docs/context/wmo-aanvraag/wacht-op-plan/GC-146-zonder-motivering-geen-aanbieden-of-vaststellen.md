# GC-146: Een conceptbeschikking zonder motivering kan niet worden aangeboden of vastgesteld (concept)

- Regel: R-028; R-030
- Bron: B-007 art. 3:46 en 3:47 lid 1 [F]; besluit 7 [P].
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Heuvelstad, toets `nooit`. Melding `M-1` van Anita (`P-3`) is toegewezen aan consulent Iris,
  status `in behandeling`; het verslag is verstrekt op 2027-02-01 (maandag) en `P-3` stemde in met berichten via het
  portaal. Op 2027-02-08 (maandag) deed `P-3` aanvraag `A-1` voor `begeleiding`; het einde van de beslistermijn is
  2027-02-22 (maandag). Iris slaat conceptbeschikking `BES-1` op met de voorziening, de ingangsdatum, de einddatum
  en de omvang, maar met een lege motivering, en probeert haar aan te bieden. Hanna probeert `BES-1` vast te
  stellen.
- Verwacht:
  1. Het opslaan slaagt: een concept mag onvolledig zijn. [P] zoals R-012
  2. Aanbieden krijgt HTTP 422 en noemt de `motivering` als wat ontbreekt. [F] B-007 art. 3:46; [P] besluit 7
  3. Vaststellen en bekendmaken krijgt HTTP 422; er wordt niets bekendgemaakt. [P] besluit 7
  4. Elke weigering schrijft een auditregel met de handeling en "geweigerd".
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Een motivering van alleen spaties telt als leeg [A].
  - De vaste blokken (wettelijk voorschrift, rechtsmiddelen, namens wie) vult het systeem; die kunnen niet ontbreken.
    Ontbreekt de verwijzing naar het mandaatbesluit in de configuratie van de gemeente, dan weigert vaststellen ook
    [A].
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
