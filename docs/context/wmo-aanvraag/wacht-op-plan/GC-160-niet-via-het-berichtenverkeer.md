# GC-160: "Niet via het berichtenverkeer" met een reden: geen bericht (concept)

- Regel: R-031
- Bron: B-002 OP003 [F]; K1 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. (a) Fatima zet bij `BES-1` "niet via het berichtenverkeer" met de reden
  "veiligheid van de cliënt" (synthetisch), biedt aan, en Tara keurt goed en maakt bekend. (b) Fatima probeert
  hetzelfde zonder reden.
- Verwacht:
  1. (a) Het zetten slaagt en schrijft een auditregel met de handeling `niet via het berichtenverkeer`, objecttype
     `beschikking`, object `A-1`, actor `C-15`.
  2. (a) Na het bekendmaken is er geen bericht in de uitgaande wachtrij en geen verstrekking aan AANB-1; de
     beschikking en het bericht voor `P-1` zijn er wel.
  3. (b) De server antwoordt met HTTP 422; er verandert niets.
- Toelichting:
  - AANB-1 is een naam voor de lezer: de aanbieder komt uit de configuratie van de gemeente (R-031).
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - [Q] Wie dit beslist en wanneer, is een voorstel in R-031: de consulent, bij het voorbereiden. OP003 noemt "een
    professional".
  - Of er bij (a) wel een toewijzing zonder bericht ontstaat, legt ADR-0038 vast [Q]; deze case toetst alleen dat er
    niets naar de aanbieder gaat.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
