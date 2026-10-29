# GC-054: Een volledig verslag verstrekken

- Regel: D-R02 (sjabloon met zeven onderwerpen), D-R03 (verstrekken), voorlopig; R-005
- Bron: het college verstrekt de cliënt een schriftelijke weergave van de uitkomsten van
  het onderzoek: B-001 art. 2.3.2 lid 8 [F]. De zeven onderwerpen: B-001 art. 2.3.2 lid
  4, onderdelen a tot en met g [F], letterlijk in `zeven-onderwerpen.md`. Auditregel
  met doel: R-005, ADR-0024 [F]. Sjabloon, herkomst per onderwerp, zelf accorderen en de
  verstrekdatum: eigen productregel [P]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft meldingsdatum
  2026-09-28 (maandag), status `in behandeling`, en is toegewezen aan `C-15`. Verslag
  `V-1` bij `M-1`, versie 1, heeft status `concept`. Elk van de zeven onderwerpen `a`
  tot en met `g` bevat inhoud, en bij elk onderwerp staat de herkomst
  (`gesprek 2026-10-19` of een document-ID). Op 2026-10-26 (maandag) verstrekt `C-15`
  `V-1` aan `P-1`.
- Verwacht:
  - `V-1` versie 1 heeft status `verstrekt`;
  - bij `V-1` versie 1 staat: verstrekt aan `P-1` op 2026-10-26 (maandag);
  - `M-1` heeft nog status `in behandeling`;
  - er is geen handtekening van `P-1` gevraagd en er is geen aanvraag ontstaan;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `verstrekken`,
    objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Gekozen optie bij open vraag 3 [P]: de consulent accordeert zelf. Verstrekken is het
    accorderen; er is geen tweede persoon. Een vierogenregel kan later per gemeente, als
    eigen besluit.
  - Gekozen optie bij open vraag 4 [P]: geen handtekening. Lid 8 vraagt om verstrekken,
    niet om ondertekenen. Dat het ondertekende verslag bij één gemeente de aanvraag is
    (I-004), is praktijk van één klant en daarmee geen productkeuze.
  - Gekozen optie bij open vraag 2 [P]: `M-1` gaat niet naar `afgerond`. Na het
    onderzoek kan nog een aanvraag volgen (briefing E).
  - Verstrekken is het verslag voor `P-1` beschikbaar stellen in het portaal; die dag telt
    (B-007 art. 2:19 onder b). Het systeem legt de dag van verstrekken vast, niet een
    ontvangstbewijs. Zie GC-063, GC-064 en `besluiten-briefing-d.md`, punt 1.
  - Datum: 2026-10-26 is dag 28 na de melding.
- Opgesteld door / datum: Matthijs / 2026-10-22
