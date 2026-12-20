# GC-161: Het bericht bevat de verplichte delen en het product, niet het verslag (concept)

- Regel: R-031
- Bron: B-002, klassen Header, Client en ToegewezenProduct van de WMO301; TR061, CD041, CD076, CD079 [F]; B-056 [F];
  B-001 art. 5.2.1 lid 2 onder a [F]; B-020 art. 5 lid 1 onder c [F]; K5 en K6 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). Bericht `UB-1` staat in de wachtrij.
- Verwacht:
  1. `UB-1` is XML die geldig is tegen de XSD van de WMO301 van iWmo 3.2. [P] K5
  2. De header noemt de gemeentecode van Vlietdorp als afzender, de AGB-code van AANB-1 als ontvanger, de
     berichtidentificatie en de dagtekening 2027-02-15.
  3. De cliënt staat erin met BSN, geboortedatum, geslacht, naam en het BRP-adres; zonder relaties, juridische status,
     wettelijke vertegenwoordiging of commentaar.
  4. Het toegewezen product noemt het toewijzingsnummer van `TW-1`, de productcategorie `01`, de toewijzingsdatum
     2027-02-15, de ingangsdatum 2027-03-01, de einddatum 2027-08-31 en de omvang (3, eenheid uur, per week).
  5. Het bericht bevat niets uit het verslag, de motivering, de hulpvraag of de documenten.
- Toelichting:
  - AANB-1 is een naam voor de lezer: de aanbieder komt uit de configuratie van de gemeente (R-031).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Het adres is verplicht in de standaard (TR061); dat is op 2026-12-10 nagelezen. De gemeente- en AGB-code zijn
    synthetisch (K5).
  - Productcategorie 01 is hulp bij het huishouden in de XSD (B-056). De productcode is een eigen synthetische code
    tot de servicedesk antwoordt (K8).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
