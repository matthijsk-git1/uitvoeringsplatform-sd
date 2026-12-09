# GC-116: Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: alleen PDF, JPEG of PNG, herkend aan de eerste bytes en niet aan een naam; hoogstens 5 MB;
  geen bestandsnaam: R-018, eigen productregel [P]; ADR-0030. Een invoerfout is `422` met een
  auditregel; onderwerp en inhoud komen nooit in een log of foutmelding: R-018 [P]. De fout als vaste
  waarde `reden`: ADR-0028, aanvulling 2026-12-04 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` horen geen documenten. `C-15` voegt een
  document toe met soort `offerte`, herkomst `externe partij`, een onderwerp, en als inhoud platte
  tekst (geen PDF, JPEG of PNG).
- Verwacht:
  - het antwoord is `422` met reden `alleen PDF, JPEG of PNG`; het onderwerp en de inhoud staan
    niet in het antwoord;
  - bij `M-1` horen nog steeds geen documenten, en er staat niets in de objectopslag;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `toevoegen geweigerd`,
    objecttype `melding`, object `M-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - De inhoud beslist, niet een naam of een opgegeven type: een tekstbestand met de naam
    `offerte.pdf` blijft een tekstbestand. Het verzoek kent ook geen bestandsnaam.
  - De weigering staat op de melding, want er is geen document ontstaan.
  - Gebouwd [F]: `domain/document.ts` en `documenten-consulent.ts`. Getoetst in
    `application/documenten.test.ts` ("een onbekende soort of een bestand dat geen PDF, JPEG of PNG
    is: 422, niets opgeslagen; het onderwerp staat niet in de fout"), de controllertest (de
    reden) en `documenten.integratie.test.ts` ("invoerfouten: een ander type 422").
  - Scenario: "Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
