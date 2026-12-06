# V-TS1: Na het verstrekken staat de melding als "onderzoek uitgevoerd" in de werkvoorraad (concept)

- Regel: R-002 (termijnstatus), R-013 (onderzoek uitgevoerd), R-001 (onderzoekstermijn)
- Bron: B-001 art. 2.3.2 lid 1 en 8 [F]; "uitgevoerd = verstrekt": eigen productregel [P] (R-013, ADR-0028); de status
  in de werkvoorraad: besluit 9 (Matthijs, 2026-12-05: een eigen status "onderzoek uitgevoerd"; de melding blijft staan
  zolang `afgerond` niet bestaat) [P]; R-002 is een eigen productregel [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: zoals GC-063. Gemeente Vlietdorp. Melding `M-1` van persoon `P-1` bereikte Vlietdorp op 2026-09-28
  (maandag), is toegewezen aan `C-15` en heeft status `in behandeling`. Het einde van de onderzoekstermijn is
  2026-11-09 (maandag). Op 2026-11-09 verstrekt `C-15` verslag `V-1` versie 1 aan `P-1`. `C-15` bekijkt de eigen
  werkvoorraad.
- Verwacht:
  1. `M-1` staat nog in de werkvoorraad van `C-15`. [P] besluit 9
  2. De termijnstatus van `M-1` is `onderzoek uitgevoerd`, zonder resterende dagen. [P] besluit 9
  3. Het einde van de onderzoekstermijn blijft 2026-11-09, met de uitleg van R-001. [F] R-001
  4. In de teamwerkvoorraad van de teamleider van het team van `M-1` staat dezelfde termijnstatus. [P]
  5. Met peildatum 2026-11-06 (vrijdag, vóór het verstrekken) is de termijnstatus `let op`, nog 3 dagen, zoals nu.
     Het verstrekken telt pas vanaf de dag in Nederlandse tijd waarop het gebeurde (R-013). [P]
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - Of het binnen de termijn was (`ja`, GC-063; `nee`, GC-064), staat al bij de zaak (`GET /meldingen/:id`); de
    werkvoorraad toont alleen de status. [P]
  - Kan het einde van de termijn niet worden bepaald (een jaar buiten de feestdagentabel), dan is de status toch
    `onderzoek uitgevoerd`: daarvoor is het einde niet nodig. [P]
  - Een later correctieverzoek verandert de status niet: uitgevoerd is de eerste verstrekking (R-013).
  - De sortering: V-TS2.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 8, 2026-12-06)
